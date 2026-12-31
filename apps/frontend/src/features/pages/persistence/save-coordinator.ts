import type { TiptapDoc } from '../editor/types';
import type { NotebookPage } from '../types';
import type { DraftStorageAdapter } from './draft-store';

export type SaveStatus =
  'idle' | 'dirty' | 'saving' | 'saved' | 'offline' | 'retrying' | 'error' | 'conflict';

export interface SaveConflictState {
  pageId: string;
  expectedRevision: number;
  currentRevision: number;
  localDoc: TiptapDoc;
  localUpdatedAt: string;
  serverPage: NotebookPage | null;
}

export interface PageSaveSnapshot {
  pageId: string;
  status: SaveStatus;
  serverRevision: number;
  localSequence: number;
  lastSavedAt: string | null;
  lastError: string | null;
  retryAttempt: number;
  storageWarning: string | null;
  conflict: SaveConflictState | null;
  hasUnsavedChanges: boolean;
}

export interface SaveErrorLike {
  statusCode?: number;
  code?: string;
  message?: string;
  metadata?: Record<string, unknown>;
}

export interface SaveCoordinatorOptions {
  userId: string;
  notebookId: string;
  draftStore: DraftStorageAdapter;
  saveToServer: (pageId: string, doc: TiptapDoc, expectedRevision: number) => Promise<NotebookPage>;
  fetchServerPage: (pageId: string) => Promise<NotebookPage>;
  debounceMs?: number;
  retryBaseMs?: number;
  retryCapMs?: number;
  maxRetries?: number;
  isOnline?: () => boolean;
  onStateChange?: (snapshot: PageSaveSnapshot) => void;
  now?: () => string;
  random?: () => number;
}

interface PageSlot {
  pageId: string;
  title: string;
  documentVersion: number;
  serverRevision: number;
  localSequence: number;
  lastSavedSequence: number;
  lastSavedFingerprint: string;
  pendingDoc: TiptapDoc | null;
  pendingFingerprint: string | null;
  pendingSequence: number;
  inFlight: boolean;
  status: SaveStatus;
  lastSavedAt: string | null;
  lastError: string | null;
  retryAttempt: number;
  storageWarning: string | null;
  conflict: SaveConflictState | null;
  debounceTimer: ReturnType<typeof setTimeout> | null;
  retryTimer: ReturnType<typeof setTimeout> | null;
  flushResolvers: Array<() => void>;
  disposed: boolean;
}

export const DEFAULT_AUTOSAVE_DEBOUNCE_MS = 1200;
export const DEFAULT_RETRY_BASE_MS = 1000;
export const DEFAULT_RETRY_CAP_MS = 15_000;
export const DEFAULT_MAX_RETRIES = 4;

export function fingerprintDocument(doc: unknown): string {
  try {
    return JSON.stringify(doc);
  } catch {
    return '';
  }
}

export function isTransientSaveError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return true;
  const err = error as SaveErrorLike;
  const status = err.statusCode;
  if (typeof status !== 'number') {
    // Network fetch failure (TypeError: Failed to fetch, etc.)
    return true;
  }
  if (status === 409) return false;
  if (status === 408 || status === 429) return true;
  if (status >= 500) return true;
  // Permanent 4xx client errors (400, 401, 403, 404, 413, etc.) must not retry indefinitely.
  return false;
}

export function isConflictError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as SaveErrorLike;
  return err.statusCode === 409 || err.code === 'CONFLICT';
}

export function computeBackoffMs(
  attempt: number,
  baseMs = DEFAULT_RETRY_BASE_MS,
  capMs = DEFAULT_RETRY_CAP_MS,
  randomFn: () => number = Math.random,
): number {
  const exp = Math.min(capMs, baseMs * 2 ** Math.max(0, attempt - 1));
  // Add up to 25% positive jitter to avoid synchronized retry bursts.
  const jitter = Math.round(exp * 0.25 * randomFn());
  return Math.min(capMs, exp + jitter);
}

/**
 * Extracts safe plain text from a Tiptap JSON document for side-by-side
 * conflict and draft recovery review without ever rendering unsafe HTML.
 */
