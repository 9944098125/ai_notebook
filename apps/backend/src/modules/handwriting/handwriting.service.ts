import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { type Model, Types } from 'mongoose';

import { ApiErrorCode, AppException } from '../../common/exceptions/error-codes';
import { InMemoryRateLimiter } from '../../common/rate-limit/rate-limit.service';
import { PageObject } from '../page-objects/schemas/page-object.schema';
import { NotebookPage } from '../pages/schemas/notebook-page.schema';
import {
  HANDWRITING_RECOGNITION_ADAPTER,
  type HandwritingRecognitionAdapter,
  type HandwritingRecognitionResult,
} from './adapters/handwriting-recognition.adapter';
import type { RecognizeHandwritingDto } from './handwriting.dto';

function toObjectId(id: string, fieldName: string): Types.ObjectId {
  if (!Types.ObjectId.isValid(id)) {
    throw new AppException(
      ApiErrorCode.VALIDATION_ERROR,
      `Invalid ${fieldName} format.`,
      HttpStatus.BAD_REQUEST,
    );
  }
  return new Types.ObjectId(id);
}

@Injectable()
export class HandwritingService {
  private readonly logger = new Logger(HandwritingService.name);
  private readonly rateLimiter = new InMemoryRateLimiter({
    ttlMs: 60_000,
    maxRequests: 20,
  });

  constructor(
    @InjectModel(NotebookPage.name) private readonly pageModel: Model<NotebookPage>,
    @InjectModel(PageObject.name) private readonly objectModel: Model<PageObject>,
    @Inject(HANDWRITING_RECOGNITION_ADAPTER)
    private readonly adapter: HandwritingRecognitionAdapter,
  ) {}

  async recognizeSelectedStrokes(
    ownerId: string,
    notebookId: string,
    pageId: string,
    dto: RecognizeHandwritingDto,
  ): Promise<HandwritingRecognitionResult> {
    const rateDecision = this.rateLimiter.consume(ownerId);
    if (!rateDecision.allowed) {
      throw new AppException(
        ApiErrorCode.RATE_LIMIT_EXCEEDED,
        `Handwriting recognition rate limit exceeded. Try again in ${rateDecision.retryAfterSeconds}s.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const ownerOid = toObjectId(ownerId, 'ownerId');
    const notebookOid = toObjectId(notebookId, 'notebookId');
    const pageOid = toObjectId(pageId, 'pageId');

    const pageExists = await this.pageModel
      .exists({ _id: pageOid, ownerId: ownerOid, notebookId: notebookOid })
      .exec();
    if (!pageExists) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Page not found.', HttpStatus.NOT_FOUND);
    }

    const uniqueStrokeIds = Array.from(new Set(dto.strokeIds));
    const strokeOids = uniqueStrokeIds.map((id) => toObjectId(id, 'strokeId'));

    const matchedStrokes = await this.objectModel
      .find({
        _id: { $in: strokeOids },
        ownerId: ownerOid,
        notebookId: notebookOid,
        pageId: pageOid,
        type: 'ink',
      })
      .select('_id')
      .lean()
      .exec();

    if (matchedStrokes.length !== uniqueStrokeIds.length) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'One or more selected strokes were not found on this page or are not ink strokes.',
        HttpStatus.BAD_REQUEST,
      );
    }

    if (!this.adapter.isAvailable()) {
      throw new AppException(
        ApiErrorCode.INTERNAL_ERROR,
        'Handwriting recognition is currently unavailable because no recognition provider API key is configured.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    const startedAt = Date.now();
    const result = await this.adapter.recognize({
      imageDataUrl: dto.imageDataUrl,
      strokeCount: uniqueStrokeIds.length,
      languageHint: dto.languageHint,
    });

    // Log operational metrics only — never log raw handwriting content or images.
    this.logger.log(
      `Handwriting recognized (provider=${this.adapter.providerName}, strokes=${uniqueStrokeIds.length}, durationMs=${Date.now() - startedAt})`,
    );

    return {
      text: result.text.replace(/\0/g, '').trim(),
      ...(result.confidence !== undefined ? { confidence: result.confidence } : {}),
      ...(result.language !== undefined ? { language: result.language } : {}),
      ...(result.alternatives !== undefined ? { alternatives: result.alternatives } : {}),
    };
  }
}
