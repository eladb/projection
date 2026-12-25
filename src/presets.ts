/** Saved setups ("presets"): every surface with its corners, scene, media and effect settings. */
import type { CreatureSettings, Surface } from './state';

export interface Preset {
  name: string;
  savedAt: string;
  surfaces: Surface[];
  forceGrid?: boolean;
  creatures?: CreatureSettings;
}
export interface PresetInfo { file: string; name: string; savedAt: string | null }

/** File name for a preset. Names with no Latin letters (e.g. Hebrew) get a stable hash. */
export function slug(name: string) {
  const ascii = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
  if (ascii) return ascii;
  let h = 5381;
  for (const ch of name) h = ((h * 33) ^ ch.codePointAt(0)!) >>> 0;
  return `preset-${h.toString(36)}`;
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`/api/presets${path}`, init);
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? r.statusText);
  return r.json();
}

export const listPresets = () => api<PresetInfo[]>('');
export const loadPreset = (file: string) => api<Preset>(`/${encodeURIComponent(file)}`);
export const deletePreset = (file: string) => api(`/${encodeURIComponent(file)}`, { method: 'DELETE' });
export const savePreset = (p: Preset, file = slug(p.name)) =>
  api(`/${encodeURIComponent(file)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) });
