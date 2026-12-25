/**
 * Hand-drawn (canvas) cast. Each sprite draws in a 100-unit box: feet at (0,0), about 100 tall,
 * facing +x. The caller scales/mirrors it. Emotes (text, zzz, hearts) are drawn unmirrored.
 */
import type { Actor, Prop } from './world';

type C = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

function ell(ctx: C, x: number, y: number, rx: number, ry: number, fill: string, stroke?: string, lw = 3) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

function eye(ctx: C, x: number, y: number, r: number, closed = false) {
  if (closed) {
    ctx.beginPath();
    ctx.arc(x, y - r * 0.3, r * 0.8, Math.PI * 0.15, Math.PI * 0.85);
    ctx.strokeStyle = '#2b1d12'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.stroke();
    return;
  }
  ell(ctx, x, y, r, r * 1.1, '#1d1420');
  ell(ctx, x - r * 0.3, y - r * 0.4, r * 0.38, r * 0.38, '#fff');
  ell(ctx, x + r * 0.35, y + r * 0.35, r * 0.15, r * 0.15, '#fff');
}

export function heart(ctx: C, x: number, y: number, s: number, color = '#ff3b6b') {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s / 20, s / 20);
  ctx.beginPath();
  ctx.moveTo(0, 6);
  ctx.bezierCurveTo(-14, -4, -8, -16, 0, -8);
  ctx.bezierCurveTo(8, -16, 14, -4, 0, 6);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.restore();
}

export function ball(ctx: C, x: number, y: number, s: number, spin = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(spin);
  const r = s / 2;
  ell(ctx, 0, 0, r, r, '#fff', '#222', Math.max(1, r * 0.12));
  ctx.fillStyle = '#e30613';
  const patch = (a: number, d: number, pr: number) => {
    ctx.beginPath();
    for (let k = 0; k < 5; k++) {
      const ang = a + (k * TAU) / 5;
      const px = Math.cos(a) * d + Math.cos(ang) * pr, py = Math.sin(a) * d + Math.sin(ang) * pr;
      k ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.closePath(); ctx.fill();
  };
  patch(0, 0, r * 0.32);
  for (let k = 0; k < 5; k++) patch((k * TAU) / 5 + 0.6, r * 0.85, r * 0.25);
  ctx.restore();
}

// ---------------------------------------------------------------- capybara
function capy(ctx: C, a: Actor, t: number) {
  const bath = a.active && a.action === 'bath';
  const eat = a.active && a.action === 'eat';
  const chill = a.active && (a.action === 'chill' || a.action === 'hug');
  const body = '#b5834f', line = '#6b4423';
  if (!bath) {
    ([[-34, 0], [-14, 1], [16, 0], [36, 1]] as const).forEach(([lx, p]) => {
      const lift = a.walking ? Math.max(0, Math.sin(t * 14 + p * Math.PI)) * 6 : 0;
      ctx.fillStyle = '#8a5a2e';
      ctx.beginPath(); ctx.roundRect(lx - 6, -16 - lift, 12, 16, 4); ctx.fill();
    });
  }
  const breathe = Math.sin(t * 2) * 1.2;
  ell(ctx, 0, -38, 52, 31 + breathe, body, line);
  const bob = eat ? Math.sin(t * 12) * 2 : 0;
  ell(ctx, 40, -57 + bob, 28, 24, body, line);
  ell(ctx, 61, -50 + bob, 15, 13, '#a87545', line);
  ell(ctx, 25, -79 + bob, 7, 6, '#7a4f2a');
  eye(ctx, 46, -63 + bob, 4, chill || eat);
  ell(ctx, 70, -53 + bob, 2.5, 2, '#3b2614');
  ell(ctx, 48, -48 + bob, 6, 3.5, 'rgba(255,120,120,.45)');
  if (chill || bath) { // the famous orange on the head
    ell(ctx, 36, -86, 11, 10, '#ff9f1c', '#c96f00', 2);
    ell(ctx, 41, -97, 5, 3, '#3fa34d');
  }
  if (eat) { // watermelon slice
    ctx.save(); ctx.translate(82, -44 + bob);
    ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI); ctx.closePath();
    ctx.fillStyle = '#ff4d5e'; ctx.fill();
    ctx.strokeStyle = '#2fa84f'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI); ctx.stroke();
    ctx.fillStyle = '#222';
    for (const [sx, sy] of [[-6, 4], [0, 7], [6, 4]]) ell(ctx, sx, sy, 1.4, 2, '#222');
    ctx.restore();
  }
  if (bath) {
    ell(ctx, 0, -14, 72, 20, 'rgba(90,180,255,.9)', '#2b7bd6');
    ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let k = 0; k < 3; k++) {
      const ph = (t * 0.7 + k / 3) % 1;
      ctx.globalAlpha = 1 - ph;
      ctx.beginPath();
      const sx = -30 + k * 28, sy = -60 - ph * 50;
      ctx.moveTo(sx, sy); ctx.quadraticCurveTo(sx + 8, sy - 8, sx, sy - 16); ctx.quadraticCurveTo(sx - 8, sy - 24, sx, sy - 32);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}

