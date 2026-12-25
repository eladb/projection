import type { Scene } from './types';
import { grid } from './grid';
import { white, blank, pulse } from './basic';
import { video } from './video';
import { image } from './image';
import { focus } from './focus';
import { text } from './text';
import { shaderEffects } from './shaders';
import { canvasEffects } from './canvasfx';

const utilities: Scene[] = [grid, focus, text, image, video, white, pulse, blank];
export const effects: Scene[] = [...shaderEffects, ...canvasEffects];
export const scenes: Scene[] = [...utilities, ...effects];
export const sceneById = (id: string) => scenes.find((s) => s.id === id) ?? grid;
export type { Scene, SceneContext } from './types';
