export const SEARCH_MAX_QUERY_LENGTH = 200;
export const SEARCH_DEFAULT_LIMIT = 20;
export const SEARCH_MAX_LIMIT = 50;
export const SEARCH_SUGGESTIONS_DEFAULT_LIMIT = 8;
export const SEARCH_SUGGESTIONS_MAX_LIMIT = 10;
export const RECENT_SEARCH_MAX_HISTORY = 20;
export const SEARCH_MAX_TAGS = 10;
export const SEARCH_MAX_INDEXED_TEXT_LENGTH = 100_000;

export const SEARCH_ENTITY_TYPES = ['topic', 'notebook', 'page'] as const;
export type SearchEntityType = (typeof SEARCH_ENTITY_TYPES)[number];

export const SEARCH_MATCH_CATEGORIES = [
  'title',
  'content',
  'table',
  'list',
  'image',
  'handwriting',
  'tag',
] as const;
export type SearchMatchCategory = (typeof SEARCH_MATCH_CATEGORIES)[number];
