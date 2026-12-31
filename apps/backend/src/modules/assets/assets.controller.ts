import {
  Controller,
  Delete,
  Get,
  Param,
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
import { ASSET_MAX_BYTES } from './assets.constants';
import { AssetsService } from './assets.service';
import {
  AssetDto,
  ListAssetsQueryDto,
  PaginatedAssetsDto,
  UploadAssetQueryDto,
} from './dto/assets.dto';

@ApiTags('Assets')
@ApiCookieAuth(ACCESS_TOKEN_COOKIE)
@Controller('assets')
@UseGuards(AuthGuard)
export class AssetsController {
  constructor(private readonly assetsService: AssetsService) {}

  @Post('upload')
  @UseGuards(CsrfGuard)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: ASSET_MAX_BYTES } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
      },
      required: ['file'],
    },
  })
  @ApiOperation({
    summary:
      'Upload an image through the centralized validated, SHA-256 deduplicated asset pipeline',
  })
  @ApiCreatedResponse({ type: AssetDto })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  async uploadAsset(
    @CurrentUser() user: SafeUserDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Query() query: UploadAssetQueryDto,
  ): Promise<AssetDto> {
    const result = await this.assetsService.uploadForOwner(user.id, file, {
      context: query.context ?? 'general',
      initialRefCount: 0,
    });
    return result.dto;
  }

  @Get()
  @ApiOperation({ summary: 'List paginated assets belonging to the authenticated user' })
  @ApiOkResponse({ type: PaginatedAssetsDto })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  listAssets(
    @CurrentUser() user: SafeUserDto,
    @Query() query: ListAssetsQueryDto,
  ): Promise<PaginatedAssetsDto> {
    return this.assetsService.listAssets(user.id, query);
  }

  @Get(':assetId')
  @ApiOperation({ summary: 'Retrieve metadata and safe delivery URLs for a single owned asset' })
  @ApiOkResponse({ type: AssetDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  getAsset(@CurrentUser() user: SafeUserDto, @Param('assetId') assetId: string): Promise<AssetDto> {
    return this.assetsService.getAsset(user.id, assetId);
  }

  @Delete(':assetId')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Delete an unused asset owned by the authenticated user' })
  @ApiOkResponse({
    schema: {
      type: 'object',
      properties: { message: { type: 'string' }, deletedId: { type: 'string' } },
    },
  })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  deleteUnusedAsset(
    @CurrentUser() user: SafeUserDto,
    @Param('assetId') assetId: string,
  ): Promise<{ message: string; deletedId: string }> {
    return this.assetsService.deleteUnusedAsset(user.id, assetId);
  }
}
