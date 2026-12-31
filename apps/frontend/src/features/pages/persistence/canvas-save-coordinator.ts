import type { PageObject, SyncPageObjectsResponse } from '../objects/types';
import type { CanvasDraftStorageAdapter } from './canvas-draft-store';
import type { SaveErrorLike, SaveStatus } from './save-coordinator';

const DEFAULT_RETRY_BASE_MS = 1000;
const DEFAULT_RETRY_CAP_MS = 15_000;
const DEFAULT_MAX_RETRIES = 4;

function fingerprintObjects(objects: unknown): string {
  try {
    return JSON.stringify(objects);
  } catch {
    return '';
  }
}

function isTransientSaveError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return true;
  const status = (error as SaveErrorLike).statusCode;
  if (typeof status !== 'number') return true;
  if (status === 409) return false;
  if (status === 408 || status === 429) return true;
  return status >= 500;
}

function isConflictError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as SaveErrorLike;
  return err.statusCode === 409 || err.code === 'CONFLICT';
}

function computeBackoffMs(
  attempt: number,
  baseMs = DEFAULT_RETRY_BASE_MS,
  capMs = DEFAULT_RETRY_CAP_MS,
  randomFn: () => number = Math.random,
): number {
  const exp = Math.min(capMs, baseMs * 2 ** Math.max(0, attempt - 1));
  const jitter = Math.round(exp * 0.25 * randomFn());
  return Math.min(capMs, exp + jitter);
}

export interface CanvasConflictState {
  pageId: string;
  expectedCanvasRevision: number;
  currentCanvasRevision: number;
  localObjects: PageObject[];
  serverObjects: PageObject[];
}

export interface CanvasSaveSnapshot {
  pageId: string;
  status: SaveStatus;
  canvasRevision: number;
  localSequence: number;
  lastSavedAt: string | null;
  lastError: string | null;
  retryAttempt: number;
  conflict: CanvasConflictState | null;
  hasUnsavedChanges: boolean;
}

export interface CanvasSaveCoordinatorOptions {
  userId: string;
  notebookId: string;
  draftStore: CanvasDraftStorageAdapter;
  syncToServer: (
    pageId: string,
    objects: PageObject[],
    expectedCanvasRevision: number,
  ) => Promise<SyncPageObjectsResponse>;
  fetchServerObjects: (pageId: string) => Promise<PageObject[]>;
  debounceMs?: number;
  retryBaseMs?: number;
  retryCapMs?: number;
  maxRetries?: number;
  isOnline?: () => boolean;
  onStateChange?: (snapshot: CanvasSaveSnapshot) => void;
  onSynced?: (pageId: string, res: SyncPageObjectsResponse) => void;
  now?: () => string;
  random?: () => number;
}

interface CanvasSlot {
  pageId: string;
  canvasRevision: number;
  localSequence: number;
  lastSavedSequence: number;
  lastSavedFingerprint: string;
  pendingObjects: PageObject[] | null;
  pendingFingerprint: string | null;
  pendingSequence: number;
  inFlight: boolean;
  status: SaveStatus;
  lastSavedAt: string | null;
  lastError: string | null;
  retryAttempt: number;
  conflict: CanvasConflictState | null;
  debounceTimer: ReturnType<typeof setTimeout> | null;
  retryTimer: ReturnType<typeof setTimeout> | null;
  flushResolvers: Array<() => void>;
  disposed: boolean;
}

export class CanvasSaveCoordinator {
  private readonly options: CanvasSaveCoordinatorOptions;
  private readonly slots = new Map<string, CanvasSlot>();
  private readonly debounceMs: number;
  private readonly retryBaseMs: number;
  private readonly retryCapMs: number;
  private readonly maxRetries: number;
  private readonly isOnlineFn: () => boolean;
  private readonly nowFn: () => string;
  private readonly randomFn: () => number;
  private online: boolean;

