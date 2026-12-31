import { Body, Controller, Delete, Get, Param, Patch, Post, Put, UseGuards } from '@nestjs/common';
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
  CreatePageObjectDto,
  PageObjectDto,
  SyncPageObjectsDto,
  SyncPageObjectsResponseDto,
  UpdatePageObjectDto,
  ZOrderPageObjectDto,
} from './dto/page-objects.dto';
import { PageObjectsService } from './page-objects.service';

@ApiTags('Page Objects')
@ApiCookieAuth(ACCESS_TOKEN_COOKIE)
@Controller('notebooks/:notebookId/pages/:pageId/objects')
@UseGuards(AuthGuard)
export class PageObjectsController {
  constructor(private readonly pageObjectsService: PageObjectsService) {}

  @Get()
  @ApiOperation({ summary: 'List positioned objects on a notebook page ordered by zIndex' })
  @ApiOkResponse({ type: [PageObjectDto] })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  listObjects(
    @CurrentUser() user: SafeUserDto,
    @Param('notebookId') notebookId: string,
    @Param('pageId') pageId: string,
  ): Promise<PageObjectDto[]> {
    return this.pageObjectsService.listForPage(user.id, notebookId, pageId);
  }

  @Post()
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Create a positioned image object on a notebook page' })
  @ApiCreatedResponse({ type: PageObjectDto })
  createObject(
    @CurrentUser() user: SafeUserDto,
    @Param('notebookId') notebookId: string,
    @Param('pageId') pageId: string,
    @Body() dto: CreatePageObjectDto,
  ): Promise<PageObjectDto> {
    return this.pageObjectsService.create(user.id, notebookId, pageId, dto);
  }

  @Put('sync')
  @UseGuards(CsrfGuard)
  @ApiOperation({
    summary: 'Atomically sync all positioned canvas objects on a page with optimistic concurrency',
  })
  @ApiOkResponse({ type: SyncPageObjectsResponseDto })
  @ApiConflictResponse({ type: ApiErrorResponseDto })
  syncObjects(
    @CurrentUser() user: SafeUserDto,
    @Param('notebookId') notebookId: string,
    @Param('pageId') pageId: string,
    @Body() dto: SyncPageObjectsDto,
  ): Promise<SyncPageObjectsResponseDto> {
    return this.pageObjectsService.syncPageObjects(user.id, notebookId, pageId, dto);
  }

  @Patch('z-order')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Reorder z-index of a positioned page object' })
  @ApiOkResponse({ type: [PageObjectDto] })
  updateZOrder(
    @CurrentUser() user: SafeUserDto,
    @Param('notebookId') notebookId: string,
    @Param('pageId') pageId: string,
    @Body() dto: ZOrderPageObjectDto,
  ): Promise<PageObjectDto[]> {
    return this.pageObjectsService.updateZOrder(user.id, notebookId, pageId, dto);
  }

  @Patch(':objectId')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Update position, size, crop, rotation, or style of a page object' })
  @ApiOkResponse({ type: PageObjectDto })
  @ApiConflictResponse({ type: ApiErrorResponseDto })
  updateObject(
    @CurrentUser() user: SafeUserDto,
    @Param('notebookId') notebookId: string,
    @Param('pageId') pageId: string,
    @Param('objectId') objectId: string,
    @Body() dto: UpdatePageObjectDto,
  ): Promise<PageObjectDto> {
    return this.pageObjectsService.update(user.id, notebookId, pageId, objectId, dto);
  }

  @Post(':objectId/duplicate')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Duplicate a positioned object on the same page' })
  @ApiCreatedResponse({ type: PageObjectDto })
  duplicateObject(
    @CurrentUser() user: SafeUserDto,
    @Param('notebookId') notebookId: string,
    @Param('pageId') pageId: string,
    @Param('objectId') objectId: string,
  ): Promise<PageObjectDto> {
    return this.pageObjectsService.duplicate(user.id, notebookId, pageId, objectId);
  }

  @Delete(':objectId')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Delete a positioned object from a page' })
  @ApiOkResponse({
    schema: {
      type: 'object',
      properties: { message: { type: 'string' }, deletedId: { type: 'string' } },
    },
  })
  removeObject(
    @CurrentUser() user: SafeUserDto,
    @Param('notebookId') notebookId: string,
    @Param('pageId') pageId: string,
    @Param('objectId') objectId: string,
  ): Promise<{ message: string; deletedId: string }> {
    return this.pageObjectsService.remove(user.id, notebookId, pageId, objectId);
  }
}
