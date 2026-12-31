import type { PageVersionReason, PageVersionSnapshotType, PageVersionSummary } from '../types';

export const CHECKPOINT_LABEL_MAX_LENGTH = 120;

export function validateCheckpointLabel(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return 'Please enter a checkpoint label.';
  }
  if (trimmed.length > CHECKPOINT_LABEL_MAX_LENGTH) {
    return `Checkpoint label cannot exceed ${CHECKPOINT_LABEL_MAX_LENGTH} characters.`;
  }
  return null;
}

export function formatVersionBadgeLabel(
  snapshotType: PageVersionSnapshotType,
  reason: PageVersionReason,
): string {
  if (snapshotType === 'named') return 'Checkpoint';
  if (reason === 'pre_restore') return 'Before restore';
  if (reason === 'settings_change') return 'Settings';
  return 'Auto';
}

export function mergeVersionSummaries(
  existing: readonly PageVersionSummary[],
  incoming: readonly PageVersionSummary[],
): PageVersionSummary[] {
  const seen = new Set<string>();
  const out: PageVersionSummary[] = [];
  for (const item of [...existing, ...incoming]) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}

export function isRevisionConflictError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const rec = error as { statusCode?: unknown; code?: unknown };
  return rec.statusCode === 409 || rec.code === 'CONFLICT';
}
