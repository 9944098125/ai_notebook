export type AnalyticsRange = '7d' | '30d' | '90d' | 'all';

export interface AnalyticsOverview {
  totalTopics: number;
  activeTopics: number;
  archivedTopics: number;
  completedTopics: number;
  inProgressTopics: number;
  notStartedTopics: number;
  totalNotebooks: number;
  favoriteNotebooks: number;
  independentNotebooks: number;
  totalPages: number;
  totalVersions: number;
  totalAssets: number;
  totalAssetBytes: number;
  totalAiMessages: number;
  totalAiTokens: number;
}

export interface AnalyticsTrendPoint {
  date: string;
  pagesUpdated: number;
  notebooksCreated: number;
  topicsCreated: number;
  aiMessages: number;
}

export interface AnalyticsBreakdownItem {
  key: string;
  count: number;
}

export interface AnalyticsRecentPage {
  id: string;
  notebookId: string;
  title: string;
  pageNumber: number;
  updatedAt: string;
}

export interface AnalyticsSummaryResponse {
  range: {
    key: AnalyticsRange;
    startDate: string;
    endDate: string;
    timezone: string;
  };
  overview: AnalyticsOverview;
  activityTrend: AnalyticsTrendPoint[];
  topicsBreakdown: AnalyticsBreakdownItem[];
  templatesBreakdown: AnalyticsBreakdownItem[];
  recentPages: AnalyticsRecentPage[];
}
