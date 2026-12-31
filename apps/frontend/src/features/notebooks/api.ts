import { apiRequest } from '@/lib/api-client';
import { buildNotebooksQueryString } from './constants';
import type { NotebookFormValues } from './schemas';
import type {
  Notebook,
  NotebookListFilters,
  NotebookSummary,
  PaginatedNotebooksResponse,
} from './types';

function toPayload(values: NotebookFormValues, allowImageType: boolean) {
  return {
    title: values.title.trim(),
    subtitle: values.subtitle?.trim() ?? '',
    description: values.description?.trim() ?? '',
    topicId: values.topicId?.trim() ? values.topicId.trim() : null,
    coverType: !allowImageType && values.coverType === 'image' ? 'gradient' : values.coverType,
    coverColor: values.coverColor,
    coverGradient: values.coverGradient,
    coverPattern: values.coverPattern,
    coverIcon: values.coverIcon,
    ...(values.defaultHeader ? { defaultHeader: values.defaultHeader } : {}),
    ...(values.defaultFooter ? { defaultFooter: values.defaultFooter } : {}),
  };
}

export function listNotebooks(filters: NotebookListFilters): Promise<PaginatedNotebooksResponse> {
  return apiRequest<PaginatedNotebooksResponse>(`/notebooks${buildNotebooksQueryString(filters)}`);
}

export function fetchNotebookSummary(): Promise<NotebookSummary> {
  return apiRequest<NotebookSummary>('/notebooks/summary');
}

export function fetchNotebookById(notebookId: string): Promise<Notebook> {
  return apiRequest<Notebook>(`/notebooks/${encodeURIComponent(notebookId)}`);
}

export function createNotebook(values: NotebookFormValues): Promise<Notebook> {
  return apiRequest<Notebook>('/notebooks', {
    method: 'POST',
    body: toPayload(values, false),
  });
}

export function createNotebookWithCover(values: NotebookFormValues, file: File): Promise<Notebook> {
  const formData = new FormData();
  formData.append('title', values.title.trim());
  formData.append('subtitle', values.subtitle?.trim() ?? '');
  formData.append('description', values.description?.trim() ?? '');
  if (values.topicId?.trim()) {
    formData.append('topicId', values.topicId.trim());
  }
  formData.append('coverType', 'image');
  formData.append('coverColor', values.coverColor);
  formData.append('coverGradient', values.coverGradient);
  formData.append('coverPattern', values.coverPattern);
  formData.append('coverIcon', values.coverIcon);
  formData.append('cover', file);

  return apiRequest<Notebook>('/notebooks/with-cover', {
    method: 'POST',
    body: formData,
  });
}

export function reorderNotebooks(
  notebookIds: string[],
): Promise<{ message: string; updatedCount: number }> {
  return apiRequest<{ message: string; updatedCount: number }>('/notebooks/reorder', {
    method: 'PATCH',
    body: { notebookIds },
  });
}

export function updateNotebook(
  notebookId: string,
  values: NotebookFormValues,
  hasImage: boolean,
): Promise<Notebook> {
  return apiRequest<Notebook>(`/notebooks/${encodeURIComponent(notebookId)}`, {
    method: 'PATCH',
    body: toPayload(values, hasImage),
  });
}

export function setNotebookFavorite(notebookId: string, favorite: boolean): Promise<Notebook> {
  const action = favorite ? 'favorite' : 'unfavorite';
  return apiRequest<Notebook>(`/notebooks/${encodeURIComponent(notebookId)}/${action}`, {
    method: 'PATCH',
  });
}

export function uploadNotebookCover(notebookId: string, file: File): Promise<Notebook> {
  const formData = new FormData();
  formData.append('cover', file);
  return apiRequest<Notebook>(`/notebooks/${encodeURIComponent(notebookId)}/cover`, {
    method: 'POST',
    body: formData,
  });
}

export function deleteNotebookCover(notebookId: string): Promise<Notebook> {
  return apiRequest<Notebook>(`/notebooks/${encodeURIComponent(notebookId)}/cover`, {
    method: 'DELETE',
  });
}

export function deleteNotebook(
  notebookId: string,
): Promise<{ message: string; deletedId: string }> {
  return apiRequest<{ message: string; deletedId: string }>(
    `/notebooks/${encodeURIComponent(notebookId)}`,
    { method: 'DELETE' },
  );
}
