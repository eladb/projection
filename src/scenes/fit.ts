import type { Fit } from '../state';

/** Draw a w0×h0 source into a w×h canvas using stretch / cover / contain. */
export function drawFit(ctx: CanvasRenderingContext2D, src: CanvasImageSource, w0: number, h0: number,
  w: number, h: number, fit: Fit = 'stretch') {
  if (fit === 'stretch') return ctx.drawImage(src, 0, 0, w, h);
  const vr = w0 / h0, sr = w / h;
  const scale = fit === 'cover' ? (vr > sr ? h / h0 : w / w0) : (vr > sr ? w / w0 : h / h0);
  const dw = w0 * scale, dh = h0 * scale;
  ctx.drawImage(src, (w - dw) / 2, (h - dh) / 2, dw, dh);
}

export function placeholder(ctx: CanvasRenderingContext2D, w: number, h: number, text: string) {
  ctx.fillStyle = '#666';
  ctx.font = `${Math.max(12, h / 20)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2);
}
