import * as React from 'react';

import { cn } from '@/lib/utils';

export type SkeletonProps = React.HTMLAttributes<HTMLDivElement>;

/**
 * Shared pulse skeleton primitive respecting Souvenir light, dark, and system
 * theme tokens (`bg-muted/70`).
 */
export function Skeleton({ className, ...props }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-pulse rounded-md bg-muted/70', className)}
      {...props}
    />
  );
}
