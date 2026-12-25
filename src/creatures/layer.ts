/** Draws the creature story onto a canvas in stage pixel space (above all surfaces). */
import type { AppState } from '../state';
import { CAST, World, buildPath, type Actor } from './world';
import { drawActor, drawProp, duck } from './sprites';

export function storyTime(state: AppState, now = Date.now()) {
  return ((now - state.creatures.epoch) / 1000) * state.creatures.speed;
}

export function drawCreatures(ctx: CanvasRenderingContext2D, state: AppState, W: number, H: number) {
  const cs = state.creatures;
  if (!cs?.enabled) return;
  const path = buildPath(state, W, H);
  const cast = CAST.filter((c) => cs.cast.includes(c.id));
  if (!path.length || !cast.length) return;
  const world = new World(path, cast, cs.size);
  const t = storyTime(state);
  const { actors, props } = world.frame(t);

  type Item = { y: number; draw: () => void };
  const items: Item[] = actors.map((a) => ({ y: a.y, draw: () => drawActor(ctx, a, t) }));

  // ducklings trail the capybara (its own path, a little behind in time)
  const ci = cast.findIndex((c) => c.kind === 'capy');
  if (ci >= 0) {
    const capy = actors[ci];
    for (let j = 1; j <= 3; j++) {
      const back: Actor = world.actorAt(ci, t - 0.28 * j);
      const sitting = capy.active;
      // line up on the side of the capybara with more room (toward the middle of its cubby)
      const side = world.path[capy.pathIdx].c.x >= capy.x ? 1 : -1;
      const x = sitting ? capy.x + side * capy.size * (0.42 + 0.2 * j) : back.x - back.facing * capy.size * 0.5;
      const y = sitting ? capy.y - (capy.action === 'bath' ? capy.size * 0.1 : 0) : back.y;
      const facing = sitting ? -side : back.facing;
      const s = (sitting ? capy.size : back.size) * 0.38;
      items.push({ y, draw: () => {
        ctx.save(); ctx.translate(x, y); ctx.scale((s / 30) * facing, s / 30);
        duck(ctx, t + j, !sitting || back.walking || back.hopping); ctx.restore();
      } });
    }
  }
  items.sort((a, b) => a.y - b.y).forEach((it) => it.draw());
  props.forEach((p) => drawProp(ctx, p));
}
