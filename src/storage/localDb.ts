import type { PersistedAppBundle } from '../core/bundleValidation';

const DB_NAME = 'doudou_bunny_clock_v1';
const DB_VERSION = 1;

const STORE_KV = 'kv';

export type AppPersistedBundle = PersistedAppBundle;

let cachedDbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (cachedDbPromise) {
    return cachedDbPromise;
  }
  cachedDbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_KV)) {
        db.createObjectStore(STORE_KV);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onclose = () => {
        cachedDbPromise = null;
      };
      db.onversionchange = () => {
        db.close();
        cachedDbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      cachedDbPromise = null;
      reject(req.error);
    };
    req.onblocked = () => {
      cachedDbPromise = null;
    };
  });
  return cachedDbPromise;
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage && navigator.storage.persist) {
      return await navigator.storage.persist();
    }
  } catch {
    // Ignore on older WebKit versions
  }
  return false;
}

export async function loadKv<T>(key: string): Promise<T | undefined> {
  let db: IDBDatabase;
  try {
    db = await openDatabase();
  } catch {
    cachedDbPromise = null;
    db = await openDatabase();
  }
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_KV, 'readonly');
      const req = tx.objectStore(STORE_KV).get(key);
      req.onsuccess = () => resolve(req.result as T | undefined);
      req.onerror = () => reject(req.error);
    } catch (err) {
      cachedDbPromise = null;
      reject(err);
    }
  });
}

export async function saveKv<T>(key: string, value: T): Promise<void> {
  let db: IDBDatabase;
  try {
    db = await openDatabase();
  } catch {
    cachedDbPromise = null;
    db = await openDatabase();
  }
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_KV, 'readwrite');
      tx.objectStore(STORE_KV).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    } catch (err) {
      cachedDbPromise = null;
      reject(err);
    }
  });
}
