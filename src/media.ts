/**
 * Video and image sources for surfaces.
 *  - lib:<file>   files dropped into the project's /media folder (persist across reloads)
 *  - local:<id>   a file picked/dropped in control; saved in IndexedDB (both windows load it)
 *                 and also broadcast to an open stage so it appears instantly
 * One <video> element per source per window, so surfaces sharing a clip stay in sync.
 */
export type MediaKind = 'video' | 'image';

const libUrls = import.meta.glob(
  '/media/*.{mp4,webm,mov,m4v,MP4,MOV,png,jpg,jpeg,gif,webp,avif,svg,PNG,JPG,JPEG,GIF,WEBP}',
  { query: '?url', import: 'default', eager: true },
) as Record<string, string>;

const IMAGE_EXT = /\.(png|jpe?g|gif|webp|avif|svg)$/i;
export const kindOfName = (name: string): MediaKind => (IMAGE_EXT.test(name) ? 'image' : 'video');

export const library = Object.entries(libUrls)
  .map(([path, url]) => {
    const name = path.split('/').pop()!;
    return { src: `lib:${name}`, name, url, kind: kindOfName(name) };
  })
  .sort((a, b) => a.name.localeCompare(b.name));

const locals = new Map<string, { name: string; blob: Blob; url: string; kind: MediaKind }>();

import { allFiles, deleteFile, putFile, requestPersistence } from './mediastore';

/** Register a picked file. persist=true (control) also saves it to IndexedDB. */
export function addLocal(id: string, name: string, blob: Blob, persist = false) {
  if (persist) {
    putFile({ id, name, blob }).catch((e) => console.error('could not save media file', e));
    requestPersistence();
  }
  if (locals.has(id)) return;
  const kind: MediaKind = blob.type.startsWith('image/') ? 'image' : 'video';
  locals.set(id, { name, blob, url: URL.createObjectURL(blob), kind });
  listeners.forEach((fn) => fn());
}
/** Load every saved file from IndexedDB (call once at startup in each window). */
export async function loadSavedFiles() {
  try {
    for (const f of await allFiles()) addLocal(f.id, f.name, f.blob);
  } catch (e) {
    console.error('could not load saved media', e);
  }
  loaded = true;
  listeners.forEach((fn) => fn());
}
let loaded = false;

/** Remove a saved file everywhere in this window (caller tells the other window). */
export function forgetLocal(id: string) {
  const f = locals.get(id);
  if (f) URL.revokeObjectURL(f.url);
  locals.delete(id);
  deleteFile(id).catch(() => {});
  for (const [src, v] of videos) if (src === `local:${id}`) { v.pause(); videos.delete(src); }
  images.delete(`local:${id}`);
  listeners.forEach((fn) => fn());
}

export const localFiles = () => [...locals].map(([id, v]) => ({ src: `local:${id}`, id, ...v }));

const listeners = new Set<() => void>();
export const onLocalsChanged = (fn: () => void) => listeners.add(fn);

export function mediaName(src?: string): string {
  if (!src) return 'none';
  if (src.startsWith('lib:')) return src.slice(4);
  return locals.get(src.slice(6))?.name ?? (loaded ? 'missing file (pick it again)' : 'saved file');
}

export function kindOf(src?: string): MediaKind | null {
  if (!src) return null;
  if (src.startsWith('lib:')) return kindOfName(src.slice(4));
  return locals.get(src.slice(6))?.kind ?? null;
}

/** All sources of one kind, as [src, label] pairs for a <select>. */
export function sourcesOf(kind: MediaKind): [string, string][] {
  return [
    ...library.filter((l) => l.kind === kind).map((l): [string, string] => [l.src, l.name]),
    ...localFiles().filter((l) => l.kind === kind).map((l): [string, string] => [l.src, `${l.name} (saved in browser)`]),
  ];
}

const images = new Map<string, HTMLImageElement>();

/** Get (loading if needed) the image for a source; check .complete && .naturalWidth before drawing. */
export function getImage(src: string): HTMLImageElement | null {
  let img = images.get(src);
  if (!img) {
    const url = resolve(src);
    if (!url) return null;
    img = new Image();
    img.decoding = 'async';
    img.src = url;
    images.set(src, img);
  }
  return img;
}

function resolve(src: string): string | null {
  if (src.startsWith('lib:')) return library.find((l) => l.src === src)?.url ?? null;
  if (src.startsWith('local:')) return locals.get(src.slice(6))?.url ?? null;
  return null;
}

const videos = new Map<string, HTMLVideoElement>();
let audioAllowed = false;

/** Get (creating if needed) the playing <video> for a source. */
export function getVideo(src: string, wantSound: boolean): HTMLVideoElement | null {
  let v = videos.get(src);
  if (!v) {
    const url = resolve(src);
    if (!url) return null;
    v = document.createElement('video');
    Object.assign(v, { src: url, loop: true, muted: true, playsInline: true, autoplay: true, preload: 'auto' });
    v.play().catch(() => {});
    videos.set(src, v);
  }
  const muted = !(wantSound && audioAllowed);
  if (v.muted !== muted) v.muted = muted;
  if (v.paused) v.play().catch(() => {});
  return v;
}

/** Stop and drop videos no surface uses any more. */
export function releaseUnused(used: Set<string>) {
  for (const [src, v] of videos) {
    if (!used.has(src)) {
      v.pause();
      v.removeAttribute('src');
      v.load();
      videos.delete(src);
    }
  }
}

/** Browsers only allow unmuted playback after a user gesture in that window. */
export function enableAudioOnGesture() {
  const unlock = () => { audioAllowed = true; };
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });
}

/** Restart every clip from 0 (handy to line up multiple surfaces). */
export function restartAll() {
  videos.forEach((v) => { v.currentTime = 0; v.play().catch(() => {}); });
}