export function extractDocumentPreviewText(raw: unknown, maxChars = 4000): string {
  const lines: string[] = [];

  const visit = (node: unknown, depth: number): void => {
    if (depth > 24 || !node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const child of node) visit(child, depth + 1);
      return;
    }
    const rec = node as Record<string, unknown>;
    if (rec.type === 'text' && typeof rec.text === 'string') {
      lines.push(rec.text);
      return;
    }
    if (rec.type === 'hardBreak') {
      lines.push('\n');
      return;
    }
    if (Array.isArray(rec.content)) {
      const beforeLen = lines.length;
      for (const child of rec.content) visit(child, depth + 1);
      if (
        lines.length > beforeLen &&
        (rec.type === 'paragraph' ||
          rec.type === 'heading' ||
          rec.type === 'listItem' ||
          rec.type === 'blockquote' ||
          rec.type === 'codeBlock' ||
          rec.type === 'tableRow')
      ) {
        lines.push('\n');
      }
    }
  };

  visit(raw, 0);
  const combined = lines
    .join('')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (!combined) return '(Empty page)';
  if (combined.length <= maxChars) return combined;
  return `${combined.slice(0, maxChars)}\n… (truncated preview)`;
}

/**
 * Centralized per-page autosave coordinator with debouncing, serialized queues,
 * snapshot coalescing, IndexedDB draft durability, offline handling, exponential
 * backoff retries, and revision-based optimistic concurrency conflict halting.
 */
export class PageSaveCoordinator {
  private readonly slots = new Map<string, PageSlot>();
  private readonly userId: string;
  private readonly notebookId: string;
  private readonly draftStore: DraftStorageAdapter;
  private readonly saveToServer: SaveCoordinatorOptions['saveToServer'];
  private readonly fetchServerPage: SaveCoordinatorOptions['fetchServerPage'];
  private readonly debounceMs: number;
  private readonly retryBaseMs: number;
  private readonly retryCapMs: number;
  private readonly maxRetries: number;
  private readonly isOnlineFn: () => boolean;
  private readonly onStateChange?: (snapshot: PageSaveSnapshot) => void;
  private readonly nowFn: () => string;
  private readonly randomFn: () => number;
  private online = true;

  constructor(options: SaveCoordinatorOptions) {
    this.userId = options.userId;
    this.notebookId = options.notebookId;
    this.draftStore = options.draftStore;
    this.saveToServer = options.saveToServer;
    this.fetchServerPage = options.fetchServerPage;
    this.debounceMs = options.debounceMs ?? DEFAULT_AUTOSAVE_DEBOUNCE_MS;
    this.retryBaseMs = options.retryBaseMs ?? DEFAULT_RETRY_BASE_MS;
    this.retryCapMs = options.retryCapMs ?? DEFAULT_RETRY_CAP_MS;
    this.maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
    this.isOnlineFn =
      options.isOnline ??
      (() => (typeof navigator !== 'undefined' ? navigator.onLine !== false : true));
    this.onStateChange = options.onStateChange;
    this.nowFn = options.now ?? (() => new Date().toISOString());
    this.randomFn = options.random ?? Math.random;
    this.online = this.isOnlineFn();
  }

  registerPage(
    pageId: string,
    title: string,
    serverRevision: number,
    documentVersion: number,
    initialDoc: unknown,
  ): PageSaveSnapshot {
    const existing = this.slots.get(pageId);
    if (existing && !existing.disposed) {
      existing.title = title;
      if (existing.pendingDoc === null && !existing.inFlight && existing.status !== 'conflict') {
        existing.serverRevision = Math.max(existing.serverRevision, serverRevision);
        existing.documentVersion = documentVersion;
        existing.lastSavedFingerprint = fingerprintDocument(initialDoc);
      }
      return this.toSnapshot(existing);
    }

    const slot: PageSlot = {
      pageId,
      title,
      documentVersion,
      serverRevision,
      localSequence: 0,
      lastSavedSequence: 0,
      lastSavedFingerprint: fingerprintDocument(initialDoc),
      pendingDoc: null,
      pendingFingerprint: null,
      pendingSequence: 0,
      inFlight: false,
      status: 'idle',
      lastSavedAt: null,
      lastError: null,
      retryAttempt: 0,
      storageWarning: null,
      conflict: null,
      debounceTimer: null,
      retryTimer: null,
      flushResolvers: [],
      disposed: false,
    };
    this.slots.set(pageId, slot);
    return this.toSnapshot(slot);
  }

