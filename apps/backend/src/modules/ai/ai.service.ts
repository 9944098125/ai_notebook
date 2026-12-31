import { HttpStatus, Inject, Injectable, Optional, forwardRef } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { type Model, Types } from 'mongoose';

import { ApiErrorCode, AppException } from '../../common/exceptions/error-codes';
import { InMemoryRateLimiter } from '../../common/rate-limit/rate-limit.service';
import { OpenRouterService } from '../../integrations/openrouter/openrouter.service';
import { SearchService } from '../search/search.service';
import { UsersService } from '../users/users.service';
import {
  AI_MAX_CONVERSATIONS_PER_USER,
  AI_MAX_MESSAGES_PER_CONVERSATION,
  type AiTaskType,
} from './ai.constants';
import { AiContextService } from './ai-context.service';
import { AiPlansService, toAiActionPlanDto } from './ai-plans.service';
import type {
  AiActionPlanDto,
  AiConversationSummaryDto,
  AiMessageDto,
  CreateAiConversationDto,
  SendAiMessageDto,
} from './dto/ai.dto';
import { AiActionPlan, type AiPlanOperationRecord } from './schemas/ai-action-plan.schema';
import { AiConversation, type AiConversationDocument } from './schemas/ai-conversation.schema';
import { AiMessage, type AiMessageDocument } from './schemas/ai-message.schema';
import { buildAiMessages, validateStructuredAiOutput } from './utils/ai-prompt-builder.util';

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

