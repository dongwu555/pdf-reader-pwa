import { BookMeta, Bookmark, BookNote, DEFAULT_SETTINGS, ReaderSettings } from '../types';

const DB_NAME = 'jian-yue-pdf-db';
const DB_VERSION = 1;
const STORE_BOOKS = 'books';
const STORE_FILES = 'files';
const SETTINGS_KEY = 'pdf-reader-pwa:settings:v1';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_BOOKS)) {
        db.createObjectStore(STORE_BOOKS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_FILES)) {
        db.createObjectStore(STORE_FILES, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('无法打开本地数据库'));
  });
}

function runTx<T>(
  storeNames: string[],
  mode: IDBTransactionMode,
  action: (tx: IDBTransaction) => Promise<T> | T,
): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeNames, mode);
        let settled = false;
        tx.onerror = () => {
          if (!settled) {
            settled = true;
            reject(tx.error ?? new Error('本地存储写入失败'));
          }
        };
        tx.onabort = () => {
          if (!settled) {
            settled = true;
            reject(tx.error ?? new Error('本地存储事务已取消'));
          }
        };
        Promise.resolve(action(tx))
          .then((result) => {
            tx.oncomplete = () => {
              if (!settled) {
                settled = true;
                db.close();
                resolve(result);
              }
            };
          })
          .catch((err) => {
            if (!settled) {
              settled = true;
              db.close();
              reject(err);
            }
          });
      }),
  );
}

function reqToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('数据库读取失败'));
  });
}

export async function listBooks(): Promise<BookMeta[]> {
  return runTx([STORE_BOOKS], 'readonly', async (tx) => {
    const store = tx.objectStore(STORE_BOOKS);
    const items = (await reqToPromise(store.getAll())) as BookMeta[];
    return items.sort((a, b) => b.lastReadAt - a.lastReadAt);
  });
}

export async function getBookMeta(id: string): Promise<BookMeta | undefined> {
  return runTx([STORE_BOOKS], 'readonly', async (tx) => {
    const store = tx.objectStore(STORE_BOOKS);
    return (await reqToPromise(store.get(id))) as BookMeta | undefined;
  });
}

export async function getBookData(id: string): Promise<ArrayBuffer | undefined> {
  return runTx([STORE_FILES], 'readonly', async (tx) => {
    const store = tx.objectStore(STORE_FILES);
    const record = (await reqToPromise(store.get(id))) as
      | { id: string; data: ArrayBuffer }
      | undefined;
    return record?.data;
  });
}

export async function saveBook(meta: BookMeta, data: ArrayBuffer): Promise<void> {
  await runTx([STORE_BOOKS, STORE_FILES], 'readwrite', async (tx) => {
    await reqToPromise(tx.objectStore(STORE_BOOKS).put(meta));
    await reqToPromise(tx.objectStore(STORE_FILES).put({ id: meta.id, data }));
  });
}

export async function updateBookProgress(
  id: string,
  currentPage: number,
  scrollRatio: number,
): Promise<BookMeta | undefined> {
  return runTx([STORE_BOOKS], 'readwrite', async (tx) => {
    const store = tx.objectStore(STORE_BOOKS);
    const existing = (await reqToPromise(store.get(id))) as BookMeta | undefined;
    if (!existing) return undefined;
    const updated: BookMeta = {
      ...existing,
      currentPage,
      scrollRatio,
      lastReadAt: Date.now(),
    };
    await reqToPromise(store.put(updated));
    return updated;
  });
}

export async function updateBookBookmarks(
  id: string,
  bookmarks: Bookmark[],
): Promise<BookMeta | undefined> {
  return runTx([STORE_BOOKS], 'readwrite', async (tx) => {
    const store = tx.objectStore(STORE_BOOKS);
    const existing = (await reqToPromise(store.get(id))) as BookMeta | undefined;
    if (!existing) return undefined;
    const updated: BookMeta = {
      ...existing,
      bookmarks,
    };
    await reqToPromise(store.put(updated));
    return updated;
  });
}

export async function updateBookNotes(
  id: string,
  notes: BookNote[],
): Promise<BookMeta | undefined> {
  return runTx([STORE_BOOKS], 'readwrite', async (tx) => {
    const store = tx.objectStore(STORE_BOOKS);
    const existing = (await reqToPromise(store.get(id))) as BookMeta | undefined;
    if (!existing) return undefined;
    const updated: BookMeta = {
      ...existing,
      notes,
    };
    await reqToPromise(store.put(updated));
    return updated;
  });
}

export async function deleteBook(id: string): Promise<void> {
  await runTx([STORE_BOOKS, STORE_FILES], 'readwrite', async (tx) => {
    await reqToPromise(tx.objectStore(STORE_BOOKS).delete(id));
    await reqToPromise(tx.objectStore(STORE_FILES).delete(id));
  });
}

export function loadSettings(): ReaderSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ReaderSettings>;
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: ReaderSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors for settings
  }
}
