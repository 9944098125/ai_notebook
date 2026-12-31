export const PAGE_VERSION_SNAPSHOT_TYPES = ['automatic', 'named'] as const;
export type PageVersionSnapshotType = (typeof PAGE_VERSION_SNAPSHOT_TYPES)[number];

export const PAGE_VERSION_REASONS = [
  'auto_edit',
  'checkpoint',
  'pre_restore',
  'settings_change',
] as const;
export type PageVersionReason = (typeof PAGE_VERSION_REASONS)[number];

export const PAGE_VERSION_LABEL_MAX_LENGTH = 120;

/**
 * Retention and throttling defaults (conservative, configurable via constants):
 * - At most 30 automatic snapshots are retained per page.
 * - Named checkpoints are never auto-pruned.
 * - Ordinary automatic edit snapshots are throttled to at most once every 5 minutes
 *   per page (the very first snapshot and pre-restore snapshots are always captured).
 */
export const MAX_AUTO_VERSIONS_PER_PAGE = 30;
export const PAGE_VERSION_AUTO_INTERVAL_MS = 5 * 60 * 1000;

export const PAGE_VERSIONS_DEFAULT_LIMIT = 20;
export const PAGE_VERSIONS_MAX_LIMIT = 50;
