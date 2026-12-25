/**
 * The creature story: a pure function of time. Given the surfaces and t, work out where every
 * creature is, what it's doing and who it's playing with. Because nothing is random or stored,
 * the control preview and the stage compute the exact same story from the shared clock.
 *
 * Each creature moves along a path through the surfaces (ping-pong, so they meet), one surface
 * per BEAT: hop in across the gap, walk to its spot, do an activity, walk to the edge, hop on.
 */
import { apply, dist, squareToQuad, type Mat3, type Pt } from '../homography';
import type { AppState, PathMode, Surface } from '../state';

export const BEAT = 7;
const HOP = 1.1, WALK = 0.9, FLOOR = 0.87;

export type Kind = 'capy' | 'fan' | 'mochi' | 'fuzzy';
export interface CastDef { id: string; kind: Kind; name: string; color: string; solo: string[] }

export const CAST: CastDef[] = [
  { id: 'capy', kind: 'capy', name: 'Capybara + ducklings', color: '#b5834f', solo: ['chill', 'bath', 'eat'] },
  { id: 'fan', kind: 'fan', name: 'Red fan (Hapoel)', color: '#e30613', solo: ['cheer', 'kick', 'flag'] },
  { id: 'mochi-pink', kind: 'mochi', name: 'Pink mochi', color: '#ffb3d1', solo: ['bounce', 'wave', 'sleep'] },
  { id: 'fuzzy', kind: 'fuzzy', name: 'Fuzzy monster', color: '#7b5cff', solo: ['dance', 'roar', 'wave'] },
  { id: 'mochi-mint', kind: 'mochi', name: 'Mint mochi', color: '#9ff0cf', solo: ['bounce', 'wave', 'sleep'] },
  { id: 'mochi-sun', kind: 'mochi', name: 'Sunny mochi', color: '#ffe066', solo: ['bounce', 'wave', 'sleep'] },
];

export interface Spot { s: Surface; H: Mat3; c: Pt; area: number; h: number }

const polyArea = (q: Pt[]) =>
  Math.abs(q.reduce((a, p, i) => { const n = q[(i + 1) % q.length]; return a + p.x * n.y - n.x * p.y; }, 0)) / 2;

/** Surfaces creatures can visit, in walking order. Thin strips (small area) are skipped. */
export function buildPath(state: AppState, W: number, H: number): Spot[] {
  const spots: Spot[] = state.surfaces
    .filter((s) => s.visible && s.creatures !== false)
    .map((s) => {
      const q = s.corners.map((p) => ({ x: p.x * W, y: p.y * H }));
      const Hm = squareToQuad(q);
      return { s, H: Hm, c: apply(Hm, { x: 0.5, y: 0.5 }), area: polyArea(q), h: (dist(q[0], q[3]) + dist(q[1], q[2])) / 2 };
    });
  if (!spots.length) return [];
  const maxA = Math.max(...spots.map((s) => s.area));
  const big = spots.filter((s) => s.area >= maxA * 0.3);
  return order(big, state.creatures.path);
}

function order(spots: Spot[], mode: PathMode): Spot[] {
  if (mode === 'list') return spots;
  const byX = (dir: number) => (a: Spot, b: Spot) => (a.c.x - b.c.x) * dir;
  if (mode === 'ltr' || mode === 'rtl') return [...spots].sort(byX(mode === 'ltr' ? 1 : -1));
  // snake: split into rows by y, alternate direction per row
  const sorted = [...spots].sort((a, b) => a.c.y - b.c.y);
  const medH = [...spots].sort((a, b) => a.h - b.h)[spots.length >> 1].h;
  const rows: Spot[][] = [];
  for (const s of sorted) {
    const row = rows[rows.length - 1];
    if (row && s.c.y - row[0].c.y < medH * 0.5) row.push(s);
    else rows.push([s]);
  }
  let dir = mode === 'snake-l' ? 1 : -1;
  return rows.flatMap((r) => { const o = r.sort(byX(dir)); dir = -dir; return o; });
}

