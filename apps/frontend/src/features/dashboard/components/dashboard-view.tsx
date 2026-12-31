'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Clock,
  Compass,
  Eye,
  EyeOff,
  FileText,
  FolderKanban,
  GripVertical,
  Loader2,
  RotateCcw,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Target,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { fetchNotebookSummary } from '@/features/notebooks/api';
import { NotebookCover } from '@/features/notebooks/components/notebook-cover';
import type { NotebookSummary } from '@/features/notebooks/types';
import { OnboardingModal } from '@/features/onboarding/components/onboarding-modal';
import { useOnboardingUiStore } from '@/features/onboarding/onboarding.store';
import { updatePreferences } from '@/features/settings/api';
import { formatWithPreferences } from '@/features/settings/constants';
import { fetchTopicSummary } from '@/features/topics/api';
import { TOPIC_STATUS_META } from '@/features/topics/constants';
import type { TopicSummary } from '@/features/topics/types';
import { useWorkspace } from '@/features/workspace/workspace-provider';
import { WORKSPACE_DATA_CHANGED_EVENT } from '@/lib/workspace-events';
import { Badge } from '@/components/ui/badge';
import { ApiClientError } from '@/lib/api-client';
import {
  DASHBOARD_SECTION_META,
  type DashboardSectionId,
  getVisibleOrderedSections,
} from '../constants';
import { useDashboardUiStore } from '../dashboard.store';

