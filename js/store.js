// IndexedDB storage for swings (metadata + pose frames), videos and thumbnails.
const DB = 'golf-swing-coach', VER = 1;
let dbp = null;

function open() {
  dbp ||= new Promise((res, rej) => {
    const r = indexedDB.open(DB, VER);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains('swings')) d.createObjectStore('swings', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('videos')) d.createObjectStore('videos');
      if (!d.objectStoreNames.contains('thumbs')) d.createObjectStore('thumbs');
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
const tx = async (stores, mode, fn) => {
  const d = await open();
  return new Promise((res, rej) => {
    const t = d.transaction(stores, mode);
    const out = fn(t);
    // a request gives its result (undefined when the key is not there: never the request itself)
    t.oncomplete = () => res(typeof IDBRequest !== 'undefined' && out instanceof IDBRequest ? out.result : out);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error);
  });
};

export async function saveSwing(rec, video, thumb) {
  await tx(['swings', 'videos', 'thumbs'], 'readwrite', t => {
    t.objectStore('swings').put(rec);
    if (video) t.objectStore('videos').put(video, rec.id);
    if (thumb) t.objectStore('thumbs').put(thumb, rec.id);
  });
}
export const updateSwing = rec => tx(['swings'], 'readwrite', t => { t.objectStore('swings').put(rec); });
export const getVideo = id => tx(['videos'], 'readonly', t => t.objectStore('videos').get(id));
export const getThumb = id => tx(['thumbs'], 'readonly', t => t.objectStore('thumbs').get(id));
export const getSwing = id => tx(['swings'], 'readonly', t => t.objectStore('swings').get(id));
export async function listSwings() {
  const all = await tx(['swings'], 'readonly', t => t.objectStore('swings').getAll());
  return (all || []).sort((a, b) => b.createdAt - a.createdAt);
}
export const deleteSwing = id => tx(['swings', 'videos', 'thumbs'], 'readwrite', t => {
  t.objectStore('swings').delete(id); t.objectStore('videos').delete(id); t.objectStore('thumbs').delete(id);
});
export const clearAll = () => tx(['swings', 'videos', 'thumbs'], 'readwrite', t => {
  t.objectStore('swings').clear(); t.objectStore('videos').clear(); t.objectStore('thumbs').clear();
});
export async function storageInfo() {
  try {
    if (navigator.storage && navigator.storage.persist) await navigator.storage.persist();
    const e = await navigator.storage.estimate();
    return { used: e.usage || 0, quota: e.quota || 0 };
  } catch { return { used: 0, quota: 0 }; }
}
