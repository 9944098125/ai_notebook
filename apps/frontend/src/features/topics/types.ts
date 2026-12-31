export type TopicStatus = 'not_started' | 'in_progress' | 'completed';
export type TopicSortOption = 'updated_desc' | 'created_desc' | 'title_asc' | 'custom';
export type TopicIconKey =
  | 'folder'
  | 'book'
  | 'flask'
  | 'code'
  | 'calculator'
  | 'globe'
  | 'palette'
  | 'briefcase'
  | 'heart'
  | 'star';
export type TopicColorKey =
  'sage' | 'indigo' | 'amber' | 'rose' | 'slate' | 'teal' | 'violet' | 'emerald';

export interface Topic {
  id: string;
  title: string;
  description: string;
  status: TopicStatus;
  startDate: string;
  targetDate: string | null;
  completedAt: string | null;
  tags: string[];
  icon: TopicIconKey;
  color: TopicColorKey;
  isArchived: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface PaginatedTopicsResponse {
  items: Topic[];
  meta: PaginationMeta;
}

export interface TopicSummary {
  totalActive: number;
  notStarted: number;
  inProgress: number;
  completed: number;
  archived: number;
  recentlyUpdated: Topic[];
}

export interface TopicListFilters {
  status?: TopicStatus | 'all';
  isArchived: boolean;
  search: string;
  tags?: string;
  sort: TopicSortOption;
  page: number;
  limit: number;
}
