export type CoverType = 'color' | 'gradient' | 'pattern' | 'image';
export type CoverColor =
  | 'sage'
  | 'indigo'
  | 'amber'
  | 'rose'
  | 'slate'
  | 'teal'
  | 'violet'
  | 'emerald'
  | 'charcoal'
  | 'cream';
export type CoverGradient = 'forest' | 'dusk' | 'sunrise' | 'ocean' | 'lavender' | 'paper';
export type CoverPattern = 'none' | 'dots' | 'grid' | 'lines' | 'diagonal' | 'waves';
export type CoverIcon =
  | 'book'
  | 'feather'
  | 'sparkles'
  | 'code'
  | 'flask'
  | 'compass'
  | 'layers'
  | 'lightbulb'
  | 'music'
  | 'heart'
  | 'star'
  | 'none';
export type NotebookSortOption =
  'updated_desc' | 'created_desc' | 'opened_desc' | 'title_asc' | 'custom';

export interface Notebook {
  id: string;
  topicId: string | null;
  topicTitle: string | null;
  topicIsArchived: boolean;
  title: string;
  description: string;
  subtitle: string;
  coverType: CoverType;
  coverColor: CoverColor;
  coverGradient: CoverGradient;
  coverPattern: CoverPattern;
  coverIcon: CoverIcon;
  coverImageUrl: string | null;
  isFavorite: boolean;
  sortOrder: number;
  defaultHeader?: NotebookHeaderFooterConfig;
  defaultFooter?: NotebookHeaderFooterConfig;
  lastOpenedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface NotebookHeaderFooterConfig {
  enabled: boolean;
  text: string;
  align: 'left' | 'center' | 'right';
}

export interface PaginatedNotebooksResponse {
  items: Notebook[];
  meta: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}

export interface NotebookSummary {
  totalNotebooks: number;
  independentCount: number;
  favoriteCount: number;
  recentlyOpened: Notebook[];
}

export interface NotebookListFilters {
  topicId?: string;
  independent?: boolean;
  isFavorite?: boolean;
  includeArchivedTopics?: boolean;
  search?: string;
  sort?: NotebookSortOption;
  page?: number;
  limit?: number;
}
