// API Client for Wholesale ERP Local / Cloud Node Server
import {
  enqueueOfflineMutation,
  getCachedResponse,
  getOfflinePendingCount,
  getOfflineQueue,
  loadTempIdMap,
  markOfflineQueueItemFailed,
  removeOfflineQueueItem,
  resolveTempIdsInBody,
  saveCachedResponse,
  saveTempIdMapping,
} from './offlineStore.js';

export { getOfflinePendingCount };

export const CLOUD_API_URL =
  (import.meta.env.VITE_API_URL as string) || 'https://sn-inventory-app-sh3v.vercel.app/api/v1';
export const LOCAL_API_URL = 'http://127.0.0.1:4000/api/v1';

export type ApiMode = 'auto' | 'online' | 'offline';
export type ActiveBackend = 'cloud' | 'local';

function isElectronOrLocal(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.location.protocol === 'file:' ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    navigator.userAgent.toLowerCase().includes('electron')
  );
}

// Always cloud-backed; offline mode uses IndexedDB cache + outbox instead of a separate local MySQL DB
let activeBackend: ActiveBackend = 'cloud';

export function getApiMode(): ApiMode {
  if (typeof window !== 'undefined') {
    const saved = localStorage.getItem('erp_api_mode') as ApiMode | null;
    if (saved === 'auto' || saved === 'online' || saved === 'offline') {
      return saved;
    }
  }
  // Default: auto (cloud-first, IndexedDB cache/outbox fallback when unreachable)
  return 'auto';
}

export function setApiMode(mode: ApiMode): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem('erp_api_mode', mode);
    setActiveBackend('cloud');
    window.dispatchEvent(new CustomEvent('erp_api_mode_changed', { detail: mode }));
  }
}

export function getActiveBackend(): ActiveBackend {
  return 'cloud';
}

function setActiveBackend(next: ActiveBackend): void {
  if (activeBackend !== next) {
    activeBackend = next;
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('erp_backend_changed', { detail: next }));
    }
  }
}

export function getApiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    const customUrl = localStorage.getItem('erp_api_url');
    if (customUrl && customUrl.trim() && !customUrl.includes('127.0.0.1:4000') && !customUrl.includes('localhost:4000')) {
      return customUrl.trim();
    }
  }
  return CLOUD_API_URL;
}

export function setApiBaseUrl(url: string): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem('erp_api_url', url.trim());
    window.dispatchEvent(new CustomEvent('erp_api_url_changed', { detail: url.trim() }));
  }
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 12000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('Request timed out')), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function probeHealth(baseUrl: string, timeoutMs: number): Promise<boolean> {
  try {
    const cleanBase = baseUrl.replace(/\/+$/, '');
    const res = await fetchWithTimeout(`${cleanBase}/health`, {}, timeoutMs);
    if (!res.ok) return false;
    const data = await res.json();
    return data.databaseConnected === true;
  } catch {
    return false;
  }
}

/**
 * Checks connectivity based on current ApiMode:
 * - 'auto': checks Cloud; uses IndexedDB cache/outbox when Cloud is unreachable.
 * - 'online': checks Cloud only.
 * - 'offline': stays on IndexedDB cache/outbox (never switches to a separate local MySQL DB).
 */
export async function resolveBackendHealth(): Promise<{
  connected: boolean;
  backend: ActiveBackend;
}> {
  const mode = getApiMode();
  setActiveBackend('cloud');

  if (mode === 'offline') {
    return { connected: false, backend: 'cloud' };
  }

  const ok = await probeHealth(CLOUD_API_URL, 15000);
  return { connected: ok, backend: 'cloud' };
}

export class ApiError extends Error {
  constructor(public code: string, message: string, public issues?: unknown[]) {
    super(message);
    this.name = 'ApiError';
  }
}

async function executeFetch<T>(
  baseUrl: string,
  endpoint: string,
  options: RequestInit,
  timeoutMs: number
): Promise<T> {
  const token = localStorage.getItem('erp_token');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const url = endpoint.startsWith('http') ? endpoint : `${baseUrl}${endpoint}`;
  const res = await fetchWithTimeout(url, { ...options, headers }, timeoutMs);
  const json = await res.json();

  if (!res.ok || json.success === false) {
    if (res.status === 401) {
      localStorage.removeItem('erp_token');
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('erp_auth_expired'));
      }
    }
    const errMsg = json.message || `Request to ${endpoint} failed with status ${res.status}`;
    // If local server is running without MySQL installed, treat DB connection errors as offline
    const isLocalDbDown =
      baseUrl === LOCAL_API_URL &&
      res.status >= 500 &&
      (errMsg.includes("Can't reach database server") ||
        errMsg.includes('127.0.0.1:3306') ||
        errMsg.includes('ECONNREFUSED') ||
        errMsg.includes('P1001'));
    if (isLocalDbDown) {
      throw new Error(errMsg);
    }
    throw new ApiError(
      json.error || 'API_REQUEST_FAILED',
      errMsg,
      json.issues
    );
  }

  return json.data as T;
}

