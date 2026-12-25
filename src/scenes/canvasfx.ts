/** Canvas-2D effects with per-surface memory (ctx.mem). */
import type { Scene } from './types';

/* eslint-disable @typescript-eslint/no-explicit-any */
const resetIf = (mem: any, w: number, h: number) => {
  if (mem.w === w && mem.h === h) return false;
  for (const k of Object.keys(mem)) delete mem[k];
  mem.w = w; mem.h = h;
  return true;
};

export const starfield: Scene = {
  id: 'starfield', name: 'Hyperspace', category: 'effect',
  draw({ ctx, w, h, dt, hue, mem }) {
    if (resetIf(mem, w, h)) {
      mem.stars = Array.from({ length: 500 }, () => ({ x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, z: Math.random() }));
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2, f = Math.max(w, h) * 0.5;
    const v = 0.45 * dt;
    ctx.lineCap = 'round';
    for (const s of mem.stars) {
      const pz = s.z;
      s.z -= v;
      if (s.z <= 0.02) { s.x = Math.random() * 2 - 1; s.y = Math.random() * 2 - 1; s.z = 1; continue; }
      const x0 = cx + (s.x / pz) * f, y0 = cy + (s.y / pz) * f;
      const x1 = cx + (s.x / s.z) * f, y1 = cy + (s.y / s.z) * f;
      const b = 1 - s.z;
      ctx.strokeStyle = `hsla(${200 + hue + s.x * 40}, 80%, ${55 + b * 40}%, ${b})`;
      ctx.lineWidth = Math.max(1, b * f * 0.006);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
  },
};

const GLYPHS = 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワン0123456789';
export const codeRain: Scene = {
  id: 'coderain', name: 'Code rain', category: 'effect',
  draw({ ctx, w, h, dt, hue, mem }) {
    const fs = Math.max(10, Math.round(h / 32));
    if (resetIf(mem, w, h)) {
      mem.cols = Math.ceil(w / fs);
      mem.drops = Array.from({ length: mem.cols }, () => Math.random() * -50);
      mem.acc = 0;
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
    }
    mem.acc += dt * 18;
    ctx.font = `${fs}px ui-monospace, monospace`;
    ctx.textAlign = 'center';
    while (mem.acc >= 1) {
      mem.acc -= 1;
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < mem.cols; i++) {
        const y = mem.drops[i];
        if (y >= 0) {
          const ch = GLYPHS[(Math.random() * GLYPHS.length) | 0];
          ctx.fillStyle = `hsl(${120 + hue}, 100%, 55%)`;
          ctx.fillText(ch, i * fs + fs / 2, (y - 1) * fs);
          ctx.fillStyle = `hsl(${120 + hue}, 100%, 92%)`;
          ctx.fillText(ch, i * fs + fs / 2, y * fs);
        }
        mem.drops[i] = y * fs > h && Math.random() > 0.97 ? 0 : y + 1;
      }
    }
  },
};

export const terrain: Scene = {
  id: 'terrain', name: 'Wireframe terrain', category: 'effect',
  draw({ ctx, w, h, t, hue }) {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    const cols = 44, rows = 34, z0 = 1, dz = 0.22, camH = 1.1;
    const height = (x: number, z: number) =>
      Math.sin(x * 1.3 + z * 0.7) * 0.32 + Math.sin(z * 1.1 - x * 0.6) * 0.25 + Math.sin((x + z) * 2.3) * 0.08;
    const scroll = t * 1.4;
    const off = scroll % dz;
    const pts: { x: number; y: number }[][] = [];
    for (let r = 0; r < rows; r++) {
      const zw = z0 + r * dz - off;
      const row = [];
      for (let c = 0; c <= cols; c++) {
        const xw = (c / cols - 0.5) * 9;
        const y = height(xw, zw + scroll) * 0.7;
        row.push({ x: w / 2 + (xw / zw) * w * 0.42, y: h * 0.32 + ((camH - y) / zw) * h * 0.55 });
      }
      pts.push(row);
    }
    ctx.lineWidth = Math.max(1, h / 500);
    for (let r = rows - 1; r >= 0; r--) {
      const a = 1 - r / rows;
      ctx.strokeStyle = `hsla(${hue + 280 - r * 3}, 100%, 60%, ${a})`;
      ctx.beginPath();
      pts[r].forEach((p, c) => (c ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.stroke();
    }
    for (let c = 0; c <= cols; c++) {
      const g = ctx.createLinearGradient(0, pts[rows - 1][c].y, 0, pts[0][c].y);
      g.addColorStop(0, `hsla(${hue + 190}, 100%, 60%, 0)`);
      g.addColorStop(1, `hsla(${hue + 190}, 100%, 60%, 0.9)`);
      ctx.strokeStyle = g;
      ctx.beginPath();
      for (let r = 0; r < rows; r++) (r ? ctx.lineTo : ctx.moveTo).call(ctx, pts[r][c].x, pts[r][c].y);
      ctx.stroke();
    }
  },
};

export const life: Scene = {
  id: 'life', name: 'Pixel life', category: 'effect',
  draw({ ctx, w, h, dt, hue, mem }) {
    const cs = Math.max(4, Math.round(Math.min(w, h) / 36));
    const W = Math.ceil(w / cs), H = Math.ceil(h / cs);
    const seed = () => { for (let i = 0; i < mem.g.length; i++) mem.g[i] = Math.random() < 0.28 ? 1 : 0; };
    if (resetIf(mem, w, h)) {
      mem.g = new Uint16Array(W * H); mem.n = new Uint16Array(W * H); mem.acc = 0; mem.gen = 0; seed();
    }
    mem.acc += dt;
    while (mem.acc > 0.11) {
      mem.acc -= 0.11;
      const g: Uint16Array = mem.g, n: Uint16Array = mem.n;
      let alive = 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        let k = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (dx || dy) k += g[((y + dy + H) % H) * W + ((x + dx + W) % W)] ? 1 : 0;
        }
        const i = y * W + x, a = g[i];
        n[i] = a ? (k === 2 || k === 3 ? Math.min(a + 1, 999) : 0) : k === 3 ? 1 : 0;
        if (n[i]) alive++;
      }
      mem.g = n; mem.n = g;
      if (++mem.gen % 160 === 0 || alive < W * H * 0.04) seed();
    }
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    const g: Uint16Array = mem.g;
    const gap = Math.max(1, cs * 0.12);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const a = g[y * W + x];
      if (!a) continue;
      ctx.fillStyle = `hsl(${(hue + 160 + a * 9) % 360}, 95%, ${a === 1 ? 85 : 58}%)`;
      ctx.fillRect(x * cs, y * cs, cs - gap, cs - gap);
    }
  },
};

