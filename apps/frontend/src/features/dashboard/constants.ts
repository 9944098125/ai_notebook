export const DASHBOARD_SECTION_IDS = [
  'overview',
  'recent_notebooks',
  'topic_progress',
  'quick_actions',
  'getting_started',
] as const;

export type DashboardSectionId = (typeof DASHBOARD_SECTION_IDS)[number];

export const DASHBOARD_SECTION_META: Readonly<
  Record<DashboardSectionId, { label: string; description: string }>
> = {
  overview: {
    label: 'Productivity overview',
    description: 'Summary cards for topics, notebooks, and recent updates.',
  },
  recent_notebooks: {
    label: 'Recent notebooks',
    description: 'Quickly jump back into your latest notebooks.',
  },
  topic_progress: {
    label: 'Topic progress overview',
    description: 'Track progress across your active study topics.',
  },
  quick_actions: {
    label: 'Quick actions',
    description: 'Shortcuts to core workspace areas and settings.',
  },
  getting_started: {
    label: 'Getting started',
    description: 'Helpful next steps for configuring your workspace.',
  },
};

export const DEFAULT_DASHBOARD_PREFERENCES = {
  sectionOrder: [...DASHBOARD_SECTION_IDS] as DashboardSectionId[],
  hiddenSections: [] as DashboardSectionId[],
};

export function moveDashboardSection(
  order: readonly DashboardSectionId[],
  fromIndex: number,
  toIndex: number,
): DashboardSectionId[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= order.length ||
    toIndex >= order.length ||
    fromIndex === toIndex
  ) {
    return [...order];
  }
  const next = [...order];
  const [moved] = next.splice(fromIndex, 1);
  if (!moved) {
    return [...order];
  }
  next.splice(toIndex, 0, moved);
  return next;
}

export function toggleDashboardSection(
  hidden: readonly DashboardSectionId[],
  id: DashboardSectionId,
): DashboardSectionId[] {
  const set = new Set(hidden);
  if (set.has(id)) {
    set.delete(id);
  } else {
    set.add(id);
  }
  return Array.from(set);
}

export function getVisibleOrderedSections(
  order: readonly DashboardSectionId[],
  hidden: readonly DashboardSectionId[],
): DashboardSectionId[] {
  const hiddenSet = new Set(hidden);
  return order.filter((id) => !hiddenSet.has(id));
}
