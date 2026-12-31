export interface PageStateCacheLike<TState> {
  has(pageId: string): boolean;
  get(pageId: string): TState | undefined;
  set(pageId: string, state: TState): unknown;
  delete(pageId: string): boolean;
  keys(): IterableIterator<string>;
}

export interface SwapOrCreatePageStateInput<TState, TDoc> {
  prevPageId: string | null;
  prevState: TState | null;
  nextPageId: string;
  nextDoc: TDoc;
  createFreshState: (doc: TDoc) => TState;
}

/**
 * Pure per-page EditorState swap helper so every notebook page keeps its own
 * isolated ProseMirror document, selection, and undo/redo history stack.
 */
export function swapOrCreatePageState<TState, TDoc>(
  cache: PageStateCacheLike<TState>,
  input: SwapOrCreatePageStateInput<TState, TDoc>,
): { nextState: TState; reusedFromCache: boolean } {
  if (input.prevPageId && input.prevState && input.prevPageId !== input.nextPageId) {
    cache.set(input.prevPageId, input.prevState);
  }

  const cached = cache.get(input.nextPageId);
  if (cached !== undefined) {
    return { nextState: cached, reusedFromCache: true };
  }

  const fresh = input.createFreshState(input.nextDoc);
  cache.set(input.nextPageId, fresh);
  return { nextState: fresh, reusedFromCache: false };
}

/**
 * Drops cached EditorState entries for pages that no longer exist in the notebook.
 */
export function pruneDeletedPageStates<TState>(
  cache: PageStateCacheLike<TState>,
  validPageIds: Iterable<string>,
): number {
  const keep = new Set(validPageIds);
  let removed = 0;
  for (const key of Array.from(cache.keys())) {
    if (!keep.has(key)) {
      if (cache.delete(key)) {
        removed += 1;
      }
    }
  }
  return removed;
}
