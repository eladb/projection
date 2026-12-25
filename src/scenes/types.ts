import type { Surface } from '../state';

export interface SceneContext {
  ctx: CanvasRenderingContext2D;
  /** Canvas size in device pixels. */
  w: number;
  h: number;
  /** Effect time in seconds (advances at the surface's speed). */
  t: number;
  /** Seconds since the last frame, scaled by speed (capped). */
  dt: number;
  /** Hue shift in degrees. */
  hue: number;
  /** Per-surface scratch memory for stateful effects; reset when the scene changes. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  mem: Record<string, any>;
  surface: Surface;
  index: number;
  color: string;
  /** True in the stage window (audio may play there). */
  audio: boolean;
}

export interface Scene {
  id: string;
  name: string;
  /** 'effect' scenes appear in the gallery; 'utility' are calibration/media tools. */
  category?: 'utility' | 'effect';
  draw(c: SceneContext): void;
}
