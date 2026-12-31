'use client';

import * as React from 'react';
import type { SearchHighlightSegment } from '../types';

export function HighlightedText({
  segments,
  fallback = '',
}: {
  segments: readonly SearchHighlightSegment[];
  fallback?: string;
}) {
  if (!segments || segments.length === 0) {
    return <>{fallback}</>;
  }

  return (
    <>
      {segments.map((segment, index) =>
        segment.matched ? (
          <mark
            key={`${index}-${segment.text}`}
            className="rounded-xs bg-primary/20 px-0.5 font-semibold text-foreground"
          >
            {segment.text}
          </mark>
        ) : (
          <React.Fragment key={`${index}-${segment.text}`}>{segment.text}</React.Fragment>
        ),
      )}
    </>
  );
}
