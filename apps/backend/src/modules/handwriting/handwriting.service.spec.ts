import { HttpStatus } from '@nestjs/common';
import { Types } from 'mongoose';

import { AppException } from '../../common/exceptions/error-codes';
import type { HandwritingRecognitionAdapter } from './adapters/handwriting-recognition.adapter';
import { HandwritingService } from './handwriting.service';

describe('HandwritingService', () => {
  const ownerId = new Types.ObjectId().toString();
  const otherOwnerId = new Types.ObjectId().toString();
  const notebookId = new Types.ObjectId().toString();
  const pageId = new Types.ObjectId().toString();
  const strokeId1 = new Types.ObjectId().toString();
  const strokeId2 = new Types.ObjectId().toString();
  const sampleDataUrl =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

  function createService(adapterOverrides?: Partial<HandwritingRecognitionAdapter>) {
    const pageModel = {
      exists: jest.fn().mockImplementation((filter: Record<string, unknown>) => ({
        exec: jest
          .fn()
          .mockResolvedValue(
            String(filter.ownerId) === ownerId ? { _id: new Types.ObjectId(pageId) } : null,
          ),
      })),
    };

    const objectModel = {
      find: jest.fn().mockImplementation((filter: Record<string, unknown>) => ({
        select: jest.fn().mockReturnValue({
          lean: jest.fn().mockReturnValue({
            exec: jest
              .fn()
              .mockResolvedValue(
                String(filter.ownerId) === ownerId
                  ? [{ _id: new Types.ObjectId(strokeId1) }, { _id: new Types.ObjectId(strokeId2) }]
                  : [],
              ),
          }),
        }),
      })),
    };

    const adapter: HandwritingRecognitionAdapter = {
      providerName: 'mock-vision',
      isAvailable: jest.fn().mockReturnValue(true),
      recognize: jest.fn().mockResolvedValue({
        text: 'Hello World\nLine 2',
      }),
      ...adapterOverrides,
    };

    const service = new HandwritingService(pageModel as never, objectModel as never, adapter);
    return { service, pageModel, objectModel, adapter };
  }

  it('recognizes selected ink strokes for the authenticated page owner', async () => {
    const { service, adapter } = createService();
    const res = await service.recognizeSelectedStrokes(ownerId, notebookId, pageId, {
      strokeIds: [strokeId1, strokeId2],
      imageDataUrl: sampleDataUrl,
    });

    expect(adapter.recognize).toHaveBeenCalledTimes(1);
    expect(res.text).toBe('Hello World\nLine 2');
    expect(res.confidence).toBeUndefined();
  });

  it('rejects cross-user page access and invalid/missing stroke IDs', async () => {
    const { service } = createService();

    await expect(
      service.recognizeSelectedStrokes(otherOwnerId, notebookId, pageId, {
        strokeIds: [strokeId1],
        imageDataUrl: sampleDataUrl,
      }),
    ).rejects.toThrow(/page not found/i);

    await expect(
      service.recognizeSelectedStrokes(ownerId, notebookId, pageId, {
        strokeIds: [strokeId1], // objectModel mock returns 2 items vs 1 requested -> mismatch test
        imageDataUrl: sampleDataUrl,
      }),
    ).rejects.toThrow(/selected strokes/i);
  });

  it('returns 503 SERVICE_UNAVAILABLE when no recognition provider is configured', async () => {
    const { service } = createService({
      isAvailable: jest.fn().mockReturnValue(false),
    });

    await expect(
      service.recognizeSelectedStrokes(ownerId, notebookId, pageId, {
        strokeIds: [strokeId1, strokeId2],
        imageDataUrl: sampleDataUrl,
      }),
    ).rejects.toMatchObject({
      status: HttpStatus.SERVICE_UNAVAILABLE,
    });
  });

  it('enforces per-user rate limiting after 20 requests per minute', async () => {
    const { service } = createService();
    for (let i = 0; i < 20; i += 1) {
      await service.recognizeSelectedStrokes(ownerId, notebookId, pageId, {
        strokeIds: [strokeId1, strokeId2],
        imageDataUrl: sampleDataUrl,
      });
    }

    await expect(
      service.recognizeSelectedStrokes(ownerId, notebookId, pageId, {
        strokeIds: [strokeId1, strokeId2],
        imageDataUrl: sampleDataUrl,
      }),
    ).rejects.toBeInstanceOf(AppException);
  });
});
