/** App state shared between /control and /stage via BroadcastChannel + localStorage. */
import type { Pt } from './homography';

export type Quad = [Pt, Pt, Pt, Pt]; // TL, TR, BR, BL — normalized 0..1 of the stage viewport

export interface Surface {
  id: string;
  name: string;
  corners: Quad;
  scene: string;
  visible: boolean;
  /** Video source: a file in /media ("lib:<name>") or a picked file saved in IndexedDB ("local:<id>"). */
  media?: string;
  fit?: Fit;
  /** Play the video's audio on the stage (the control preview is always muted). */
  sound?: boolean;
  /** Effect controls: speed multiplier (1), hue shift in degrees (0), brightness 0..1 (1). */
  speed?: number;
  hue?: number;
  brightness?: number;
  /** Text scene: the words, animation style and two colors (foreground, background). */
  text?: string;
  textStyle?: TextStyle;
  colorA?: string;
  colorB?: string;
  /** Creatures may walk through this surface (default true; tiny strips are skipped anyway). */
  creatures?: boolean;
}

export type PathMode = 'snake-r' | 'snake-l' | 'rtl' | 'ltr' | 'list';

export interface CreatureSettings {
  enabled: boolean;
  path: PathMode;
  /** Cast member ids that are on stage. */
  cast: string[];
  size: number;
  speed: number;
  /** Story clock origin (ms since epoch); both windows derive the same story from Date.now(). */
  epoch: number;
}

export const defaultCreatures = (): CreatureSettings => ({
  enabled: true,
  path: 'snake-r',
  cast: ['capy', 'fan', 'mochi-pink', 'fuzzy', 'mochi-mint'],
  size: 1,
  speed: 1,
  epoch: Date.now(),
});

export type TextStyle = 'pulse' | 'flash' | 'glow' | 'ticker' | 'scarf';

export type Fit = 'stretch' | 'cover' | 'contain';

export interface AppState {
  surfaces: Surface[];
  selectedSurface: string | null;
  selectedCorner: number | null;
  showHandles: boolean;
  forceGrid: boolean;
  creatures: CreatureSettings;
}

export type Message =
  | { type: 'state'; state: AppState }
  | { type: 'hello' }
  | { type: 'stage-info'; w: number; h: number; dpr: number; fullscreen: boolean }
  | { type: 'stage-bye' }
  | { type: 'stage-fullscreen-failed' }
  | { type: 'media-blob'; id: string; name: string; blob: Blob }
  | { type: 'media-forget'; id: string };

const STORAGE_KEY = 'projection.state.v1';
export const channel = new BroadcastChannel('projection');

export const send = (m: Message) => channel.postMessage(m);
export function onMessage(fn: (m: Message) => void) {
  channel.addEventListener('message', (e) => fn(e.data as Message));
}

export const uid = () => Math.random().toString(36).slice(2, 8);

export function defaultQuad(i = 0): Quad {
  const o = 0.12 + (i % 4) * 0.04;
  return [
    { x: o, y: o },
    { x: 1 - o, y: o },
    { x: 1 - o, y: 1 - o },
    { x: o, y: 1 - o },
  ];
}

export function newSurface(i: number): Surface {
  return { id: uid(), name: `Surface ${i + 1}`, corners: defaultQuad(i), scene: 'grid', visible: true };
}

export function defaultState(): AppState {
  const s = newSurface(0);
  return {
    surfaces: [s], selectedSurface: s.id, selectedCorner: null, showHandles: true, forceGrid: false,
    creatures: defaultCreatures(),
  };
}

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const st = { ...defaultState(), ...JSON.parse(raw) } as AppState;
      st.creatures = { ...defaultCreatures(), ...st.creatures };
      return st;
    }
  } catch {
    /* fall through */
  }
  return defaultState();
}

export function saveState(s: AppState) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
}

export const SURFACE_COLORS = ['#00e5ff', '#ff3df2', '#ffe600', '#4dff6a', '#ff7a1a', '#8a7dff'];
export const CORNER_COLORS = ['#ff3b3b', '#3bff6a', '#3b8bff', '#ffd23b']; // TL TR BR BL
export const CORNER_NAMES = ['TL', 'TR', 'BR', 'BL'];