  syncServerRevision(pageId: string, newRevision: number, title?: string): void {
    const slot = this.slots.get(pageId);
    if (!slot || slot.disposed) return;
    if (title !== undefined) slot.title = title;
    if (newRevision > slot.serverRevision) {
      slot.serverRevision = newRevision;
      this.emit(slot);
    }
  }

  getSnapshot(pageId: string): PageSaveSnapshot | null {
    const slot = this.slots.get(pageId);
    return slot ? this.toSnapshot(slot) : null;
  }

  hasAnyUnsavedChanges(): boolean {
    for (const slot of this.slots.values()) {
      if (this.slotHasUnsavedChanges(slot)) return true;
    }
    return false;
  }

  enqueueEdit(pageId: string, doc: TiptapDoc, documentVersion?: number, title?: string): void {
    let slot = this.slots.get(pageId);
    if (!slot) {
      this.registerPage(pageId, title ?? 'Untitled Page', 1, documentVersion ?? 1, null);
      slot = this.slots.get(pageId)!;
    }
    if (slot.disposed) return;
    if (title !== undefined) slot.title = title;
    if (documentVersion !== undefined) slot.documentVersion = documentVersion;

    const fp = fingerprintDocument(doc);
    // Avoid redundant writes or API calls when document equals the last server-confirmed snapshot.
    if (fp === slot.lastSavedFingerprint && !slot.inFlight && slot.pendingDoc === null) {
      return;
    }

    slot.localSequence += 1;
    slot.pendingDoc = doc;
    slot.pendingFingerprint = fp;
    slot.pendingSequence = slot.localSequence;
    slot.lastError = null;
    slot.retryAttempt = 0;

    if (slot.retryTimer) {
      clearTimeout(slot.retryTimer);
      slot.retryTimer = null;
    }

    // Persist local crash-recovery draft asynchronously without blocking typing.
    void this.persistDraft(slot, doc, slot.pendingSequence);

    if (slot.status === 'conflict') {
      // Do NOT auto-retry against server while a conflict awaits user decision.
      if (slot.conflict) {
        slot.conflict = { ...slot.conflict, localDoc: doc, localUpdatedAt: this.nowFn() };
      }
      this.emit(slot);
      return;
    }

    if (!this.isEffectivelyOnline()) {
      this.clearDebounce(slot);
      slot.status = 'offline';
      this.emit(slot);
      return;
    }

    slot.status = slot.inFlight ? 'saving' : 'dirty';
    this.emit(slot);

    this.scheduleDebounce(slot);
  }

  async flushPage(pageId: string): Promise<void> {
    const slot = this.slots.get(pageId);
    if (!slot || slot.disposed) return;

    this.clearDebounce(slot);
    if (slot.retryTimer) {
      clearTimeout(slot.retryTimer);
      slot.retryTimer = null;
    }

    if (slot.status === 'conflict') {
      return;
    }

    if (!this.isEffectivelyOnline()) {
      if (slot.pendingDoc) {
        slot.status = 'offline';
        this.emit(slot);
      }
      return;
    }

    if (slot.inFlight) {
      await new Promise<void>((resolve) => {
        slot.flushResolvers.push(resolve);
      });
      const current = this.slots.get(pageId);
      if (
        current &&
        !current.disposed &&
        current.pendingDoc &&
        current.status !== 'conflict' &&
        current.status !== 'error'
      ) {
        await this.flushPage(pageId);
      }
      return;
    }

    if (!slot.pendingDoc) return;
    await this.executeSave(slot);
  }

  async flushAll(): Promise<void> {
    const tasks: Array<Promise<void>> = [];
    for (const pageId of this.slots.keys()) {
      tasks.push(this.flushPage(pageId));
    }
    await Promise.all(tasks);
  }

