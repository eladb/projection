import type { Scene } from './types';

/**
 * Lens-focus chart: a Siemens star in the middle and at each corner (the blurry disc in the
 * star's centre shrinks as focus improves), 1-px line pairs, and small text.
 * Turn the projector's focus ring/wheel until the star centres look smallest and the text is crisp.
 */
export const focus: Scene = {
  id: 'focus',
  name: 'Focus chart',
  draw({ ctx, w, h }) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    const u = Math.min(w, h);

    const star = (cx: number, cy: number, r: number, spokes = 48) => {
      ctx.fillStyle = '#000';
      for (let i = 0; i < spokes; i++) {
        const a0 = (i / spokes) * Math.PI * 2, a1 = ((i + 0.5) / spokes) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, r, a0, a1);
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = '#000';
      ctx.lineWidth = Math.max(1, r / 40);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    };

    const lines = (x: number, y: number, size: number) => {
      // groups of 1-, 2- and 3-pixel line pairs, horizontal and vertical
      let ox = x;
      for (const px of [1, 2, 3]) {
        ctx.fillStyle = '#000';
        for (let i = 0; i < 6; i++) ctx.fillRect(Math.round(ox + i * px * 2), Math.round(y), px, size);
        for (let i = 0; i < 6; i++) ctx.fillRect(Math.round(ox), Math.round(y + size + 6 + i * px * 2), px * 12, px);
        ox += px * 12 + 10;
      }
    };

    star(w / 2, h / 2, u * 0.3);
    const cr = u * 0.1, m = u * 0.14;
    for (const [x, y] of [[m, m], [w - m, m], [w - m, h - m], [m, h - m]]) star(x, y, cr, 36);

    ctx.fillStyle = '#000';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    let ty = h * 0.04;
    for (const sz of [28, 20, 14, 10, 8]) {
      const fs = Math.max(6, Math.round((sz * u) / 720));
      ctx.font = `${fs}px system-ui, sans-serif`;
      ctx.fillText(`Focus ${sz}px · The quick brown fox 0123456789`, w * 0.3, ty);
      ty += fs * 1.35;
    }
    lines(w * 0.3, h - u * 0.16, u * 0.06);

    ctx.strokeStyle = '#000';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, w - 2, h - 2);
  },
};
