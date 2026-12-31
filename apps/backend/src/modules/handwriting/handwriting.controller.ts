import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { ApiErrorResponseDto } from '../../common/types/api.types';
import { ACCESS_TOKEN_COOKIE } from '../auth/auth.constants';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthGuard } from '../auth/guards/auth.guard';
import { CsrfGuard } from '../auth/guards/csrf.guard';
import type { SafeUserDto } from '../users/dto/safe-user.dto';
import { HandwritingRecognitionResponseDto, RecognizeHandwritingDto } from './handwriting.dto';
import { HandwritingService } from './handwriting.service';

@ApiTags('Handwriting Recognition')
@ApiCookieAuth(ACCESS_TOKEN_COOKIE)
@Controller('notebooks/:notebookId/pages/:pageId/handwriting')
@UseGuards(AuthGuard)
export class HandwritingController {
  constructor(private readonly handwritingService: HandwritingService) {}

  @Post('recognize')
  @UseGuards(CsrfGuard)
  @ApiOperation({
    summary: 'Recognize selected handwritten strokes on a notebook page into editable plain text',
  })
  @ApiOkResponse({ type: HandwritingRecognitionResponseDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  @ApiTooManyRequestsResponse({ type: ApiErrorResponseDto })
  @ApiServiceUnavailableResponse({ type: ApiErrorResponseDto })
  recognize(
    @CurrentUser() user: SafeUserDto,
    @Param('notebookId') notebookId: string,
    @Param('pageId') pageId: string,
    @Body() dto: RecognizeHandwritingDto,
  ): Promise<HandwritingRecognitionResponseDto> {
    return this.handwritingService.recognizeSelectedStrokes(user.id, notebookId, pageId, dto);
  }
}