function toConversationDto(doc: AiConversationDocument): AiConversationSummaryDto {
  return {
    id: doc._id.toString(),
    title: doc.title,
    contextRefs: {
      topicIds: doc.contextRefs?.topicIds ?? [],
      notebookIds: doc.contextRefs?.notebookIds ?? [],
      pageIds: doc.contextRefs?.pageIds ?? [],
    },
    messageCount: doc.messageCount ?? 0,
    lastMessageAt: (doc.lastMessageAt ?? doc.updatedAt).toISOString(),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function toMessageDto(doc: AiMessageDocument): AiMessageDto {
  return {
    id: doc._id.toString(),
    conversationId: doc.conversationId.toString(),
    role: doc.role,
    taskType: doc.taskType,
    content: doc.content,
    structuredData: doc.structuredData ?? null,
    contextDisclosure: (doc.contextDisclosure as AiMessageDto['contextDisclosure']) ?? null,
    model: doc.model ?? null,
    usage: doc.usage ?? null,
    durationMs: doc.durationMs ?? null,
    createdAt: doc.createdAt.toISOString(),
  };
}

@Injectable()
export class AiService {
  private readonly aiLimiter = new InMemoryRateLimiter({
    ttlMs: 60_000,
    maxRequests: 20,
  });

  constructor(
    @InjectModel(AiConversation.name)
    private readonly conversationModel: Model<AiConversation>,
    @InjectModel(AiMessage.name)
    private readonly messageModel: Model<AiMessage>,
    @InjectModel(AiActionPlan.name)
    private readonly planModel: Model<AiActionPlan>,
    private readonly openRouterService: OpenRouterService,
    private readonly contextService: AiContextService,
    private readonly plansService: AiPlansService,
    @Inject(forwardRef(() => UsersService))
    private readonly usersService: UsersService,
    @Optional()
    @Inject(forwardRef(() => SearchService))
    private readonly searchService?: SearchService,
  ) {}

  async getStatus(ownerId: string): Promise<{
    available: boolean;
    model: string | null;
    aiEnabled: boolean;
  }> {
    const prefs = await this.usersService.getPreferences(ownerId);
    const available = this.openRouterService.isAvailable();
    let model: string | null = null;
    if (available) {
      try {
        model = this.openRouterService.getConfiguredModel();
      } catch {
        model = null;
      }
    }
    return {
      available,
      model,
      aiEnabled: prefs.privacy?.aiEnabled !== false,
    };
  }

  private async assertAiEnabled(ownerId: string): Promise<void> {
    const prefs = await this.usersService.getPreferences(ownerId);
    if (prefs.privacy?.aiEnabled === false) {
      throw new AppException(
        ApiErrorCode.FORBIDDEN,
        'AI Assistant is disabled in your privacy settings. Enable AI assistance in Settings to continue.',
        HttpStatus.FORBIDDEN,
      );
    }
  }

  async listConversations(ownerId: string): Promise<AiConversationSummaryDto[]> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const docs = await this.conversationModel
      .find({ ownerId: ownerOid })
      .sort({ lastMessageAt: -1, _id: -1 })
      .limit(AI_MAX_CONVERSATIONS_PER_USER)
      .exec();
    return docs.map(toConversationDto);
  }

  async createConversation(
    ownerId: string,
    dto: CreateAiConversationDto,
  ): Promise<AiConversationSummaryDto> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const count = await this.conversationModel.countDocuments({ ownerId: ownerOid }).exec();
    if (count >= AI_MAX_CONVERSATIONS_PER_USER) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        `You can have at most ${AI_MAX_CONVERSATIONS_PER_USER} saved AI conversations. Delete an older conversation first.`,
        HttpStatus.BAD_REQUEST,
      );
    }

    if (dto.context) {
      await this.contextService.assembleContext(ownerId, dto.context);
    }

    const created = await this.conversationModel.create({
      ownerId: ownerOid,
      title: dto.title?.trim() || 'New conversation',
      contextRefs: {
        topicIds: dto.context?.topicIds ?? [],
        notebookIds: dto.context?.notebookIds ?? [],
        pageIds: dto.context?.pageIds ?? [],
      },
      messageCount: 0,
      lastMessageAt: new Date(),
    });

    return toConversationDto(created);
  }

  async getConversation(
    ownerId: string,
    conversationId: string,
  ): Promise<{
    conversation: AiConversationSummaryDto;
    messages: AiMessageDto[];
    plans: AiActionPlanDto[];
  }> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const conversationOid = toObjectId(conversationId, 'conversationId');

    const conversation = await this.conversationModel
      .findOne({ _id: conversationOid, ownerId: ownerOid })
      .exec();
    if (!conversation) {
      throw new AppException(
        ApiErrorCode.NOT_FOUND,
        'Conversation not found.',
        HttpStatus.NOT_FOUND,
      );
    }

    const [messages, plans] = await Promise.all([
      this.messageModel
        .find({ ownerId: ownerOid, conversationId: conversationOid })
        .sort({ createdAt: 1, _id: 1 })
        .limit(AI_MAX_MESSAGES_PER_CONVERSATION)
        .exec(),
      this.planModel
        .find({ ownerId: ownerOid, conversationId: conversationOid })
        .sort({ createdAt: -1 })
        .limit(20)
        .exec(),
    ]);

    return {
      conversation: toConversationDto(conversation),
      messages: messages.map(toMessageDto),
      plans: plans.map(toAiActionPlanDto),
    };
  }

  async renameConversation(
    ownerId: string,
    conversationId: string,
    title: string,
  ): Promise<AiConversationSummaryDto> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const conversationOid = toObjectId(conversationId, 'conversationId');
    const updated = await this.conversationModel
      .findOneAndUpdate(
        { _id: conversationOid, ownerId: ownerOid },
        { $set: { title: title.trim() } },
        { new: true, runValidators: true },
      )
      .exec();

    if (!updated) {
      throw new AppException(
        ApiErrorCode.NOT_FOUND,
        'Conversation not found.',
        HttpStatus.NOT_FOUND,
      );
    }
    return toConversationDto(updated);
  }

  async clearConversationMessages(
    ownerId: string,
    conversationId: string,
  ): Promise<{ deletedMessages: number }> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const conversationOid = toObjectId(conversationId, 'conversationId');

    const conversation = await this.conversationModel
      .findOne({ _id: conversationOid, ownerId: ownerOid })
      .exec();
    if (!conversation) {
      throw new AppException(
        ApiErrorCode.NOT_FOUND,
        'Conversation not found.',
        HttpStatus.NOT_FOUND,
      );
    }

    const result = await this.messageModel
      .deleteMany({ ownerId: ownerOid, conversationId: conversationOid })
      .exec();
    await this.planModel
      .deleteMany({ ownerId: ownerOid, conversationId: conversationOid, status: 'pending' })
      .exec();

    conversation.messageCount = 0;
    conversation.lastMessageAt = new Date();
    await conversation.save();

    return { deletedMessages: result.deletedCount ?? 0 };
  }

  async deleteConversation(
    ownerId: string,
    conversationId: string,
  ): Promise<{ deletedId: string }> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const conversationOid = toObjectId(conversationId, 'conversationId');

    const deleted = await this.conversationModel
      .findOneAndDelete({ _id: conversationOid, ownerId: ownerOid })
      .exec();
    if (!deleted) {
      throw new AppException(
        ApiErrorCode.NOT_FOUND,
        'Conversation not found.',
        HttpStatus.NOT_FOUND,
      );
    }

    await Promise.all([
      this.messageModel.deleteMany({ ownerId: ownerOid, conversationId: conversationOid }).exec(),
      this.planModel.deleteMany({ ownerId: ownerOid, conversationId: conversationOid }).exec(),
    ]);

    return { deletedId: conversationId };
  }

  async sendMessage(
    ownerId: string,
    conversationId: string,
    dto: SendAiMessageDto,
    onDelta?: (delta: string) => void,
    signal?: AbortSignal,
  ): Promise<{
    userMessage: AiMessageDto;
    assistantMessage: AiMessageDto;
    plan: AiActionPlanDto | null;
  }> {
    const rateDecision = this.aiLimiter.consume(ownerId);
    if (!rateDecision.allowed) {
      throw new AppException(
        ApiErrorCode.RATE_LIMIT_EXCEEDED,
        `AI request rate limit exceeded. Try again in ${rateDecision.retryAfterSeconds}s.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    await this.assertAiEnabled(ownerId);

    const ownerOid = toObjectId(ownerId, 'ownerId');
    const conversationOid = toObjectId(conversationId, 'conversationId');
    const conversation = await this.conversationModel
      .findOne({ _id: conversationOid, ownerId: ownerOid })
      .exec();
    if (!conversation) {
      throw new AppException(
        ApiErrorCode.NOT_FOUND,
        'Conversation not found.',
        HttpStatus.NOT_FOUND,
      );
    }

    if (conversation.messageCount >= AI_MAX_MESSAGES_PER_CONVERSATION) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        `Conversation has reached the ${AI_MAX_MESSAGES_PER_CONVERSATION}-message limit. Start a new conversation.`,
        HttpStatus.BAD_REQUEST,
      );
    }

    const taskType: AiTaskType = dto.taskType ?? 'chat';
    const assembled = await this.contextService.assembleContext(ownerId, dto.context);

    const priorMessages = await this.messageModel
      .find({ ownerId: ownerOid, conversationId: conversationOid })
      .sort({ createdAt: -1 })
      .limit(8)
      .select('role content')
      .lean()
      .exec();
    priorMessages.reverse();

    const { messages, expectsJson } = buildAiMessages({
      taskType,
      prompt: dto.prompt,
      contextText: assembled.contextText,
      selectedText: dto.context?.selectedText,
      writingAction: dto.writingAction,
      explainDepth: dto.explainDepth,
      summaryStyle: dto.summaryStyle,
      diagramType: dto.diagramType,
      tone: dto.tone,
      history: priorMessages.map((m) => ({ role: m.role, content: m.content })),
    });

    // Optional owner-scoped related notes discovery via Prompt 18 SearchService.
    let relatedNotes: Array<{
      id: string;
      entityType: string;
      title: string;
      href: string;
      snippet: string;
    }> = [];
    if (taskType === 'knowledge_organization' && this.searchService) {
      const searchRes = await this.searchService
        .search(ownerId, { q: dto.prompt.slice(0, 120), page: 1, limit: 5 })
        .catch(() => null);
      if (searchRes) {
        relatedNotes = searchRes.items.map((item) => ({
          id: item.entityId,
          entityType: item.entityType,
          title: item.title,
          href: item.href,
          snippet: item.snippet,
        }));
      }
    }

    // Call OpenRouter BEFORE persisting user+assistant messages so failed calls leave clean history.
    const aiResult =
      onDelta && !expectsJson
        ? await this.openRouterService.streamChat({ messages, signal }, onDelta)
        : await this.openRouterService.completeChat({
            messages,
            responseFormatJson: expectsJson,
            signal,
          });

    const validated = validateStructuredAiOutput(taskType, aiResult.content);
    let finalStructuredData = validated.structuredData;
    if (relatedNotes.length > 0) {
      finalStructuredData = {
        ...(finalStructuredData ?? { kind: 'knowledge_organization' }),
        relatedNotes,
      };
    }

    const userMsg = await this.messageModel.create({
      ownerId: ownerOid,
      conversationId: conversationOid,
      role: 'user',
      taskType,
      content: dto.prompt.trim(),
      structuredData: null,
      contextDisclosure: assembled.disclosure as unknown as Record<string, unknown>,
      model: null,
      usage: null,
      durationMs: null,
    });

    const assistantMsg = await this.messageModel.create({
      ownerId: ownerOid,
      conversationId: conversationOid,
      role: 'assistant',
      taskType,
      content: validated.displayContent,
      structuredData: finalStructuredData,
      contextDisclosure: assembled.disclosure as unknown as Record<string, unknown>,
      model: aiResult.model,
      usage: aiResult.usage,
      durationMs: aiResult.durationMs,
    });

    let createdPlan: AiActionPlanDto | null = null;
    if (
      taskType === 'action_plan' &&
      finalStructuredData &&
      finalStructuredData.kind === 'action_plan' &&
      Array.isArray(finalStructuredData.operations)
    ) {
      createdPlan = await this.plansService.createPendingPlan(
        ownerId,
        conversationId,
        assistantMsg._id.toString(),
        String(finalStructuredData.title ?? 'Proposed Notebook Action Plan'),
        finalStructuredData.operations as AiPlanOperationRecord[],
      );
      assistantMsg.structuredData = {
        ...finalStructuredData,
        planId: createdPlan.id,
      };
      await assistantMsg.save();
    }

    if (conversation.title === 'New conversation' && conversation.messageCount === 0) {
      conversation.title = dto.prompt.trim().slice(0, 60);
    }
    if (dto.context) {
      conversation.contextRefs = {
        topicIds: dto.context.topicIds ?? [],
        notebookIds: dto.context.notebookIds ?? [],
        pageIds: dto.context.pageIds ?? [],
      };
    }
    conversation.messageCount = (conversation.messageCount ?? 0) + 2;
    conversation.lastMessageAt = new Date();
    await conversation.save();

    return {
      userMessage: toMessageDto(userMsg),
      assistantMessage: toMessageDto(assistantMsg),
      plan: createdPlan,
    };
  }
}
