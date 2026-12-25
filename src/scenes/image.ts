import type { Scene } from './types';
import { getImage, kindOf, mediaName } from '../media';
import { drawFit, placeholder } from './fit';

export const image: Scene = {
  id: 'image',
  name: 'Image',
  draw({ ctx, w, h, surface }) {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    const src = kindOf(surface.media) === 'image' ? surface.media : undefined;
    const img = src ? getImage(src) : null;
    if (!img || !img.complete || !img.naturalWidth) {
      return placeholder(ctx, w, h, src ? `loading ${mediaName(src)}…` : 'no image selected');
    }
    drawFit(ctx, img, img.naturalWidth, img.naturalHeight, w, h, surface.fit);
  },
};
