'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  Filter,
  Folder,
  Loader2,
  Search,
  Trash2,
  X,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { listNotebooks } from '@/features/notebooks/api';
import type { Notebook } from '@/features/notebooks/types';
import { formatWithPreferences } from '@/features/settings/constants';
import { listTopics } from '@/features/topics/api';
import type { Topic } from '@/features/topics/types';
import { useWorkspace } from '@/features/workspace/workspace-provider';
import { ApiClientError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import {
  clearRecentSearches,
  executeSearch,
  fetchRecentSearches,
  fetchSearchSuggestions,
  recordRecentSearch,
} from '../api';
import type {
  RecentSearchItem,
  SearchEntityType,
  SearchFiltersState,
  SearchResponse,
  SearchResultItem,
  SearchSuggestionItem,
} from '../types';
import {
  ENTITY_TYPE_LABELS,
  INITIAL_SEARCH_FILTERS,
  MATCH_CATEGORY_LABELS,
  PAGE_TEMPLATE_FILTER_OPTIONS,
  hasActiveSearchFilters,
} from '../utils';
import { HighlightedText } from './highlighted-text';

interface GlobalSearchDialogProps {
  open: boolean;
  onClose: () => void;
}

function EntityIcon({ entityType }: { entityType: SearchEntityType }) {
  if (entityType === 'topic') {
    return <Folder className="size-4 shrink-0 text-primary" aria-hidden="true" />;
  }
  if (entityType === 'notebook') {
    return <BookOpen className="size-4 shrink-0 text-primary" aria-hidden="true" />;
  }
  return <FileText className="size-4 shrink-0 text-primary" aria-hidden="true" />;
}

export function GlobalSearchDialog({ open, onClose }: GlobalSearchDialogProps) {
  const router = useRouter();
  const { preferences } = useWorkspace();
  const regional = preferences?.regional;

  const inputRef = React.useRef<HTMLInputElement>(null);
  const [filters, setFilters] = React.useState<SearchFiltersState>(INITIAL_SEARCH_FILTERS);
  const [filtersOpen, setFiltersOpen] = React.useState(false);

  const [topics, setTopics] = React.useState<Topic[]>([]);
  const [notebooks, setNotebooks] = React.useState<Notebook[]>([]);

  const [recentSearches, setRecentSearches] = React.useState<RecentSearchItem[]>([]);
  const [suggestions, setSuggestions] = React.useState<SearchSuggestionItem[]>([]);
  const [searchResult, setSearchResult] = React.useState<SearchResponse | null>(null);

  const [loadingSearch, setLoadingSearch] = React.useState(false);
  const [loadingSuggestions, setLoadingSuggestions] = React.useState(false);
  const [searchError, setSearchError] = React.useState<string | null>(null);
  const [activeIndex, setActiveIndex] = React.useState(-1);

  const hasFilters = hasActiveSearchFilters(filters);
  const hasQueryOrFilters = filters.q.trim().length > 0 || hasFilters;

  // Focus input and load metadata + recent searches when opened.
  React.useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      setActiveIndex(-1);
      inputRef.current?.focus();
    }, 10);

    let cancelled = false;
    void Promise.all([
      fetchRecentSearches().catch(() => [] as RecentSearchItem[]),
      listTopics({ isArchived: false, sort: 'title_asc', page: 1, limit: 50 })
        .then((res) => res.items)
        .catch(() => [] as Topic[]),
      listNotebooks({ sort: 'title_asc', page: 1, limit: 50 })
        .then((res) => res.items)
        .catch(() => [] as Notebook[]),
    ]).then(([recent, topicItems, notebookItems]) => {
      if (cancelled) return;
      setRecentSearches(recent);
      setTopics(topicItems);
      setNotebooks(notebookItems);
    });

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open]);

  // Debounced typeahead suggestions.
  React.useEffect(() => {
    if (!open) return;
    const q = filters.q.trim();
    if (!q) return;

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoadingSuggestions(true);
      fetchSearchSuggestions(q, 8, controller.signal)
        .then((res) => {
          setSuggestions(res.items);
        })
        .catch((err: unknown) => {
          if (err instanceof Error && err.name === 'AbortError') return;
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setLoadingSuggestions(false);
          }
        });
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, filters.q]);

  // Debounced search execution whenever query or filters change.
  const runSearchNow = React.useCallback(
    async (targetFilters: SearchFiltersState, signal?: AbortSignal) => {
      const active = hasActiveSearchFilters(targetFilters) || targetFilters.q.trim().length > 0;
      if (!active) {
        setSearchResult(null);
        setSearchError(null);
        setLoadingSearch(false);
        return;
      }

      setLoadingSearch(true);
      setSearchError(null);
      try {
        const data = await executeSearch(targetFilters, signal);
        if (!signal?.aborted) {
          setSearchResult(data);
          setActiveIndex(-1);
        }
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        if (!signal?.aborted) {
          setSearchError(
            err instanceof ApiClientError
              ? err.message
              : 'Unable to complete search right now. Please try again.',
          );
        }
      } finally {
        if (!signal?.aborted) {
          setLoadingSearch(false);
        }
      }
    },
    [],
  );

  React.useEffect(() => {
    if (!open || !hasQueryOrFilters) return;

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void runSearchNow(filters, controller.signal);
    }, 260);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, filters, hasQueryOrFilters, runSearchNow]);

  const effectiveSuggestions = filters.q.trim() ? suggestions : [];
  const effectiveSearchResult = hasQueryOrFilters ? searchResult : null;
  const effectiveSearchError = hasQueryOrFilters ? searchError : null;

  const navigateToResult = React.useCallback(
    (item: SearchResultItem) => {
      const trimmed = filters.q.trim();
      if (trimmed.length >= 2) {
        void recordRecentSearch(trimmed)
          .then((saved) => {
            if (!saved) return;
            setRecentSearches((prev) => [
              saved,
              ...prev.filter((r) => r.query.toLowerCase() !== saved.query.toLowerCase()),
            ]);
          })
          .catch(() => undefined);
      }
      onClose();
      router.push(item.href);
    },
    [filters.q, onClose, router],
  );

  const handleSelectSuggestion = React.useCallback(
    (suggestion: SearchSuggestionItem) => {
      if (suggestion.href) {
        const trimmed = filters.q.trim();
        if (trimmed.length >= 2) {
          void recordRecentSearch(trimmed).catch(() => undefined);
        }
        onClose();
        router.push(suggestion.href);
        return;
      }
      if (suggestion.query) {
        setFilters((prev) => ({ ...prev, q: suggestion.query ?? '', page: 1 }));
      }
    },
    [filters.q, onClose, router],
  );

  const handleClearRecent = async () => {
    try {
      await clearRecentSearches();
      setRecentSearches([]);
    } catch {
      // Non-fatal
    }
  };

  const handleSubmitForm = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = filters.q.trim();
    if (trimmed.length >= 2) {
      void recordRecentSearch(trimmed)
        .then((saved) => {
          if (!saved) return;
          setRecentSearches((prev) => [
            saved,
            ...prev.filter((r) => r.query.toLowerCase() !== saved.query.toLowerCase()),
          ]);
        })
        .catch(() => undefined);
    }
    void runSearchNow(filters);
  };

  // Keyboard navigation across results (or suggestions when results haven't loaded yet).
  const resultsList = effectiveSearchResult?.items ?? [];
  const navigableCount = resultsList.length > 0 ? resultsList.length : effectiveSuggestions.length;

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key === 'ArrowDown') {
      if (navigableCount === 0) return;
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % navigableCount);
      return;
    }
    if (event.key === 'ArrowUp') {
      if (navigableCount === 0) return;
      event.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? navigableCount - 1 : prev - 1));
      return;
    }
    if (event.key === 'Enter' && activeIndex >= 0) {
      event.preventDefault();
      if (resultsList.length > 0 && resultsList[activeIndex]) {
        navigateToResult(resultsList[activeIndex]);
      } else if (effectiveSuggestions[activeIndex]) {
        handleSelectSuggestion(effectiveSuggestions[activeIndex]);
      }
    }
  };

  const filteredNotebooks = React.useMemo(() => {
    if (!filters.topicId) return notebooks;
    return notebooks.filter((nb) => nb.topicId === filters.topicId);
  }, [notebooks, filters.topicId]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 p-3 pt-10 backdrop-blur-xs sm:p-6 sm:pt-14"
      role="dialog"
      aria-modal="true"
      aria-labelledby="global-search-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onKeyDown={handleKeyDown}
    >
      <div className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-2xl">
        {/* Header / Search Input */}
        <form
          onSubmit={handleSubmitForm}
          className="flex items-center gap-2 border-b border-border/80 px-3 py-2.5 sm:px-4"
        >
          <h2 id="global-search-title" className="sr-only">
            Search topics, notebooks, pages, images, and handwriting
          </h2>
          {loadingSearch || loadingSuggestions ? (
            <Loader2 className="size-4 shrink-0 animate-spin text-primary" aria-hidden="true" />
          ) : (
            <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          )}
          <input
            ref={inputRef}
            type="search"
            value={filters.q}
            onChange={(event) =>
              setFilters((prev) => ({ ...prev, q: event.target.value, page: 1 }))
            }
            placeholder="Search topics, notebooks, pages, tables, images, or OCR text…"
            aria-label="Search notebooks and topics"
            className="min-w-0 flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          {filters.q ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-7 shrink-0"
              aria-label="Clear search query"
              onClick={() => setFilters((prev) => ({ ...prev, q: '', page: 1 }))}
            >
              <X className="size-3.5" aria-hidden="true" />
            </Button>
          ) : null}
          <Button
            type="button"
            variant={filtersOpen || hasFilters ? 'secondary' : 'outline'}
            size="sm"
            className="h-8 shrink-0 gap-1.5 text-xs"
            onClick={() => setFiltersOpen((prev) => !prev)}
            aria-expanded={filtersOpen}
          >
            <Filter className="size-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Filters</span>
            {hasFilters ? (
              <span className="inline-flex size-4 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground">
                •
              </span>
            ) : null}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8 shrink-0"
            aria-label="Close search"
            onClick={onClose}
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        </form>

        {/* Collapsible Filters Panel */}
        {filtersOpen ? (
          <div className="border-b border-border/70 bg-muted/25 px-3 py-3 sm:px-4">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1">
                <span className="text-[11px] font-medium text-muted-foreground">Type</span>
                <Select
                  ariaLabel="Filter by entity type"
                  value={filters.entityType}
                  onValueChange={(val) =>
                    setFilters((prev) => ({
                      ...prev,
                      entityType: val as SearchFiltersState['entityType'],
                      page: 1,
                    }))
                  }
                  options={[
                    { value: '', label: 'All items' },
                    { value: 'page', label: 'Pages' },
                    { value: 'notebook', label: 'Notebooks' },
                    { value: 'topic', label: 'Topics' },
                  ]}
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1">
                <span className="text-[11px] font-medium text-muted-foreground">Topic</span>
                <Select
                  ariaLabel="Filter by topic"
                  value={filters.topicId}
                  onValueChange={(val) =>
                    setFilters((prev) => ({
                      ...prev,
                      topicId: val,
                      notebookId: '',
                      page: 1,
                    }))
                  }
                  options={[
                    { value: '', label: 'All topics' },
                    ...topics.map((t) => ({ value: t.id, label: t.title })),
                  ]}
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1">
                <span className="text-[11px] font-medium text-muted-foreground">Notebook</span>
                <Select
                  ariaLabel="Filter by notebook"
                  value={filters.notebookId}
                  onValueChange={(val) =>
                    setFilters((prev) => ({ ...prev, notebookId: val, page: 1 }))
                  }
                  options={[
                    { value: '', label: 'All notebooks' },
                    ...filteredNotebooks.map((n) => ({ value: n.id, label: n.title })),
                  ]}
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1">
                <span className="text-[11px] font-medium text-muted-foreground">Page template</span>
                <Select
                  ariaLabel="Filter by page template"
                  value={filters.pageTemplate}
                  onValueChange={(val) =>
                    setFilters((prev) => ({
                      ...prev,
                      pageTemplate: val as SearchFiltersState['pageTemplate'],
                      page: 1,
                    }))
                  }
                  options={PAGE_TEMPLATE_FILTER_OPTIONS}
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <label
                  htmlFor="search-tags-filter"
                  className="text-[11px] font-medium text-muted-foreground"
                >
                  Tags (comma-separated)
                </label>
                <Input
                  id="search-tags-filter"
                  value={filters.tags}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, tags: e.target.value, page: 1 }))
                  }
                  placeholder="e.g. biology, exam, react"
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="search-created-from"
                  className="text-[11px] font-medium text-muted-foreground"
                >
                  Created from
                </label>
                <Input
                  id="search-created-from"
                  type="date"
                  value={filters.createdFrom}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, createdFrom: e.target.value, page: 1 }))
                  }
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="search-created-to"
                  className="text-[11px] font-medium text-muted-foreground"
                >
                  Created to
                </label>
                <Input
                  id="search-created-to"
                  type="date"
                  value={filters.createdTo}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, createdTo: e.target.value, page: 1 }))
                  }
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="search-updated-from"
                  className="text-[11px] font-medium text-muted-foreground"
                >
                  Updated from
                </label>
                <Input
                  id="search-updated-from"
                  type="date"
                  value={filters.updatedFrom}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, updatedFrom: e.target.value, page: 1 }))
                  }
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="search-updated-to"
                  className="text-[11px] font-medium text-muted-foreground"
                >
                  Updated to
                </label>
                <Input
                  id="search-updated-to"
                  type="date"
                  value={filters.updatedTo}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, updatedTo: e.target.value, page: 1 }))
                  }
                  className="h-8 text-xs"
                />
              </div>
            </div>

            {hasFilters ? (
              <div className="mt-2.5 flex items-center justify-end">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs text-muted-foreground hover:text-foreground"
                  onClick={() =>
                    setFilters((prev) => ({
                      ...INITIAL_SEARCH_FILTERS,
                      q: prev.q,
                    }))
                  }
                >
                  Clear all filters
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Active Filter Chips Summary */}
        {hasFilters ? (
          <div className="flex flex-wrap items-center gap-1.5 border-b border-border/60 bg-muted/15 px-3 py-1.5 text-[11px] sm:px-4">
            {filters.entityType ? (
              <Badge variant="secondary" className="gap-1">
                Type: {ENTITY_TYPE_LABELS[filters.entityType]}
                <button
                  type="button"
                  aria-label="Clear entity type filter"
                  onClick={() => setFilters((prev) => ({ ...prev, entityType: '', page: 1 }))}
                  className="cursor-pointer hover:text-foreground"
                >
                  <X className="size-3" />
                </button>
              </Badge>
            ) : null}
            {filters.topicId ? (
              <Badge variant="secondary" className="gap-1">
                Topic: {topics.find((t) => t.id === filters.topicId)?.title ?? 'Selected'}
                <button
                  type="button"
                  aria-label="Clear topic filter"
                  onClick={() => setFilters((prev) => ({ ...prev, topicId: '', page: 1 }))}
                  className="cursor-pointer hover:text-foreground"
                >
                  <X className="size-3" />
                </button>
              </Badge>
            ) : null}
            {filters.notebookId ? (
              <Badge variant="secondary" className="gap-1">
                Notebook: {notebooks.find((n) => n.id === filters.notebookId)?.title ?? 'Selected'}
                <button
                  type="button"
                  aria-label="Clear notebook filter"
                  onClick={() => setFilters((prev) => ({ ...prev, notebookId: '', page: 1 }))}
                  className="cursor-pointer hover:text-foreground"
                >
                  <X className="size-3" />
                </button>
              </Badge>
            ) : null}
            {filters.pageTemplate ? (
              <Badge variant="secondary" className="gap-1">
                Template: {filters.pageTemplate}
                <button
                  type="button"
                  aria-label="Clear template filter"
                  onClick={() => setFilters((prev) => ({ ...prev, pageTemplate: '', page: 1 }))}
                  className="cursor-pointer hover:text-foreground"
                >
                  <X className="size-3" />
                </button>
              </Badge>
            ) : null}
            {filters.tags.trim() ? (
              <Badge variant="secondary" className="gap-1">
                Tags: {filters.tags.trim()}
                <button
                  type="button"
                  aria-label="Clear tags filter"
                  onClick={() => setFilters((prev) => ({ ...prev, tags: '', page: 1 }))}
                  className="cursor-pointer hover:text-foreground"
                >
                  <X className="size-3" />
                </button>
              </Badge>
            ) : null}
            {filters.createdFrom || filters.createdTo ? (
              <Badge variant="secondary" className="gap-1">
                Created: {filters.createdFrom || '…'} → {filters.createdTo || '…'}
                <button
                  type="button"
                  aria-label="Clear created date filter"
                  onClick={() =>
                    setFilters((prev) => ({ ...prev, createdFrom: '', createdTo: '', page: 1 }))
                  }
                  className="cursor-pointer hover:text-foreground"
                >
                  <X className="size-3" />
                </button>
              </Badge>
            ) : null}
            {filters.updatedFrom || filters.updatedTo ? (
              <Badge variant="secondary" className="gap-1">
                Updated: {filters.updatedFrom || '…'} → {filters.updatedTo || '…'}
                <button
                  type="button"
                  aria-label="Clear updated date filter"
                  onClick={() =>
                    setFilters((prev) => ({ ...prev, updatedFrom: '', updatedTo: '', page: 1 }))
                  }
                  className="cursor-pointer hover:text-foreground"
                >
                  <X className="size-3" />
                </button>
              </Badge>
            ) : null}
          </div>
        ) : null}

        {/* Body: Suggestions, Recent Searches, or Results */}
        <div className="min-h-[260px] flex-1 overflow-y-auto px-3 py-3 sm:px-4">
          {/* Typeahead Suggestions strip */}
          {effectiveSuggestions.length > 0 && filters.q.trim() ? (
            <div className="mb-3">
              <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Quick matches
              </p>
              <div className="flex flex-wrap gap-1.5">
                {effectiveSuggestions.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleSelectSuggestion(s)}
                    className={cn(
                      'inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-lg border border-border/80 bg-background px-2.5 py-1 text-xs transition-colors hover:bg-accent hover:text-accent-foreground',
                      resultsList.length === 0 &&
                        activeIndex === idx &&
                        'border-primary bg-accent text-accent-foreground',
                    )}
                  >
                    {s.kind === 'recent' ? (
                      <Clock className="size-3 shrink-0 text-muted-foreground" />
                    ) : (
                      <EntityIcon entityType={s.kind} />
                    )}
                    <span className="truncate font-medium">{s.label}</span>
                    <span className="hidden truncate text-[10px] text-muted-foreground sm:inline">
                      · {s.subtitle}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {/* Empty state (no query & no filters) -> Recent Searches */}
          {!hasQueryOrFilters ? (
            <div>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-medium text-muted-foreground">Recent searches</p>
                {recentSearches.length > 0 ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 gap-1 text-xs text-muted-foreground hover:text-destructive"
                    onClick={() => void handleClearRecent()}
                  >
                    <Trash2 className="size-3" aria-hidden="true" />
                    Clear history
                  </Button>
                ) : null}
              </div>

              {recentSearches.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border/80 py-10 text-center">
                  <Search className="mb-2 size-6 text-muted-foreground/70" aria-hidden="true" />
                  <p className="text-sm font-medium text-foreground">
                    Search across your workspace
                  </p>
                  <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                    Find topics, notebooks, page titles, rich text, tables, lists, image captions,
                    and recognized handwriting.
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  {recentSearches.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setFilters((prev) => ({ ...prev, q: item.query, page: 1 }))}
                      className="flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-accent/60"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <Clock className="size-3.5 shrink-0 text-muted-foreground" />
                        <span className="truncate font-medium text-foreground">{item.query}</span>
                      </span>
                      <span className="shrink-0 text-[11px] text-muted-foreground">
                        {formatWithPreferences(item.lastSearchedAt, regional)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          {/* Error state */}
          {hasQueryOrFilters && effectiveSearchError ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-destructive/30 bg-destructive/5 py-8 text-center">
              <p className="text-sm font-medium text-destructive">{effectiveSearchError}</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={() => void runSearchNow(filters)}
              >
                Retry search
              </Button>
            </div>
          ) : null}

          {/* No results */}
          {hasQueryOrFilters &&
          !effectiveSearchError &&
          !loadingSearch &&
          effectiveSearchResult &&
          effectiveSearchResult.items.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border/80 py-10 text-center">
              <Search className="mb-2 size-6 text-muted-foreground/70" aria-hidden="true" />
              <p className="text-sm font-medium text-foreground">No matching results</p>
              <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                Try different keywords, fewer filters, or check your date range.
              </p>
            </div>
          ) : null}

          {/* Results list */}
          {hasQueryOrFilters &&
          !effectiveSearchError &&
          effectiveSearchResult &&
          effectiveSearchResult.items.length > 0 ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  {effectiveSearchResult.meta.totalItems}{' '}
                  {effectiveSearchResult.meta.totalItems === 1 ? 'result' : 'results'}
                </span>
                <span>
                  Page {effectiveSearchResult.meta.page} of {effectiveSearchResult.meta.totalPages}
                </span>
              </div>

              <div className="space-y-1.5" role="listbox" aria-label="Search results">
                {effectiveSearchResult.items.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    role="option"
                    aria-selected={activeIndex === idx}
                    onClick={() => navigateToResult(item)}
                    className={cn(
                      'w-full cursor-pointer rounded-xl border border-border/70 bg-background p-3 text-left transition-colors hover:border-primary/40 hover:bg-accent/40',
                      activeIndex === idx && 'border-primary bg-accent/50',
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <EntityIcon entityType={item.entityType} />
                        <span className="truncate text-sm font-semibold text-foreground">
                          <HighlightedText segments={item.titleHighlights} fallback={item.title} />
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <Badge variant="outline" className="text-[10px]">
                          {ENTITY_TYPE_LABELS[item.entityType]}
                        </Badge>
                        <Badge variant="secondary" className="text-[10px]">
                          {MATCH_CATEGORY_LABELS[item.matchCategory]}
                        </Badge>
                      </div>
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
                      {item.topicTitle ? <span>{item.topicTitle}</span> : null}
                      {item.topicTitle && item.notebookTitle ? <span>/</span> : null}
                      {item.notebookTitle ? <span>{item.notebookTitle}</span> : null}
                      {item.pageNumber ? <span>· Page {item.pageNumber}</span> : null}
                      <span>· Updated {formatWithPreferences(item.updatedAt, regional)}</span>
                    </div>

                    {item.snippet ? (
                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                        <HighlightedText
                          segments={item.snippetHighlights}
                          fallback={item.snippet}
                        />
                      </p>
                    ) : null}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        {/* Footer Pagination & Keyboard Hints */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 bg-muted/20 px-3 py-2 text-[11px] text-muted-foreground sm:px-4">
          <div className="hidden items-center gap-3 sm:flex">
            <span>↑↓ Navigate</span>
            <span>↵ Open</span>
            <span>Esc Close</span>
          </div>

          {effectiveSearchResult && effectiveSearchResult.meta.totalPages > 1 ? (
            <div className="ml-auto flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 px-2 text-xs"
                disabled={!effectiveSearchResult.meta.hasPreviousPage || loadingSearch}
                onClick={() =>
                  setFilters((prev) => ({ ...prev, page: Math.max(1, prev.page - 1) }))
                }
              >
                <ChevronLeft className="size-3.5" aria-hidden="true" />
                Prev
              </Button>
              <span className="px-1">
                {effectiveSearchResult.meta.page} / {effectiveSearchResult.meta.totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 px-2 text-xs"
                disabled={!effectiveSearchResult.meta.hasNextPage || loadingSearch}
                onClick={() => setFilters((prev) => ({ ...prev, page: prev.page + 1 }))}
              >
                Next
                <ChevronRight className="size-3.5" aria-hidden="true" />
              </Button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
