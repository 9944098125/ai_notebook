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
  ApiConflictResponse,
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
  CreatePageDto,
  DeletePageResponseDto,
  NotebookPageDto,
  NotebookPageSearchResponseDto,
  NotebookPageSummaryDto,
  PageTemplateDto,
  ReorderPagesDto,
  SearchNotebookPagesQueryDto,
  UpdatePageDocumentDto,
  UpdatePageSettingsDto,
} from './dto/pages.dto';
import { PagesService } from './pages.service';

@ApiTags('Pages')
@ApiCookieAuth(ACCESS_TOKEN_COOKIE)
@Controller('page-templates')
@UseGuards(AuthGuard)
export class PageTemplatesController {
  constructor(private readonly pagesService: PagesService) {}

  @Get()
  @ApiOperation({ summary: 'Retrieve the central catalogue of notebook page templates' })
  @ApiOkResponse({ type: [PageTemplateDto] })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  listTemplates(): PageTemplateDto[] {
    return this.pagesService.listTemplates();
  }
}

@ApiTags('Pages')
@ApiCookieAuth(ACCESS_TOKEN_COOKIE)
@Controller('notebooks/:notebookId/pages')
@UseGuards(AuthGuard)
export class PagesController {
  constructor(private readonly pagesService: PagesService) {}

  @Post()
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Create a new page appended to the end of a notebook' })
  @ApiCreatedResponse({ type: NotebookPageDto })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  @ApiForbiddenResponse({ type: ApiErrorResponseDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  createPage(
    @CurrentUser() user: SafeUserDto,
    @Param('notebookId') notebookId: string,
    @Body() dto: CreatePageDto,
  ): Promise<NotebookPageDto> {
    return this.pagesService.createPage(user.id, notebookId, dto);
  }

  @Get()
  @ApiOperation({
    summary: 'List ordered notebook page summaries (excludes full document payloads)',
  })
  @ApiOkResponse({ type: [NotebookPageSummaryDto] })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  listPages(
    @CurrentUser() user: SafeUserDto,
    @Param('notebookId') notebookId: string,
  ): Promise<NotebookPageSummaryDto[]> {
    return this.pagesService.listPages(user.id, notebookId);
  }

  // Static routes declared before :pageId.
  @Get('search')
  @ApiOperation({ summary: 'Search across all pages inside a notebook and return snippets' })
  @ApiOkResponse({ type: NotebookPageSearchResponseDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  searchPages(
    @CurrentUser() user: SafeUserDto,
    @Param('notebookId') notebookId: string,
    @Query() query: SearchNotebookPagesQueryDto,
  ): Promise<NotebookPageSearchResponseDto> {
    return this.pagesService.searchPages(user.id, notebookId, query);
  }

  @Patch('reorder')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Persist a sequential custom page order inside a notebook' })
  @ApiOkResponse({ type: [NotebookPageSummaryDto] })
  reorderPages(
    @CurrentUser() user: SafeUserDto,
    @Param('notebookId') notebookId: string,
    @Body() dto: ReorderPagesDto,
  ): Promise<NotebookPageSummaryDto[]> {
    return this.pagesService.reorderPages(user.id, notebookId, dto);
  }

  @Get(':pageId')
  @ApiOperation({ summary: 'Retrieve a single page including its complete structured document' })
  @ApiOkResponse({ type: NotebookPageDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  getPage(
    @CurrentUser() user: SafeUserDto,
    @Param('notebookId') notebookId: string,
    @Param('pageId') pageId: string,
  ): Promise<NotebookPageDto> {
    return this.pagesService.getPage(user.id, notebookId, pageId);
  }

  @Patch(':pageId')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Update page title, dimensions, background, or visibility settings' })
  @ApiOkResponse({ type: NotebookPageDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  updatePageSettings(
    @CurrentUser() user: SafeUserDto,
    @Param('notebookId') notebookId: string,
    @Param('pageId') pageId: string,
    @Body() dto: UpdatePageSettingsDto,
  ): Promise<NotebookPageDto> {
    return this.pagesService.updatePageSettings(user.id, notebookId, pageId, dto);
  }

  @Patch(':pageId/document')
  @UseGuards(CsrfGuard)
  @ApiOperation({
    summary:
      'Atomically update the structured Tiptap JSON document using revision-based optimistic concurrency',
  })
  @ApiOkResponse({ type: NotebookPageDto })
  @ApiConflictResponse({
    description: 'Stale expectedRevision — returns safe conflict metadata',
    type: ApiErrorResponseDto,
  })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  updatePageDocument(
    @CurrentUser() user: SafeUserDto,
    @Param('notebookId') notebookId: string,
    @Param('pageId') pageId: string,
    @Body() dto: UpdatePageDocumentDto,
  ): Promise<NotebookPageDto> {
    return this.pagesService.updatePageDocument(user.id, notebookId, pageId, dto);
  }

  @Post(':pageId/duplicate')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Duplicate a page and append the copy to the end of the notebook' })
  @ApiCreatedResponse({ type: NotebookPageDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  duplicatePage(
    @CurrentUser() user: SafeUserDto,
    @Param('notebookId') notebookId: string,
    @Param('pageId') pageId: string,
  ): Promise<NotebookPageDto> {
    return this.pagesService.duplicatePage(user.id, notebookId, pageId);
  }

  @Delete(':pageId')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Delete a page and renumber remaining pages (cannot delete last page)' })
  @ApiOkResponse({ type: DeletePageResponseDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  deletePage(
    @CurrentUser() user: SafeUserDto,
    @Param('notebookId') notebookId: string,
    @Param('pageId') pageId: string,
  ): Promise<DeletePageResponseDto> {
    return this.pagesService.deletePage(user.id, notebookId, pageId);
  }
}
