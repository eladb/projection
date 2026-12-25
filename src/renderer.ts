/**
 * Renders every surface as a canvas warped onto its quad with a CSS matrix3d homography.
 * Used both by /stage (full viewport) and by the /control preview (scaled).
 */
import { cssMatrix3d, dist, type Pt } from './homography';
import { CORNER_COLORS, SURFACE_COLORS, type AppState, type Surface } from './state';
import { sceneById } from './scenes';
import { releaseUnused } from './media';
import { drawCreatures } from './creatures/layer';

interface Layer {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
}

export interface RendererOptions {
  /** Draw corner crosshairs (stage) when state.showHandles is on. */
  markers?: boolean;
  /** Allow video audio (stage only). */
  audio?: boolean;
  /** Max backing-store edge per surface. */
  maxEdge?: number;
}

export class Renderer {
  private layers = new Map<string, Layer>();
  private overlay: HTMLCanvasElement | null = null;
  private creatures: HTMLCanvasElement;
  private state: AppState | null = null;
  private last = performance.now();
  private phase = new Map<string, number>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private mem = new Map<string, Record<string, any>>();
  private raf = 0;

  constructor(private root: HTMLElement, private opts: RendererOptions = {}) {
    if (getComputedStyle(root).position === 'static') root.style.position = 'relative';
    root.style.overflow = 'hidden';
    this.creatures = document.createElement('canvas');
    Object.assign(this.creatures.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '9' });
    root.appendChild(this.creatures);
    if (opts.markers) {
      this.overlay = document.createElement('canvas');
      Object.assign(this.overlay.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '10' });
      root.appendChild(this.overlay);
    }
    const loop = () => {
      this.frame();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  setState(s: AppState) {
    this.state = s;
    const ids = new Set(s.surfaces.map((x) => x.id));
    for (const [id, l] of this.layers) {
      if (!ids.has(id)) {
        l.canvas.remove();
        this.layers.delete(id);
      }
    }
  }

  destroy() {
    cancelAnimationFrame(this.raf);
  }

  private layer(id: string): Layer {
    let l = this.layers.get(id);
    if (!l) {
      const canvas = document.createElement('canvas');
      Object.assign(canvas.style, { position: 'absolute', left: '0', top: '0', transformOrigin: '0 0' });
      this.root.insertBefore(canvas, this.creatures);
      l = { canvas, ctx: canvas.getContext('2d')! };
      this.layers.set(id, l);
    }
    return l;
  }

  private toPx(s: Surface, W: number, H: number): Pt[] {
    return s.corners.map((p) => ({ x: p.x * W, y: p.y * H }));
  }

  private frame() {
    const s = this.state;
    if (!s) return;
    const W = this.root.clientWidth, H = this.root.clientHeight;
    const dpr = window.devicePixelRatio || 1;
    const now = performance.now();
    const rawDt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const max = this.opts.maxEdge ?? 2048;

    s.surfaces.forEach((surf, index) => {
      const l = this.layer(surf.id);
      l.canvas.style.display = surf.visible ? 'block' : 'none';
      if (!surf.visible) return;
      const q = this.toPx(surf, W, H);
      // Logical size ≈ the quad's longest edges, so texel density roughly matches output pixels.
      const w = Math.max(16, Math.max(dist(q[0], q[1]), dist(q[3], q[2])));
      const h = Math.max(16, Math.max(dist(q[0], q[3]), dist(q[1], q[2])));
      const k = Math.min(dpr, max / Math.max(w, h));
      const bw = Math.round(w * k), bh = Math.round(h * k);
      if (Math.abs(l.canvas.width - bw) > 1 || Math.abs(l.canvas.height - bh) > 1) {
        l.canvas.width = bw;
        l.canvas.height = bh;
      }
      l.canvas.style.width = `${w}px`;
      l.canvas.style.height = `${h}px`;
      l.canvas.style.transform = cssMatrix3d(q, w, h);
      l.canvas.style.zIndex = String(index);
      l.canvas.style.opacity = String(surf.brightness ?? 1);

      const scene = sceneById(s.forceGrid ? 'grid' : surf.scene);
      const speed = surf.speed ?? 1;
      const dt = rawDt * speed;
      const t = (this.phase.get(surf.id) ?? 0) + dt;
      this.phase.set(surf.id, t);
      const memKey = `${surf.id}:${scene.id}`;
      let mem = this.mem.get(memKey);
      if (!mem) {
        for (const k of this.mem.keys()) if (k.startsWith(`${surf.id}:`)) this.mem.delete(k);
        mem = {};
        this.mem.set(memKey, mem);
      }
      const ctx = l.ctx;
      ctx.save();
      scene.draw({
        ctx, w: l.canvas.width, h: l.canvas.height, t, dt, hue: surf.hue ?? 0, mem, surface: surf, index,
        color: SURFACE_COLORS[index % SURFACE_COLORS.length], audio: !!this.opts.audio,
      });
      ctx.restore();
    });

    releaseUnused(new Set(
      s.surfaces.filter((x) => x.visible && x.media && (s.forceGrid ? false : x.scene === 'video')).map((x) => x.media!),
    ));
    this.drawCreatureLayer(s, W, H, dpr);
    this.drawMarkers(s, W, H, dpr);
  }

  private drawCreatureLayer(s: AppState, W: number, H: number, dpr: number) {
    const c = this.creatures;
    const bw = Math.round(W * dpr), bh = Math.round(H * dpr);
    if (c.width !== bw || c.height !== bh) { c.width = bw; c.height = bh; }
    const ctx = c.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, bw, bh);
    if (!s.creatures?.enabled) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawCreatures(ctx, s, W, H);
  }

  private drawMarkers(s: AppState, W: number, H: number, dpr: number) {
    const o = this.overlay;
    if (!o) return;
    if (o.width !== Math.round(W * dpr) || o.height !== Math.round(H * dpr)) {
      o.width = Math.round(W * dpr);
      o.height = Math.round(H * dpr);
    }
    const ctx = o.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, o.width, o.height);
    if (!s.showHandles) return;
    ctx.scale(dpr, dpr);
    const surf = s.surfaces.find((x) => x.id === s.selectedSurface);
    if (!surf) return;
    const q = this.toPx(surf, W, H);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath();
    q.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    ctx.stroke();
    q.forEach((p, i) => {
      const sel = s.selectedCorner === i;
      const r = sel ? 28 : 16;
      ctx.strokeStyle = CORNER_COLORS[i];
      ctx.lineWidth = sel ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(p.x - r, p.y); ctx.lineTo(p.x + r, p.y);
      ctx.moveTo(p.x, p.y - r); ctx.lineTo(p.x, p.y + r);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(p.x, p.y, sel ? 10 : 5, 0, Math.PI * 2);
      ctx.stroke();
    });
  }
}