export function DashboardView() {
  const { user, preferences, loading, error, reload, setPreferences } = useWorkspace();

  const isCustomizing = useDashboardUiStore((state) => state.isCustomizing);
  const draftOrder = useDashboardUiStore((state) => state.draftOrder);
  const draftHidden = useDashboardUiStore((state) => state.draftHidden);
  const openCustomizer = useDashboardUiStore((state) => state.openCustomizer);
  const closeCustomizer = useDashboardUiStore((state) => state.closeCustomizer);
  const moveDraftSection = useDashboardUiStore((state) => state.moveDraftSection);
  const toggleDraftVisibility = useDashboardUiStore((state) => state.toggleDraftVisibility);
  const restoreDraftDefaults = useDashboardUiStore((state) => state.restoreDraftDefaults);

  const openOnboarding = useOnboardingUiStore((state) => state.open);

  const [savingLayout, setSavingLayout] = React.useState(false);
  const [layoutFeedback, setLayoutFeedback] = React.useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [dragIndex, setDragIndex] = React.useState<number | null>(null);
  const [topicSummary, setTopicSummary] = React.useState<TopicSummary | null>(null);
  const [notebookSummary, setNotebookSummary] = React.useState<NotebookSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = React.useState(true);
  const [summaryError, setSummaryError] = React.useState<string | null>(null);
  const [notebookSummaryError, setNotebookSummaryError] = React.useState<string | null>(null);
  const [reloadTick, setReloadTick] = React.useState(0);
  const autoOpenedRef = React.useRef(false);

  React.useEffect(() => {
    const onWorkspaceChanged = () => setReloadTick((prev) => prev + 1);
    window.addEventListener(WORKSPACE_DATA_CHANGED_EVENT, onWorkspaceChanged);
    return () => window.removeEventListener(WORKSPACE_DATA_CHANGED_EVENT, onWorkspaceChanged);
  }, []);

  React.useEffect(() => {
    if (!user) return;
    let cancelled = false;
    Promise.allSettled([fetchTopicSummary(), fetchNotebookSummary()])
      .then(([topicsResult, notebooksResult]) => {
        if (cancelled) return;
        if (topicsResult.status === 'fulfilled') {
          setTopicSummary(topicsResult.value);
          setSummaryError(null);
        } else {
          setSummaryError('Could not load topic summary.');
        }

        if (notebooksResult.status === 'fulfilled') {
          setNotebookSummary(notebooksResult.value);
          setNotebookSummaryError(null);
        } else {
          setNotebookSummaryError('Could not load notebook summary.');
        }
      })
      .finally(() => {
        if (!cancelled) setSummaryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, reloadTick]);

  // Auto-open onboarding once for first-time or in-progress users (never for completed/skipped).
  React.useEffect(() => {
    if (!preferences || autoOpenedRef.current) return;
    if (
      preferences.onboarding.status === 'not_started' ||
      preferences.onboarding.status === 'in_progress'
    ) {
      autoOpenedRef.current = true;
      openOnboarding(preferences.onboarding.currentStep);
    }
  }, [preferences, openOnboarding]);

  if (loading) {
    return (
      <div className="space-y-6" role="status" aria-label="Loading dashboard">
        <div className="h-20 animate-pulse rounded-xl bg-muted/60" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl bg-muted/60" />
          ))}
        </div>
        <div className="h-44 animate-pulse rounded-xl bg-muted/60" />
      </div>
    );
  }

  if (error || !user || !preferences) {
    return (
      <Card>
        <CardContent className="flex flex-col items-start gap-4 p-8">
          <p className="text-sm text-destructive">{error ?? 'Could not load your dashboard.'}</p>
          <Button variant="outline" size="sm" onClick={() => void reload()}>
            Try again
          </Button>
        </CardContent>
      </Card>
    );
  }

  const activeOrder = isCustomizing ? draftOrder : preferences.dashboard.sectionOrder;
  const activeHidden = isCustomizing ? draftHidden : preferences.dashboard.hiddenSections;
  const visibleSections = getVisibleOrderedSections(activeOrder, activeHidden);

  const formattedNow = formatWithPreferences(new Date(), preferences.regional);
  const canResumeOnboarding =
    preferences.onboarding.status === 'not_started' ||
    preferences.onboarding.status === 'in_progress';

  const handleSaveLayout = async () => {
    setSavingLayout(true);
    setLayoutFeedback(null);
    try {
      const updated = await updatePreferences({
        dashboard: {
          sectionOrder: draftOrder,
          hiddenSections: draftHidden,
        },
      });
      setPreferences(updated);
      closeCustomizer();
      setLayoutFeedback({ ok: true, text: 'Dashboard layout saved.' });
    } catch (err) {
      setLayoutFeedback({
        ok: false,
        text: err instanceof ApiClientError ? err.message : 'Failed to save dashboard layout.',
      });
    } finally {
      setSavingLayout(false);
    }
  };

  const renderSection = (id: DashboardSectionId) => {
    switch (id) {
      case 'overview':
        return (
          <section
            key={id}
            aria-label="Productivity overview"
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            {[
              {
                label: 'Total active topics',
                value: summaryLoading ? '—' : (topicSummary?.totalActive ?? 0),
                hint: summaryError ? 'Unavailable' : `${topicSummary?.archived ?? 0} archived`,
                icon: FolderKanban,
              },
              {
                label: 'In-progress topics',
                value: summaryLoading ? '—' : (topicSummary?.inProgress ?? 0),
                hint: `${topicSummary?.notStarted ?? 0} not started`,
                icon: Target,
              },
              {
                label: 'Completed topics',
                value: summaryLoading ? '—' : (topicSummary?.completed ?? 0),
                hint:
                  topicSummary && topicSummary.totalActive > 0
                    ? `${Math.round((topicSummary.completed / topicSummary.totalActive) * 100)}% of active topics`
                    : 'No completed topics yet',
                icon: Clock,
              },
              {
                label: 'Total notebooks',
                value: summaryLoading ? '—' : (notebookSummary?.totalNotebooks ?? 0),
                hint: notebookSummaryError
                  ? 'Unavailable'
                  : `${notebookSummary?.independentCount ?? 0} independent · ${notebookSummary?.favoriteCount ?? 0} favorites`,
                icon: BookOpen,
              },
            ].map(({ label, value, hint, icon: Icon }) => (
              <Card key={label}>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-xs font-medium text-muted-foreground">
                    {label}
                  </CardTitle>
                  <Icon className="size-4 text-primary" aria-hidden="true" />
                </CardHeader>
                <CardContent>
                  <p className="font-serif text-3xl font-medium tracking-tight">{value}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
                </CardContent>
              </Card>
            ))}
          </section>
        );

      case 'recent_notebooks': {
        const recentNotebooks = notebookSummary?.recentlyOpened ?? [];
        const totalNotebooks = notebookSummary?.totalNotebooks ?? 0;

        return (
          <Card key={id}>
            <CardHeader className="flex flex-row items-start justify-between gap-3">
              <div>
                <CardTitle>Recent notebooks</CardTitle>
                <CardDescription>
                  Quick access to notebooks you have opened recently.
                </CardDescription>
              </div>
              <Button asChild variant="outline" size="sm">
                <Link href="/notebooks">View Notebooks</Link>
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {!summaryLoading && !notebookSummaryError ? (
                <div className="grid gap-2.5 sm:grid-cols-4">
                  {[
                    { label: 'Total', value: totalNotebooks, href: '/notebooks' },
                    {
                      label: 'Independent',
                      value: notebookSummary?.independentCount ?? 0,
                      href: '/notebooks/independent',
                    },
                    {
                      label: 'Favorites',
                      value: notebookSummary?.favoriteCount ?? 0,
                      href: '/favorites',
                    },
                    {
                      label: 'Recently opened',
                      value: recentNotebooks.length,
                      href: '/notebooks',
                    },
                  ].map((stat) => (
                    <Link
                      key={stat.label}
                      href={stat.href}
                      className="rounded-lg border border-border/70 bg-background/60 px-3 py-2 transition-colors hover:border-primary/40"
                    >
                      <p className="text-[11px] text-muted-foreground">{stat.label}</p>
                      <p className="font-serif text-xl font-medium">{stat.value}</p>
                    </Link>
                  ))}
                </div>
              ) : null}

              {summaryLoading ? (
                <div className="h-20 animate-pulse rounded-lg bg-muted/60" />
              ) : notebookSummaryError ? (
                <p className="text-sm text-destructive">{notebookSummaryError}</p>
              ) : recentNotebooks.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {totalNotebooks === 0
                    ? 'No notebooks yet. Create your first notebook from All Notebooks or inside a topic.'
                    : 'Open any notebook to see it listed here for quick access.'}
                </p>
              ) : (
                <ul className="space-y-2">
                  {recentNotebooks.map((nb) => (
                    <li key={nb.id}>
                      <Link
                        href={`/notebooks/${nb.id}`}
                        className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-background/60 p-2.5 transition-colors hover:border-primary/40"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <NotebookCover
                            compact
                            title={nb.title}
                            coverType={nb.coverType}
                            coverColor={nb.coverColor}
                            coverGradient={nb.coverGradient}
                            coverPattern={nb.coverPattern}
                            coverIcon={nb.coverIcon}
                            coverImageUrl={nb.coverImageUrl}
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">{nb.title}</p>
                            <p className="truncate text-xs text-muted-foreground">
                              {nb.topicTitle ?? 'Independent'}
                            </p>
                          </div>
                        </div>
                        {nb.lastOpenedAt ? (
                          <span className="shrink-0 text-[11px] text-muted-foreground">
                            {formatWithPreferences(nb.lastOpenedAt, preferences.regional)}
                          </span>
                        ) : null}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        );
      }

      case 'topic_progress': {
        const total = topicSummary?.totalActive ?? 0;
        const completed = topicSummary?.completed ?? 0;
        const completionPct = total > 0 ? Math.round((completed / total) * 100) : 0;
        const recent = topicSummary?.recentlyUpdated ?? [];

        return (
          <Card key={id}>
            <CardHeader className="flex flex-row items-start justify-between gap-3">
              <div>
                <CardTitle>Topic progress overview</CardTitle>
                <CardDescription>
                  Track subjects and recently updated topics across your workspace.
                </CardDescription>
              </div>
              <Button asChild variant="outline" size="sm">
                <Link href="/topics">View Topics</Link>
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {summaryLoading ? (
                <div className="h-16 animate-pulse rounded-lg bg-muted/60" />
              ) : summaryError ? (
                <p className="text-sm text-destructive">{summaryError}</p>
              ) : total === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No active topics yet. Create a topic to start tracking your progress.
                </p>
              ) : (
                <>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>
                        {completed} of {total} active topic(s) completed
                      </span>
                      <span className="font-mono">{completionPct}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary transition-[width] duration-300"
                        style={{ width: `${completionPct}%` }}
                      />
                    </div>
                  </div>

                  {recent.length > 0 ? (
                    <div className="space-y-2 pt-1">
                      <p className="text-xs font-medium text-muted-foreground">Recently updated</p>
                      <ul className="space-y-2">
                        {recent.map((topic) => (
                          <li key={topic.id}>
                            <Link
                              href={`/topics/${topic.id}`}
                              className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-background/60 px-3 py-2 text-sm transition-colors hover:border-primary/40"
                            >
                              <span className="truncate font-medium">{topic.title}</span>
                              <Badge className={TOPIC_STATUS_META[topic.status].className}>
                                {TOPIC_STATUS_META[topic.status].label}
                              </Badge>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </>
              )}
            </CardContent>
          </Card>
        );
      }

      case 'quick_actions':
        return (
          <Card key={id}>
            <CardHeader>
              <CardTitle>Quick actions</CardTitle>
              <CardDescription>Jump directly to key workspace destinations.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: 'Explore Topics', href: '/topics', icon: FolderKanban },
                { label: 'All Notebooks', href: '/notebooks', icon: BookOpen },
                { label: 'Independent Notes', href: '/notebooks/independent', icon: FileText },
                { label: 'Workspace Settings', href: '/settings', icon: Settings },
              ].map(({ label, href, icon: Icon }) => (
                <Link
                  key={href}
                  href={href}
                  className="flex items-center gap-2.5 rounded-lg border border-border/80 bg-background/60 px-3.5 py-3 text-sm font-medium transition-colors hover:border-primary/45 hover:bg-accent/50"
                >
                  <Icon className="size-4 text-primary" aria-hidden="true" />
                  <span>{label}</span>
                </Link>
              ))}
            </CardContent>
          </Card>
        );

      case 'getting_started':
        return (
          <Card key={id}>
            <CardHeader>
              <CardTitle>Getting started</CardTitle>
              <CardDescription>
                Set up your workspace while upcoming modules roll out.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between rounded-lg border border-border/70 bg-background/60 px-3.5 py-2.5">
                <span>Take the Souvenir quick tour</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => openOnboarding(preferences.onboarding.currentStep)}
                >
                  <Compass className="size-4" aria-hidden="true" />
                  {preferences.onboarding.status === 'in_progress' ? 'Resume tour' : 'Start tour'}
                </Button>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-border/70 bg-background/60 px-3.5 py-2.5">
                <span>Personalize theme, accent color, and timezone</span>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/settings">Open Settings</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        );
    }
  };

  return (
    <div className="space-y-8">
      {/* Welcome header */}
      <section className="flex flex-col justify-between gap-4 border-b border-border/70 pb-6 sm:flex-row sm:items-end">
        <div className="space-y-1.5">
          <p className="font-mono text-xs text-muted-foreground">{formattedNow}</p>
          <h1 className="font-serif text-3xl font-medium tracking-tight sm:text-4xl">
            Welcome back, {user.firstName}
          </h1>
          <p className="max-w-xl text-sm text-muted-foreground">
            Your calm workspace for organized thinking. Customize this dashboard to keep the
            sections you care about front and center.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canResumeOnboarding ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => openOnboarding(preferences.onboarding.currentStep)}
            >
              <Sparkles className="size-4 text-primary" aria-hidden="true" />
              {preferences.onboarding.status === 'in_progress' ? 'Resume tour' : 'Start tour'}
            </Button>
          ) : null}
          <Button
            type="button"
            variant={isCustomizing ? 'default' : 'outline'}
            size="sm"
            onClick={() => {
              setLayoutFeedback(null);
              if (isCustomizing) {
                closeCustomizer();
              } else {
                openCustomizer(
                  preferences.dashboard.sectionOrder,
                  preferences.dashboard.hiddenSections,
                );
              }
            }}
          >
            <SlidersHorizontal className="size-4" aria-hidden="true" />
            Customize
          </Button>
        </div>
      </section>

      {layoutFeedback ? (
        <div
          role={layoutFeedback.ok ? 'status' : 'alert'}
          className={
            layoutFeedback.ok
              ? 'rounded-lg border border-primary/30 bg-accent/50 px-4 py-2.5 text-sm'
              : 'rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-sm text-destructive'
          }
        >
          {layoutFeedback.text}
        </div>
      ) : null}

      {/* Dashboard customization panel */}
      {isCustomizing ? (
        <Card className="border-primary/40">
          <CardHeader>
            <CardTitle>Customize dashboard layout</CardTitle>
            <CardDescription>
              Show or hide sections and reorder them using the arrow buttons or by dragging rows.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <ul className="space-y-2">
              {draftOrder.map((id, index) => {
                const meta = DASHBOARD_SECTION_META[id];
                const isHidden = draftHidden.includes(id);
                return (
                  <li
                    key={id}
                    draggable
                    onDragStart={() => setDragIndex(index)}
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={() => {
                      if (dragIndex !== null && dragIndex !== index) {
                        moveDraftSection(dragIndex, index);
                      }
                      setDragIndex(null);
                    }}
                    className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background/70 px-3 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <GripVertical
                        className="size-4 shrink-0 cursor-grab text-muted-foreground"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{meta.label}</p>
                        <p className="truncate text-xs text-muted-foreground">{meta.description}</p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Move ${meta.label} up`}
                        disabled={index === 0}
                        onClick={() => moveDraftSection(index, index - 1)}
                      >
                        <ArrowUp className="size-4" aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Move ${meta.label} down`}
                        disabled={index === draftOrder.length - 1}
                        onClick={() => moveDraftSection(index, index + 1)}
                      >
                        <ArrowDown className="size-4" aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={isHidden ? `Show ${meta.label}` : `Hide ${meta.label}`}
                        onClick={() => toggleDraftVisibility(id)}
                      >
                        {isHidden ? (
                          <EyeOff className="size-4 text-muted-foreground" aria-hidden="true" />
                        ) : (
                          <Eye className="size-4 text-primary" aria-hidden="true" />
                        )}
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={restoreDraftDefaults}
                disabled={savingLayout}
              >
                <RotateCcw className="size-4" aria-hidden="true" />
                Restore defaults
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={closeCustomizer}
                  disabled={savingLayout}
                >
                  Cancel
                </Button>
                <Button type="button" size="sm" onClick={handleSaveLayout} disabled={savingLayout}>
                  {savingLayout ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : null}
                  Save layout
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Dashboard sections */}
      {visibleSections.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-start gap-3 p-8 sm:items-center sm:text-center">
            <p className="text-sm text-muted-foreground">
              All dashboard sections are currently hidden.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                openCustomizer(
                  preferences.dashboard.sectionOrder,
                  preferences.dashboard.hiddenSections,
                )
              }
            >
              Restore sections
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">{visibleSections.map((id) => renderSection(id))}</div>
      )}

      <OnboardingModal onPreferencesUpdated={setPreferences} />
    </div>
  );
}
