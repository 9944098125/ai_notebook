import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { ApiErrorResponseDto } from '../../common/types/api.types';
import { ACCESS_TOKEN_COOKIE } from '../auth/auth.constants';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthGuard } from '../auth/guards/auth.guard';
import { CsrfGuard } from '../auth/guards/csrf.guard';
import type { SafeUserDto } from '../users/dto/safe-user.dto';
import {
  CreateTopicDto,
  ListTopicsQueryDto,
  PaginatedTopicsDto,
  ReorderTopicsDto,
  TopicDto,
  TopicSummaryDto,
  UpdateTopicDto,
} from './dto/topics.dto';
import { TopicsService } from './topics.service';

@ApiTags('Topics')
@ApiCookieAuth(ACCESS_TOKEN_COOKIE)
@Controller('topics')
@UseGuards(AuthGuard)
export class TopicsController {
  constructor(private readonly topicsService: TopicsService) {}

  @Post()
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Create a new topic owned by the authenticated user' })
  @ApiCreatedResponse({ type: TopicDto })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  @ApiForbiddenResponse({ type: ApiErrorResponseDto })
  create(@CurrentUser() user: SafeUserDto, @Body() dto: CreateTopicDto): Promise<TopicDto> {
    return this.topicsService.create(user.id, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List topics with filtering, search, sorting, and pagination' })
  @ApiOkResponse({ type: PaginatedTopicsDto })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  list(
    @CurrentUser() user: SafeUserDto,
    @Query() query: ListTopicsQueryDto,
  ): Promise<PaginatedTopicsDto> {
    return this.topicsService.list(user.id, query);
  }

  // Declared before :topicId so static segments are never captured as IDs.
  @Get('summary')
  @ApiOperation({
    summary: 'Retrieve active topic counts and recently updated topics for the dashboard',
  })
  @ApiOkResponse({ type: TopicSummaryDto })
  getSummary(@CurrentUser() user: SafeUserDto): Promise<TopicSummaryDto> {
    return this.topicsService.getSummary(user.id);
  }

  @Patch('reorder')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Persist a custom sort order for topics owned by the user' })
  @ApiOkResponse({ description: 'Topics reordered successfully' })
  @ApiForbiddenResponse({ type: ApiErrorResponseDto })
  reorder(@CurrentUser() user: SafeUserDto, @Body() dto: ReorderTopicsDto) {
    return this.topicsService.reorder(user.id, dto);
  }

  @Get(':topicId')
  @ApiOperation({ summary: 'Retrieve a single topic owned by the authenticated user' })
  @ApiOkResponse({ type: TopicDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  findById(@CurrentUser() user: SafeUserDto, @Param('topicId') topicId: string): Promise<TopicDto> {
    return this.topicsService.findById(user.id, topicId);
  }

  @Patch(':topicId')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Update a topic owned by the authenticated user' })
  @ApiOkResponse({ type: TopicDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  @ApiForbiddenResponse({ type: ApiErrorResponseDto })
  update(
    @CurrentUser() user: SafeUserDto,
    @Param('topicId') topicId: string,
    @Body() dto: UpdateTopicDto,
  ): Promise<TopicDto> {
    return this.topicsService.update(user.id, topicId, dto);
  }

  @Patch(':topicId/archive')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Archive a topic without deleting its content' })
  @ApiOkResponse({ type: TopicDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  @ApiForbiddenResponse({ type: ApiErrorResponseDto })
  archive(@CurrentUser() user: SafeUserDto, @Param('topicId') topicId: string): Promise<TopicDto> {
    return this.topicsService.archive(user.id, topicId);
  }

  @Patch(':topicId/restore')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Restore an archived topic back to active status' })
  @ApiOkResponse({ type: TopicDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  @ApiForbiddenResponse({ type: ApiErrorResponseDto })
  restore(@CurrentUser() user: SafeUserDto, @Param('topicId') topicId: string): Promise<TopicDto> {
    return this.topicsService.restore(user.id, topicId);
  }

  @Delete(':topicId')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Permanently delete a topic owned by the authenticated user' })
  @ApiOkResponse({ description: 'Topic permanently deleted' })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  @ApiForbiddenResponse({ type: ApiErrorResponseDto })
  remove(@CurrentUser() user: SafeUserDto, @Param('topicId') topicId: string) {
    return this.topicsService.remove(user.id, topicId);
  }
}
