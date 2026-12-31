import { HttpStatus } from '@nestjs/common';

import { ApiErrorCode, AppException } from '../../../common/exceptions/error-codes';

export const AVATAR_MAX_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_AVATAR_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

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

export function validateAvatarFile(file: Express.Multer.File | undefined): Express.Multer.File {
  if (!file || !file.buffer || file.buffer.length === 0) {
    throw new AppException(
      ApiErrorCode.VALIDATION_ERROR,
      'Please select an image file to upload.',
      HttpStatus.BAD_REQUEST,
      'Bad Request',
    );
  }

  if (file.size > AVATAR_MAX_BYTES || file.buffer.length > AVATAR_MAX_BYTES) {
    throw new AppException(
      ApiErrorCode.VALIDATION_ERROR,
      'Avatar image must be 5 MB or smaller.',
      HttpStatus.BAD_REQUEST,
      'Bad Request',
    );
  }

  if (!ALLOWED_AVATAR_MIME_TYPES.has(file.mimetype)) {
    throw new AppException(
      ApiErrorCode.VALIDATION_ERROR,
      'Only JPEG, PNG, and WebP images are supported.',
      HttpStatus.BAD_REQUEST,
      'Bad Request',
    );
  }

  const validSignature =
    (file.mimetype === 'image/jpeg' && isJpeg(file.buffer)) ||
    (file.mimetype === 'image/png' && isPng(file.buffer)) ||
    (file.mimetype === 'image/webp' && isWebp(file.buffer));

  if (!validSignature) {
    throw new AppException(
      ApiErrorCode.VALIDATION_ERROR,
      'Uploaded file content does not match the declared image format.',
      HttpStatus.BAD_REQUEST,
      'Bad Request',
    );
  }

  return file;
}
