/** Projective (homography) math for 4-corner surface mapping. */

export type Pt = { x: number; y: number };
/** Row-major 3x3: [a b c; d e f; g h 1] */
export type Mat3 = [number, number, number, number, number, number, number, number, number];

/**
 * Homography mapping the unit square onto quad q (order: TL, TR, BR, BL).
 * (0,0)->q0, (1,0)->q1, (1,1)->q2, (0,1)->q3.  (Heckbert, "Fundamentals of Texture Mapping")
 */
export function squareToQuad(q: readonly Pt[]): Mat3 {
  const [p0, p1, p2, p3] = q;
  const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, dx3 = p0.x - p1.x + p2.x - p3.x;
  const dy1 = p1.y - p2.y, dy2 = p3.y - p2.y, dy3 = p0.y - p1.y + p2.y - p3.y;
  const den = dx1 * dy2 - dx2 * dy1 || 1e-12;
  const g = (dx3 * dy2 - dx2 * dy3) / den;
  const h = (dx1 * dy3 - dx3 * dy1) / den;
  return [
    p1.x - p0.x + g * p1.x, p3.x - p0.x + h * p3.x, p0.x,
    p1.y - p0.y + g * p1.y, p3.y - p0.y + h * p3.y, p0.y,
    g, h, 1,
  ];
}

export function multiply(A: Mat3, B: Mat3): Mat3 {
  const r = new Array(9) as Mat3;
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++)
      r[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j];
  return r;
}

export function invert(m: Mat3): Mat3 {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C || 1e-12;
  const r: Mat3 = [
    A, -(b * i - c * h), b * f - c * e,
    B, a * i - c * g, -(a * f - c * d),
    C, -(a * h - b * g), a * e - b * d,
  ];
  for (let k = 0; k < 9; k++) r[k] /= det;
  return r;
}

/** Homography mapping quad src onto quad dst (both TL, TR, BR, BL). */
export function quadToQuad(src: readonly Pt[], dst: readonly Pt[]): Mat3 {
  return multiply(squareToQuad(dst), invert(squareToQuad(src)));
}

export function apply(m: Mat3, p: Pt): Pt {
  const w = m[6] * p.x + m[7] * p.y + m[8];
  return { x: (m[0] * p.x + m[1] * p.y + m[2]) / w, y: (m[3] * p.x + m[4] * p.y + m[5]) / w };
}

/**
 * CSS matrix3d that maps an element of size w×h (transform-origin 0 0)
 * onto quad q given in the parent's pixel space.
 */
export function cssMatrix3d(q: readonly Pt[], w: number, h: number): string {
  const [a, b, c, d, e, f, g, hh] = squareToQuad(q);
  // H · diag(1/w, 1/h, 1), embedded in a column-major 4x4 with z passthrough.
  const m = [
    a / w, d / w, 0, g / w,
    b / h, e / h, 0, hh / h,
    0, 0, 1, 0,
    c, f, 0, 1,
  ];
  return `matrix3d(${m.map((v) => +v.toFixed(10)).join(',')})`;
}

export const dist = (p: Pt, q: Pt) => Math.hypot(p.x - q.x, p.y - q.y);
