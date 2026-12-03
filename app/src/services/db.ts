/**
 * Private on-device storage (IndexedDB). Nothing here is ever sent anywhere.
 * Finds are encrypted with AES-GCM; the key is a non-extractable WebCrypto key kept in the same
 * database, so the data cannot be read by copying the raw files, but it is not protected against
 * someone who has the unlocked phone.
 */

const DB_NAME = 'ca-pousse';
const DB_VERSION = 1;
const STORES = ['finds', 'kv', 'keys'] as const;
type Store = (typeof STORES)[number];

let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (!dbPromise)
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        for (const s of STORES) if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  return dbPromise;
}

function tx<T>(store: Store, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(store, mode);
        const req = fn(t.objectStore(store));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      }),
  );
}

export const idbGet = <T>(store: Store, key: string) => tx<T | undefined>(store, 'readonly', (s) => s.get(key) as IDBRequest<T | undefined>);
export const idbPut = (store: Store, key: string, value: unknown) => tx(store, 'readwrite', (s) => s.put(value, key));
export const idbDelete = (store: Store, key: string) => tx(store, 'readwrite', (s) => s.delete(key));
export const idbKeys = (store: Store) => tx<IDBValidKey[]>(store, 'readonly', (s) => s.getAllKeys());

// --- encryption ---------------------------------------------------------------------------------
async function key(): Promise<CryptoKey> {
  const existing = await idbGet<CryptoKey>('keys', 'main');
  if (existing) return existing;
  const k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  await idbPut('keys', 'main', k);
  return k;
}

export async function putEncrypted(store: Store, id: string, value: unknown): Promise<void> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new TextEncoder().encode(JSON.stringify(value));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(), data);
  await idbPut(store, id, { iv, cipher });
}

export async function getEncrypted<T>(store: Store, id: string): Promise<T | undefined> {
  const rec = await idbGet<{ iv: Uint8Array; cipher: ArrayBuffer }>(store, id);
  if (!rec) return undefined;
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: rec.iv as BufferSource }, await key(), rec.cipher);
  return JSON.parse(new TextDecoder().decode(plain)) as T;
}

/** Ask the browser not to evict our data (installed web apps usually get it). */
export async function requestPersistence(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}