  setOnline(online: boolean): void {
    this.online = online;
    for (const slot of this.slots.values()) {
      if (slot.disposed || slot.status === 'conflict') continue;

      if (!online) {
        this.clearDebounce(slot);
        if (slot.retryTimer) {
          clearTimeout(slot.retryTimer);
          slot.retryTimer = null;
        }
        if (slot.pendingDoc && !slot.inFlight) {
          slot.status = 'offline';
          this.emit(slot);
        }
      } else {
        if (slot.pendingDoc && (slot.status === 'offline' || slot.status === 'retrying')) {
          slot.retryAttempt = 0;
          slot.lastError = null;
          void this.executeSave(slot);
        }
      }
    }
  }

  async resolveKeepLocal(
    pageId: string,
    latestServerRevision: number,
  ): Promise<NotebookPage | null> {
    const slot = this.slots.get(pageId);
    if (!slot || slot.disposed) return null;

    const docToSave = slot.pendingDoc ?? slot.conflict?.localDoc;
    if (!docToSave) return null;

    slot.serverRevision = latestServerRevision;
    slot.conflict = null;
    slot.status = 'saving';
    slot.lastError = null;
    slot.retryAttempt = 0;
    slot.pendingDoc = docToSave;
    slot.pendingFingerprint = fingerprintDocument(docToSave);
    if (slot.pendingSequence <= slot.lastSavedSequence) {
      slot.localSequence += 1;
      slot.pendingSequence = slot.localSequence;
    }
    this.emit(slot);

    return this.executeSave(slot);
  }

  async resolveKeepServer(pageId: string, serverPage: NotebookPage): Promise<void> {
    const slot = this.slots.get(pageId);
    if (slot) {
      this.clearTimers(slot);
      slot.pendingDoc = null;
      slot.pendingFingerprint = null;
      slot.conflict = null;
      slot.lastError = null;
      slot.retryAttempt = 0;
      slot.serverRevision = serverPage.revision;
      slot.documentVersion = serverPage.documentVersion;
      slot.title = serverPage.title;
      slot.lastSavedFingerprint = fingerprintDocument(serverPage.document);
      slot.lastSavedSequence = slot.localSequence;
      slot.status = 'saved';
      slot.lastSavedAt = serverPage.updatedAt;
      this.emit(slot);
    }
    await this.draftStore.deleteDraft(this.userId, this.notebookId, pageId);
  }

  async restoreLocalDraft(
    pageId: string,
    draftDoc: TiptapDoc,
    draftBaseRevision: number,
    serverPage: NotebookPage,
  ): Promise<void> {
    const slot = this.slots.get(pageId);
    if (!slot) {
      this.registerPage(
        pageId,
        serverPage.title,
        serverPage.revision,
        serverPage.documentVersion,
        serverPage.document,
      );
    }
    const target = this.slots.get(pageId)!;
    target.serverRevision = serverPage.revision;
    if (draftBaseRevision !== serverPage.revision) {
      target.localSequence += 1;
      target.pendingDoc = draftDoc;
      target.pendingFingerprint = fingerprintDocument(draftDoc);
      target.pendingSequence = target.localSequence;
      target.status = 'conflict';
      target.conflict = {
        pageId,
        expectedRevision: draftBaseRevision,
        currentRevision: serverPage.revision,
        localDoc: draftDoc,
        localUpdatedAt: this.nowFn(),
        serverPage,
      };
      this.emit(target);
      return;
    }

    this.enqueueEdit(pageId, draftDoc, serverPage.documentVersion, serverPage.title);
  }

  disposePage(pageId: string): void {
    const slot = this.slots.get(pageId);
    if (!slot) return;
    slot.disposed = true;
    this.clearTimers(slot);
    this.resolveFlushWaiters(slot);
    this.slots.delete(pageId);
    void this.draftStore.deleteDraft(this.userId, this.notebookId, pageId);
  }

  disposeAll(): void {
    for (const slot of this.slots.values()) {
      slot.disposed = true;
      this.clearTimers(slot);
      this.resolveFlushWaiters(slot);
    }
    this.slots.clear();
  }

