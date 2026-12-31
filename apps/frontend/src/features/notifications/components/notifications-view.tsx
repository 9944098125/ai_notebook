'use client';

import * as React from 'react';
import Link from 'next/link';
import { Bell, Check, CheckCheck, RefreshCw, Trash2 } from 'lucide-react';

import { ListRowsSkeleton } from '@/components/shared/loading-skeletons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { formatWithPreferences } from '@/features/settings/constants';
import { useWorkspace } from '@/features/workspace/workspace-provider';
import { ApiClientError } from '@/lib/api-client';
import { WORKSPACE_DATA_CHANGED_EVENT } from '@/lib/workspace-events';
import {
  deleteNotification,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../api';
import type {
  NotificationCategory,
  NotificationItem,
  PaginatedNotificationsResponse,
} from '../types';

const CATEGORY_LABELS: Record<NotificationCategory, string> = {
  workspace: 'Workspace',
  account_security: 'Security',
  study: 'Study',
  system: 'System',
};

export function NotificationsView() {
  const { preferences } = useWorkspace();
  const regional = preferences?.regional ?? {
    timezone: 'UTC',
    language: 'en' as const,
    dateFormat: 'DD MMM YYYY' as const,
    timeFormat: '12h' as const,
  };

  const [unreadOnly, setUnreadOnly] = React.useState(false);
  const [category, setCategory] = React.useState<NotificationCategory | 'all'>('all');
  const [page, setPage] = React.useState(1);
  const [data, setData] = React.useState<PaginatedNotificationsResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [markingAll, setMarkingAll] = React.useState(false);
  const [reloadTick, setReloadTick] = React.useState(0);

  React.useEffect(() => {
    const onChanged = () => setReloadTick((prev) => prev + 1);
    window.addEventListener(WORKSPACE_DATA_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(WORKSPACE_DATA_CHANGED_EVENT, onChanged);
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    listNotifications({ page, limit: 15, unreadOnly, category })
      .then((res) => {
        if (!cancelled) {
          setData(res);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof ApiClientError ? err.message : 'Unable to load notifications.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [page, unreadOnly, category, reloadTick]);

  const handleMarkRead = async (item: NotificationItem) => {
    if (item.isRead) return;
    setBusyId(item.id);
    try {
      const updated = await markNotificationRead(item.id);
      setData((prev) =>
        prev
          ? {
              ...prev,
              unreadCount: Math.max(0, prev.unreadCount - 1),
              items: prev.items.map((n) => (n.id === item.id ? updated : n)),
            }
          : prev,
      );
    } catch (err: unknown) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to mark as read.');
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAll = async () => {
    setMarkingAll(true);
    try {
      await markAllNotificationsRead();
      setReloadTick((prev) => prev + 1);
    } catch (err: unknown) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to mark all as read.');
    } finally {
      setMarkingAll(false);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    try {
      await deleteNotification(id);
      setReloadTick((prev) => prev + 1);
    } catch (err: unknown) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to delete notification.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-border/70 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl font-medium tracking-tight">Notifications</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {data ? `${data.unreadCount} unread` : 'Workspace and security updates'} · Manage
            preferences in{' '}
            <Link href="/settings?section=notifications" className="text-primary hover:underline">
              Settings
            </Link>
            .
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setReloadTick((prev) => prev + 1)}
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            Refresh
          </Button>
          <Button
            type="button"
            variant="default"
            size="sm"
            disabled={!data || data.unreadCount === 0}
            loading={markingAll}
            loadingText="Marking…"
            onClick={() => void handleMarkAll()}
          >
            <CheckCheck className="size-3.5" aria-hidden="true" />
            Mark all read
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant={!unreadOnly ? 'secondary' : 'outline'}
          size="sm"
          onClick={() => {
            setUnreadOnly(false);
            setPage(1);
          }}
        >
          All
        </Button>
        <Button
          type="button"
          variant={unreadOnly ? 'secondary' : 'outline'}
          size="sm"
          onClick={() => {
            setUnreadOnly(true);
            setPage(1);
          }}
        >
          Unread{data && data.unreadCount > 0 ? ` (${data.unreadCount})` : ''}
        </Button>

        <div className="mx-1 h-4 w-px bg-border" />

        {(['all', 'workspace', 'account_security', 'study', 'system'] as const).map((cat) => (
          <Button
            key={cat}
            type="button"
            variant={category === cat ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => {
              setCategory(cat);
              setPage(1);
            }}
          >
            {cat === 'all' ? 'All categories' : CATEGORY_LABELS[cat]}
          </Button>
        ))}
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive"
        >
          {error}
        </div>
      ) : null}

      {loading ? (
        <ListRowsSkeleton rows={5} label="Loading notifications" rowClassName="h-20" />
      ) : !data || data.items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-16 text-center">
            <Bell className="size-8 text-muted-foreground/60" aria-hidden="true" />
            <p className="text-sm font-medium">No notifications found</p>
            <p className="max-w-sm text-xs text-muted-foreground">
              {unreadOnly
                ? 'You have read all notifications matching the current filter.'
                : 'Updates about your topics, notebooks, AI plans, and account security will appear here.'}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {data.items.map((item) => {
            const isBusy = busyId === item.id;
            return (
              <Card
                key={item.id}
                className={
                  item.isRead ? 'border-border/70 opacity-85' : 'border-primary/40 bg-primary/5'
                }
              >
                <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-foreground">{item.title}</span>
                      <Badge variant="outline" className="text-[10px]">
                        {CATEGORY_LABELS[item.category]}
                      </Badge>
                      {!item.isRead ? <Badge className="text-[10px]">Unread</Badge> : null}
                    </div>
                    <p className="text-xs text-muted-foreground">{item.message}</p>
                    <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-muted-foreground">
                      <span>{formatWithPreferences(item.createdAt, regional)}</span>
                      {item.href ? (
                        <Link
                          href={item.href}
                          onClick={() => void handleMarkRead(item)}
                          className="font-medium text-primary hover:underline"
                        >
                          Open →
                        </Link>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {!item.isRead ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        loading={isBusy}
                        loadingText="Saving…"
                        onClick={() => void handleMarkRead(item)}
                      >
                        <Check className="size-3.5" aria-hidden="true" />
                        Mark read
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-8 text-muted-foreground hover:text-destructive"
                      aria-label="Delete notification"
                      disabled={isBusy}
                      onClick={() => void handleDelete(item.id)}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}

          {data.totalPages > 1 ? (
            <div className="flex items-center justify-between pt-2">
              <p className="text-xs text-muted-foreground">
                Page {data.page} of {data.totalPages} ({data.total} total)
              </p>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={data.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={data.page >= data.totalPages}
                  onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
