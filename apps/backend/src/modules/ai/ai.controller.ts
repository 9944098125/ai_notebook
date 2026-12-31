import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';

import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthGuard } from '../auth/guards/auth.guard';
import { CsrfGuard } from '../auth/guards/csrf.guard';
import type { SafeUserDto } from '../users/dto/safe-user.dto';
import { AiPlansService } from './ai-plans.service';
import { AiService } from './ai.service';
import {
  ApproveAiPlanDto,
  CreateAiConversationDto,
  RenameAiConversationDto,
  SendAiMessageDto,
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
  @ApiOperation({ summary: 'Check AI provider availability and user privacy opt-in status' })
  getStatus(@CurrentUser() user: SafeUserDto) {
    return this.aiService.getStatus(user.id);
  }

  @Get('conversations')
  @ApiOperation({ summary: 'List AI conversations for the authenticated user' })
  listConversations(@CurrentUser() user: SafeUserDto) {
    return this.aiService.listConversations(user.id);
  }

  @Post('conversations')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Create a new AI conversation' })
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
  @ApiOperation({ summary: 'Send a prompt to the AI assistant' })
  sendMessage(
    @CurrentUser() user: SafeUserDto,
    @Param('conversationId') conversationId: string,
    @Body() dto: SendAiMessageDto,
  ) {
    return this.aiService.sendMessage(user.id, conversationId, dto);
  }

  @Post('conversations/:conversationId/messages/stream')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Stream an AI assistant response via Server-Sent Events' })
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
      const message = error instanceof Error ? error.message : 'AI request failed.';
      writeEvent('error', { message });
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  }

  @Post('plans/:planId/approve')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Approve and execute selected steps of an AI action plan' })
  approvePlan(
    @CurrentUser() user: SafeUserDto,
    @Param('planId') planId: string,
    @Body() dto: ApproveAiPlanDto,
  ) {
    return this.aiPlansService.approvePlan(user.id, planId, dto.selectedActionIds);
  }

  @Post('plans/:planId/cancel')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Cancel a pending AI action plan' })
  cancelPlan(@CurrentUser() user: SafeUserDto, @Param('planId') planId: string) {
    return this.aiPlansService.cancelPlan(user.id, planId);
  }
}
