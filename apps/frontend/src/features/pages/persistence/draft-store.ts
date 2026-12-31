import type { TiptapDoc } from '../editor/types';

export const DRAFT_DB_NAME = 'souvenir-drafts-v1';
export const DRAFT_DB_VERSION = 1;
export const DRAFT_STORE_NAME = 'pageDrafts';

export type DraftSyncStatus = 'unsynced' | 'synced' | 'conflict';

export type DraftStorageErrorReason =
  'unavailable' | 'quota_exceeded' | 'upgrade_failed' | 'transaction_failed' | 'corrupt_record';

export interface PageDraftRecord {
  key: string;
  userId: string;
  notebookId: string;
  pageId: string;
  title: string;
  document: TiptapDoc;
  documentVersion: number;
  baseRevision: number;
  localSequence: number;
  updatedAt: string;
  syncStatus: DraftSyncStatus;
  syncedAt?: string;
}

export type DraftResult<T> =
  { ok: true; value: T } | { ok: false; reason: DraftStorageErrorReason; message: string };

export interface DraftStorageAdapter {
  saveDraft(record: Omit<PageDraftRecord, 'key'>): Promise<DraftResult<PageDraftRecord>>;
  getDraft(
    userId: string,
    notebookId: string,
    pageId: string,
  ): Promise<DraftResult<PageDraftRecord | null>>;
  markDraftSynced(
    userId: string,
    notebookId: string,
    pageId: string,
    upToSequence: number,
    newServerRevision: number,
  ): Promise<DraftResult<boolean>>;
  markDraftConflict(
    userId: string,
    notebookId: string,
    pageId: string,
    upToSequence: number,
  ): Promise<DraftResult<boolean>>;
  deleteDraft(userId: string, notebookId: string, pageId: string): Promise<DraftResult<void>>;
  deleteNotebookDrafts(userId: string, notebookId: string): Promise<DraftResult<number>>;
  listUnsyncedForUser(userId: string): Promise<DraftResult<PageDraftRecord[]>>;
  clearSyncedDraftsForUser(userId: string): Promise<DraftResult<number>>;
  clearAllDraftsForUser(userId: string): Promise<DraftResult<number>>;
}

export function buildDraftKey(userId: string, notebookId: string, pageId: string): string {
  return `${userId}:${notebookId}:${pageId}`;
}

/**
 * Validates that a draft read from IndexedDB has the expected shape and belongs
 * to the requested user and page. Never throws on corrupt records.
 */
export function isValidDraftRecord(
  raw: unknown,
  expectedUserId?: string,
  expectedNotebookId?: string,
  expectedPageId?: string,
): raw is PageDraftRecord {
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
    typeof r.title !== 'string' ||
    typeof r.documentVersion !== 'number' ||
    !Number.isInteger(r.documentVersion) ||
    r.documentVersion < 1 ||
    typeof r.baseRevision !== 'number' ||
    !Number.isInteger(r.baseRevision) ||
    r.baseRevision < 1 ||
    typeof r.localSequence !== 'number' ||
    !Number.isInteger(r.localSequence) ||
    r.localSequence < 1 ||
    typeof r.updatedAt !== 'string' ||
    (r.syncStatus !== 'unsynced' && r.syncStatus !== 'synced' && r.syncStatus !== 'conflict')
  ) {
    return false;
  }

  const doc = r.document;
  if (
    typeof doc !== 'object' ||
    doc === null ||
    Array.isArray(doc) ||
    (doc as Record<string, unknown>).type !== 'doc' ||
    !Array.isArray((doc as Record<string, unknown>).content)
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
    message: 'Could not persist local recovery draft.',
  };
}

/**
 * Native IndexedDB draft adapter. Never stores auth tokens, cookies, or secrets.
 * All drafts are strictly scoped by authenticated `userId`.
 */
