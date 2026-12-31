import { HttpStatus, Inject, Injectable, forwardRef } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { type Model, Types } from 'mongoose';

import { ApiErrorCode, AppException } from '../../common/exceptions/error-codes';
import { NotebooksService } from '../notebooks/notebooks.service';
import { PagesService } from '../pages/pages.service';
import { TopicsService } from '../topics/topics.service';
import { AI_PLAN_TTL_MS, type AiActionType } from './ai.constants';
import type { AiActionPlanDto } from './dto/ai.dto';
import {
  AiActionPlan,
  type AiActionPlanDocument,
  type AiPlanOperationRecord,
} from './schemas/ai-action-plan.schema';

function toObjectId(id: string, fieldName: string): Types.ObjectId {
  if (!Types.ObjectId.isValid(id)) {
    throw new AppException(
      ApiErrorCode.VALIDATION_ERROR,
      `Invalid ${fieldName} format.`,
      HttpStatus.BAD_REQUEST,
    );
  }
  return new Types.ObjectId(id);
}

function markdownToTiptapParagraphs(markdown: string): Array<Record<string, unknown>> {
  const lines = markdown
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return [{ type: 'paragraph', content: [] }];
  }

  return lines.slice(0, 120).map((line) => {
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(line);
    if (headingMatch && headingMatch[1] && headingMatch[2]) {
      return {
        type: 'heading',
        attrs: { level: headingMatch[1].length },
        content: [{ type: 'text', text: headingMatch[2].trim() }],
      };
    }
    return {
      type: 'paragraph',
      content: [{ type: 'text', text: line.replace(/^[-*]\s+/, '• ') }],
    };
  });
}

export function toAiActionPlanDto(doc: AiActionPlanDocument): AiActionPlanDto {
  return {
    id: doc._id.toString(),
    conversationId: doc.conversationId.toString(),
    messageId: doc.messageId ? doc.messageId.toString() : null,
    status: doc.status,
    title: doc.title,
    operations: (doc.operations ?? []).map((op) => ({
      actionId: op.actionId,
      type: op.type,
      target: op.target,
      summary: op.summary,
      payload: op.payload ?? {},
      status: op.status,
      resultId: op.resultId ?? null,
      error: op.error ?? null,
    })),
    expiresAt: doc.expiresAt.toISOString(),
    executedAt: doc.executedAt ? doc.executedAt.toISOString() : null,
    createdAt: doc.createdAt.toISOString(),
  };
}

@Injectable()
export class AiPlansService {
  constructor(
    @InjectModel(AiActionPlan.name)
    private readonly planModel: Model<AiActionPlan>,
    @Inject(forwardRef(() => TopicsService))
    private readonly topicsService: TopicsService,
    @Inject(forwardRef(() => NotebooksService))
    private readonly notebooksService: NotebooksService,
    @Inject(forwardRef(() => PagesService))
    private readonly pagesService: PagesService,
  ) {}

  async createPendingPlan(
    ownerId: string,
    conversationId: string,
    messageId: string | null,
    title: string,
    operations: AiPlanOperationRecord[],
  ): Promise<AiActionPlanDto> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const conversationOid = toObjectId(conversationId, 'conversationId');
    const messageOid = messageId ? toObjectId(messageId, 'messageId') : null;

    const created = await this.planModel.create({
      ownerId: ownerOid,
      conversationId: conversationOid,
      messageId: messageOid,
      status: 'pending',
      title: title.trim().slice(0, 160),
      operations,
      expiresAt: new Date(Date.now() + AI_PLAN_TTL_MS),
      executedAt: null,
    });

