/**
 * Text scene: big words in two colors. Hebrew/RTL text works (canvas bidi + direction=rtl).
 *  pulse  — text breathes in size
 *  flash  — colors swap on a beat
 *  glow   — neon glow that flickers
 *  ticker — scrolling marquee (good on thin shelf-edge strips)
 *  scarf  — moving diagonal stripes with the text scrolling over a band, like a football scarf
 */
import type { Scene } from './types';

const FONT = '"Arial Hebrew", "SF Hebrew", "Noto Sans Hebrew", system-ui, sans-serif';
const isRtl = (s: string) => /[\u0590-\u05FF\u0600-\u06FF]/.test(s);

function fitFont(ctx: CanvasRenderingContext2D, text: string, maxW: number, maxH: number) {
  let size = maxH;
  ctx.font = `900 ${size}px ${FONT}`;
  const w = ctx.measureText(text).width;
  if (w > maxW) size *= maxW / w;
  ctx.font = `900 ${size}px ${FONT}`;
  return size;
}

export const text: Scene = {
  id: 'text',
  name: 'Text',
  draw({ ctx, w, h, t, surface }) {
    const words = surface.text?.trim() || 'טקסט';
    const fg = surface.colorA ?? '#ffffff';
    const bg = surface.colorB ?? '#e30613';
    const style = surface.textStyle ?? 'pulse';
    ctx.direction = isRtl(words) ? 'rtl' : 'ltr';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (style === 'ticker' || style === 'scarf') {
      ctx.fillStyle = style === 'scarf' ? fg : bg;
      ctx.fillRect(0, 0, w, h);
      if (style === 'scarf') {
        // diagonal stripes drifting sideways
        const sw = Math.max(w, h) / 7;
        const off = (t * sw * 0.8) % (sw * 2);
        ctx.fillStyle = bg;
        for (let x = -h - sw * 2; x < w + h; x += sw * 2) {
          ctx.beginPath();
          ctx.moveTo(x + off, 0);
          ctx.lineTo(x + off + sw, 0);
          ctx.lineTo(x + off + sw - h, h);
          ctx.lineTo(x + off - h, h);
          ctx.closePath();
          ctx.fill();
        }
      }
      const vertical = h > w * 3; // thin upright strip: run the text top-to-bottom
      ctx.save();
      if (vertical) { ctx.translate(w / 2, h / 2); ctx.rotate(Math.PI / 2); ctx.translate(-h / 2, -w / 2); }
      const W = vertical ? h : w, H = vertical ? w : h;
      const band = style === 'scarf' ? H * 0.42 : H;
      if (style === 'scarf') {
        ctx.fillStyle = bg;
        ctx.fillRect(0, (H - band) / 2, W, band);
      }
      const label = `${words}  •  `;
      ctx.font = `900 ${band * 0.72}px ${FONT}`;
      const lw = ctx.measureText(label).width;
      const dir = ctx.direction === 'rtl' ? 1 : -1; // Hebrew reads right-to-left, so scroll rightwards
      const off = ((t * band * 1.6) % lw) * dir;
      ctx.fillStyle = fg;
      ctx.textAlign = 'left';
      ctx.direction = 'ltr'; // place copies by x; each copy still shapes its own bidi run
      for (let x = -lw * 2; x < W + lw; x += lw) ctx.fillText(label, x + off, H / 2 + band * 0.04);
      ctx.restore();
      return;
    }

    let fgC = fg, bgC = bg;
    if (style === 'flash' && Math.floor(t * 2) % 2) [fgC, bgC] = [bgC, fgC];
    ctx.fillStyle = style === 'glow' ? '#000' : bgC;
    ctx.fillRect(0, 0, w, h);
    // tall boxes: one word per line so the letters can be bigger
    const lines = h > w * 1.1 && /\s/.test(words) ? words.split(/\s+/) : [words];
    const lineH = (h * 0.7) / lines.length;
    const base = Math.min(...lines.map((ln) => fitFont(ctx, ln, w * 0.84, lineH)));
    let size = base;
    if (style === 'pulse') size = base * (0.9 + 0.1 * Math.sin(t * 4));
    ctx.font = `900 ${size}px ${FONT}`;
    const ys = lines.map((_, i) => h / 2 + (i - (lines.length - 1) / 2) * size * 1.1);
    const fillLines = () => lines.forEach((ln, i) => ctx.fillText(ln, w / 2, ys[i] + size * 0.04));
    if (style === 'glow') {
      const flicker = Math.sin(t * 23) > 0.96 ? 0.35 : 1;
      ctx.shadowColor = bg;
      ctx.shadowBlur = size * 0.35;
      ctx.globalAlpha = flicker;
      ctx.fillStyle = bg;
      fillLines();
      ctx.shadowBlur = size * 0.12;
      ctx.fillStyle = fg;
      fillLines();
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;
      return;
    }
    ctx.fillStyle = fgC;
    fillLines();
    // thin frame in the text color, like a sign
    ctx.strokeStyle = fgC;
    ctx.lineWidth = Math.max(2, Math.min(w, h) * 0.025);
    ctx.strokeRect(ctx.lineWidth, ctx.lineWidth, w - ctx.lineWidth * 2, h - ctx.lineWidth * 2);
  },
};
