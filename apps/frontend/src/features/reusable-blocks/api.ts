import { apiRequest } from '@/lib/api-client';
import type {
  CreateReusableBlockPayload,
  PaginatedReusableBlocks,
  ReusableBlock,
  ReusableBlockSummary,
  UpdateReusableBlockPayload,
} from './types';

export function listReusableBlocks(search?: string): Promise<PaginatedReusableBlocks> {
  const qs = search?.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
  return apiRequest<PaginatedReusableBlocks>(`/reusable-blocks${qs}`);
}

export function fetchReusableBlock(blockId: string): Promise<ReusableBlock> {
  return apiRequest<ReusableBlock>(`/reusable-blocks/${encodeURIComponent(blockId)}`);
}

export function createReusableBlock(payload: CreateReusableBlockPayload): Promise<ReusableBlock> {
  return apiRequest<ReusableBlock>('/reusable-blocks', {
    method: 'POST',
    body: payload,
  });
}

export function updateReusableBlock(
  blockId: string,
  payload: UpdateReusableBlockPayload,
): Promise<ReusableBlockSummary> {
  return apiRequest<ReusableBlockSummary>(`/reusable-blocks/${encodeURIComponent(blockId)}`, {
    method: 'PATCH',
    body: payload,
  });
}

export function deleteReusableBlock(
  blockId: string,
): Promise<{ message: string; deletedId: string }> {
  return apiRequest<{ message: string; deletedId: string }>(
    `/reusable-blocks/${encodeURIComponent(blockId)}`,
    { method: 'DELETE' },
  );
}
