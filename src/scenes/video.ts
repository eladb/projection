import type { Scene } from './types';
import { getVideo, kindOf, mediaName } from '../media';
import { drawFit, placeholder } from './fit';

export const video: Scene = {
  id: 'video',
  name: 'Video',
  draw({ ctx, w, h, surface, audio }) {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    const src = kindOf(surface.media) === 'video' ? surface.media : undefined;
    const v = src ? getVideo(src, !!surface.sound && audio) : null;
    if (!v || v.readyState < 2 || !v.videoWidth) {
      return placeholder(ctx, w, h, src ? `loading ${mediaName(src)}…` : 'no video selected');
    }
    drawFit(ctx, v, v.videoWidth, v.videoHeight, w, h, surface.fit);
  },
};