export function duck(ctx: C, t: number, walking: boolean) {
  const w = walking ? Math.sin(t * 16) * 0.12 : 0;
  ctx.save(); ctx.rotate(w);
  ell(ctx, 0, -10, 13, 9, '#ffd93b', '#c9a100', 2);
  ell(ctx, 9, -22, 8, 8, '#ffd93b', '#c9a100', 2);
  ctx.fillStyle = '#ff8c1a';
  ctx.beginPath(); ctx.moveTo(16, -23); ctx.lineTo(23, -21); ctx.lineTo(16, -19); ctx.closePath(); ctx.fill();
  ell(ctx, 11, -24, 1.6, 1.8, '#222');
  ctx.restore();
}

// ---------------------------------------------------------------- mochi blob
function mochi(ctx: C, a: Actor, t: number) {
  const color = a.def.color;
  let jump = 0, sq = 1;
  if (a.active && (a.action === 'bounce' || a.action === 'play' && a.kick)) {
    const p = (a.actT * 1.6) % 1;
    jump = Math.sin(p * Math.PI) * 26;
    sq = p < 0.12 || p > 0.88 ? 1.15 : 0.94;
  }
  if (a.walking) sq = 1 + 0.08 * Math.sin(t * 16);
  if (a.hopping) sq = 0.9;
  const w = 74 * sq, h = 80 / sq;
  ctx.translate(0, -jump);
  ctx.beginPath();
  ctx.moveTo(-w / 2, 0);
  ctx.bezierCurveTo(-w / 2 - 4, -h * 1.28, w / 2 + 4, -h * 1.28, w / 2, 0);
  ctx.closePath();
  ctx.fillStyle = color; ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 3; ctx.stroke();
  // little horns
  ctx.fillStyle = 'rgba(0,0,0,.18)';
  for (const sx of [-15, 15]) {
    ctx.beginPath(); ctx.moveTo(sx - 6, -h * 0.9); ctx.lineTo(sx, -h * 1.08); ctx.lineTo(sx + 6, -h * 0.9); ctx.closePath(); ctx.fill();
  }
  const sleep = a.active && a.action === 'sleep';
  eye(ctx, -13, -h * 0.47, 8, sleep);
  eye(ctx, 15, -h * 0.47, 8, sleep);
  ell(ctx, -25, -h * 0.32, 7, 4, 'rgba(255,80,130,.5)');
  ell(ctx, 27, -h * 0.32, 7, 4, 'rgba(255,80,130,.5)');
  ctx.strokeStyle = '#2b1d22'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(-2, -h * 0.33, 3.5, 0, Math.PI); ctx.arc(5, -h * 0.33, 3.5, 0, Math.PI); ctx.stroke();
  if (a.active && (a.action === 'wave' || a.action === 'hug')) {
    ctx.save(); ctx.translate(w / 2 - 6, -h * 0.45); ctx.rotate(-0.9 + Math.sin(t * 10) * 0.6);
    ell(ctx, 10, 0, 11, 7, color, 'rgba(0,0,0,.35)', 2.5); ctx.restore();
  }
}

