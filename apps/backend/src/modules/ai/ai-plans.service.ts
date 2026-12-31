import { HttpStatus, Inject, Injectable, Optional, forwardRef } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { type Model, Types } from 'mongoose';

import { ApiErrorCode, AppException } from '../../common/exceptions/error-codes';
import { NotebooksService } from '../notebooks/notebooks.service';
import { NotificationsService } from '../notifications/notifications.service';
import { TopicsService } from '../topics/topics.service';
import { UsersService } from '../users/users.service';
import { AI_PLAN_TTL_MS, GLOBAL_AI_ACTION_TYPES, type GlobalAiActionType } from './ai.constants';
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

export function toAiActionPlanDto(doc: AiActionPlanDocument): AiActionPlanDto {
  return {
    id: doc._id.toString(),
    scope: doc.scope ?? 'global',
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

const ALLOWED_GLOBAL_ACTIONS = new Set<string>(GLOBAL_AI_ACTION_TYPES);

@Injectable()
export class AiPlansService {
  constructor(
    @InjectModel(AiActionPlan.name)
    private readonly planModel: Model<AiActionPlan>,
    @Inject(forwardRef(() => TopicsService))
    private readonly topicsService: TopicsService,
    @Inject(forwardRef(() => NotebooksService))
    private readonly notebooksService: NotebooksService,
    @Inject(forwardRef(() => UsersService))
    private readonly usersService?: UsersService,
    @Optional()
    private readonly notificationsService?: NotificationsService,
  ) {}

  private async assertAiEnabled(ownerId: string): Promise<void> {
    if (!this.usersService) return;
    const prefs = await this.usersService.getPreferences(ownerId);
    if (prefs.privacy?.aiEnabled === false) {
      throw new AppException(
        ApiErrorCode.AI_DISABLED,
        'AI Assistant is disabled in your privacy settings. Enable AI assistance in Settings to continue.',
        HttpStatus.FORBIDDEN,
      );
    }
  }

  async createPendingGlobalPlan(
    ownerId: string,
    conversationId: string,
    messageId: string | null,
    title: string,
    operations: AiPlanOperationRecord[],
  ): Promise<AiActionPlanDto> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const conversationOid = toObjectId(conversationId, 'conversationId');
    const messageOid = messageId ? toObjectId(messageId, 'messageId') : null;

    const validatedOps = operations.filter((op) => ALLOWED_GLOBAL_ACTIONS.has(op.type));
    if (validatedOps.length === 0) {
      throw new AppException(
        ApiErrorCode.FORBIDDEN,
        'Global Assistant can only propose Topic, Notebook, and Favorite actions.',
        HttpStatus.FORBIDDEN,
      );
    }

    const created = await this.planModel.create({
      ownerId: ownerOid,
      scope: 'global',
      conversationId: conversationOid,
      messageId: messageOid,
      status: 'pending',
      title: title.trim().slice(0, 160),
      operations: validatedOps,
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
    await this.assertAiEnabled(ownerId);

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

    if ((plan.scope ?? 'global') !== 'global') {
      throw new AppException(
        ApiErrorCode.FORBIDDEN,
        'Notebook Assistant cannot execute Global Assistant plans.',
        HttpStatus.FORBIDDEN,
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
    const hasSelectedPending = (plan.operations ?? []).some(
      (op) => selectedSet.has(op.actionId) && op.status === 'pending',
    );
    if (!hasSelectedPending) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Select at least one pending action to execute.',
        HttpStatus.BAD_REQUEST,
      );
    }

    // Atomically claim the pending plan to prevent concurrent duplicate approvals.
    const claimed = await this.planModel
      .findOneAndUpdate(
        { _id: planOid, ownerId: ownerOid, status: 'pending' },
        { $set: { status: 'partially_executed' } },
        { new: true },
      )
      .exec();
    if (!claimed) {
      const latest = await this.planModel.findOne({ _id: planOid, ownerId: ownerOid }).exec();
      if (latest && (latest.status === 'executed' || latest.status === 'partially_executed')) {
        return toAiActionPlanDto(latest);
      }
      throw new AppException(
        ApiErrorCode.CONFLICT,
        'This action plan is no longer pending.',
        HttpStatus.CONFLICT,
      );
    }

    let lastCreatedTopicId: string | undefined;
    let succeeded = 0;
    let failed = 0;

    for (const op of claimed.operations) {
      if (op.status !== 'pending') {
        continue;
      }
      if (!selectedSet.has(op.actionId)) {
        op.status = 'skipped';
        continue;
      }

      if (!ALLOWED_GLOBAL_ACTIONS.has(op.type)) {
        op.status = 'failed';
        op.error = 'Operation is outside the Global Assistant allowlist.';
        failed += 1;
        continue;
      }

      if (!op.payload || typeof op.payload !== 'object' || Array.isArray(op.payload)) {
        op.status = 'failed';
        op.error = 'Persisted action payload is invalid.';
        failed += 1;
        continue;
      }

      try {
        const resultId = await this.executeGlobalOperation(
          ownerId,
          op.type,
          op.payload,
          lastCreatedTopicId,
        );
        op.status = 'completed';
        op.resultId = resultId;
        op.error = null;
        succeeded += 1;

        if (op.type === 'create_topic') {
          lastCreatedTopicId = resultId;
        }
      } catch (err: unknown) {
        op.status = 'failed';
        op.error = err instanceof Error ? err.message.slice(0, 200) : 'Operation failed.';
        failed += 1;
      }
    }

    claimed.status = failed > 0 && succeeded >= 0 ? 'partially_executed' : 'executed';
    if (failed === 0) {
      claimed.status = 'executed';
    }
    claimed.executedAt = new Date();
    await claimed.save();

    if (succeeded > 0) {
      await this.notificationsService?.createSafe({
        ownerId,
        category: 'workspace',
        type: 'ai_plan_executed',
        title: `AI plan completed: ${claimed.title}`,
        message: `${succeeded} workspace action(s) executed${failed > 0 ? `, ${failed} failed` : ''}.`,
        href: '/dashboard',
        dedupeKey: `ai_plan_executed:${claimed._id.toString()}`,
      });
    }

    return toAiActionPlanDto(claimed);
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

  private async resolveTopicIdByRef(
    ownerId: string,
    payload: Record<string, unknown>,
  ): Promise<string> {
    if (typeof payload.topicId === 'string' && Types.ObjectId.isValid(payload.topicId)) {
      return payload.topicId;
    }
    const hint =
      typeof payload.targetTitle === 'string'
        ? payload.targetTitle.trim()
        : typeof payload.title === 'string'
          ? payload.title.trim()
          : '';
    if (hint) {
      const list = await this.topicsService.list(ownerId, { search: hint, page: 1, limit: 5 });
      const exact = list.items.find((t) => t.title.toLowerCase() === hint.toLowerCase());
      if (exact) return exact.id;
    }
    throw new AppException(
      ApiErrorCode.VALIDATION_ERROR,
      'A valid owned topicId is required for this topic operation.',
      HttpStatus.BAD_REQUEST,
    );
  }

  private async resolveNotebookIdByRef(
    ownerId: string,
    payload: Record<string, unknown>,
  ): Promise<string> {
    if (typeof payload.notebookId === 'string' && Types.ObjectId.isValid(payload.notebookId)) {
      return payload.notebookId;
    }
    const hint =
      typeof payload.targetTitle === 'string'
        ? payload.targetTitle.trim()
        : typeof payload.title === 'string'
          ? payload.title.trim()
          : '';
    if (hint) {
      const list = await this.notebooksService.list(ownerId, {
        search: hint,
        page: 1,
        limit: 5,
      });
      const exact = list.items.find((n) => n.title.toLowerCase() === hint.toLowerCase());
      if (exact) return exact.id;
    }
    throw new AppException(
      ApiErrorCode.VALIDATION_ERROR,
      'A valid owned notebookId is required for this notebook operation.',
      HttpStatus.BAD_REQUEST,
    );
  }

  private async executeGlobalOperation(
    ownerId: string,
    type: GlobalAiActionType,
    payload: Record<string, unknown>,
    fallbackTopicId?: string,
  ): Promise<string> {
    const title =
      typeof payload.title === 'string' && payload.title.trim()
        ? payload.title.trim().slice(0, 120)
        : '';

    switch (type) {
      case 'create_topic': {
        const created = await this.topicsService.create(ownerId, {
          title: title || 'New Topic',
          description:
            typeof payload.description === 'string' ? payload.description.trim().slice(0, 500) : '',
        });
        return created.id;
      }

      case 'rename_topic':
      case 'update_topic': {
        const topicId = await this.resolveTopicIdByRef(ownerId, payload);
        const updated = await this.topicsService.update(ownerId, topicId, {
          ...(title ? { title } : {}),
          ...(typeof payload.description === 'string'
            ? { description: payload.description.trim().slice(0, 500) }
            : {}),
        });
        return updated.id;
      }

      case 'archive_topic': {
        const topicId = await this.resolveTopicIdByRef(ownerId, payload);
        const updated = await this.topicsService.archive(ownerId, topicId);
        return updated.id;
      }

      case 'restore_topic': {
        const topicId = await this.resolveTopicIdByRef(ownerId, payload);
        const updated = await this.topicsService.restore(ownerId, topicId);
        return updated.id;
      }

      case 'delete_topic': {
        const topicId = await this.resolveTopicIdByRef(ownerId, payload);
        const res = await this.topicsService.remove(ownerId, topicId);
        return res.deletedId;
      }

      case 'create_notebook': {
        const rawTopicId =
          typeof payload.topicId === 'string' && Types.ObjectId.isValid(payload.topicId)
            ? payload.topicId
            : fallbackTopicId;
        const created = await this.notebooksService.create(ownerId, {
          title: title || 'New Notebook',
          description:
            typeof payload.description === 'string' ? payload.description.trim().slice(0, 500) : '',
          ...(typeof payload.subtitle === 'string'
            ? { subtitle: payload.subtitle.trim().slice(0, 160) }
            : {}),
          ...(rawTopicId ? { topicId: rawTopicId } : {}),
        });
        return created.id;
      }

      case 'rename_notebook':
      case 'update_notebook': {
        const notebookId = await this.resolveNotebookIdByRef(ownerId, payload);
        const updated = await this.notebooksService.update(ownerId, notebookId, {
          ...(title ? { title } : {}),
          ...(typeof payload.description === 'string'
            ? { description: payload.description.trim().slice(0, 500) }
            : {}),
          ...(typeof payload.subtitle === 'string'
            ? { subtitle: payload.subtitle.trim().slice(0, 160) }
            : {}),
        });
        return updated.id;
      }

      case 'move_notebook': {
        const notebookId = await this.resolveNotebookIdByRef(ownerId, payload);
        const targetTopicId =
          payload.topicId === null || payload.topicId === ''
            ? null
            : typeof payload.topicId === 'string' && Types.ObjectId.isValid(payload.topicId)
              ? payload.topicId
              : (fallbackTopicId ?? null);
        const updated = await this.notebooksService.update(ownerId, notebookId, {
          topicId: targetTopicId,
        });
        return updated.id;
      }

      case 'delete_notebook': {
        const notebookId = await this.resolveNotebookIdByRef(ownerId, payload);
        const res = await this.notebooksService.remove(ownerId, notebookId);
        return res.deletedId;
      }

      case 'favorite_notebook': {
        const notebookId = await this.resolveNotebookIdByRef(ownerId, payload);
        const updated = await this.notebooksService.setFavorite(ownerId, notebookId, true);
        return updated.id;
      }

      case 'unfavorite_notebook': {
        const notebookId = await this.resolveNotebookIdByRef(ownerId, payload);
        const updated = await this.notebooksService.setFavorite(ownerId, notebookId, false);
        return updated.id;
      }
    }
  }
}