export const outline: Scene = {
  id: 'outline', name: 'Neon edge chase', category: 'effect',
  draw({ ctx, w, h, t, hue }) {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    const u = Math.min(w, h);
    const lw = Math.max(2, u / 60);
    ctx.lineCap = 'round';
    for (let k = 0; k < 3; k++) {
      const inset = lw * (1 + k * 2.2);
      const per = 2 * (w + h);
      const dash = per / (6 + k * 4);
      ctx.setLineDash([dash * 0.55, dash * 0.45]);
      ctx.lineDashOffset = (k % 2 ? 1 : -1) * t * per * (0.12 + k * 0.04);
      const col = `hsl(${(hue + t * 30 + k * 50) % 360}, 100%, ${60 - k * 8}%)`;
      ctx.strokeStyle = col;
      ctx.shadowColor = col;
      ctx.shadowBlur = lw * 2;
      ctx.lineWidth = lw * (1 - k * 0.25);
      ctx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
    }
    ctx.setLineDash([]);
    ctx.shadowBlur = 0;
    // corner brackets
    const s = u * 0.12, p = lw * 8;
    ctx.strokeStyle = `hsl(${(hue + t * 30 + 180) % 360}, 100%, 75%)`;
    ctx.lineWidth = lw * 0.8;
    const pulse = 0.5 + 0.5 * Math.sin(t * 4);
    ctx.globalAlpha = 0.4 + 0.6 * pulse;
    for (const [x, y, dx, dy] of [[p, p, 1, 1], [w - p, p, -1, 1], [w - p, h - p, -1, -1], [p, h - p, 1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(x, y + dy * s); ctx.lineTo(x, y); ctx.lineTo(x + dx * s, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  },
};

export const canvasEffects: Scene[] = [starfield, codeRain, terrain, life, outline];