  constructor(options: CanvasSaveCoordinatorOptions) {
    this.options = options;
    this.debounceMs = options.debounceMs ?? 950;
    this.retryBaseMs = options.retryBaseMs ?? DEFAULT_RETRY_BASE_MS;
    this.retryCapMs = options.retryCapMs ?? DEFAULT_RETRY_CAP_MS;
    this.maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
    this.isOnlineFn =
      options.isOnline ?? (() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
    this.nowFn = options.now ?? (() => new Date().toISOString());
    this.randomFn = options.random ?? Math.random;
    this.online = this.isOnlineFn();
  }

  registerPage(
    pageId: string,
    canvasRevision: number,
    initialObjects: PageObject[],
  ): CanvasSaveSnapshot {
    const existing = this.slots.get(pageId);
    if (existing) {
      if (!existing.pendingObjects && !existing.inFlight) {
        existing.canvasRevision = canvasRevision;
        existing.lastSavedFingerprint = fingerprintObjects(initialObjects);
      }
      return this.toSnapshot(existing);
    }

    const slot: CanvasSlot = {
      pageId,
      canvasRevision,
      localSequence: 0,
      lastSavedSequence: 0,
      lastSavedFingerprint: fingerprintObjects(initialObjects),
      pendingObjects: null,
      pendingFingerprint: null,
      pendingSequence: 0,
      inFlight: false,
      status: this.online ? 'idle' : 'offline',
      lastSavedAt: null,
      lastError: null,
      retryAttempt: 0,
      conflict: null,
      debounceTimer: null,
      retryTimer: null,
      flushResolvers: [],
      disposed: false,
    };
    this.slots.set(pageId, slot);
    return this.toSnapshot(slot);
  }

  getSnapshot(pageId: string): CanvasSaveSnapshot | null {
    const slot = this.slots.get(pageId);
    return slot ? this.toSnapshot(slot) : null;
  }

  syncServerRevision(pageId: string, canvasRevision: number, objects?: PageObject[]): void {
    const slot = this.slots.get(pageId);
    if (!slot) return;
    slot.canvasRevision = canvasRevision;
    if (objects) {
      slot.lastSavedFingerprint = fingerprintObjects(objects);
    }
    this.emit(slot);
  }

  enqueueChange(pageId: string, objects: PageObject[]): CanvasSaveSnapshot {
    const slot = this.slots.get(pageId) ?? this.createFallbackSlot(pageId);
    const fp = fingerprintObjects(objects);
    if (
      fp === slot.lastSavedFingerprint &&
      !slot.pendingObjects &&
      !slot.inFlight &&
      slot.status !== 'conflict'
    ) {
      return this.toSnapshot(slot);
    }

    slot.localSequence += 1;
    slot.pendingObjects = objects;
    slot.pendingFingerprint = fp;
    slot.pendingSequence = slot.localSequence;
    slot.lastError = null;
    slot.retryAttempt = 0;
    if (slot.retryTimer) {
      clearTimeout(slot.retryTimer);
      slot.retryTimer = null;
    }

    if (slot.status !== 'conflict') {
      slot.status = this.online ? 'dirty' : 'offline';
    }
    this.emit(slot);

    const seq = slot.localSequence;
    void this.options.draftStore.saveDraft({
      userId: this.options.userId,
      notebookId: this.options.notebookId,
      pageId,
      objects,
      baseCanvasRevision: slot.canvasRevision,
      localSequence: seq,
      updatedAt: this.nowFn(),
      syncStatus: slot.status === 'conflict' ? 'conflict' : 'unsynced',
    });

    if (slot.status === 'conflict') {
      return this.toSnapshot(slot);
    }

    if (slot.debounceTimer) {
      clearTimeout(slot.debounceTimer);
    }
    if (this.online) {
      slot.debounceTimer = setTimeout(() => {
        slot.debounceTimer = null;
        void this.tryDispatch(pageId);
      }, this.debounceMs);
    }

    return this.toSnapshot(slot);
  }

  async flushPage(pageId: string): Promise<CanvasSaveSnapshot | null> {
    const slot = this.slots.get(pageId);
    if (!slot || slot.disposed) return null;
    if (slot.debounceTimer) {
      clearTimeout(slot.debounceTimer);
      slot.debounceTimer = null;
    }
    if (slot.retryTimer) {
      clearTimeout(slot.retryTimer);
      slot.retryTimer = null;
    }
    if (slot.status === 'conflict') {
      return this.toSnapshot(slot);
    }
    if (!this.online) {
      if (slot.pendingObjects) {
        slot.status = 'offline';
        this.emit(slot);
      }
      return this.toSnapshot(slot);
    }

    if (slot.pendingObjects && !slot.inFlight) {
      await this.tryDispatch(pageId);
    }
    if (slot.inFlight) {
      await new Promise<void>((resolve) => slot.flushResolvers.push(resolve));
    }
    return this.toSnapshot(slot);
  }

  setOnline(online: boolean): void {
    this.online = online;
    for (const slot of this.slots.values()) {
      if (slot.disposed || slot.status === 'conflict') continue;
      if (!online) {
        if (slot.debounceTimer) {
          clearTimeout(slot.debounceTimer);
          slot.debounceTimer = null;
        }
        if (slot.retryTimer) {
          clearTimeout(slot.retryTimer);
          slot.retryTimer = null;
        }
        if (slot.pendingObjects || slot.inFlight) {
          slot.status = 'offline';
          this.emit(slot);
        }
      } else if (slot.pendingObjects && !slot.inFlight) {
        slot.retryAttempt = 0;
        slot.status = 'dirty';
        this.emit(slot);
        void this.tryDispatch(slot.pageId);
      } else if (slot.status === 'offline') {
        slot.status = 'idle';
        this.emit(slot);
      }
    }
  }

  async resolveKeepLocal(
    pageId: string,
    latestServerRevision: number,
  ): Promise<SyncPageObjectsResponse | null> {
    const slot = this.slots.get(pageId);
    if (!slot || !slot.conflict) return null;
    slot.canvasRevision = latestServerRevision;
    slot.pendingObjects = slot.conflict.localObjects;
    slot.pendingFingerprint = fingerprintObjects(slot.conflict.localObjects);
    slot.pendingSequence = slot.localSequence;
    slot.conflict = null;
    slot.status = 'dirty';
    this.emit(slot);
    await this.tryDispatch(pageId);
    const current = this.slots.get(pageId);
    if (current && current.status === 'saved') {
      return {
        canvasRevision: current.canvasRevision,
        objects: current.pendingObjects ?? [],
      };
    }
    return null;
  }

  async resolveKeepServer(pageId: string, serverRevision: number, serverObjects: PageObject[]) {
    const slot = this.slots.get(pageId);
    if (!slot) return;
    slot.conflict = null;
    slot.pendingObjects = null;
    slot.pendingFingerprint = null;
    slot.canvasRevision = serverRevision;
    slot.lastSavedFingerprint = fingerprintObjects(serverObjects);
    slot.lastSavedSequence = slot.localSequence;
    slot.status = 'saved';
    slot.lastError = null;
    await this.options.draftStore.deleteDraft(this.options.userId, this.options.notebookId, pageId);
    this.emit(slot);
  }

  disposePage(pageId: string): void {
    const slot = this.slots.get(pageId);
    if (!slot) return;
    slot.disposed = true;
    if (slot.debounceTimer) clearTimeout(slot.debounceTimer);
    if (slot.retryTimer) clearTimeout(slot.retryTimer);
    this.resolveFlushers(slot);
    this.slots.delete(pageId);
  }

  dispose(): void {
    for (const pageId of Array.from(this.slots.keys())) {
      this.disposePage(pageId);
    }
  }

  private async tryDispatch(pageId: string): Promise<void> {
    const slot = this.slots.get(pageId);
    if (!slot || slot.disposed || slot.inFlight || !slot.pendingObjects) return;
    if (!this.online) {
      slot.status = 'offline';
      this.emit(slot);
      return;
    }

    const objectsToSave = slot.pendingObjects;
    const fpToSave = slot.pendingFingerprint ?? fingerprintObjects(objectsToSave);
    const seqToSave = slot.pendingSequence;
    const expectedRev = slot.canvasRevision;

    slot.inFlight = true;
    slot.status = 'saving';
    slot.lastError = null;
    this.emit(slot);

    try {
      const res = await this.options.syncToServer(pageId, objectsToSave, expectedRev);
      if (slot.disposed) return;

      slot.inFlight = false;
      slot.canvasRevision = res.canvasRevision;
      slot.lastSavedAt = this.nowFn();
      slot.lastSavedFingerprint = fpToSave;
      slot.lastSavedSequence = Math.max(slot.lastSavedSequence, seqToSave);
      slot.retryAttempt = 0;

      await this.options.draftStore.markDraftSynced(
        this.options.userId,
        this.options.notebookId,
        pageId,
        seqToSave,
        res.canvasRevision,
      );

      this.options.onSynced?.(pageId, res);

      if (slot.pendingSequence > seqToSave) {
        this.emit(slot);
        void this.tryDispatch(pageId);
        return;
      }

      slot.pendingObjects = null;
      slot.pendingFingerprint = null;
      slot.status = 'saved';
      this.emit(slot);
      this.resolveFlushers(slot);
    } catch (error) {
      if (slot.disposed) return;
      slot.inFlight = false;

      if (isConflictError(error)) {
        const err = error as { metadata?: Record<string, unknown>; message?: string };
        const currentRev =
          typeof err.metadata?.currentCanvasRevision === 'number'
            ? err.metadata.currentCanvasRevision
            : expectedRev + 1;
        let serverObjects: PageObject[] = Array.isArray(err.metadata?.serverObjects)
          ? (err.metadata.serverObjects as PageObject[])
          : [];
        if (serverObjects.length === 0) {
          serverObjects = await this.options.fetchServerObjects(pageId).catch(() => []);
        }
        slot.status = 'conflict';
        slot.conflict = {
          pageId,
          expectedCanvasRevision: expectedRev,
          currentCanvasRevision: currentRev,
          localObjects: objectsToSave,
          serverObjects,
        };
        slot.lastError = err.message ?? 'Canvas conflict detected.';
        await this.options.draftStore.markDraftConflict(
          this.options.userId,
          this.options.notebookId,
          pageId,
          seqToSave,
        );
        this.emit(slot);
        this.resolveFlushers(slot);
        return;
      }

      const msg = error instanceof Error ? error.message : 'Unable to save canvas changes.';
      if (!this.online) {
        slot.status = 'offline';
        slot.lastError = msg;
        this.emit(slot);
        this.resolveFlushers(slot);
        return;
      }

      if (isTransientSaveError(error) && slot.retryAttempt < this.maxRetries) {
        slot.retryAttempt += 1;
        slot.status = 'retrying';
        slot.lastError = msg;
        this.emit(slot);
        const delay = computeBackoffMs(
          slot.retryAttempt,
          this.retryBaseMs,
          this.retryCapMs,
          this.randomFn,
        );
        slot.retryTimer = setTimeout(() => {
          slot.retryTimer = null;
          void this.tryDispatch(pageId);
        }, delay);
        return;
      }

      slot.status = 'error';
      slot.lastError = msg;
      this.emit(slot);
      this.resolveFlushers(slot);
    }
  }

  private createFallbackSlot(pageId: string): CanvasSlot {
    const slot: CanvasSlot = {
      pageId,
      canvasRevision: 1,
      localSequence: 0,
      lastSavedSequence: 0,
      lastSavedFingerprint: '',
      pendingObjects: null,
      pendingFingerprint: null,
      pendingSequence: 0,
      inFlight: false,
      status: this.online ? 'idle' : 'offline',
      lastSavedAt: null,
      lastError: null,
      retryAttempt: 0,
      conflict: null,
      debounceTimer: null,
      retryTimer: null,
      flushResolvers: [],
      disposed: false,
    };
    this.slots.set(pageId, slot);
    return slot;
  }

  private resolveFlushers(slot: CanvasSlot): void {
    const resolvers = slot.flushResolvers.splice(0, slot.flushResolvers.length);
    for (const resolve of resolvers) resolve();
  }

  private emit(slot: CanvasSlot): void {
    this.options.onStateChange?.(this.toSnapshot(slot));
  }

  private toSnapshot(slot: CanvasSlot): CanvasSaveSnapshot {
    return {
      pageId: slot.pageId,
      status: slot.status,
      canvasRevision: slot.canvasRevision,
      localSequence: slot.localSequence,
      lastSavedAt: slot.lastSavedAt,
      lastError: slot.lastError,
      retryAttempt: slot.retryAttempt,
      conflict: slot.conflict,
      hasUnsavedChanges:
        slot.pendingObjects !== null || slot.inFlight || slot.status === 'conflict',
    };
  }
}
