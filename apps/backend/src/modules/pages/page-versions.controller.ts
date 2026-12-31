import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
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
  CreatePageCheckpointDto,
  ListPageVersionsQueryDto,
  PageVersionDto,
  PageVersionListResponseDto,
  PageVersionSummaryDto,
  RestorePageVersionDto,
  RestorePageVersionResponseDto,
} from './dto/page-versions.dto';
import { PageVersionsService } from './page-versions.service';

@ApiTags('Page Versions')
@ApiCookieAuth(ACCESS_TOKEN_COOKIE)
@Controller('notebooks/:notebookId/pages/:pageId/versions')
@UseGuards(AuthGuard)
export class PageVersionsController {
  constructor(private readonly pageVersionsService: PageVersionsService) {}

  @Get()
  @ApiOperation({
    summary: 'List paginated version history metadata for a page (excludes full document payloads)',
  })
  @ApiOkResponse({ type: PageVersionListResponseDto })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  listVersions(
    @CurrentUser() user: SafeUserDto,
    @Param('notebookId') notebookId: string,
    @Param('pageId') pageId: string,
    @Query() query: ListPageVersionsQueryDto,
  ): Promise<PageVersionListResponseDto> {
    return this.pageVersionsService.listVersions(user.id, notebookId, pageId, query);
  }

  @Get(':versionId')
  @ApiOperation({
    summary: 'Retrieve a specific historical version snapshot for read-only preview',
  })
  @ApiOkResponse({ type: PageVersionDto })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  getVersion(
    @CurrentUser() user: SafeUserDto,
    @Param('notebookId') notebookId: string,
    @Param('pageId') pageId: string,
    @Param('versionId') versionId: string,
  ): Promise<PageVersionDto> {
    return this.pageVersionsService.getVersion(user.id, notebookId, pageId, versionId);
  }

  @Post()
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Create a named checkpoint from the current persisted page state' })
  @ApiCreatedResponse({ type: PageVersionSummaryDto })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  createCheckpoint(
    @CurrentUser() user: SafeUserDto,
    @Param('notebookId') notebookId: string,
    @Param('pageId') pageId: string,
    @Body() dto: CreatePageCheckpointDto,
  ): Promise<PageVersionSummaryDto> {
    return this.pageVersionsService.createCheckpoint(user.id, notebookId, pageId, dto);
  }

  @Post(':versionId/restore')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CsrfGuard)
  @ApiOperation({
    summary:
      'Restore a historical version as a new page revision using optimistic-concurrency protection',
  })
  @ApiOkResponse({ type: RestorePageVersionResponseDto })
  @ApiConflictResponse({
    description: 'Stale expectedRevision — returns safe conflict metadata',
    type: ApiErrorResponseDto,
  })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  restoreVersion(
    @CurrentUser() user: SafeUserDto,
    @Param('notebookId') notebookId: string,
    @Param('pageId') pageId: string,
    @Param('versionId') versionId: string,
    @Body() dto: RestorePageVersionDto,
  ): Promise<RestorePageVersionResponseDto> {
    return this.pageVersionsService.restoreVersion(user.id, notebookId, pageId, versionId, dto);
  }
}
