export interface ReusableBlockSummary {
  id: string;
  name: string;
  description: string;
  content: Record<string, unknown>[];
  createdAt: string;
  updatedAt: string;
}

export type ReusableBlock = ReusableBlockSummary;

export interface PaginatedReusableBlocks {
  items: ReusableBlockSummary[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
}

export interface CreateReusableBlockPayload {
  name: string;
  description?: string;
  content: Record<string, unknown>[];
}

export interface UpdateReusableBlockPayload {
  name?: string;
  description?: string;
}
