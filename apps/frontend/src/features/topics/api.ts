import { apiRequest } from '@/lib/api-client';
import { buildTopicsQueryString } from './constants';
import type { TopicFormValues } from './schemas';
import type { PaginatedTopicsResponse, Topic, TopicListFilters, TopicSummary } from './types';

function toTopicPayload(values: TopicFormValues) {
  return {
    title: values.title.trim(),
    description: values.description?.trim() ?? '',
    status: values.status,
    startDate: values.startDate,
    targetDate: values.targetDate?.trim() ? values.targetDate.trim() : null,
    tags: values.tags,
    icon: values.icon,
    color: values.color,
  };
}

export function listTopics(filters: Partial<TopicListFilters>): Promise<PaginatedTopicsResponse> {
  return apiRequest<PaginatedTopicsResponse>(`/topics${buildTopicsQueryString(filters)}`);
}

export function fetchTopicSummary(): Promise<TopicSummary> {
  return apiRequest<TopicSummary>('/topics/summary');
}

export function fetchTopicById(topicId: string): Promise<Topic> {
  return apiRequest<Topic>(`/topics/${encodeURIComponent(topicId)}`);
}

export function createTopic(values: TopicFormValues): Promise<Topic> {
  return apiRequest<Topic>('/topics', {
    method: 'POST',
    body: toTopicPayload(values),
  });
}

export function updateTopic(topicId: string, values: TopicFormValues): Promise<Topic> {
  return apiRequest<Topic>(`/topics/${encodeURIComponent(topicId)}`, {
    method: 'PATCH',
    body: toTopicPayload(values),
  });
}

export function archiveTopic(topicId: string): Promise<Topic> {
  return apiRequest<Topic>(`/topics/${encodeURIComponent(topicId)}/archive`, {
    method: 'PATCH',
  });
}

export function restoreTopic(topicId: string): Promise<Topic> {
  return apiRequest<Topic>(`/topics/${encodeURIComponent(topicId)}/restore`, {
    method: 'PATCH',
  });
}

export function deleteTopic(topicId: string): Promise<{ message: string; deletedId: string }> {
  return apiRequest<{ message: string; deletedId: string }>(
    `/topics/${encodeURIComponent(topicId)}`,
    { method: 'DELETE' },
  );
}

export function reorderTopics(
  topicIds: string[],
): Promise<{ message: string; updatedCount: number }> {
  return apiRequest<{ message: string; updatedCount: number }>('/topics/reorder', {
    method: 'PATCH',
    body: { topicIds },
  });
}
