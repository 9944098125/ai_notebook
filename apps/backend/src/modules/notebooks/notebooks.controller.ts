import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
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
  CreateNotebookDto,
  ListNotebooksQueryDto,
  NotebookDto,
  NotebookSummaryDto,
  PaginatedNotebooksDto,
  ReorderNotebooksDto,
  UpdateNotebookDto,
} from './dto/notebooks.dto';
import { COVER_MAX_BYTES } from './notebooks.constants';
import { NotebooksService } from './notebooks.service';

@ApiTags('Notebooks')
@ApiCookieAuth(ACCESS_TOKEN_COOKIE)
@Controller('notebooks')
@UseGuards(AuthGuard)
export class NotebooksController {
  constructor(private readonly notebooksService: NotebooksService) {}

  @Post()
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Create a notebook (optionally linked to an active owned topic)' })
  @ApiCreatedResponse({ type: NotebookDto })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  @ApiForbiddenResponse({ type: ApiErrorResponseDto })
  create(@CurrentUser() user: SafeUserDto, @Body() dto: CreateNotebookDto): Promise<NotebookDto> {
    return this.notebooksService.create(user.id, dto);
  }

  // Static route declared before :notebookId.
  @Post('with-cover')
  @UseGuards(CsrfGuard)
  @UseInterceptors(FileInterceptor('cover', { limits: { fileSize: COVER_MAX_BYTES } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        subtitle: { type: 'string' },
        description: { type: 'string' },
        topicId: { type: 'string' },
        coverType: { type: 'string' },
        coverColor: { type: 'string' },
        coverGradient: { type: 'string' },
        coverPattern: { type: 'string' },
        coverIcon: { type: 'string' },
        cover: { type: 'string', format: 'binary' },
      },
      required: ['title', 'cover'],
    },
  })
  @ApiOperation({
    summary:
      'Create a notebook with a custom cover image in a single request (JPEG, PNG, WebP, max 5 MB)',
  })
  @ApiCreatedResponse({ type: NotebookDto })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  @ApiForbiddenResponse({ type: ApiErrorResponseDto })
  createWithCover(
    @CurrentUser() user: SafeUserDto,
    @Body() dto: CreateNotebookDto,
    @UploadedFile() file: Express.Multer.File | undefined,
  ): Promise<NotebookDto> {
    return this.notebooksService.createWithCover(user.id, dto, file);
  }

  @Get()
  @ApiOperation({ summary: 'List notebooks with filtering, search, sorting, and pagination' })
  @ApiOkResponse({ type: PaginatedNotebooksDto })
  list(
    @CurrentUser() user: SafeUserDto,
    @Query() query: ListNotebooksQueryDto,
  ): Promise<PaginatedNotebooksDto> {
    return this.notebooksService.list(user.id, query);
  }

  // Static routes declared before :notebookId.
  @Get('summary')
  @ApiOperation({ summary: 'Retrieve notebook counts and recently opened notebooks for dashboard' })
  @ApiOkResponse({ type: NotebookSummaryDto })
  getSummary(@CurrentUser() user: SafeUserDto): Promise<NotebookSummaryDto> {
    return this.notebooksService.getSummary(user.id);
  }

  @Patch('reorder')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Persist a custom sort order for notebooks owned by the user' })
  @ApiOkResponse({ description: 'Notebooks reordered successfully' })
  reorder(@CurrentUser() user: SafeUserDto, @Body() dto: ReorderNotebooksDto) {
    return this.notebooksService.reorder(user.id, dto);
  }

  @Get(':notebookId')
  @ApiOperation({ summary: 'Retrieve a notebook owned by the user and update lastOpenedAt' })
  @ApiOkResponse({ type: NotebookDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  findById(
    @CurrentUser() user: SafeUserDto,
    @Param('notebookId') notebookId: string,
  ): Promise<NotebookDto> {
    return this.notebooksService.findById(user.id, notebookId, true);
  }

  @Patch(':notebookId')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Update notebook metadata or topic association' })
  @ApiOkResponse({ type: NotebookDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  @ApiForbiddenResponse({ type: ApiErrorResponseDto })
  update(
    @CurrentUser() user: SafeUserDto,
    @Param('notebookId') notebookId: string,
    @Body() dto: UpdateNotebookDto,
  ): Promise<NotebookDto> {
    return this.notebooksService.update(user.id, notebookId, dto);
  }

  @Patch(':notebookId/favorite')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Mark a notebook as favorite' })
  @ApiOkResponse({ type: NotebookDto })
  favorite(
    @CurrentUser() user: SafeUserDto,
    @Param('notebookId') notebookId: string,
  ): Promise<NotebookDto> {
    return this.notebooksService.setFavorite(user.id, notebookId, true);
  }

  @Patch(':notebookId/unfavorite')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Remove favorite flag from a notebook' })
  @ApiOkResponse({ type: NotebookDto })
  unfavorite(
    @CurrentUser() user: SafeUserDto,
    @Param('notebookId') notebookId: string,
  ): Promise<NotebookDto> {
    return this.notebooksService.setFavorite(user.id, notebookId, false);
  }

  @Post(':notebookId/cover')
  @UseGuards(CsrfGuard)
  @UseInterceptors(FileInterceptor('cover', { limits: { fileSize: COVER_MAX_BYTES } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        cover: { type: 'string', format: 'binary' },
      },
      required: ['cover'],
    },
  })
  @ApiOperation({ summary: 'Upload or replace notebook cover image (JPEG, PNG, WebP, max 5 MB)' })
  @ApiOkResponse({ type: NotebookDto })
  uploadCover(
    @CurrentUser() user: SafeUserDto,
    @Param('notebookId') notebookId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
  ): Promise<NotebookDto> {
    return this.notebooksService.uploadCover(user.id, notebookId, file);
  }

  @Delete(':notebookId/cover')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Remove uploaded cover image and revert to preset cover' })
  @ApiOkResponse({ type: NotebookDto })
  deleteCover(
    @CurrentUser() user: SafeUserDto,
    @Param('notebookId') notebookId: string,
  ): Promise<NotebookDto> {
    return this.notebooksService.deleteCover(user.id, notebookId);
  }

  @Delete(':notebookId')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Permanently delete a notebook and its cover image' })
  @ApiOkResponse({ description: 'Notebook permanently deleted' })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  remove(@CurrentUser() user: SafeUserDto, @Param('notebookId') notebookId: string) {
    return this.notebooksService.remove(user.id, notebookId);
  }
}
