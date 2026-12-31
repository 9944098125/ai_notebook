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
  CreateReusableBlockDto,
  ListReusableBlocksQueryDto,
  PaginatedReusableBlocksDto,
  ReusableBlockDto,
  UpdateReusableBlockDto,
} from './dto/reusable-blocks.dto';
import { ReusableBlocksService } from './reusable-blocks.service';

@ApiTags('Reusable Blocks')
@ApiCookieAuth(ACCESS_TOKEN_COOKIE)
@Controller('reusable-blocks')
@UseGuards(AuthGuard)
export class ReusableBlocksController {
  constructor(private readonly reusableBlocksService: ReusableBlocksService) {}

  @Post()
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Save selected editor nodes as a reusable block' })
  @ApiCreatedResponse({ type: ReusableBlockDto })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  create(
    @CurrentUser() user: SafeUserDto,
    @Body() dto: CreateReusableBlockDto,
  ): Promise<ReusableBlockDto> {
    return this.reusableBlocksService.create(user.id, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List paginated reusable blocks owned by the authenticated user' })
  @ApiOkResponse({ type: PaginatedReusableBlocksDto })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  list(
    @CurrentUser() user: SafeUserDto,
    @Query() query: ListReusableBlocksQueryDto,
  ): Promise<PaginatedReusableBlocksDto> {
    return this.reusableBlocksService.list(user.id, query);
  }

  @Get(':blockId')
  @ApiOperation({ summary: 'Retrieve a single reusable block owned by the user' })
  @ApiOkResponse({ type: ReusableBlockDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  getById(
    @CurrentUser() user: SafeUserDto,
    @Param('blockId') blockId: string,
  ): Promise<ReusableBlockDto> {
    return this.reusableBlocksService.getById(user.id, blockId);
  }

  @Patch(':blockId')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Rename or update a reusable block' })
  @ApiOkResponse({ type: ReusableBlockDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  update(
    @CurrentUser() user: SafeUserDto,
    @Param('blockId') blockId: string,
    @Body() dto: UpdateReusableBlockDto,
  ): Promise<ReusableBlockDto> {
    return this.reusableBlocksService.update(user.id, blockId, dto);
  }

  @Delete(':blockId')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Delete a reusable block permanently' })
  @ApiOkResponse()
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  remove(
    @CurrentUser() user: SafeUserDto,
    @Param('blockId') blockId: string,
  ): Promise<{ message: string; deletedId: string }> {
    return this.reusableBlocksService.remove(user.id, blockId);
  }
}