// ---------------------------------------------------------------- fuzzy monster
function fuzzy(ctx: C, a: Actor, t: number) {
  const color = a.def.color, dark = '#3a2a8f';
  const dance = a.active && (a.action === 'dance' || a.action === 'hug');
  const sway = dance ? Math.sin(t * 6) * 0.15 : a.walking ? Math.sin(t * 14) * 0.05 : 0;
  ctx.rotate(sway);
  const stepL = a.walking ? Math.max(0, Math.sin(t * 14)) * 5 : 0, stepR = a.walking ? Math.max(0, -Math.sin(t * 14)) * 5 : 0;
  ell(ctx, -14, -4 - stepL, 11, 6, dark);
  ell(ctx, 14, -4 - stepR, 11, 6, dark);
  // arms
  ctx.strokeStyle = dark; ctx.lineWidth = 6; ctx.lineCap = 'round';
  const up = dance || (a.active && a.action === 'roar') ? 1 : 0;
  const wave = a.active && (a.action === 'wave' || a.action === 'play');
  for (const side of [-1, 1]) {
    const lift = up ? -20 + Math.sin(t * 8 + side) * 8 : wave && side === 1 ? -26 + Math.sin(t * 10) * 10 : 8;
    ctx.beginPath(); ctx.moveTo(side * 32, -46); ctx.lineTo(side * 50, -46 + lift); ctx.stroke();
    ell(ctx, side * 50, -46 + lift, 6, 6, color, dark, 2);
  }
  // fur
  ctx.beginPath();
  const n = 28;
  for (let i = 0; i <= n; i++) {
    const ang = (i / n) * TAU;
    const r = (i % 2 ? 44 : 38) + Math.sin(t * 5 + i) * 1.5;
    const px = Math.cos(ang) * r, py = -48 + Math.sin(ang) * r;
    i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = color; ctx.fill();
  ctx.strokeStyle = dark; ctx.lineWidth = 3; ctx.stroke();
  // one big eye
  ell(ctx, 2, -56, 16, 16, '#fff', dark, 2.5);
  const look = Math.sin(t * 0.9) * 4;
  ell(ctx, 4 + look, -55, 7.5, 7.5, '#1d1420');
  ell(ctx, 1 + look, -58, 2.6, 2.6, '#fff');
  // mouth
  if (a.active && a.action === 'roar') {
    ell(ctx, 2, -30, 11, 8, '#3a1030');
  } else {
    ctx.strokeStyle = '#2a1a5e'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(2, -36, 10, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  }
  ctx.fillStyle = '#fff';
  for (const tx of [-4, 7]) { ctx.beginPath(); ctx.moveTo(tx - 3, -27); ctx.lineTo(tx, -22); ctx.lineTo(tx + 3, -27); ctx.closePath(); ctx.fill(); }
}

// ---------------------------------------------------------------- red fan (Hapoel colors)
function fan(ctx: C, a: Actor, t: number) {
  const red = '#e30613', dark = '#8a0009';
  const cheer = a.active && (a.action === 'cheer' || a.action === 'hug');
  const flag = a.active && a.action === 'flag';
  const kickSolo = a.active && a.action === 'kick';
  const jump = cheer ? Math.abs(Math.sin(a.actT * 5)) * 12 : 0;
  ctx.translate(0, -jump);
  const kickLeg = (kickSolo && Math.abs(Math.sin(a.actT * 5)) < 0.3) || a.kick;
  const stepL = a.walking ? Math.max(0, Math.sin(t * 14)) * 5 : 0, stepR = a.walking ? Math.max(0, -Math.sin(t * 14)) * 5 : 0;
  ell(ctx, -13, -4 - stepL, 10, 6, dark);
  if (kickLeg) { ctx.save(); ctx.translate(16, -8); ctx.rotate(-0.7); ell(ctx, 8, 0, 11, 6, dark); ctx.restore(); }
  else ell(ctx, 13, -4 - stepR, 10, 6, dark);
  // arms
  ctx.strokeStyle = dark; ctx.lineWidth = 6; ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const raised = cheer || (flag && side === 1);
    const ly = raised ? -88 + Math.sin(t * 9 + side) * 4 : -30;
    ctx.beginPath(); ctx.moveTo(side * 28, -50); ctx.lineTo(side * 44, ly); ctx.stroke();
  }
  if (flag) {
    const hx = 44, hy = -88;
    ctx.strokeStyle = '#6b4423'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(hx, hy + 14); ctx.lineTo(hx, hy - 34); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(hx, hy - 34);
    for (let k = 0; k <= 10; k++) ctx.lineTo(hx + k * 4, hy - 34 + Math.sin(t * 8 + k * 0.6) * 3);
    for (let k = 10; k >= 0; k--) ctx.lineTo(hx + k * 4, hy - 12 + Math.sin(t * 8 + k * 0.6) * 3);
    ctx.closePath();
    ctx.fillStyle = red; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.fillRect(hx + 2, hy - 25 + Math.sin(t * 8) * 2, 36, 4);
  }
  // body + horns
  for (const sx of [-1, 1]) {
    ctx.fillStyle = '#ffd6d9';
    ctx.beginPath(); ctx.moveTo(sx * 12, -74); ctx.quadraticCurveTo(sx * 22, -96, sx * 26, -86); ctx.lineTo(sx * 22, -70); ctx.closePath(); ctx.fill();
  }
  ell(ctx, 0, -44, 34, 36, red, dark);
  eye(ctx, -9, -56, 7);
  eye(ctx, 13, -56, 7);
  ell(ctx, -20, -44, 6, 3.5, 'rgba(255,200,200,.6)');
  ell(ctx, 24, -44, 6, 3.5, 'rgba(255,200,200,.6)');
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(2, -46, 9, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  // red & white striped scarf
  ctx.save();
  ctx.beginPath(); ctx.roundRect(-34, -32, 68, 11, 5); ctx.clip();
  for (let k = -34; k < 34; k += 8) { ctx.fillStyle = (k / 8) % 2 ? '#fff' : '#ff4d5e'; ctx.fillRect(k, -32, 8, 11); }
  ctx.restore();
  ctx.strokeStyle = dark; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(-34, -32, 68, 11, 5); ctx.stroke();
  ctx.save(); ctx.translate(-20, -24); ctx.rotate(0.25 + Math.sin(t * 4) * 0.12);
  for (let k = 0; k < 3; k++) { ctx.fillStyle = k % 2 ? '#ff4d5e' : '#fff'; ctx.fillRect(-5, k * 7, 10, 7); }
  ctx.strokeStyle = dark; ctx.strokeRect(-5, 0, 10, 21);
  ctx.restore();
  if (kickSolo) ball(ctx, 26, -14 - Math.abs(Math.sin(a.actT * 5)) * 46, 18, a.actT * 6);
}

const DRAW = { capy, fan, mochi, fuzzy };

export function drawActor(ctx: C, a: Actor, t: number) {
  // soft shadow on the shelf
  if (!a.hopping) {
    ctx.save(); ctx.globalAlpha = 0.28;
    ell(ctx, a.x, a.y, a.size * (a.def.kind === 'capy' ? 0.55 : 0.38), a.size * 0.07, '#000');
    ctx.restore();
  }
  ctx.save();
  ctx.translate(a.x, a.y);
  const k = a.size / 100;
  ctx.scale(k * a.facing, k);
  DRAW[a.def.kind](ctx, a, t);
  ctx.restore();
  emote(ctx, a, t);
}

function bubble(ctx: C, x: number, y: number, s: number, text: string) {
  ctx.save();
  ctx.font = `800 ${s}px "Arial Hebrew", system-ui, sans-serif`;
  ctx.direction = /[\u0590-\u05FF]/.test(text) ? 'rtl' : 'ltr';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + s * 0.9, h = s * 1.5;
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#222'; ctx.lineWidth = Math.max(1.5, s * 0.08);
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - h, w, h, h / 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - s * 0.25, y - 1); ctx.lineTo(x, y + s * 0.4); ctx.lineTo(x + s * 0.25, y - 1); ctx.fill();
  ctx.fillStyle = '#e30613';
  ctx.fillText(text, x, y - h / 2);
  ctx.restore();
}

function floaters(ctx: C, x: number, y: number, s: number, t: number, glyph: string, color: string) {
  ctx.save();
  ctx.textAlign = 'center';
  for (let j = 0; j < 3; j++) {
    const ph = (t * 0.6 + j / 3) % 1;
    ctx.globalAlpha = 1 - ph;
    ctx.fillStyle = color;
    ctx.font = `900 ${s * (0.6 + ph * 0.6)}px system-ui, sans-serif`;
    ctx.fillText(glyph, x + Math.sin(ph * 6 + j) * s * 0.4 + ph * s * 0.6, y - ph * s * 2.2);
  }
  ctx.restore();
}

function emote(ctx: C, a: Actor, t: number) {
  if (!a.active) return;
  const top = a.y - a.size * 1.08, s = a.size * 0.2;
  const sleepy = (a.def.kind === 'capy' && a.action === 'chill') || (a.def.kind === 'mochi' && a.action === 'sleep');
  if (sleepy) return floaters(ctx, a.x + a.facing * a.size * 0.25, top, s, t, 'z', '#ffffff');
  if (a.action === 'dance') return floaters(ctx, a.x, top, s, t, '♪', '#ffe066');
  if (a.def.kind === 'fan' && a.action === 'cheer' && a.actT % 3 < 2) return bubble(ctx, a.x, top - s * 0.4, s, 'יאללה הפועל!');
  if (a.action === 'roar' && a.actT % 2 < 1.2) return bubble(ctx, a.x, top, s, 'בּוּ!');
}

export function drawProp(ctx: C, p: Prop) {
  if (p.type === 'ball') ball(ctx, p.x, p.y, p.size, p.spin);
  else heart(ctx, p.x, p.y, p.size);
}
