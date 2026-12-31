import { apiRequest } from '@/lib/api-client';
import type {
  RecentSearchItem,
  SearchFiltersState,
  SearchResponse,
  SearchSuggestionsResponse,
} from './types';
import { buildSearchQueryString } from './utils';

export function executeSearch(
  filters: SearchFiltersState,
  signal?: AbortSignal,
): Promise<SearchResponse> {
  const qs = buildSearchQueryString(filters);
  return apiRequest<SearchResponse>(`/search?${qs}`, {
    method: 'GET',
    signal,
  });
}

export function fetchSearchSuggestions(
  q: string,
  limit = 8,
  signal?: AbortSignal,
): Promise<SearchSuggestionsResponse> {
  const params = new URLSearchParams();
  if (q.trim()) params.set('q', q.trim());
  params.set('limit', String(limit));
  return apiRequest<SearchSuggestionsResponse>(`/search/suggestions?${params.toString()}`, {
    method: 'GET',
    signal,
  });
}

export function fetchRecentSearches(): Promise<RecentSearchItem[]> {
  return apiRequest<RecentSearchItem[]>('/search/recent', {
    method: 'GET',
  });
}

export function recordRecentSearch(q: string): Promise<RecentSearchItem | null> {
  return apiRequest<RecentSearchItem | null>('/search/recent', {
    method: 'POST',
    body: { q },
  });
}

export function clearRecentSearches(): Promise<{ deletedCount: number }> {
  return apiRequest<{ deletedCount: number }>('/search/recent', {
    method: 'DELETE',
  });
}
