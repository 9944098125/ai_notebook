import type { PageObject } from '../objects/types';
import type { DraftResult, DraftStorageErrorReason, DraftSyncStatus } from './draft-store';

export const CANVAS_DRAFT_DB_NAME = 'souvenir-canvas-drafts-v1';
export const CANVAS_DRAFT_DB_VERSION = 1;
export const CANVAS_DRAFT_STORE_NAME = 'canvasDrafts';

export interface CanvasDraftRecord {
  key: string;
  userId: string;
  notebookId: string;
  pageId: string;
  objects: PageObject[];
  baseCanvasRevision: number;
  localSequence: number;
  updatedAt: string;
  syncStatus: DraftSyncStatus;
  syncedAt?: string;
}

export interface CanvasDraftStorageAdapter {
  saveDraft(record: Omit<CanvasDraftRecord, 'key'>): Promise<DraftResult<CanvasDraftRecord>>;
  getDraft(
    userId: string,
    notebookId: string,
    pageId: string,
  ): Promise<DraftResult<CanvasDraftRecord | null>>;
  markDraftSynced(
    userId: string,
    notebookId: string,
    pageId: string,
    upToSequence: number,
    newCanvasRevision: number,
  ): Promise<DraftResult<boolean>>;
  markDraftConflict(
    userId: string,
    notebookId: string,
    pageId: string,
    upToSequence: number,
  ): Promise<DraftResult<boolean>>;
  deleteDraft(userId: string, notebookId: string, pageId: string): Promise<DraftResult<void>>;
  listUnsyncedForUser(userId: string): Promise<DraftResult<CanvasDraftRecord[]>>;
}

export function buildCanvasDraftKey(userId: string, notebookId: string, pageId: string): string {
  return `${userId}:${notebookId}:${pageId}`;
}

export function isValidCanvasDraftRecord(
  raw: unknown,
  expectedUserId?: string,
  expectedNotebookId?: string,
  expectedPageId?: string,
): raw is CanvasDraftRecord {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return false;
  const r = raw as Record<string, unknown>;
  if (
    typeof r.key !== 'string' ||
    typeof r.userId !== 'string' ||
    !r.userId ||
    typeof r.notebookId !== 'string' ||
    !r.notebookId ||
    typeof r.pageId !== 'string' ||
    !r.pageId ||
    !Array.isArray(r.objects) ||
    typeof r.baseCanvasRevision !== 'number' ||
    !Number.isInteger(r.baseCanvasRevision) ||
    r.baseCanvasRevision < 1 ||
    typeof r.localSequence !== 'number' ||
    !Number.isInteger(r.localSequence) ||
    r.localSequence < 1 ||
    typeof r.updatedAt !== 'string' ||
    (r.syncStatus !== 'unsynced' && r.syncStatus !== 'synced' && r.syncStatus !== 'conflict')
  ) {
    return false;
  }
  if (expectedUserId !== undefined && r.userId !== expectedUserId) return false;
  if (expectedNotebookId !== undefined && r.notebookId !== expectedNotebookId) return false;
  if (expectedPageId !== undefined && r.pageId !== expectedPageId) return false;
  return true;
}

function classifyStorageError(err: unknown): { reason: DraftStorageErrorReason; message: string } {
  const name =
    typeof err === 'object' && err !== null && 'name' in err
      ? String((err as { name?: unknown }).name)
      : '';
  if (name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED') {
    return {
      reason: 'quota_exceeded',
      message: 'Local browser storage is full. Save to the server when online.',
    };
  }
  return {
    reason: 'transaction_failed',
    message: 'Could not persist local canvas recovery draft.',
  };
}

export class IndexedDbCanvasDraftStore implements CanvasDraftStorageAdapter {
  private dbPromise: Promise<IDBDatabase> | null = null;

  private isSupported(): boolean {
    return typeof indexedDB !== 'undefined' && indexedDB !== null;
  }

