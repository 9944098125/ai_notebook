import {
  Body,
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';

import { ApiErrorCode, AppException } from '../../common/exceptions/error-codes';
import { MAX_STT_AUDIO_BYTES } from '../../integrations/openai/openai-audio.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthGuard } from '../auth/guards/auth.guard';
import { CsrfGuard } from '../auth/guards/csrf.guard';
import type { SafeUserDto } from '../users/dto/safe-user.dto';
import { AiPlansService } from './ai-plans.service';
import { AiService } from './ai.service';
import {
  ApproveAiPlanDto,
  CreateAiConversationDto,
  ListAiConversationsQueryDto,
  RenameAiConversationDto,
  SendAiMessageDto,
  SynthesizeSpeechDto,
} from './dto/ai.dto';

@ApiTags('AI Assistant')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('ai')
export class AiController {
  constructor(
    private readonly aiService: AiService,
    private readonly aiPlansService: AiPlansService,
  ) {}

  @Get('status')
  @ApiOperation({ summary: 'Check OpenRouter/OpenAI audio availability and privacy status' })
  getStatus(@CurrentUser() user: SafeUserDto) {
    return this.aiService.getStatus(user.id);
  }

  @Get('conversations')
  @ApiOperation({ summary: 'List scoped AI conversations for the authenticated user' })
  listConversations(@CurrentUser() user: SafeUserDto, @Query() query: ListAiConversationsQueryDto) {
    return this.aiService.listConversations(user.id, query.scope ?? 'global', query.notebookId);
  }

  @Post('conversations')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Create a scoped AI conversation' })
  createConversation(@CurrentUser() user: SafeUserDto, @Body() dto: CreateAiConversationDto) {
    return this.aiService.createConversation(user.id, dto);
  }

  @Get('conversations/:conversationId')
  @ApiOperation({ summary: 'Get an AI conversation, its messages, and pending plans' })
  getConversation(
    @CurrentUser() user: SafeUserDto,
    @Param('conversationId') conversationId: string,
  ) {
    return this.aiService.getConversation(user.id, conversationId);
  }

  @Patch('conversations/:conversationId')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Rename an AI conversation' })
  renameConversation(
    @CurrentUser() user: SafeUserDto,
    @Param('conversationId') conversationId: string,
    @Body() dto: RenameAiConversationDto,
  ) {
    return this.aiService.renameConversation(user.id, conversationId, dto.title);
  }

  @Delete('conversations/:conversationId')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Delete an AI conversation and its messages' })
  deleteConversation(
    @CurrentUser() user: SafeUserDto,
    @Param('conversationId') conversationId: string,
  ) {
    return this.aiService.deleteConversation(user.id, conversationId);
  }

  @Delete('conversations/:conversationId/messages')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Clear all messages in an AI conversation' })
  clearMessages(@CurrentUser() user: SafeUserDto, @Param('conversationId') conversationId: string) {
    return this.aiService.clearConversationMessages(user.id, conversationId);
  }

  @Post('conversations/:conversationId/messages')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Send a prompt to the scoped AI assistant (OpenRouter)' })
  sendMessage(
    @CurrentUser() user: SafeUserDto,
    @Param('conversationId') conversationId: string,
    @Body() dto: SendAiMessageDto,
  ) {
    return this.aiService.sendMessage(user.id, conversationId, dto);
  }

  @Post('conversations/:conversationId/messages/stream')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Stream an AI assistant response via Server-Sent Events (OpenRouter)' })
  async streamMessage(
    @CurrentUser() user: SafeUserDto,
    @Param('conversationId') conversationId: string,
    @Body() dto: SendAiMessageDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const abortController = new AbortController();
    req.on('close', () => abortController.abort());

    const writeEvent = (event: string, data: unknown) => {
      if (res.writableEnded) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      const result = await this.aiService.sendMessage(
        user.id,
        conversationId,
        dto,
        (delta) => writeEvent('delta', { text: delta }),
        abortController.signal,
      );
      writeEvent('done', result);
    } catch (error: unknown) {
      const code = error instanceof AppException ? error.code : undefined;
      const message = error instanceof Error ? error.message : 'AI request failed.';
      writeEvent('error', { ...(code ? { code } : {}), message });
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  }

  @Post('plans/:planId/approve')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Approve and execute selected Global Assistant CRUD operations' })
  approvePlan(
    @CurrentUser() user: SafeUserDto,
    @Param('planId') planId: string,
    @Body() dto: ApproveAiPlanDto,
  ) {
    return this.aiPlansService.approvePlan(user.id, planId, dto.selectedActionIds);
  }

  @Post('plans/:planId/cancel')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Cancel a pending Global Assistant action plan' })
  cancelPlan(@CurrentUser() user: SafeUserDto, @Param('planId') planId: string) {
    return this.aiPlansService.cancelPlan(user.id, planId);
  }

  @Post('audio/transcribe')
  @UseGuards(CsrfGuard)
  @UseInterceptors(
    FileInterceptor('audio', {
      limits: { fileSize: MAX_STT_AUDIO_BYTES },
    }),
  )
  @ApiOperation({ summary: 'Transcribe recorded audio using OpenAI STT' })
  transcribeAudio(
    @CurrentUser() user: SafeUserDto,
    @UploadedFile() file: { buffer?: Buffer; mimetype?: string } | undefined,
    @Body('language') language?: string,
  ) {
    if (!file || !file.buffer) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'An audio file field named "audio" is required.',
        HttpStatus.BAD_REQUEST,
      );
    }
    return this.aiService.transcribeAudio(
      user.id,
      file.buffer,
      file.mimetype ?? 'audio/webm',
      language,
    );
  }

  @Post('audio/speech')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Synthesize assistant text to MP3 audio using OpenAI TTS' })
  async synthesizeSpeech(
    @CurrentUser() user: SafeUserDto,
    @Body() dto: SynthesizeSpeechDto,
    @Res() res: Response,
  ) {
    const result = await this.aiService.synthesizeSpeech(user.id, dto.text, dto.voice);
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('Content-Length', String(result.audioBuffer.length));
    res.setHeader('Cache-Control', 'no-store');
    res.send(result.audioBuffer);
  }
}