export async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const mode = getApiMode();
  const baseUrl = getApiBaseUrl();
  const method = ((options.method || 'GET').toUpperCase()) as 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  const timeoutMs = method === 'GET' ? 20000 : 30000;

  const fallbackToOfflineStore = async (): Promise<T | null> => {
    if (endpoint.startsWith('http')) return null;
    if (method === 'GET') {
      return getCachedResponse<T>(endpoint);
    }
    if (
      (method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE') &&
      !endpoint.startsWith('/auth/')
    ) {
      const bodyStr = typeof options.body === 'string' ? options.body : undefined;
      const { optimisticResponse } = await enqueueOfflineMutation(endpoint, method, bodyStr);
      return optimisticResponse as T;
    }
    return null;
  };

  // Explicit offline mode uses IndexedDB cache + outbox synced to the same Cloud dataset
  if (mode === 'offline' && !endpoint.startsWith('http')) {
    const offlineResult = await fallbackToOfflineStore();
    if (offlineResult !== null) {
      return offlineResult;
    }
    throw new ApiError(
      'OFFLINE_CACHE_MISS',
      endpoint.startsWith('/auth/')
        ? 'لاگ ان کے لیے آن لائن (کلاؤڈ) کنکشن ضروری ہے۔'
        : 'آف لائن کیچ میں اس صفحے کا ڈیٹا موجود نہیں — ایک بار آن لائن کھول کر لوڈ کریں۔'
    );
  }

  try {
    const data = await executeFetch<T>(baseUrl, endpoint, options, timeoutMs);
    if (method === 'GET' && !endpoint.startsWith('http')) {
      void saveCachedResponse(endpoint, data);
    }
    return data;
  } catch (err: unknown) {
    if (err instanceof ApiError) throw err;

    // In auto mode, fall back to Zero-SQL IndexedDB cache/outbox when Cloud is unreachable
    if (mode !== 'online') {
      const offlineResult = await fallbackToOfflineStore();
      if (offlineResult !== null) {
        return offlineResult;
      }
    }

    const msg = err instanceof Error ? err.message : 'Network request failed';
    throw new ApiError('NETWORK_ERROR', `Server connection error (${baseUrl}): ${msg}`);
  }
}

let isFlushingOfflineQueue = false;

/**
 * Flushes all queued offline mutations (client-side IndexedDB outbox)
 * to Cloud in strict FIFO order.
 */
export async function flushOfflineQueue(): Promise<{
  pushed: number;
  remaining: number;
  failed: number;
}> {
  if (isFlushingOfflineQueue) {
    const remaining = await getOfflinePendingCount();
    return { pushed: 0, remaining, failed: 0 };
  }

  const mode = getApiMode();
  if (mode === 'offline') {
    const remaining = await getOfflinePendingCount();
    return { pushed: 0, remaining, failed: 0 };
  }

  isFlushingOfflineQueue = true;
  let pushed = 0;
  let failed = 0;

  try {
    const queue = await getOfflineQueue();
    const pending = queue.filter((q) => q.status === 'PENDING');
    if (pending.length === 0) {
      return { pushed: 0, remaining: 0, failed: 0 };
    }

    const targetBase = getApiBaseUrl();
    if (!(await probeHealth(targetBase, 10000))) {
      return { pushed: 0, remaining: pending.length, failed: 0 };
    }
    setActiveBackend('cloud');

    for (const item of pending) {
      const idMap = loadTempIdMap();
      const resolvedBody = resolveTempIdsInBody(item.body, idMap);

      try {
        const resData = await executeFetch<Record<string, unknown>>(
          targetBase,
          item.endpoint,
          {
            method: item.method,
            body: resolvedBody,
            headers: { 'X-Offline-Queue-Id': item.id, 'Content-Type': 'application/json' },
          },
          30000
        );

        if (item.tempId !== undefined && resData && (typeof resData.id === 'number' || typeof resData.id === 'string')) {
          const realId = Number(resData.id);
          if (!Number.isNaN(realId) && realId > 0) {
            saveTempIdMapping(item.tempId, realId);
          }
        }

        await removeOfflineQueueItem(item.id);
        pushed += 1;
      } catch (err: unknown) {
        if (err instanceof ApiError) {
          // Validation / business-rule rejection from server: mark failed so it doesn't block later items
          await markOfflineQueueItemFailed(item.id, err.message);
          failed += 1;
        } else {
          // Network dropped mid-flush: stop and retry later
          break;
        }
      }
    }

    const remaining = await getOfflinePendingCount();
    if (pushed > 0 && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('erp_offline_flushed', { detail: { pushed, remaining, failed } }));
    }
    return { pushed, remaining, failed };
  } finally {
    isFlushingOfflineQueue = false;
  }
}

export const api = {
  get: <T>(endpoint: string) => request<T>(endpoint, { method: 'GET' }),
  post: <T>(endpoint: string, body: unknown) =>
    request<T>(endpoint, { method: 'POST', body: JSON.stringify(body) }),
  put: <T>(endpoint: string, body: unknown) =>
    request<T>(endpoint, { method: 'PUT', body: JSON.stringify(body) }),
  patch: <T>(endpoint: string, body: unknown) =>
    request<T>(endpoint, { method: 'PATCH', body: JSON.stringify(body) }),
  delete: <T>(endpoint: string) => request<T>(endpoint, { method: 'DELETE' }),
};
