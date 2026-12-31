import * as React from 'react';

import { Skeleton } from '@/components/ui/skeleton';

/**
 * Layout-matched skeleton for topic and notebook detail headers + content area.
 */
export function DetailHeaderSkeleton({ label = 'Loading details' }: { label?: string }) {
  return (
    <div className="space-y-6" role="status" aria-label={label}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Skeleton className="h-8 w-32" />
        <div className="flex gap-2">
          <Skeleton className="h-9 w-24" />
          <Skeleton className="h-9 w-24" />
        </div>
      </div>
      <div className="rounded-xl border border-border/70 bg-card p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <Skeleton className="size-24 shrink-0 rounded-xl" />
          <div className="flex-1 space-y-2.5">
            <Skeleton className="h-4 w-24 rounded-full" />
            <Skeleton className="h-7 w-2/3 max-w-sm" />
            <Skeleton className="h-4 w-1/2 max-w-md" />
          </div>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Skeleton className="h-36 rounded-xl" />
        <Skeleton className="h-36 rounded-xl" />
        <Skeleton className="h-36 rounded-xl" />
      </div>
    </div>
  );
}

/**
 * Layout-matched skeleton for the Settings shell (`/settings`).
 */
export function SettingsSkeleton() {
  return (
    <div className="space-y-8" role="status" aria-label="Loading account settings">
      <div className="space-y-2 border-b border-border/70 pb-6">
        <Skeleton className="h-8 w-36" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid gap-8 md:grid-cols-[210px_1fr]">
        <div className="flex gap-2 overflow-hidden md:flex-col">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-28 shrink-0 md:w-full" />
          ))}
        </div>
        <div className="space-y-4">
          <Skeleton className="h-44 w-full rounded-xl" />
          <Skeleton className="h-32 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}

/**
 * Layout-matched skeleton for lists (sessions, versions, reusable blocks).
 */
export function ListRowsSkeleton({
  rows = 3,
  label = 'Loading items',
  rowClassName = 'h-16',
}: {
  rows?: number;
  label?: string;
  rowClassName?: string;
}) {
  return (
    <div className="space-y-2.5" role="status" aria-label={label}>
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className={`w-full rounded-lg ${rowClassName}`} />
      ))}
    </div>
  );
}

/**
 * Layout-matched skeleton grid for the Asset Library dialog.
 */
export function MediaGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div
      className="col-span-full grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4"
      role="status"
      aria-label="Loading image library"
    >
      {Array.from({ length: count }).map((_, i) => (
        <Skeleton key={i} className="aspect-square w-full rounded-lg" />
      ))}
    </div>
  );
}

/**
 * Layout-matched skeleton for notebook page preview / version preview surface.
 */
export function PageSurfaceSkeleton({ label = 'Loading page' }: { label?: string }) {
  return (
    <div
      className="mx-auto flex w-full max-w-2xl flex-col gap-4 rounded-xl border border-border/70 bg-card p-8"
      role="status"
      aria-label={label}
    >
      <div className="flex items-center justify-between border-b border-border/60 pb-3">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-4 w-16" />
      </div>
      <Skeleton className="h-7 w-2/3" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-11/12" />
      <Skeleton className="h-4 w-4/5" />
      <Skeleton className="mt-2 h-4 w-full" />
      <Skeleton className="h-4 w-3/4" />
    </div>
  );
}

/**
 * Layout-matched skeleton for the notebook pages workspace toolbar + surface.
 */
export function WorkspacePagesSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="Loading notebook pages">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-card p-3">
        <div className="flex gap-2">
          <Skeleton className="h-8 w-24" />
          <Skeleton className="h-8 w-20" />
          <Skeleton className="h-8 w-28" />
        </div>
        <Skeleton className="h-8 w-32" />
      </div>
      <Skeleton className="h-10 w-full rounded-lg" />
      <PageSurfaceSkeleton label="Loading notebook page surface" />
    </div>
  );
}
