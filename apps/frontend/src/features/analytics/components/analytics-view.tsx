'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  BarChart3,
  BookOpen,
  FileText,
  FolderKanban,
  HardDrive,
  History,
  RefreshCw,
  Sparkles,
} from 'lucide-react';

import { ListRowsSkeleton } from '@/components/shared/loading-skeletons';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { formatWithPreferences } from '@/features/settings/constants';
import { useWorkspace } from '@/features/workspace/workspace-provider';
import { ApiClientError } from '@/lib/api-client';
import { WORKSPACE_DATA_CHANGED_EVENT } from '@/lib/workspace-events';
import { fetchAnalyticsSummary } from '../api';
import type { AnalyticsRange, AnalyticsSummaryResponse } from '../types';

const RANGE_OPTIONS: ReadonlyArray<{ value: AnalyticsRange; label: string }> = [
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: '90d', label: '90 days' },
  { value: 'all', label: 'All time' },
];

const STATUS_LABELS: Record<string, string> = {
  not_started: 'Not started',
  in_progress: 'In progress',
  completed: 'Completed',
  archived: 'Archived',
};

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / Math.pow(1024, idx);
  return `${value >= 10 || idx === 0 ? Math.round(value) : value.toFixed(1)} ${units[idx]}`;
}

export function AnalyticsView() {
  const { preferences } = useWorkspace();
  const regional = preferences?.regional ?? {
    timezone: 'UTC',
    language: 'en' as const,
    dateFormat: 'DD MMM YYYY' as const,
    timeFormat: '12h' as const,
  };

  const [range, setRange] = React.useState<AnalyticsRange>('30d');
  const [data, setData] = React.useState<AnalyticsSummaryResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [reloadTick, setReloadTick] = React.useState(0);

  React.useEffect(() => {
    const onChanged = () => setReloadTick((prev) => prev + 1);
    window.addEventListener(WORKSPACE_DATA_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(WORKSPACE_DATA_CHANGED_EVENT, onChanged);
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    fetchAnalyticsSummary(range, regional.timezone)
      .then((res) => {
        if (!cancelled) {
          setData(res);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof ApiClientError ? err.message : 'Unable to load analytics.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [range, regional.timezone, reloadTick]);

  const maxTrendTotal = React.useMemo(() => {
    if (!data) return 1;
    return Math.max(
      1,
      ...data.activityTrend.map(
        (d) => d.pagesUpdated + d.notebooksCreated + d.topicsCreated + d.aiMessages,
      ),
    );
  }, [data]);

  const totalTopicCount = Math.max(1, data?.overview.totalTopics ?? 0);
  const totalTemplateCount = Math.max(1, data?.overview.totalPages ?? 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-border/70 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl font-medium tracking-tight">Analytics</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Real-time metrics calculated from your topics, notebooks, pages, versions, assets, and
            AI usage ({regional.timezone}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-border bg-muted/40 p-1">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setRange(opt.value)}
                className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  range === opt.value
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setReloadTick((prev) => prev + 1)}
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            Refresh
          </Button>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="flex flex-col items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive"
        >
          <p>{error}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setReloadTick((prev) => prev + 1)}
          >
            Retry
          </Button>
        </div>
      ) : null}

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {loading && !data
          ? Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-28 rounded-xl" />
            ))
          : [
              {
                label: 'Topics',
                value: data?.overview.totalTopics ?? 0,
                sub: `${data?.overview.activeTopics ?? 0} active · ${data?.overview.archivedTopics ?? 0} archived`,
                icon: FolderKanban,
              },
              {
                label: 'Notebooks',
                value: data?.overview.totalNotebooks ?? 0,
                sub: `${data?.overview.favoriteNotebooks ?? 0} favorites · ${data?.overview.independentNotebooks ?? 0} independent`,
                icon: BookOpen,
              },
              {
                label: 'Pages',
                value: data?.overview.totalPages ?? 0,
                sub: 'Total saved pages',
                icon: FileText,
              },
              {
                label: 'Versions',
                value: data?.overview.totalVersions ?? 0,
                sub: 'History snapshots',
                icon: History,
              },
              {
                label: 'Assets',
                value: formatBytes(data?.overview.totalAssetBytes ?? 0),
                sub: `${data?.overview.totalAssets ?? 0} image file(s)`,
                icon: HardDrive,
              },
              {
                label: 'AI Messages',
                value: data?.overview.totalAiMessages ?? 0,
                sub: `${(data?.overview.totalAiTokens ?? 0).toLocaleString()} tokens (${range})`,
                icon: Sparkles,
              },
            ].map(({ label, value, sub, icon: Icon }) => (
              <Card key={label}>
                <CardContent className="space-y-2 p-4">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>{label}</span>
                    <Icon className="size-4 text-primary" aria-hidden="true" />
                  </div>
                  <p className="text-2xl font-semibold tracking-tight text-foreground">{value}</p>
                  <p className="text-[11px] text-muted-foreground">{sub}</p>
                </CardContent>
              </Card>
            ))}
      </div>

      {/* Activity Trend */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <BarChart3 className="size-4 text-primary" aria-hidden="true" />
            Activity Trend
          </CardTitle>
          <CardDescription>
            Daily combined activity (pages updated, notebooks created, topics created, AI messages).
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading && !data ? (
            <Skeleton className="h-44 w-full rounded-lg" />
          ) : !data || data.activityTrend.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">No activity recorded.</p>
          ) : (
            <div className="space-y-3">
              <div
                className="flex h-40 items-end gap-1 overflow-x-auto pb-1"
                role="img"
                aria-label={`Daily activity bar chart for ${data.activityTrend.length} days`}
              >
                {data.activityTrend.map((point) => {
                  const total =
                    point.pagesUpdated +
                    point.notebooksCreated +
                    point.topicsCreated +
                    point.aiMessages;
                  const heightPct =
                    total > 0 ? Math.max(8, Math.round((total / maxTrendTotal) * 100)) : 2;
                  return (
                    <div
                      key={point.date}
                      title={`${point.date}: ${total} event(s) (${point.pagesUpdated} pages, ${point.notebooksCreated} notebooks, ${point.topicsCreated} topics, ${point.aiMessages} AI)`}
                      className="flex h-full min-w-[6px] flex-1 flex-col justify-end"
                    >
                      <div
                        className={`w-full rounded-t transition-all ${
                          total > 0 ? 'bg-primary' : 'bg-muted/60'
                        }`}
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span>{data.activityTrend[0]?.date}</span>
                <span>{data.activityTrend[data.activityTrend.length - 1]?.date}</span>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Breakdowns + Recent Pages */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Topic Status Breakdown</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {loading && !data ? (
              <ListRowsSkeleton rows={4} label="Loading topic breakdown" rowClassName="h-8" />
            ) : (
              (data?.topicsBreakdown ?? []).map((item) => {
                const pct = Math.round((item.count / totalTopicCount) * 100);
                return (
                  <div key={item.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-foreground">{STATUS_LABELS[item.key] ?? item.key}</span>
                      <span className="text-muted-foreground">{item.count}</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary transition-all"
                        style={{ width: `${item.count > 0 ? Math.max(4, pct) : 0}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Page Templates Used</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {loading && !data ? (
              <ListRowsSkeleton rows={4} label="Loading templates breakdown" rowClassName="h-8" />
            ) : !data || data.templatesBreakdown.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">No pages yet.</p>
            ) : (
              data.templatesBreakdown.map((item) => {
                const pct = Math.round((item.count / totalTemplateCount) * 100);
                return (
                  <div key={item.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="capitalize text-foreground">
                        {item.key.replace(/_/g, ' ')}
                      </span>
                      <span className="text-muted-foreground">{item.count}</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary/80 transition-all"
                        style={{ width: `${item.count > 0 ? Math.max(4, pct) : 0}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recently Updated Pages</CardTitle>
          </CardHeader>
          <CardContent>
            {loading && !data ? (
              <ListRowsSkeleton rows={4} label="Loading recent pages" rowClassName="h-12" />
            ) : !data || data.recentPages.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">No pages edited yet.</p>
            ) : (
              <ul className="space-y-2">
                {data.recentPages.map((p) => (
                  <li key={p.id}>
                    <Link
                      href={`/notebooks/${p.notebookId}`}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border/70 p-2.5 text-xs transition-colors hover:bg-accent/50"
                    >
                      <span className="truncate font-medium text-foreground">
                        #{p.pageNumber} {p.title}
                      </span>
                      <span className="shrink-0 text-[10px] text-muted-foreground">
                        {formatWithPreferences(p.updatedAt, regional)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
