import { apiRequest } from '@/lib/api-client';
import type { AnalyticsRange, AnalyticsSummaryResponse } from './types';

export function fetchAnalyticsSummary(
  range: AnalyticsRange,
  tz: string,
): Promise<AnalyticsSummaryResponse> {
  const qs = new URLSearchParams({ range, tz: tz || 'UTC' });
  return apiRequest<AnalyticsSummaryResponse>(`/analytics/summary?${qs.toString()}`);
}
