import type { Scene } from './types';
import { CORNER_COLORS, CORNER_NAMES } from '../state';

/** High-contrast alignment grid: cells, center cross, circles (show distortion), corner tags. */
export const grid: Scene = {
  id: 'grid',
  name: 'Calibration grid',
  draw({ ctx, w, h, surface, color }) {
    const u = Math.max(1, Math.min(w, h) / 400); // line unit
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);

    const cols = 16;
    const rows = Math.max(2, Math.round((cols * h) / w));
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = u;
    ctx.beginPath();
    for (let i = 1; i < cols; i++) {
      const x = (i * w) / cols;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let j = 1; j < rows; j++) {
      const y = (j * h) / rows;
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();

    // diagonals + center cross
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(w, h);
    ctx.moveTo(w, 0); ctx.lineTo(0, h);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 3 * u;
    ctx.beginPath();
    ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h);
    ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2);
    ctx.stroke();

    // circles — should look like true circles when the surface is mapped correctly
    ctx.strokeStyle = color;
    ctx.lineWidth = 2 * u;
    const r = Math.min(w, h) * 0.42;
    for (const k of [1, 0.66, 0.33]) {
      ctx.beginPath();
      ctx.ellipse(w / 2, h / 2, r * k, r * k, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // border
    ctx.lineWidth = 8 * u;
    ctx.strokeRect(4 * u, 4 * u, w - 8 * u, h - 8 * u);

    // corner tags
    const s = 26 * u;
    const pts = [[0, 0], [w - s, 0], [w - s, h - s], [0, h - s]];
    ctx.font = `bold ${11 * u}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    pts.forEach(([x, y], i) => {
      ctx.fillStyle = CORNER_COLORS[i];
      ctx.fillRect(x, y, s, s);
      ctx.fillStyle = '#000';
      ctx.fillText(CORNER_NAMES[i], x + s / 2, y + s / 2);
    });

    // label
    ctx.fillStyle = color;
    ctx.font = `600 ${18 * u}px system-ui, sans-serif`;
    ctx.fillText(surface.name, w / 2, h / 2 - r * 0.16);
  },
};
