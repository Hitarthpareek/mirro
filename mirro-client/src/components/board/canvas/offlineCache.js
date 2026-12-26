import { IndexeddbPersistence } from 'y-indexeddb';

const DB_PREFIX = 'mirro-board:';

export function createOfflinePersistence(boardId, ydoc) {
  return new IndexeddbPersistence(`${DB_PREFIX}${boardId}`, ydoc);
}

/**
 * Deletes all cached board IndexedDB databases on logout so another user
 * on the same browser cannot inspect cached boards while offline.
 */
export async function clearBoardOfflineCaches() {
  if (typeof indexedDB === 'undefined') return;

  try {
    if (typeof indexedDB.databases === 'function') {
      const databases = await indexedDB.databases();
      const targets = databases
        .map((db) => db.name)
        .filter((name) => typeof name === 'string' && name.startsWith(DB_PREFIX));

      await Promise.all(
        targets.map(
          (name) =>
            new Promise((resolve) => {
              const req = indexedDB.deleteDatabase(name);
              req.onsuccess = () => resolve();
              req.onerror = () => resolve();
              req.onblocked = () => resolve();
            })
        )
      );
    }
  } catch {
    // Ignore browsers/modes where IndexedDB listing is restricted
  }
}