  private isEffectivelyOnline(): boolean {
    return this.online && this.isOnlineFn();
  }

  private slotHasUnsavedChanges(slot: PageSlot): boolean {
    return (
      slot.pendingDoc !== null ||
      slot.inFlight ||
      slot.status === 'dirty' ||
      slot.status === 'saving' ||
      slot.status === 'offline' ||
      slot.status === 'retrying' ||
      slot.status === 'error' ||
      slot.status === 'conflict'
    );
  }

  private scheduleDebounce(slot: PageSlot): void {
    this.clearDebounce(slot);
    slot.debounceTimer = setTimeout(() => {
      slot.debounceTimer = null;
      if (slot.disposed || slot.inFlight || slot.status === 'conflict') return;
      if (!slot.pendingDoc) return;
      if (!this.isEffectivelyOnline()) {
        slot.status = 'offline';
        this.emit(slot);
        return;
      }
      void this.executeSave(slot);
    }, this.debounceMs);
  }

  private async executeSave(slot: PageSlot): Promise<NotebookPage | null> {
    if (slot.disposed || slot.inFlight || !slot.pendingDoc || slot.status === 'conflict') {
      return null;
    }

    const docSnapshot = slot.pendingDoc;
    const fpSnapshot = slot.pendingFingerprint ?? fingerprintDocument(docSnapshot);
    const seqSnapshot = slot.pendingSequence;
    const expectedRevision = slot.serverRevision;

    if (fpSnapshot === slot.lastSavedFingerprint && slot.localSequence === seqSnapshot) {
      slot.pendingDoc = null;
      slot.pendingFingerprint = null;
      slot.lastSavedSequence = seqSnapshot;
      slot.status = 'saved';
      this.emit(slot);
      await this.draftStore.markDraftSynced(
        this.userId,
        this.notebookId,
        slot.pageId,
        seqSnapshot,
        slot.serverRevision,
      );
      return null;
    }

    slot.inFlight = true;
    slot.status = 'saving';
    this.emit(slot);

    try {
      const saved = await this.saveToServer(slot.pageId, docSnapshot, expectedRevision);
      slot.inFlight = false;
      if (slot.disposed) {
        this.resolveFlushWaiters(slot);
        return saved;
      }

      slot.serverRevision = saved.revision;
      slot.lastSavedFingerprint = fpSnapshot;
      slot.lastSavedSequence = Math.max(slot.lastSavedSequence, seqSnapshot);
      slot.lastSavedAt = this.nowFn();
      slot.lastError = null;
      slot.retryAttempt = 0;

      // Mark draft synced ONLY up to the sequence that the server just confirmed!
      await this.draftStore.markDraftSynced(
        this.userId,
        this.notebookId,
        slot.pageId,
        seqSnapshot,
        saved.revision,
      );

      if (slot.localSequence > seqSnapshot && slot.pendingDoc) {
        // Newer edits arrived while this request was in flight — never mark them saved!
        slot.status = this.isEffectivelyOnline() ? 'dirty' : 'offline';
        this.emit(slot);
        this.resolveFlushWaiters(slot);
        if (this.isEffectivelyOnline()) {
          void this.executeSave(slot);
        }
      } else {
        slot.pendingDoc = null;
        slot.pendingFingerprint = null;
        slot.status = 'saved';
        this.emit(slot);
        this.resolveFlushWaiters(slot);
      }

      return saved;
    } catch (error) {
      slot.inFlight = false;
      if (slot.disposed) {
        this.resolveFlushWaiters(slot);
        return null;
      }

      if (isConflictError(error)) {
        // Halt retries immediately and fetch latest server copy for safe user review.
        this.clearTimers(slot);
        slot.retryAttempt = 0;
        slot.status = 'conflict';
        await this.draftStore.markDraftConflict(
          this.userId,
          this.notebookId,
          slot.pageId,
          seqSnapshot,
        );
        const errLike = error as SaveErrorLike;
        const meta = errLike.metadata;
        let currentRevision =
          typeof meta?.currentRevision === 'number' ? meta.currentRevision : expectedRevision;
        let latestServer: NotebookPage | null = null;
        try {
          latestServer = await this.fetchServerPage(slot.pageId);
          currentRevision = latestServer.revision;
        } catch {
          // Keep conflict dialog usable even if fetching latest copy temporarily fails.
        }
        slot.conflict = {
          pageId: slot.pageId,
          expectedRevision,
          currentRevision,
          localDoc: slot.pendingDoc ?? docSnapshot,
          localUpdatedAt: this.nowFn(),
          serverPage: latestServer,
        };
        slot.lastError =
          errLike.message ?? 'This page changed in another tab or device. Review required.';
        this.emit(slot);
        this.resolveFlushWaiters(slot);
        return null;
      }

      if (!this.isEffectivelyOnline()) {
        slot.status = 'offline';
        slot.lastError = 'Offline — changes stored locally.';
        this.emit(slot);
        this.resolveFlushWaiters(slot);
        return null;
      }

      const errMessage =
        error &&
        typeof error === 'object' &&
        'message' in error &&
        typeof error.message === 'string'
          ? error.message
          : 'Unable to save page changes.';

      if (isTransientSaveError(error) && slot.retryAttempt < this.maxRetries) {
        slot.retryAttempt += 1;
        slot.status = 'retrying';
        slot.lastError = errMessage;
        const delayMs = computeBackoffMs(
          slot.retryAttempt,
          this.retryBaseMs,
          this.retryCapMs,
          this.randomFn,
        );
        this.emit(slot);
        slot.retryTimer = setTimeout(() => {
          slot.retryTimer = null;
          if (!slot.disposed && slot.status !== 'conflict' && slot.pendingDoc) {
            if (!this.isEffectivelyOnline()) {
              slot.status = 'offline';
              this.emit(slot);
              return;
            }
            void this.executeSave(slot);
          }
        }, delayMs);
      } else {
        slot.status = 'error';
        slot.lastError = errMessage;
        this.emit(slot);
      }

      this.resolveFlushWaiters(slot);
      return null;
    }
  }

