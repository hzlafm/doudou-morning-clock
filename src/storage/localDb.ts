import type {
  ChildProfile,
  DailySessionState,
  EventDefinition,
  FlowDefinition,
  ScheduleOverrideConfig,
  StarLedger,
  WishItem,
} from '../core/types';

const DB_NAME = 'doudou_bunny_clock_v1';
const DB_VERSION = 1;

const STORE_KV = 'kv';
const STORE_BLOBS = 'audio_blobs';

export interface AppPersistedBundle {
  profile: ChildProfile;
  events: EventDefinition[];
  flow: FlowDefinition;
  schedule: ScheduleOverrideConfig;
  ledger: StarLedger;
  wishes: WishItem[];
  dailySession: DailySessionState | null;
}

export interface BackupFilePayload {
  schemaVersion: 1;
  exportedAt: string;
  bundle: AppPersistedBundle;
  audioBlobsBase64: Record<string, { mimeType: string; base64: string }>;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_KV)) {
        db.createObjectStore(STORE_KV);
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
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

export async function estimateStorageUsageKb(): Promise<number> {
  try {
    if (navigator.storage && navigator.storage.estimate) {
      const est = await navigator.storage.estimate();
      return Math.round((est.usage ?? 0) / 1024);
    }
  } catch {
    // Fallback
  }
  return 0;
}

export async function loadKv<T>(key: string): Promise<T | undefined> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_KV, 'readonly');
    const req = tx.objectStore(STORE_KV).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

export async function saveKv<T>(key: string, value: T): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_KV, 'readwrite');
    tx.objectStore(STORE_KV).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveAudioBlob(id: string, blob: Blob): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BLOBS, 'readwrite');
    tx.objectStore(STORE_BLOBS).put(blob, id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadAudioBlob(id: string): Promise<Blob | undefined> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BLOBS, 'readonly');
    const req = tx.objectStore(STORE_BLOBS).get(id);
    req.onsuccess = () => resolve(req.result as Blob | undefined);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteAudioBlob(id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BLOBS, 'readwrite');
    tx.objectStore(STORE_BLOBS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getAllAudioBlobEntries(): Promise<Record<string, Blob>> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BLOBS, 'readonly');
    const store = tx.objectStore(STORE_BLOBS);
    const out: Record<string, Blob> = {};
    const cursorReq = store.openCursor();
    cursorReq.onsuccess = () => {
      const cursor = cursorReq.result;
      if (cursor) {
        out[String(cursor.key)] = cursor.value as Blob;
        cursor.continue();
      } else {
        resolve(out);
      }
    };
    cursorReq.onerror = () => reject(cursorReq.error);
  });
}

/**
 * Compress reference photo locally via Canvas and strip all EXIF / GPS location metadata.
 * Keeps output < ~180KB JPEG so iPad local storage stays light and fast.
 */
export async function compressAndStripPhotoExif(file: File): Promise<string> {
  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('图片读取失败'));
      el.src = bitmapUrl;
    });
    const maxSide = 640;
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('画布初始化失败');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', 0.78);
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = String(reader.result ?? '');
      const comma = res.indexOf(',');
      resolve(comma >= 0 ? res.slice(comma + 1) : res);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export async function exportBackupPayload(bundle: AppPersistedBundle): Promise<string> {
  const blobs = await getAllAudioBlobEntries();
  const audioBlobsBase64: Record<string, { mimeType: string; base64: string }> = {};
  for (const [id, blob] of Object.entries(blobs)) {
    audioBlobsBase64[id] = {
      mimeType: blob.type || 'audio/mp4',
      base64: await blobToBase64(blob),
    };
  }
  const payload: BackupFilePayload = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    bundle,
    audioBlobsBase64,
  };
  return JSON.stringify(payload, null, 2);
}

export async function importBackupPayload(rawJson: string): Promise<AppPersistedBundle> {
  const parsed = JSON.parse(rawJson) as BackupFilePayload;
  if (!parsed || parsed.schemaVersion !== 1 || !parsed.bundle) {
    throw new Error('备份文件格式不正确');
  }
  if (parsed.audioBlobsBase64) {
    for (const [id, item] of Object.entries(parsed.audioBlobsBase64)) {
      const blob = base64ToBlob(item.base64, item.mimeType);
      await saveAudioBlob(id, blob);
    }
  }
  await saveKv('bundle', parsed.bundle);
  return parsed.bundle;
}