    return toAiActionPlanDto(created);
  }

  async approvePlan(
    ownerId: string,
    planId: string,
    selectedActionIds: string[],
  ): Promise<AiActionPlanDto> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const planOid = toObjectId(planId, 'planId');

    const plan = await this.planModel.findOne({ _id: planOid, ownerId: ownerOid }).exec();
    if (!plan) {
      throw new AppException(
        ApiErrorCode.NOT_FOUND,
        'Action plan not found.',
        HttpStatus.NOT_FOUND,
      );
    }

    // Idempotency: already finalized plans return their current state without re-executing.
    if (plan.status === 'executed' || plan.status === 'partially_executed') {
      return toAiActionPlanDto(plan);
    }
    if (plan.status === 'cancelled') {
      throw new AppException(
        ApiErrorCode.CONFLICT,
        'This action plan was cancelled and cannot be executed.',
        HttpStatus.CONFLICT,
      );
    }
    if (plan.status === 'expired' || plan.expiresAt.getTime() < Date.now()) {
      plan.status = 'expired';
      await plan.save();
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'This action plan has expired. Please generate a fresh plan.',
        HttpStatus.BAD_REQUEST,
      );
    }

    const selectedSet = new Set(selectedActionIds);
    let lastCreatedTopicId: string | undefined;
    let lastCreatedNotebookId: string | undefined;
    let succeeded = 0;
    let failed = 0;

    for (const op of plan.operations) {
      if (!selectedSet.has(op.actionId)) {
        op.status = 'skipped';
        continue;
      }

      try {
        const resultId = await this.executeSingleOperation(
          ownerId,
          op.type,
          op.payload,
          lastCreatedTopicId,
          lastCreatedNotebookId,
        );
        op.status = 'completed';
        op.resultId = resultId;
        op.error = null;
        succeeded += 1;

        if (op.type === 'create_topic') lastCreatedTopicId = resultId;
        if (op.type === 'create_notebook') lastCreatedNotebookId = resultId;
      } catch (err: unknown) {
        op.status = 'failed';
        op.error = err instanceof Error ? err.message.slice(0, 200) : 'Operation failed.';
        failed += 1;
      }
    }

    plan.status =
      failed > 0 && succeeded > 0
        ? 'partially_executed'
        : failed > 0
          ? 'partially_executed'
          : 'executed';
    plan.executedAt = new Date();
    await plan.save();

    return toAiActionPlanDto(plan);
  }

  async cancelPlan(ownerId: string, planId: string): Promise<AiActionPlanDto> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const planOid = toObjectId(planId, 'planId');

    const plan = await this.planModel.findOne({ _id: planOid, ownerId: ownerOid }).exec();
    if (!plan) {
      throw new AppException(
        ApiErrorCode.NOT_FOUND,
        'Action plan not found.',
        HttpStatus.NOT_FOUND,
      );
    }

    if (plan.status === 'executed' || plan.status === 'partially_executed') {
      throw new AppException(
        ApiErrorCode.CONFLICT,
        'Executed plans cannot be cancelled.',
        HttpStatus.CONFLICT,
      );
    }

    if (plan.status !== 'cancelled') {
      plan.status = 'cancelled';
      await plan.save();
    }

    return toAiActionPlanDto(plan);
  }

  private async executeSingleOperation(
    ownerId: string,
    type: AiActionType,
    payload: Record<string, unknown>,
    fallbackTopicId?: string,
    fallbackNotebookId?: string,
  ): Promise<string> {
    const title =
      typeof payload.title === 'string' && payload.title.trim()
        ? payload.title.trim().slice(0, 120)
        : 'AI Study Item';

    switch (type) {
      case 'create_topic': {
        const created = await this.topicsService.create(ownerId, {
          title,
          description:
            typeof payload.description === 'string' ? payload.description.trim().slice(0, 500) : '',
        });
        return created.id;
      }

      case 'create_notebook': {
        const rawTopicId =
          typeof payload.topicId === 'string' && Types.ObjectId.isValid(payload.topicId)
            ? payload.topicId
            : fallbackTopicId;
        const created = await this.notebooksService.create(ownerId, {
          title,
          description:
            typeof payload.description === 'string' ? payload.description.trim().slice(0, 500) : '',
          ...(rawTopicId ? { topicId: rawTopicId } : {}),
        });
        return created.id;
      }

      case 'create_page': {
        const notebookId =
          typeof payload.notebookId === 'string' && Types.ObjectId.isValid(payload.notebookId)
            ? payload.notebookId
            : fallbackNotebookId;
        if (!notebookId) {
          throw new AppException(
            ApiErrorCode.VALIDATION_ERROR,
            'A valid owned notebookId is required to create a page.',
            HttpStatus.BAD_REQUEST,
          );
        }
        const created = await this.pagesService.createPage(ownerId, notebookId, {
          title,
          templateId: 'study_notes',
        });
        const markdown = typeof payload.markdown === 'string' ? payload.markdown.trim() : '';
        if (markdown) {
          const nextDoc: Record<string, unknown> = {
            type: 'doc',
            version: created.documentVersion,
            content: markdownToTiptapParagraphs(markdown),
          };
          await this.pagesService.updatePageDocument(ownerId, notebookId, created.id, {
            expectedRevision: created.revision,
            document: nextDoc,
          });
        }
        return created.id;
      }

      case 'append_study_notes': {
        const notebookId =
          typeof payload.notebookId === 'string' && Types.ObjectId.isValid(payload.notebookId)
            ? payload.notebookId
            : fallbackNotebookId;
        const pageId =
          typeof payload.pageId === 'string' && Types.ObjectId.isValid(payload.pageId)
            ? payload.pageId
            : '';
        if (!notebookId || !pageId) {
          throw new AppException(
            ApiErrorCode.VALIDATION_ERROR,
            'Valid notebookId and pageId are required to append study notes.',
            HttpStatus.BAD_REQUEST,
          );
        }
        const current = await this.pagesService.getPage(ownerId, notebookId, pageId);
        const markdown =
          typeof payload.markdown === 'string' && payload.markdown.trim()
            ? payload.markdown.trim()
            : title;
        const existingContent = Array.isArray(current.document?.content)
          ? current.document.content
          : [];
        const nextDoc: Record<string, unknown> = {
          type: 'doc',
          version: current.documentVersion,
          content: [...existingContent, ...markdownToTiptapParagraphs(markdown)],
        };
        const updated = await this.pagesService.updatePageDocument(ownerId, notebookId, pageId, {
          expectedRevision: current.revision,
          document: nextDoc,
        });
        return updated.id;
      }
    }
  }
}
