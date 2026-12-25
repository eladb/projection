import type { Scene } from './types';

export const white: Scene = {
  id: 'white',
  name: 'Solid white (focus / keystone)',
  draw({ ctx, w, h }) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
  },
};

export const blank: Scene = {
  id: 'blank',
  name: 'Blank (black)',
  draw({ ctx, w, h }) {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
  },
};

/** Animated sanity check: sweeping bars + outline in the surface color. */
export const pulse: Scene = {
  id: 'pulse',
  name: 'Pulse (animation test)',
  draw({ ctx, w, h, t, color }) {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    const n = 12;
    for (let i = 0; i < n; i++) {
      const a = 0.5 + 0.5 * Math.sin(t * 3 - i * 0.6);
      ctx.globalAlpha = a;
      ctx.fillStyle = color;
      ctx.fillRect((i * w) / n, 0, w / n - 2, h);
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = Math.min(w, h) / 80;
    ctx.strokeRect(0, 0, w, h);
  },
};
