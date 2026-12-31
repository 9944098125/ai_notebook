export const ASSET_PROVIDERS = ['cloudinary'] as const;
export type AssetProvider = (typeof ASSET_PROVIDERS)[number];

export const ASSET_RESOURCE_TYPES = ['image'] as const;
export type AssetResourceType = (typeof ASSET_RESOURCE_TYPES)[number];

export const ASSET_STATUSES = ['active', 'orphaned', 'deleting', 'deleted', 'failed'] as const;
export type AssetStatus = (typeof ASSET_STATUSES)[number];

export const ASSET_UPLOAD_CONTEXTS = ['avatar', 'cover', 'general'] as const;
export type AssetUploadContext = (typeof ASSET_UPLOAD_CONTEXTS)[number];

export const ASSET_MAX_BYTES = 5 * 1024 * 1024; // 5 MB
export const ASSET_ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export const ASSET_LIST_DEFAULT_LIMIT = 20;
export const ASSET_LIST_MAX_LIMIT = 50;

/**
 * Default grace period before zero-reference orphaned assets become eligible
 * for Cloudinary deletion (24 hours). Configurable via service options.
 */
export const ASSET_ORPHAN_GRACE_PERIOD_MS = 24 * 60 * 60 * 1000;
export const ASSET_CLEANUP_INTERVAL_MS = 60 * 60 * 1000; // Hourly background sweep
export const ASSET_CLEANUP_BATCH_LIMIT = 50;