export class IndexedDbDraftStore implements DraftStorageAdapter {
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
        req = indexedDB.open(DRAFT_DB_NAME, DRAFT_DB_VERSION);
      } catch (err) {
        this.dbPromise = null;
        reject(err);
        return;
      }

      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(DRAFT_STORE_NAME)) {
          const store = db.createObjectStore(DRAFT_STORE_NAME, { keyPath: 'key' });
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
        reject(req.error ?? new Error('Failed to open draft database'));
      };

      req.onblocked = () => {
        this.dbPromise = null;
        reject(new Error('Draft database upgrade blocked'));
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
        message: 'Local draft storage is unavailable in this browser.',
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
        message: 'Could not open local draft storage.',
      };
    }

    try {
      const tx = db.transaction(DRAFT_STORE_NAME, mode);
      const store = tx.objectStore(DRAFT_STORE_NAME);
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

  saveDraft(record: Omit<PageDraftRecord, 'key'>): Promise<DraftResult<PageDraftRecord>> {
    const key = buildDraftKey(record.userId, record.notebookId, record.pageId);
    return this.withDb('readwrite', async (store) => {
      const existing = await this.reqToPromise<unknown>(store.get(key));
      if (
        isValidDraftRecord(existing, record.userId, record.notebookId, record.pageId) &&
        existing.localSequence > record.localSequence
      ) {
        // Never allow an older delayed write to clobber a newer draft snapshot.
        return existing;
      }
      const next: PageDraftRecord = {
        ...record,
        key,
        document: JSON.parse(JSON.stringify(record.document)) as TiptapDoc,
      };
      await this.reqToPromise(store.put(next));
      return next;
    });
  }

  getDraft(
    userId: string,
    notebookId: string,
    pageId: string,
  ): Promise<DraftResult<PageDraftRecord | null>> {
    const key = buildDraftKey(userId, notebookId, pageId);
    return this.withDb('readwrite', async (store) => {
      const raw = await this.reqToPromise<unknown>(store.get(key));
      if (raw === undefined || raw === null) return null;
      if (!isValidDraftRecord(raw, userId, notebookId, pageId)) {
        // Clean up corrupt or mismatched-user record defensively.
        await this.reqToPromise(store.delete(key)).catch(() => undefined);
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
    newServerRevision: number,
  ): Promise<DraftResult<boolean>> {
    const key = buildDraftKey(userId, notebookId, pageId);
    return this.withDb('readwrite', async (store) => {
      const raw = await this.reqToPromise<unknown>(store.get(key));
      if (!isValidDraftRecord(raw, userId, notebookId, pageId)) return false;
      if (raw.localSequence > upToSequence) {
        // Newer unsaved edits exist — do NOT delete them; update base revision cautiously only if matching.
        return false;
      }
      // Retention policy: compact by removing synchronized drafts immediately after server confirmation.
      void newServerRevision;
      await this.reqToPromise(store.delete(key));
      return true;
    });
  }

  markDraftConflict(
    userId: string,
    notebookId: string,
    pageId: string,
    upToSequence: number,
  ): Promise<DraftResult<boolean>> {
    const key = buildDraftKey(userId, notebookId, pageId);
    return this.withDb('readwrite', async (store) => {
      const raw = await this.reqToPromise<unknown>(store.get(key));
      if (!isValidDraftRecord(raw, userId, notebookId, pageId)) return false;
      if (raw.localSequence > upToSequence) return false;
      await this.reqToPromise(store.put({ ...raw, syncStatus: 'conflict' as const }));
      return true;
    });
  }

  deleteDraft(userId: string, notebookId: string, pageId: string): Promise<DraftResult<void>> {
    const key = buildDraftKey(userId, notebookId, pageId);
    return this.withDb('readwrite', async (store) => {
      const raw = await this.reqToPromise<unknown>(store.get(key));
      if (raw !== undefined && raw !== null && isValidDraftRecord(raw)) {
        if (raw.userId !== userId) return;
      }
      await this.reqToPromise(store.delete(key));
    });
  }

  deleteNotebookDrafts(userId: string, notebookId: string): Promise<DraftResult<number>> {
    return this.withDb('readwrite', async (store) => {
      const index = store.index('byNotebook');
      const keys = await this.reqToPromise<IDBValidKey[]>(index.getAllKeys([userId, notebookId]));
      for (const k of keys) {
        await this.reqToPromise(store.delete(k));
      }
      return keys.length;
    });
  }

  listUnsyncedForUser(userId: string): Promise<DraftResult<PageDraftRecord[]>> {
    return this.withDb('readonly', async (store) => {
      const index = store.index('byUser');
      const all = await this.reqToPromise<unknown[]>(index.getAll(userId));
      return all.filter(
        (item): item is PageDraftRecord =>
          isValidDraftRecord(item, userId) && item.syncStatus !== 'synced',
      );
    });
  }

  clearSyncedDraftsForUser(userId: string): Promise<DraftResult<number>> {
    return this.withDb('readwrite', async (store) => {
      const index = store.index('byUser');
      const all = await this.reqToPromise<unknown[]>(index.getAll(userId));
      let removed = 0;
      for (const item of all) {
        if (isValidDraftRecord(item, userId) && item.syncStatus === 'synced') {
          await this.reqToPromise(store.delete(item.key));
          removed += 1;
        }
      }
      return removed;
    });
  }

  clearAllDraftsForUser(userId: string): Promise<DraftResult<number>> {
    return this.withDb('readwrite', async (store) => {
      const index = store.index('byUser');
      const keys = await this.reqToPromise<IDBValidKey[]>(index.getAllKeys(userId));
      for (const k of keys) {
        await this.reqToPromise(store.delete(k));
      }
      return keys.length;
    });
  }
}

/**
 * In-memory DraftStorageAdapter for Node unit tests and non-browser environments.
 */
export class MemoryDraftStore implements DraftStorageAdapter {
  private readonly records = new Map<string, PageDraftRecord>();
  private failNextReason: DraftStorageErrorReason | null = null;

  injectFailure(reason: DraftStorageErrorReason | null): void {
    this.failNextReason = reason;
  }

  private checkFailure<T>(): DraftResult<T> | null {
    if (!this.failNextReason) return null;
    const reason = this.failNextReason;
    this.failNextReason = null;
    return { ok: false, reason, message: `Simulated draft failure: ${reason}` };
  }

  async saveDraft(record: Omit<PageDraftRecord, 'key'>): Promise<DraftResult<PageDraftRecord>> {
    const failed = this.checkFailure<PageDraftRecord>();
    if (failed) return failed;
    const key = buildDraftKey(record.userId, record.notebookId, record.pageId);
    const existing = this.records.get(key);
    if (existing && existing.localSequence > record.localSequence) {
      return { ok: true, value: existing };
    }
    const next: PageDraftRecord = {
      ...record,
      key,
      document: JSON.parse(JSON.stringify(record.document)) as TiptapDoc,
    };
    this.records.set(key, next);
    return { ok: true, value: next };
  }

  async getDraft(
    userId: string,
    notebookId: string,
    pageId: string,
  ): Promise<DraftResult<PageDraftRecord | null>> {
    const failed = this.checkFailure<PageDraftRecord | null>();
    if (failed) return failed;
    const key = buildDraftKey(userId, notebookId, pageId);
    const raw = this.records.get(key);
    if (!raw) return { ok: true, value: null };
    if (!isValidDraftRecord(raw, userId, notebookId, pageId)) {
      this.records.delete(key);
      return { ok: true, value: null };
    }
    return { ok: true, value: JSON.parse(JSON.stringify(raw)) as PageDraftRecord };
  }

  async markDraftSynced(
    userId: string,
    notebookId: string,
    pageId: string,
    upToSequence: number,
  ): Promise<DraftResult<boolean>> {
    const failed = this.checkFailure<boolean>();
    if (failed) return failed;
    const key = buildDraftKey(userId, notebookId, pageId);
    const raw = this.records.get(key);
    if (!raw || raw.userId !== userId || raw.localSequence > upToSequence) {
      return { ok: true, value: false };
    }
    this.records.delete(key);
    return { ok: true, value: true };
  }

  async markDraftConflict(
    userId: string,
    notebookId: string,
    pageId: string,
    upToSequence: number,
  ): Promise<DraftResult<boolean>> {
    const failed = this.checkFailure<boolean>();
    if (failed) return failed;
    const key = buildDraftKey(userId, notebookId, pageId);
    const raw = this.records.get(key);
    if (!raw || raw.userId !== userId || raw.localSequence > upToSequence) {
      return { ok: true, value: false };
    }
    this.records.set(key, { ...raw, syncStatus: 'conflict' });
    return { ok: true, value: true };
  }

  async deleteDraft(
    userId: string,
    notebookId: string,
    pageId: string,
  ): Promise<DraftResult<void>> {
    const failed = this.checkFailure<void>();
    if (failed) return failed;
    const key = buildDraftKey(userId, notebookId, pageId);
    const existing = this.records.get(key);
    if (existing && existing.userId !== userId) {
      return { ok: true, value: undefined };
    }
    this.records.delete(key);
    return { ok: true, value: undefined };
  }

  async deleteNotebookDrafts(userId: string, notebookId: string): Promise<DraftResult<number>> {
    let removed = 0;
    for (const [k, v] of this.records.entries()) {
      if (v.userId === userId && v.notebookId === notebookId) {
        this.records.delete(k);
        removed += 1;
      }
    }
    return { ok: true, value: removed };
  }

  async listUnsyncedForUser(userId: string): Promise<DraftResult<PageDraftRecord[]>> {
    const failed = this.checkFailure<PageDraftRecord[]>();
    if (failed) return failed;
    const out: PageDraftRecord[] = [];
    for (const v of this.records.values()) {
      if (v.userId === userId && v.syncStatus !== 'synced') {
        out.push(v);
      }
    }
    return { ok: true, value: out };
  }

  async clearSyncedDraftsForUser(userId: string): Promise<DraftResult<number>> {
    const failed = this.checkFailure<number>();
    if (failed) return failed;
    let removed = 0;
    for (const [k, v] of this.records.entries()) {
      if (v.userId === userId && v.syncStatus === 'synced') {
        this.records.delete(k);
        removed += 1;
      }
    }
    return { ok: true, value: removed };
  }

  async clearAllDraftsForUser(userId: string): Promise<DraftResult<number>> {
    let removed = 0;
    for (const [k, v] of this.records.entries()) {
      if (v.userId === userId) {
        this.records.delete(k);
        removed += 1;
      }
    }
    return { ok: true, value: removed };
  }

  /** Test helper to simulate corrupt records written to storage. */
  seedCorruptRecord(key: string, value: unknown): void {
    this.records.set(key, value as PageDraftRecord);
  }
}

let sharedBrowserStore: IndexedDbDraftStore | null = null;

export function getBrowserDraftStore(): IndexedDbDraftStore {
  if (!sharedBrowserStore) {
    sharedBrowserStore = new IndexedDbDraftStore();
  }
  return sharedBrowserStore;
}

/**
 * Removes ONLY synchronized drafts belonging to `userId` on logout.
 * Unsynchronized and conflict drafts are NEVER deleted on logout so offline
 * or failed-save work survives until the user signs back in.
 * Drafts remain isolated per `${userId}:${notebookId}:${pageId}` key.
 * IndexedDB failures are swallowed safely so logout never crashes.
 */
export async function cleanupSyncedUserDrafts(
  userId: string | null | undefined,
  adapter?: DraftStorageAdapter,
): Promise<void> {
  if (!userId) return;
  if (!adapter && typeof indexedDB === 'undefined') return;
  try {
    const store = adapter ?? getBrowserDraftStore();
    await store.clearSyncedDraftsForUser(userId);
  } catch {
    // Logout must never fail if browser storage is unavailable.
  }
}

/**
 * Counts unsynchronized or conflicting drafts belonging strictly to `userId`.
 * Never throws or exposes another user's drafts.
 */
export async function countUnsyncedLocalDrafts(
  userId: string | null | undefined,
  adapter?: DraftStorageAdapter,
): Promise<number> {
  if (!userId) return 0;
  if (!adapter && typeof indexedDB === 'undefined') return 0;
  try {
    const store = adapter ?? getBrowserDraftStore();
    const res = await store.listUnsyncedForUser(userId);
    return res.ok ? res.value.length : 0;
  } catch {
    return 0;
  }
}
