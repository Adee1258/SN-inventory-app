/**
 * Zero-SQL Offline Cache & Outbox Queue (IndexedDB)
 *
 * - Caches successful GET responses so any client PC can read items, customers,
 *   suppliers, inventory, dashboard, and ledgers offline without MySQL installed.
 * - Queues POST / PUT / PATCH / DELETE mutations when offline, and flushes them
 *   in strict FIFO order as soon as internet / cloud returns.
 */

export interface OfflineQueueItem {
  id: string;
  tempId?: number;
  endpoint: string;
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: string;
  createdAt: string;
  status: 'PENDING' | 'FAILED';
  lastError?: string;
}

const DB_NAME = 'sn_erp_offline_db';
const DB_VERSION = 1;
const CACHE_STORE = 'api_cache';
const OUTBOX_STORE = 'offline_outbox';
const ID_MAP_KEY = 'sn_erp_offline_id_map';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(CACHE_STORE)) {
        db.createObjectStore(CACHE_STORE, { keyPath: 'endpoint' });
      }
      if (!db.objectStoreNames.contains(OUTBOX_STORE)) {
        db.createObjectStore(OUTBOX_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
  return dbPromise;
}

export async function saveCachedResponse(endpoint: string, data: unknown): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(CACHE_STORE, 'readwrite');
      tx.objectStore(CACHE_STORE).put({
        endpoint,
        data,
        updatedAt: new Date().toISOString(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Non-fatal: cache write failure should never break online flow
  }
}

export async function getCachedResponse<T>(endpoint: string): Promise<T | null> {
  try {
    const db = await openDb();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(CACHE_STORE, 'readonly');
      const req = tx.objectStore(CACHE_STORE).get(endpoint);
      req.onsuccess = () => {
        const record = req.result as { data?: T } | undefined;
        resolve(record && 'data' in record ? (record.data as T) : null);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

function notifyQueueChanged(count: number): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('erp_offline_queue_changed', { detail: count }));
  }
}

export async function getOfflineQueue(): Promise<OfflineQueueItem[]> {
  try {
    const db = await openDb();
    const items = await new Promise<OfflineQueueItem[]>((resolve, reject) => {
      const tx = db.transaction(OUTBOX_STORE, 'readonly');
      const req = tx.objectStore(OUTBOX_STORE).getAll();
      req.onsuccess = () => resolve((req.result as OfflineQueueItem[]) || []);
      req.onerror = () => reject(req.error);
    });
    return items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  } catch {
    return [];
  }
}

export async function getOfflinePendingCount(): Promise<number> {
  const queue = await getOfflineQueue();
  return queue.filter((q) => q.status === 'PENDING').length;
}

export async function enqueueOfflineMutation(
  endpoint: string,
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  body?: string
): Promise<{ item: OfflineQueueItem; optimisticResponse: Record<string, unknown> }> {
  const now = Date.now();
  const tempId = -now;
  const item: OfflineQueueItem = {
    id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
    tempId,
    endpoint,
    method,
    body,
    createdAt: new Date(now).toISOString(),
    status: 'PENDING',
  };

  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(OUTBOX_STORE, 'readwrite');
    tx.objectStore(OUTBOX_STORE).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  const pendingCount = await getOfflinePendingCount();
  notifyQueueChanged(pendingCount);

  let parsedBody: Record<string, unknown> = {};
  if (body) {
    try {
      parsedBody = JSON.parse(body) as Record<string, unknown>;
    } catch {
      parsedBody = {};
    }
  }

  const shortRef = `OFFLINE-${String(now).slice(-6)}`;
  const optimisticResponse: Record<string, unknown> = {
    ...parsedBody,
    id: tempId,
    invoiceNumber: shortRef,
    receiptNumber: shortRef,
    voucherNumber: shortRef,
    offlineQueued: true,
    success: true,
    message: 'Saved offline — will auto-sync when internet returns',
  };

  return { item, optimisticResponse };
}

export async function removeOfflineQueueItem(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(OUTBOX_STORE, 'readwrite');
    tx.objectStore(OUTBOX_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  const pendingCount = await getOfflinePendingCount();
  notifyQueueChanged(pendingCount);
}

export async function markOfflineQueueItemFailed(id: string, errorMsg: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(OUTBOX_STORE, 'readwrite');
    const store = tx.objectStore(OUTBOX_STORE);
    const getReq = store.get(id);
    getReq.onsuccess = () => {
      const existing = getReq.result as OfflineQueueItem | undefined;
      if (existing) {
        existing.status = 'FAILED';
        existing.lastError = errorMsg;
        store.put(existing);
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  const pendingCount = await getOfflinePendingCount();
  notifyQueueChanged(pendingCount);
}

export function loadTempIdMap(): Record<string, number> {
  try {
    const raw = localStorage.getItem(ID_MAP_KEY);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

export function saveTempIdMapping(tempId: number, realId: number): void {
  try {
    const map = loadTempIdMap();
    map[String(tempId)] = realId;
    localStorage.setItem(ID_MAP_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function resolveTempIdsInBody(body: string | undefined, idMap: Record<string, number>): string | undefined {
  if (!body || Object.keys(idMap).length === 0) return body;
  try {
    const parsed = JSON.parse(body);
    const replaceRecursive = (val: unknown): unknown => {
      if (typeof val === 'number' && val < 0 && String(val) in idMap) {
        return idMap[String(val)];
      }
      if (Array.isArray(val)) return val.map(replaceRecursive);
      if (val && typeof val === 'object') {
        const out: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
          out[k] = replaceRecursive(v);
        }
        return out;
      }
      return val;
    };
    return JSON.stringify(replaceRecursive(parsed));
  } catch {
    return body;
  }
}
