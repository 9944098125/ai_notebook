import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsMongoId,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

import { MAX_TTS_INPUT_CHARS } from '../../../integrations/openai/openai-audio.service';
import {
  AI_DIAGRAM_TYPES,
  AI_EXPLAIN_DEPTHS,
  AI_MAX_CONTEXT_ITEMS_PER_KIND,
  AI_MAX_CONVERSATION_TITLE_LENGTH,
  AI_MAX_PLAN_OPERATIONS,
  AI_MAX_PROMPT_LENGTH,
  AI_MAX_SELECTED_TEXT_LENGTH,
  AI_MUTATION_MODES,
  AI_SCOPES,
  AI_SUMMARY_STYLES,
  AI_TASK_TYPES,
  AI_WRITING_ACTIONS,
  type AiDiagramType,
  type AiExplainDepth,
  type AiMutationMode,
  type AiPlanStatus,
  type AiScope,
  type AiSummaryStyle,
  type AiTaskType,
  type AiWritingAction,
} from '../ai.constants';

export class AiContextSelectionDto {
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(AI_MAX_CONTEXT_ITEMS_PER_KIND)
  @IsMongoId({ each: true })
  topicIds?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(AI_MAX_CONTEXT_ITEMS_PER_KIND)
  @IsMongoId({ each: true })
  notebookIds?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(AI_MAX_CONTEXT_ITEMS_PER_KIND)
  @IsMongoId({ each: true })
  pageIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  activePageId?: string;

  @ApiPropertyOptional({ maxLength: AI_MAX_SELECTED_TEXT_LENGTH })
  @IsOptional()
  @IsString()
  @MaxLength(AI_MAX_SELECTED_TEXT_LENGTH)
  selectedText?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  includeImages?: boolean;
}

export class ListAiConversationsQueryDto {
  @ApiPropertyOptional({ enum: AI_SCOPES, default: 'global' })
  @IsOptional()
  @IsIn(AI_SCOPES)
  scope?: AiScope = 'global';

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  notebookId?: string;
}

export class CreateAiConversationDto {
  @ApiPropertyOptional({ enum: AI_SCOPES, default: 'global' })
  @IsOptional()
  @IsIn(AI_SCOPES)
  scope?: AiScope = 'global';

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  notebookId?: string;

  @ApiPropertyOptional({ maxLength: AI_MAX_CONVERSATION_TITLE_LENGTH })
  @IsOptional()
  @IsString()
  @MaxLength(AI_MAX_CONVERSATION_TITLE_LENGTH)
  title?: string;

  @ApiPropertyOptional({ type: AiContextSelectionDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => AiContextSelectionDto)
  context?: AiContextSelectionDto;
}

export class RenameAiConversationDto {
  @ApiProperty({ maxLength: AI_MAX_CONVERSATION_TITLE_LENGTH })
  @IsString()
  @IsNotEmpty()
  @MaxLength(AI_MAX_CONVERSATION_TITLE_LENGTH)
  title!: string;
}

export class SendAiMessageDto {
  @ApiProperty({ maxLength: AI_MAX_PROMPT_LENGTH })
  @IsString()
  @IsNotEmpty()
  @MaxLength(AI_MAX_PROMPT_LENGTH)
  prompt!: string;

  @ApiPropertyOptional({ enum: AI_TASK_TYPES, default: 'chat' })
  @IsOptional()
  @IsIn(AI_TASK_TYPES)
  taskType?: AiTaskType = 'chat';

  @ApiPropertyOptional({ enum: AI_MUTATION_MODES })
  @IsOptional()
  @IsIn(AI_MUTATION_MODES)
  mutationMode?: AiMutationMode;

  @ApiPropertyOptional({ enum: AI_WRITING_ACTIONS })
  @IsOptional()
  @IsIn(AI_WRITING_ACTIONS)
  writingAction?: AiWritingAction;

  @ApiPropertyOptional({ enum: AI_EXPLAIN_DEPTHS })
  @IsOptional()
  @IsIn(AI_EXPLAIN_DEPTHS)
  explainDepth?: AiExplainDepth;

  @ApiPropertyOptional({ enum: AI_SUMMARY_STYLES })
  @IsOptional()
  @IsIn(AI_SUMMARY_STYLES)
  summaryStyle?: AiSummaryStyle;

  @ApiPropertyOptional({ enum: AI_DIAGRAM_TYPES })
  @IsOptional()
  @IsIn(AI_DIAGRAM_TYPES)
  diagramType?: AiDiagramType;

  @ApiPropertyOptional({ maxLength: 60 })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  tone?: string;

  @ApiPropertyOptional({ type: AiContextSelectionDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => AiContextSelectionDto)
  context?: AiContextSelectionDto;
}

export class ApproveAiPlanDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(AI_MAX_PLAN_OPERATIONS)
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  selectedActionIds!: string[];
}

export class SynthesizeSpeechDto {
  @ApiProperty({ maxLength: MAX_TTS_INPUT_CHARS })
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_TTS_INPUT_CHARS)
  text!: string;

  @ApiPropertyOptional({ maxLength: 40 })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  voice?: string;
}

export interface AiContextDisclosureDto {
  topics: Array<{ id: string; title: string }>;
  notebooks: Array<{ id: string; title: string }>;
  pages: Array<{ id: string; notebookId: string; title: string; pageNumber: number }>;
  hasSelectedText: boolean;
  includeImages: boolean;
  charCount: number;
  truncated: boolean;
}

export interface AiConversationSummaryDto {
  id: string;
  scope: AiScope;
  notebookId: string | null;
  title: string;
  contextRefs: {
    topicIds: string[];
    notebookIds: string[];
    pageIds: string[];
  };
  messageCount: number;
  lastMessageAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface AiMessageDto {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant';
  taskType: AiTaskType;
  content: string;
  structuredData: Record<string, unknown> | null;
  contextDisclosure: AiContextDisclosureDto | null;
  model: string | null;
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  } | null;
  durationMs: number | null;
  createdAt: string;
}

export interface AiActionPlanDto {
  id: string;
  scope: AiScope;
  conversationId: string;
  messageId: string | null;
  status: AiPlanStatus;
  title: string;
  operations: Array<{
    actionId: string;
    type: string;
    target: string;
    summary: string;
    payload: Record<string, unknown>;
    status: 'pending' | 'completed' | 'failed' | 'skipped';
    resultId: string | null;
    error: string | null;
  }>;
  expiresAt: string;
  executedAt: string | null;
  createdAt: string;
}