  private open(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;
    if (!this.isSupported()) {
      return Promise.reject(new Error('IndexedDB unavailable'));
    }

    this.dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      let req: IDBOpenDBRequest;
      try {
        req = indexedDB.open(CANVAS_DRAFT_DB_NAME, CANVAS_DRAFT_DB_VERSION);
      } catch (err) {
        this.dbPromise = null;
        reject(err);
        return;
      }

      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(CANVAS_DRAFT_STORE_NAME)) {
          const store = db.createObjectStore(CANVAS_DRAFT_STORE_NAME, { keyPath: 'key' });
          store.createIndex('byUser', 'userId', { unique: false });
          store.createIndex('byNotebook', ['userId', 'notebookId'], { unique: false });
        }
      };

      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          db.close();
          this.dbPromise = null;
        };
        resolve(db);
      };

      req.onerror = () => {
        this.dbPromise = null;
        reject(req.error ?? new Error('Failed to open canvas draft database'));
      };

      req.onblocked = () => {
        this.dbPromise = null;
        reject(new Error('Canvas draft database upgrade blocked'));
      };
    });

    return this.dbPromise;
  }

  private async withDb<T>(
    mode: IDBTransactionMode,
    fn: (store: IDBObjectStore) => Promise<T>,
  ): Promise<DraftResult<T>> {
    if (!this.isSupported()) {
      return {
        ok: false,
        reason: 'unavailable',
        message: 'Local canvas draft storage is unavailable.',
      };
    }

    let db: IDBDatabase;
    try {
      db = await this.open();
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      return {
        ok: false,
        reason: name === 'VersionError' ? 'upgrade_failed' : 'unavailable',
        message: 'Could not open local canvas draft storage.',
      };
    }

    try {
      const tx = db.transaction(CANVAS_DRAFT_STORE_NAME, mode);
      const store = tx.objectStore(CANVAS_DRAFT_STORE_NAME);
      const value = await fn(store);
      return { ok: true, value };
    } catch (err) {
      const classified = classifyStorageError(err);
      return { ok: false, ...classified };
    }
  }

  private reqToPromise<T>(request: IDBRequest<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
    });
  }

  saveDraft(record: Omit<CanvasDraftRecord, 'key'>): Promise<DraftResult<CanvasDraftRecord>> {
    const full: CanvasDraftRecord = {
      ...record,
      key: buildCanvasDraftKey(record.userId, record.notebookId, record.pageId),
    };
    return this.withDb('readwrite', async (store) => {
      const existing = await this.reqToPromise(store.get(full.key));
      if (
        isValidCanvasDraftRecord(existing, record.userId, record.notebookId, record.pageId) &&
        existing.localSequence > full.localSequence
      ) {
        return existing;
      }
      await this.reqToPromise(store.put(full));
      return full;
    });
  }

  getDraft(
    userId: string,
    notebookId: string,
    pageId: string,
  ): Promise<DraftResult<CanvasDraftRecord | null>> {
    const key = buildCanvasDraftKey(userId, notebookId, pageId);
    return this.withDb('readwrite', async (store) => {
      const raw = await this.reqToPromise(store.get(key));
      if (raw === undefined || raw === null) return null;
      if (!isValidCanvasDraftRecord(raw, userId, notebookId, pageId)) {
        await this.reqToPromise(store.delete(key));
        return null;
      }
      return raw;
    });
  }

  markDraftSynced(
    userId: string,
    notebookId: string,
    pageId: string,
    upToSequence: number,
    newCanvasRevision: number,
  ): Promise<DraftResult<boolean>> {
    const key = buildCanvasDraftKey(userId, notebookId, pageId);
    return this.withDb('readwrite', async (store) => {
      const raw = await this.reqToPromise(store.get(key));
      if (!isValidCanvasDraftRecord(raw, userId, notebookId, pageId)) return false;
      if (raw.localSequence > upToSequence) {
        const updated: CanvasDraftRecord = { ...raw, baseCanvasRevision: newCanvasRevision };
        await this.reqToPromise(store.put(updated));
        return false;
      }
      const synced: CanvasDraftRecord = {
        ...raw,
        baseCanvasRevision: newCanvasRevision,
        syncStatus: 'synced',
        syncedAt: new Date().toISOString(),
      };
      await this.reqToPromise(store.put(synced));
      return true;
    });
  }

  markDraftConflict(
    userId: string,
    notebookId: string,
    pageId: string,
    upToSequence: number,
  ): Promise<DraftResult<boolean>> {
    const key = buildCanvasDraftKey(userId, notebookId, pageId);
    return this.withDb('readwrite', async (store) => {
      const raw = await this.reqToPromise(store.get(key));
      if (!isValidCanvasDraftRecord(raw, userId, notebookId, pageId)) return false;
      if (raw.localSequence > upToSequence) return false;
      await this.reqToPromise(store.put({ ...raw, syncStatus: 'conflict' }));
      return true;
    });
  }

  deleteDraft(userId: string, notebookId: string, pageId: string): Promise<DraftResult<void>> {
    const key = buildCanvasDraftKey(userId, notebookId, pageId);
    return this.withDb('readwrite', async (store) => {
      await this.reqToPromise(store.delete(key));
    });
  }

  listUnsyncedForUser(userId: string): Promise<DraftResult<CanvasDraftRecord[]>> {
    return this.withDb('readonly', async (store) => {
      const idx = store.index('byUser');
      const all = await this.reqToPromise(idx.getAll(userId));
      return all.filter(
        (item): item is CanvasDraftRecord =>
          isValidCanvasDraftRecord(item, userId) && item.syncStatus !== 'synced',
      );
    });
  }
}

