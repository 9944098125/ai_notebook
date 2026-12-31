'use client';

import * as React from 'react';
import Link from 'next/link';
import { Bell, CheckCheck } from 'lucide-react';

import { ListRowsSkeleton } from '@/components/shared/loading-skeletons';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { formatWithPreferences } from '@/features/settings/constants';
import { useWorkspace } from '@/features/workspace/workspace-provider';
import { WORKSPACE_DATA_CHANGED_EVENT } from '@/lib/workspace-events';
import {
  fetchUnreadNotificationCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../api';
import type { NotificationItem } from '../types';

export function NotificationsBell() {
  const { preferences } = useWorkspace();
  const regional = preferences?.regional;

  const [open, setOpen] = React.useState(false);
  const [unreadCount, setUnreadCount] = React.useState(0);
  const [items, setItems] = React.useState<NotificationItem[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [markingAll, setMarkingAll] = React.useState(false);

  const loadUnread = React.useCallback(() => {
    fetchUnreadNotificationCount()
      .then((res) => setUnreadCount(res.unreadCount))
      .catch(() => undefined);
  }, []);

  const loadRecent = React.useCallback(() => {
    setLoading(true);
    setError(null);
    listNotifications({ page: 1, limit: 5 })
      .then((res) => {
        setItems(res.items);
        setUnreadCount(res.unreadCount);
      })
      .catch(() => setError('Unable to load notifications.'))
      .finally(() => setLoading(false));
  }, []);

  React.useEffect(() => {
    loadUnread();
    const onChanged = () => {
      loadUnread();
      if (open) loadRecent();
    };
    window.addEventListener(WORKSPACE_DATA_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(WORKSPACE_DATA_CHANGED_EVENT, onChanged);
  }, [loadUnread, loadRecent, open]);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      loadRecent();
    }
  };

  const handleMarkAll = async () => {
    setMarkingAll(true);
    try {
      await markAllNotificationsRead();
      setItems((prev) => prev.map((item) => ({ ...item, isRead: true })));
      setUnreadCount(0);
    } catch {
      setError('Could not mark notifications as read.');
    } finally {
      setMarkingAll(false);
    }
  };

  const handleMarkOne = async (item: NotificationItem) => {
    if (item.isRead) return;
    try {
      const updated = await markNotificationRead(item.id);
      setItems((prev) => prev.map((n) => (n.id === item.id ? updated : n)));
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch {
      // Non-fatal: item remains unread.
    }
  };

  return (
    <DropdownMenu open={open} onOpenChange={handleOpenChange}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
          className="relative size-8 sm:size-9"
        >
          <Bell className="size-4" aria-hidden="true" />
          {unreadCount > 0 ? (
            <span className="absolute -right-0.5 -top-0.5 flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          ) : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-sm font-semibold">Notifications</p>
          {unreadCount > 0 ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-[11px]"
              loading={markingAll}
              loadingText="Saving…"
              onClick={() => void handleMarkAll()}
            >
              <CheckCheck className="size-3" aria-hidden="true" />
              Mark all read
            </Button>
          ) : null}
        </div>

        {loading ? (
          <ListRowsSkeleton rows={3} label="Loading notifications" rowClassName="h-12" />
        ) : error ? (
          <p role="alert" className="py-4 text-center text-xs text-destructive">
            {error}
          </p>
        ) : items.length === 0 ? (
          <p className="py-5 text-center text-xs text-muted-foreground">
            You&apos;re all caught up — no notifications yet.
          </p>
        ) : (
          <ul className="max-h-72 space-y-1.5 overflow-y-auto">
            {items.map((item) => (
              <li key={item.id}>
                {item.href ? (
                  <Link
                    href={item.href}
                    onClick={() => {
                      void handleMarkOne(item);
                      setOpen(false);
                    }}
                    className={`block rounded-md border p-2 text-left transition-colors hover:bg-accent/50 ${
                      item.isRead ? 'border-border/50 opacity-80' : 'border-primary/40 bg-primary/5'
                    }`}
                  >
                    <p className="truncate text-xs font-medium text-foreground">{item.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground">
                      {item.message}
                    </p>
                    {regional ? (
                      <p className="mt-1 text-[10px] text-muted-foreground">
                        {formatWithPreferences(item.createdAt, regional)}
                      </p>
                    ) : null}
                  </Link>
                ) : (
                  <div
                    onClick={() => void handleMarkOne(item)}
                    className={`cursor-pointer rounded-md border p-2 ${
                      item.isRead ? 'border-border/50 opacity-80' : 'border-primary/40 bg-primary/5'
                    }`}
                  >
                    <p className="truncate text-xs font-medium text-foreground">{item.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground">
                      {item.message}
                    </p>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}

        <div className="mt-2.5 border-t border-border/60 pt-2">
          <Link
            href="/notifications"
            onClick={() => setOpen(false)}
            className="inline-block text-xs font-medium text-primary hover:underline"
          >
            Open Notifications page →
          </Link>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
