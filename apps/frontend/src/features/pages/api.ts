import { apiRequest } from '@/lib/api-client';
import type {
  CreatePagePayload,
  NotebookPage,
  NotebookPageSearchResponse,
  NotebookPageSummary,
  PageTemplate,
  PageVersion,
  PageVersionListResponse,
  PageVersionSummary,
  RestorePageVersionResponse,
  UpdatePageSettingsPayload,
} from './types';

export function fetchPageTemplates(): Promise<PageTemplate[]> {
  return apiRequest<PageTemplate[]>('/page-templates');
}

export function listNotebookPages(notebookId: string): Promise<NotebookPageSummary[]> {
  return apiRequest<NotebookPageSummary[]>(`/notebooks/${encodeURIComponent(notebookId)}/pages`);
}

export function fetchNotebookPage(notebookId: string, pageId: string): Promise<NotebookPage> {
  return apiRequest<NotebookPage>(
    `/notebooks/${encodeURIComponent(notebookId)}/pages/${encodeURIComponent(pageId)}`,
  );
}

export function createNotebookPage(
  notebookId: string,
  payload: CreatePagePayload,
): Promise<NotebookPage> {
  return apiRequest<NotebookPage>(`/notebooks/${encodeURIComponent(notebookId)}/pages`, {
    method: 'POST',
    body: payload,
  });
}

export function updatePageSettings(
  notebookId: string,
  pageId: string,
  payload: UpdatePageSettingsPayload,
): Promise<NotebookPage> {
  return apiRequest<NotebookPage>(
    `/notebooks/${encodeURIComponent(notebookId)}/pages/${encodeURIComponent(pageId)}`,
    {
      method: 'PATCH',
      body: payload,
    },
  );
}

export function updatePageDocument(
  notebookId: string,
  pageId: string,
  document: Record<string, unknown>,
  expectedRevision: number,
): Promise<NotebookPage> {
  return apiRequest<NotebookPage>(
    `/notebooks/${encodeURIComponent(notebookId)}/pages/${encodeURIComponent(pageId)}/document`,
    {
      method: 'PATCH',
      body: { document, expectedRevision },
    },
  );
}

export function duplicateNotebookPage(notebookId: string, pageId: string): Promise<NotebookPage> {
  return apiRequest<NotebookPage>(
    `/notebooks/${encodeURIComponent(notebookId)}/pages/${encodeURIComponent(pageId)}/duplicate`,
    { method: 'POST' },
  );
}

export function deleteNotebookPage(
  notebookId: string,
  pageId: string,
): Promise<{ message: string; deletedId: string; remainingCount: number }> {
  return apiRequest<{ message: string; deletedId: string; remainingCount: number }>(
    `/notebooks/${encodeURIComponent(notebookId)}/pages/${encodeURIComponent(pageId)}`,
    { method: 'DELETE' },
  );
}

export function reorderNotebookPages(
  notebookId: string,
  pageIds: string[],
): Promise<NotebookPageSummary[]> {
  return apiRequest<NotebookPageSummary[]>(
    `/notebooks/${encodeURIComponent(notebookId)}/pages/reorder`,
    {
      method: 'PATCH',
      body: { pageIds },
    },
  );
}

export function listPageVersions(
  notebookId: string,
  pageId: string,
  page = 1,
  limit = 20,
): Promise<PageVersionListResponse> {
  const qs = new URLSearchParams({ page: String(page), limit: String(limit) }).toString();
  return apiRequest<PageVersionListResponse>(
    `/notebooks/${encodeURIComponent(notebookId)}/pages/${encodeURIComponent(pageId)}/versions?${qs}`,
  );
}

export function fetchPageVersion(
  notebookId: string,
  pageId: string,
  versionId: string,
): Promise<PageVersion> {
  return apiRequest<PageVersion>(
    `/notebooks/${encodeURIComponent(notebookId)}/pages/${encodeURIComponent(pageId)}/versions/${encodeURIComponent(versionId)}`,
  );
}

export function createPageCheckpoint(
  notebookId: string,
  pageId: string,
  label: string,
): Promise<PageVersionSummary> {
  return apiRequest<PageVersionSummary>(
    `/notebooks/${encodeURIComponent(notebookId)}/pages/${encodeURIComponent(pageId)}/versions`,
    {
      method: 'POST',
      body: { label },
    },
  );
}

export function restorePageVersion(
  notebookId: string,
  pageId: string,
  versionId: string,
  expectedRevision: number,
): Promise<RestorePageVersionResponse> {
  return apiRequest<RestorePageVersionResponse>(
    `/notebooks/${encodeURIComponent(notebookId)}/pages/${encodeURIComponent(pageId)}/versions/${encodeURIComponent(versionId)}/restore`,
    {
      method: 'POST',
      body: { expectedRevision },
    },
  );
}

export function searchNotebookPages(
  notebookId: string,
  query: string,
  caseSensitive = false,
): Promise<NotebookPageSearchResponse> {
  const qs = new URLSearchParams({
    q: query,
    ...(caseSensitive ? { caseSensitive: 'true' } : {}),
  }).toString();
  return apiRequest<NotebookPageSearchResponse>(
    `/notebooks/${encodeURIComponent(notebookId)}/pages/search?${qs}`,
  );
}