export class MemoryCanvasDraftStore implements CanvasDraftStorageAdapter {
  private readonly store = new Map<string, CanvasDraftRecord>();

  async saveDraft(record: Omit<CanvasDraftRecord, 'key'>): Promise<DraftResult<CanvasDraftRecord>> {
    const key = buildCanvasDraftKey(record.userId, record.notebookId, record.pageId);
    const full: CanvasDraftRecord = { ...record, key };
    const existing = this.store.get(key);
    if (existing && existing.localSequence > full.localSequence) {
      return { ok: true, value: existing };
    }
    this.store.set(key, full);
    return { ok: true, value: full };
  }

  async getDraft(
    userId: string,
    notebookId: string,
    pageId: string,
  ): Promise<DraftResult<CanvasDraftRecord | null>> {
    const key = buildCanvasDraftKey(userId, notebookId, pageId);
    const found = this.store.get(key);
    if (!found || !isValidCanvasDraftRecord(found, userId, notebookId, pageId)) {
      return { ok: true, value: null };
    }
    return { ok: true, value: found };
  }

  async markDraftSynced(
    userId: string,
    notebookId: string,
    pageId: string,
    upToSequence: number,
    newCanvasRevision: number,
  ): Promise<DraftResult<boolean>> {
    const key = buildCanvasDraftKey(userId, notebookId, pageId);
    const existing = this.store.get(key);
    if (!existing) return { ok: true, value: false };
    if (existing.localSequence > upToSequence) {
      this.store.set(key, { ...existing, baseCanvasRevision: newCanvasRevision });
      return { ok: true, value: false };
    }
    this.store.set(key, {
      ...existing,
      baseCanvasRevision: newCanvasRevision,
      syncStatus: 'synced',
      syncedAt: new Date().toISOString(),
    });
    return { ok: true, value: true };
  }

  async markDraftConflict(
    userId: string,
    notebookId: string,
    pageId: string,
    upToSequence: number,
  ): Promise<DraftResult<boolean>> {
    const key = buildCanvasDraftKey(userId, notebookId, pageId);
    const existing = this.store.get(key);
    if (!existing || existing.localSequence > upToSequence) return { ok: true, value: false };
    this.store.set(key, { ...existing, syncStatus: 'conflict' });
    return { ok: true, value: true };
  }

  async deleteDraft(
    userId: string,
    notebookId: string,
    pageId: string,
  ): Promise<DraftResult<void>> {
    this.store.delete(buildCanvasDraftKey(userId, notebookId, pageId));
    return { ok: true, value: undefined };
  }

  async listUnsyncedForUser(userId: string): Promise<DraftResult<CanvasDraftRecord[]>> {
    const items = Array.from(this.store.values()).filter(
      (r) => r.userId === userId && r.syncStatus !== 'synced',
    );
    return { ok: true, value: items };
  }
}

let browserCanvasDraftStore: IndexedDbCanvasDraftStore | null = null;

export function getBrowserCanvasDraftStore(): IndexedDbCanvasDraftStore {
  if (!browserCanvasDraftStore) {
    browserCanvasDraftStore = new IndexedDbCanvasDraftStore();
  }
  return browserCanvasDraftStore;
}
