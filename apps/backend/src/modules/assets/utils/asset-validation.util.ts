import { createHash, randomUUID } from 'node:crypto';
import { HttpStatus } from '@nestjs/common';

import { ApiErrorCode, AppException } from '../../../common/exceptions/error-codes';
import {
  ASSET_ALLOWED_MIME_TYPES,
  ASSET_MAX_BYTES,
  type AssetUploadContext,
} from '../assets.constants';

export interface ValidatedUploadFile {
  buffer: Buffer;
  mimeType: string;
  format: 'jpg' | 'png' | 'webp';
  fileSize: number;
  sha256: string;
  safeFileName: string;
}

function isJpeg(buf: Buffer): boolean {
  return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
}

function isPng(buf: Buffer): boolean {
  return (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  );
}

function isWebp(buf: Buffer): boolean {
  return (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  );
}

function detectFormatFromMagicBytes(
  mimeType: string,
  buffer: Buffer,
): 'jpg' | 'png' | 'webp' | null {
  if (mimeType === 'image/jpeg' && isJpeg(buffer)) return 'jpg';
  if (mimeType === 'image/png' && isPng(buffer)) return 'png';
  if (mimeType === 'image/webp' && isWebp(buffer)) return 'webp';
  return null;
}

/**
 * Validates uploaded image bytes strictly on the server:
 * - non-empty buffer
 * - <= 5 MB
 * - allowlisted MIME type (JPEG, PNG, WebP)
 * - binary magic-byte signature verification (blocks MIME spoofing)
 * - generates a safe UUID filename (blocks path/filename injection)
 * - computes SHA-256 hash for owner-scoped deduplication
 */
export function validateAndHashAssetFile(
  file: Express.Multer.File | undefined,
  context: AssetUploadContext = 'general',
): ValidatedUploadFile {
  if (!file || !file.buffer || file.buffer.length === 0) {
    throw new AppException(
      ApiErrorCode.VALIDATION_ERROR,
      'Please select an image file to upload.',
      HttpStatus.BAD_REQUEST,
      'Bad Request',
    );
  }

  if (file.size > ASSET_MAX_BYTES || file.buffer.length > ASSET_MAX_BYTES) {
    throw new AppException(
      ApiErrorCode.VALIDATION_ERROR,
      'Image file must be 5 MB or smaller.',
      HttpStatus.BAD_REQUEST,
      'Bad Request',
    );
  }

  if (!ASSET_ALLOWED_MIME_TYPES.has(file.mimetype)) {
    throw new AppException(
      ApiErrorCode.VALIDATION_ERROR,
      'Only JPEG, PNG, and WebP images are supported.',
      HttpStatus.BAD_REQUEST,
      'Bad Request',
    );
  }

  const format = detectFormatFromMagicBytes(file.mimetype, file.buffer);
  if (!format) {
    throw new AppException(
      ApiErrorCode.VALIDATION_ERROR,
      'Uploaded file content does not match the declared image format.',
      HttpStatus.BAD_REQUEST,
      'Bad Request',
    );
  }

  const sha256 = createHash('sha256').update(file.buffer).digest('hex');
  const safeFileName = `${context}-${randomUUID()}.${format}`;

  return {
    buffer: file.buffer,
    mimeType: file.mimetype,
    format,
    fileSize: file.buffer.length,
    sha256,
    safeFileName,
  };
}
