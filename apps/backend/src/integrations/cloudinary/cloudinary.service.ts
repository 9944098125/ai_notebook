import { createHash } from 'node:crypto';
import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { ApiErrorCode, AppException } from '../../common/exceptions/error-codes';

export interface UploadAvatarInput {
  buffer: Buffer;
  mimeType: string;
  fileName: string;
  userId: string;
}

export interface UploadedAvatarAsset {
  publicId: string;
  secureUrl: string;
  format?: string | null;
  width?: number | null;
  height?: number | null;
  bytes?: number | null;
  resourceType?: string;
}

export type AssetDeliveryPreset = 'original' | 'thumbnail' | 'avatar' | 'cover';

export interface MediaStorage {
  uploadAvatar(input: UploadAvatarInput): Promise<UploadedAvatarAsset>;
  uploadCover(input: UploadAvatarInput): Promise<UploadedAvatarAsset>;
  uploadAsset?(input: UploadAvatarInput): Promise<UploadedAvatarAsset>;
  deleteAsset(publicId: string): Promise<void>;
  buildDeliveryUrl?(publicId: string, preset?: AssetDeliveryPreset): string | null;
}

export const MEDIA_STORAGE = Symbol('MEDIA_STORAGE');

function signCloudinaryParams(params: Record<string, string | number>, apiSecret: string): string {
  const serialized = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&');
  return createHash('sha1').update(`${serialized}${apiSecret}`).digest('hex');
}

@Injectable()
export class CloudinaryService implements MediaStorage {
  private readonly logger = new Logger(CloudinaryService.name);

  constructor(private readonly configService: ConfigService) {}

  private getCredentials(): { cloudName: string; apiKey: string; apiSecret: string } {
    const cloudName = this.configService.get<string>('cloudinary.cloudName');
    const apiKey = this.configService.get<string>('cloudinary.apiKey');
    const apiSecret = this.configService.get<string>('cloudinary.secret');

    if (!cloudName || !apiKey || !apiSecret) {
      throw new AppException(
        ApiErrorCode.INTERNAL_ERROR,
        'Media storage is not configured.',
        HttpStatus.SERVICE_UNAVAILABLE,
        'Service Unavailable',
      );
    }

    return { cloudName, apiKey, apiSecret };
  }

  uploadAvatar(input: UploadAvatarInput): Promise<UploadedAvatarAsset> {
    return this.uploadImage(input, 'souvenir/avatars', 'c_fill,w_400,h_400,g_face,f_auto,q_auto');
  }

  uploadCover(input: UploadAvatarInput): Promise<UploadedAvatarAsset> {
    return this.uploadImage(input, 'souvenir/notebook-covers', 'c_fill,w_900,h_1200,f_auto,q_auto');
  }

  uploadAsset(input: UploadAvatarInput): Promise<UploadedAvatarAsset> {
    return this.uploadImage(input, 'souvenir/assets', 'c_limit,w_1920,f_auto,q_auto');
  }

  private async uploadImage(
    input: UploadAvatarInput,
    folder: string,
    transformation: string,
  ): Promise<UploadedAvatarAsset> {
    const { cloudName, apiKey, apiSecret } = this.getCredentials();
    const timestamp = Math.floor(Date.now() / 1000);

    const signature = signCloudinaryParams({ folder, timestamp, transformation }, apiSecret);

    const formData = new FormData();
    const fileBytes = new Uint8Array(input.buffer);
    formData.append('file', new Blob([fileBytes], { type: input.mimeType }), input.fileName);
    formData.append('api_key', apiKey);
    formData.append('timestamp', String(timestamp));
    formData.append('folder', folder);
    formData.append('transformation', transformation);
    formData.append('signature', signature);

    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
      {
        method: 'POST',
        body: formData,
      },
    );

    if (!response.ok) {
      this.logger.error(`Cloudinary image upload failed with HTTP ${response.status}`);
      throw new AppException(
        ApiErrorCode.INTERNAL_ERROR,
        'Failed to upload image. Please try again.',
        HttpStatus.BAD_GATEWAY,
        'Bad Gateway',
      );
    }

    const payload = (await response.json()) as {
      public_id?: unknown;
      secure_url?: unknown;
      format?: unknown;
      width?: unknown;
      height?: unknown;
      bytes?: unknown;
      resource_type?: unknown;
    };

    if (typeof payload.public_id !== 'string' || typeof payload.secure_url !== 'string') {
      throw new AppException(
        ApiErrorCode.INTERNAL_ERROR,
        'Media storage returned an unexpected response.',
        HttpStatus.BAD_GATEWAY,
        'Bad Gateway',
      );
    }

    return {
      publicId: payload.public_id,
      secureUrl: payload.secure_url,
      format: typeof payload.format === 'string' ? payload.format : null,
      width: typeof payload.width === 'number' ? payload.width : null,
      height: typeof payload.height === 'number' ? payload.height : null,
      bytes: typeof payload.bytes === 'number' ? payload.bytes : null,
      resourceType: typeof payload.resource_type === 'string' ? payload.resource_type : 'image',
    };
  }

  async deleteAsset(publicId: string): Promise<void> {
    if (!publicId.trim()) {
      return;
    }

    const { cloudName, apiKey, apiSecret } = this.getCredentials();
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = signCloudinaryParams({ public_id: publicId, timestamp }, apiSecret);

    const formData = new FormData();
    formData.append('public_id', publicId);
    formData.append('api_key', apiKey);
    formData.append('timestamp', String(timestamp));
    formData.append('signature', signature);

    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/destroy`,
      {
        method: 'POST',
        body: formData,
      },
    );

    if (!response.ok) {
      this.logger.warn(`Cloudinary asset cleanup failed with HTTP ${response.status}`);
    }
  }
}