  private async persistDraft(slot: PageSlot, doc: TiptapDoc, seq: number): Promise<void> {
    const result = await this.draftStore.saveDraft({
      userId: this.userId,
      notebookId: this.notebookId,
      pageId: slot.pageId,
      title: slot.title,
      document: doc,
      documentVersion: slot.documentVersion,
      baseRevision: slot.serverRevision,
      localSequence: seq,
      updatedAt: this.nowFn(),
      syncStatus: slot.status === 'conflict' ? 'conflict' : 'unsynced',
    });

    if (slot.disposed) return;
    if (!result.ok) {
      slot.storageWarning = result.message;
      this.emit(slot);
    } else if (slot.storageWarning) {
      slot.storageWarning = null;
      this.emit(slot);
    }
  }

  private clearDebounce(slot: PageSlot): void {
    if (slot.debounceTimer) {
      clearTimeout(slot.debounceTimer);
      slot.debounceTimer = null;
    }
  }

  private clearTimers(slot: PageSlot): void {
    this.clearDebounce(slot);
    if (slot.retryTimer) {
      clearTimeout(slot.retryTimer);
      slot.retryTimer = null;
    }
  }

  private resolveFlushWaiters(slot: PageSlot): void {
    const waiters = slot.flushResolvers.splice(0, slot.flushResolvers.length);
    for (const resolve of waiters) resolve();
  }

  private emit(slot: PageSlot): void {
    this.onStateChange?.(this.toSnapshot(slot));
  }

  private toSnapshot(slot: PageSlot): PageSaveSnapshot {
    return {
      pageId: slot.pageId,
      status: slot.status,
      serverRevision: slot.serverRevision,
      localSequence: slot.localSequence,
      lastSavedAt: slot.lastSavedAt,
      lastError: slot.lastError,
      retryAttempt: slot.retryAttempt,
      storageWarning: slot.storageWarning,
      conflict: slot.conflict,
      hasUnsavedChanges: this.slotHasUnsavedChanges(slot),
    };
  }
}
