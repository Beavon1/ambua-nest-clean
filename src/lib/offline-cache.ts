"use client";

const DB_NAME = "ambua-nest-realty-cache";
const DB_VERSION = 1;
const STORE_NAME = "kv";
const LS_PREFIX = "anr_cache_v1:";

interface CacheEnvelope<T> {
  key: string;
  value: T;
  savedAt: number;
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "key" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function setCachedData<T>(key: string, value: T): Promise<void> {
  if (typeof window === "undefined") return;
  const envelope: CacheEnvelope<T> = { key, value, savedAt: Date.now() };
  try {
    const db = await openDb();
    if (db) {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).put(envelope);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
      db.close();
      return;
    }
  } catch {
    // Fall back to localStorage below
  }
  try {
    window.localStorage.setItem(`${LS_PREFIX}${key}`, JSON.stringify(envelope));
  } catch {
    // Ignore quota errors
  }
}

export async function getCachedData<T>(
  key: string
): Promise<{ value: T; savedAt: number } | null> {
  if (typeof window === "undefined") return null;
  try {
    const db = await openDb();
    if (db) {
      const result = await new Promise<CacheEnvelope<T> | undefined>((resolve) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const req = tx.objectStore(STORE_NAME).get(key);
        req.onsuccess = () => resolve(req.result as CacheEnvelope<T> | undefined);
        req.onerror = () => resolve(undefined);
      });
      db.close();
      if (result) return { value: result.value, savedAt: result.savedAt };
    }
  } catch {
    // Fall back to localStorage
  }
  try {
    const raw = window.localStorage.getItem(`${LS_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEnvelope<T>;
    return { value: parsed.value, savedAt: parsed.savedAt };
  } catch {
    return null;
  }
}

export async function removeCachedData(keyPrefix: string): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    const db = await openDb();
    if (db) {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        const store = tx.objectStore(STORE_NAME);
        const cursorReq = store.openCursor();
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (cursor) {
            if (String(cursor.key).startsWith(keyPrefix)) {
              cursor.delete();
            }
            cursor.continue();
          }
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
      db.close();
    }
  } catch {
    // Ignore
  }
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(`${LS_PREFIX}${keyPrefix}`)) {
        toRemove.push(k);
      }
    }
    toRemove.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // Ignore
  }
}

export async function fetchWithOfflineCache<T>(
  url: string,
  cacheKey: string
): Promise<{ data: T; fromCache: boolean; savedAt: number | null }> {
  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      const err = new Error(body.error || `Request failed (${res.status})`) as Error & {
        status?: number;
      };
      err.status = res.status;
      throw err;
    }
    const data = (await res.json()) as T;
    void setCachedData(cacheKey, data);
    return { data, fromCache: false, savedAt: Date.now() };
  } catch (err) {
    const status = (err as { status?: number })?.status;
    // Never mask explicit auth/validation errors (401/403/404) with cached data
    if (status === 401 || status === 403 || status === 404) {
      throw err;
    }
    const cached = await getCachedData<T>(cacheKey);
    if (cached) {
      return { data: cached.value, fromCache: true, savedAt: cached.savedAt };
    }
    throw err;
  }
}
