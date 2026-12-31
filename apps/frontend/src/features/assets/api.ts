import { apiRequest } from '@/lib/api-client';
import type {
  AssetResourceType,
  AssetStatus,
  AssetSummary,
  AssetUploadContext,
  PaginatedAssets,
} from './types';

export function uploadAssetFile(
  file: File,
  context: AssetUploadContext = 'general',
): Promise<AssetSummary> {
  const formData = new FormData();
  formData.append('file', file);
  const qs = new URLSearchParams({ context }).toString();
  return apiRequest<AssetSummary>(`/assets/upload?${qs}`, {
    method: 'POST',
    body: formData,
  });
}

export function listAssets(params?: {
  page?: number;
  limit?: number;
  resourceType?: AssetResourceType;
  status?: AssetStatus;
}): Promise<PaginatedAssets> {
  const search = new URLSearchParams();
  if (params?.page) search.set('page', String(params.page));
  if (params?.limit) search.set('limit', String(params.limit));
  if (params?.resourceType) search.set('resourceType', params.resourceType);
  if (params?.status) search.set('status', params.status);
  const qs = search.toString();
  return apiRequest<PaginatedAssets>(qs ? `/assets?${qs}` : '/assets');
}

export function fetchAssetById(assetId: string): Promise<AssetSummary> {
  return apiRequest<AssetSummary>(`/assets/${encodeURIComponent(assetId)}`);
}

export function deleteUnusedAsset(
  assetId: string,
): Promise<{ message: string; deletedId: string }> {
  return apiRequest<{ message: string; deletedId: string }>(
    `/assets/${encodeURIComponent(assetId)}`,
    { method: 'DELETE' },
  );
}
