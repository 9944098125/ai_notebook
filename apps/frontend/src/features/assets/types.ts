export type AssetProvider = 'cloudinary';
export type AssetResourceType = 'image';
export type AssetStatus = 'active' | 'orphaned' | 'deleting' | 'deleted' | 'failed';
export type AssetUploadContext = 'avatar' | 'cover' | 'general';

export interface AssetSummary {
  id: string;
  provider: AssetProvider;
  publicId: string;
  secureUrl: string;
  optimizedUrl: string;
  thumbnailUrl: string;
  resourceType: AssetResourceType;
  format: string | null;
  mimeType: string;
  fileSize: number;
  width: number | null;
  height: number | null;
  sha256: string;
  refCount: number;
  status: AssetStatus;
  lastReferencedAt: string | null;
  orphanedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedAssets {
  items: AssetSummary[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
}
