import type { PageTemplateId } from '@/features/pages/types';

export type SearchEntityType = 'topic' | 'notebook' | 'page';

export type SearchMatchCategory =
  'title' | 'content' | 'table' | 'list' | 'image' | 'handwriting' | 'tag';

export interface SearchHighlightSegment {
  text: string;
  matched: boolean;
}

export interface SearchResultItem {
  id: string;
  entityType: SearchEntityType;
  entityId: string;
  topicId: string | null;
  notebookId: string | null;
  pageId: string | null;
  pageNumber: number | null;
  topicTitle: string;
  notebookTitle: string;
  pageTitle: string;
  title: string;
  titleHighlights: SearchHighlightSegment[];
  snippet: string;
  snippetHighlights: SearchHighlightSegment[];
  matchCategory: SearchMatchCategory;
  tags: string[];
  pageTemplate: PageTemplateId | null;
  createdAt: string;
  updatedAt: string;
  href: string;
}

export interface SearchPaginationMeta {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface SearchResponse {
  query: string;
  items: SearchResultItem[];
  meta: SearchPaginationMeta;
  strategy: 'mongodb_text_index' | 'mongodb_filtered_index';
}

export interface SearchSuggestionItem {
  id: string;
  kind: 'recent' | SearchEntityType;
  label: string;
  subtitle: string;
  href: string | null;
  query: string | null;
}

export interface SearchSuggestionsResponse {
  query: string;
  items: SearchSuggestionItem[];
}

export interface RecentSearchItem {
  id: string;
  query: string;
  lastSearchedAt: string;
}

export interface SearchFiltersState {
  q: string;
  entityType: '' | SearchEntityType;
  topicId: string;
  notebookId: string;
  pageTemplate: '' | PageTemplateId;
  tags: string;
  createdFrom: string;
  createdTo: string;
  updatedFrom: string;
  updatedTo: string;
  page: number;
  limit: number;
}
