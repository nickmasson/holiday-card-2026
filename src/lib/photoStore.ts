import {decryptPhoto} from './crypto';

// Fetches, decrypts and caches media on demand. Holds the key in memory only.
// 'thumb' (~800px) is for grids; 'full' (~1600px) is for the hero and the viewer;
// videos are fetched separately, only when someone opens one.
export type Variant = 'thumb' | 'full';

let key: CryptoKey | null = null;
const cache = new Map<string, Promise<string>>();

export function setPhotoKey(k: CryptoKey) {
  key = k;
  cache.clear();
}

function load(cacheKey: string, url: string, mime: string): Promise<string> {
  let p = cache.get(cacheKey);
  if (!p) {
    p = (async () => {
      if (!key) throw new Error('locked');
      const res = await fetch(url);
      if (!res.ok) throw new Error('media missing');
      const plain = await decryptPhoto(await res.arrayBuffer(), key);
      return URL.createObjectURL(new Blob([plain], {type: mime}));
    })();
    p.catch(() => cache.delete(cacheKey));
    cache.set(cacheKey, p);
  }
  return p;
}

/** Resolves to a blob: URL for the decrypted image (or a video's poster frame). */
export function loadPhoto(id: string, variant: Variant = 'full'): Promise<string> {
  return load(`${id}:${variant}`, `/p/${id}${variant === 'thumb' ? '.t' : ''}.enc`, 'image/jpeg');
}

/** Resolves to a blob: URL for the decrypted video. */
export function loadVideo(id: string): Promise<string> {
  return load(`${id}:video`, `/p/${id}.v.enc`, 'video/mp4');
}
