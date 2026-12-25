/**
 * Picked/dropped media files saved in IndexedDB (localStorage is far too small for video).
 * Same origin => the control and stage windows share this store.
 */
const DB = 'projection-media', STORE = 'files';

export interface StoredFile { id: string; name: string; blob: Blob }

let dbp: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  dbp ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return db().then((d) => new Promise<T>((resolve, reject) => {
    const req = fn(d.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));
}

export const putFile = (f: StoredFile) => tx('readwrite', (s) => s.put(f));
export const deleteFile = (id: string) => tx('readwrite', (s) => s.delete(id));
export const allFiles = () => tx<StoredFile[]>('readonly', (s) => s.getAll());

/** Ask the browser not to evict our storage under disk pressure. */
export const requestPersistence = () => navigator.storage?.persist?.().catch(() => false);