export const hash = (a: number, b: number) => {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const lerp = (a: number, b: number, f: number) => a + (b - a) * f;
const ease = (f: number) => (f <= 0 ? 0 : f >= 1 ? 1 : f * f * (3 - 2 * f));
const mod = (a: number, n: number) => ((a % n) + n) % n;

export interface Actor {
  ci: number; def: CastDef;
  x: number; y: number; size: number; facing: number;
  walking: boolean; hopping: boolean; active: boolean;
  /** Seconds into the current activity. */
  actT: number;
  action: string;
  pathIdx: number;
  partner?: number;
  /** For ball play: true while this actor is kicking. */
  kick?: boolean;
}

export interface Prop { type: 'ball' | 'heart'; x: number; y: number; size: number; spin?: number }

export class World {
  readonly N: number;
  private P: number;
  constructor(readonly path: Spot[], readonly cast: CastDef[], readonly sizeMul = 1) {
    this.N = path.length;
    this.P = Math.max(1, 2 * this.N - 2);
  }

  /** Path index of creature ci during beat b (pauses one beat in four, offset per creature). */
  idx(ci: number, b: number): number {
    if (this.N <= 1) return 0;
    const moves = b - Math.floor((b + ci) / 4);
    const dir = ci % 2 ? -1 : 1;
    const start = Math.round((ci * this.P) / this.cast.length);
    const m = mod(start + dir * moves, this.P);
    return m < this.N ? m : this.P - m;
  }

  /** Horizontal spot (0..1 across the surface) for ci in beat b; shares space when several land together. */
  spotU(ci: number, b: number): number {
    const here = this.idx(ci, b);
    const mates = this.cast.map((_, j) => j).filter((j) => this.idx(j, b) === here);
    if (mates.length === 1) return 0.3 + 0.4 * hash(ci * 31 + 7, b);
    const rank = mates.indexOf(ci);
    return 0.22 + (0.56 * rank) / (mates.length - 1);
  }

  private map(i: number, u: number, v = FLOOR) { return apply(this.path[i].H, { x: u, y: v }); }
  private sizeAt(i: number, u: number) {
    return dist(this.map(i, u, 0.95), this.map(i, u, 0.15)) / 0.8 * 0.4 * this.sizeMul;
  }
  private edgeU(from: number, to: number) { return this.path[to].c.x >= this.path[from].c.x ? 0.9 : 0.1; }
  private screenDir(i: number, u0: number, u1: number) {
    const d = this.map(i, u1).x - this.map(i, u0).x;
    return d >= 0 ? 1 : -1;
  }

  /** Where creature ci is at time t (no interactions applied). */
  actorAt(ci: number, t: number): Actor {
    const def = this.cast[ci];
    const b = Math.floor(t / BEAT), ph = t - b * BEAT;
    const i = this.idx(ci, b), ip = this.idx(ci, b - 1), inx = this.idx(ci, b + 1);
    const arrived = ip !== i, leaving = inx !== i;
    const uS = this.spotU(ci, b);
    const base = { ci, def, walking: false, hopping: false, active: false, actT: 0, pathIdx: i,
      action: def.solo[Math.floor(hash(ci * 7 + 1, b) * def.solo.length)] };

    if (arrived && ph < HOP) {
      const p0 = this.map(ip, this.edgeU(ip, i)), p1 = this.map(i, this.edgeU(i, ip));
      const f = ph / HOP, e = ease(f);
      const s0 = this.sizeAt(ip, this.edgeU(ip, i)), s1 = this.sizeAt(i, this.edgeU(i, ip));
      const size = lerp(s0, s1, e);
      return { ...base, hopping: true, size, facing: p1.x >= p0.x ? 1 : -1,
        x: lerp(p0.x, p1.x, e), y: lerp(p0.y, p1.y, e) - Math.sin(Math.PI * f) * (dist(p0, p1) * 0.3 + size * 0.8) };
    }
    const tIn = arrived ? HOP : 0, tOut = leaving ? BEAT - WALK : BEAT;
    const uFrom = arrived ? this.edgeU(i, ip) : this.spotU(ci, b - 1);
    let u: number, walking = false, facing: number, active = false, actT = 0;
    if (ph < tIn + WALK && Math.abs(uFrom - uS) > 0.005) {
      u = lerp(uFrom, uS, ease((ph - tIn) / WALK)); walking = true; facing = this.screenDir(i, uFrom, uS);
    } else if (ph > tOut) {
      const uTo = this.edgeU(i, inx);
      u = lerp(uS, uTo, ease((ph - tOut) / WALK)); walking = true; facing = this.screenDir(i, uS, uTo);
    } else {
      u = uS; active = true; actT = ph - (tIn + WALK);
      facing = hash(ci, b * 3) > 0.5 ? 1 : -1;
    }
    const p = this.map(i, u);
    return { ...base, x: p.x, y: p.y, size: this.sizeAt(i, u), facing, walking, active, actT };
  }

  /** Everyone at time t, with interactions (hugs, ball passes, hearts) and props. */
  frame(t: number): { actors: Actor[]; props: Prop[] } {
    const actors = this.cast.map((_, ci) => this.actorAt(ci, t));
    const props: Prop[] = [];
    const b = Math.floor(t / BEAT);
    const free = new Set(actors.filter((a) => a.active).map((a) => a.ci));
    for (const a of actors) {
      if (!free.has(a.ci)) continue;
      const mate = actors.find((o) => o.ci !== a.ci && free.has(o.ci) &&
        (o.pathIdx === a.pathIdx || Math.abs(o.pathIdx - a.pathIdx) === 1));
      if (!mate) continue;
      free.delete(a.ci); free.delete(mate.ci);
      a.partner = mate.ci; mate.partner = a.ci;
      a.facing = mate.x >= a.x ? 1 : -1; mate.facing = -a.facing;
      const actT = Math.min(a.actT, mate.actT);
      if (a.pathIdx === mate.pathIdx) {
        a.action = mate.action = 'hug';
        props.push({ type: 'heart', x: (a.x + mate.x) / 2, y: Math.min(a.y, mate.y) - Math.max(a.size, mate.size) * (1.15 + 0.08 * Math.sin(t * 5)), size: a.size * 0.28 });
        continue;
      }
      const ballGame = a.def.kind === 'fan' || mate.def.kind === 'fan' || hash(b, a.ci + mate.ci * 9) > 0.5;
      if (ballGame) {
        a.action = mate.action = 'play';
        const legT = 0.85, q = actT / legT, leg = Math.floor(q), f = q - leg;
        const [from, to] = leg % 2 ? [mate, a] : [a, mate];
        from.kick = f < 0.2;
        const p0 = { x: from.x + from.facing * from.size * 0.25, y: from.y - from.size * 0.08 };
        const p1 = { x: to.x + to.facing * to.size * 0.25, y: to.y - to.size * 0.08 };
        const s = (from.size + to.size) / 2;
        props.push({ type: 'ball', size: s * 0.22, spin: t * 9 * (p1.x > p0.x ? 1 : -1),
          x: lerp(p0.x, p1.x, f), y: lerp(p0.y, p1.y, f) - Math.sin(Math.PI * f) * (dist(p0, p1) * 0.35 + s * 0.6) });
      } else {
        a.action = mate.action = 'wave';
        for (let k = 0; k < 3; k++) {
          const f = (actT * 0.55 + k / 3) % 1;
          const [from, to] = Math.floor(actT * 0.55 + k / 3) % 2 ? [mate, a] : [a, mate];
          const p0 = { x: from.x, y: from.y - from.size * 0.9 }, p1 = { x: to.x, y: to.y - to.size * 0.9 };
          props.push({ type: 'heart', size: from.size * 0.2 * (0.7 + 0.3 * Math.sin(Math.PI * f)),
            x: lerp(p0.x, p1.x, f), y: lerp(p0.y, p1.y, f) - Math.sin(Math.PI * f) * dist(p0, p1) * 0.25 });
        }
      }
    }
    return { actors, props };
  }
}
