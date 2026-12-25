/**
 * One shared WebGL2 context per window that renders fragment-shader effects.
 * Each call draws into the top-left w×h region of a grow-only canvas; scenes then
 * drawImage() that region onto their surface canvas.
 */
const HEADER = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform vec2 uOff;
uniform float uTime;
uniform float uHue;
out vec4 outColor;
#define PI 3.14159265
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 hash2(vec2 p) { float n = hash(p); return vec2(n, hash(p + n)); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0., a = .5; mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = m * p; a *= .5; }
  return v;
}
vec3 pal(float t) { return .5 + .5 * cos(6.28318 * (t + vec3(0., .33, .67))); }
vec3 hueShift(vec3 c, float a) {
  const vec3 k = vec3(.57735); float ca = cos(a);
  return c * ca + cross(k, c) * sin(a) + k * dot(k, c) * (1. - ca);
}
void mainImage(out vec3 col, vec2 fc);
void main() {
  vec3 col;
  mainImage(col, gl_FragCoord.xy - uOff);
  outColor = vec4(clamp(hueShift(col, uHue), 0., 1.), 1.);
}
#line 1
`;

const VERT = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }`;

interface Prog { prog: WebGLProgram; uRes: WebGLUniformLocation | null; uOff: WebGLUniformLocation | null;
  uTime: WebGLUniformLocation | null; uHue: WebGLUniformLocation | null }

let canvas: HTMLCanvasElement | null = null;
let gl: WebGL2RenderingContext | null = null;
const programs = new Map<string, Prog | null>();
const MAX = 2048;

function init(): boolean {
  if (gl) return true;
  canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true });
  if (!gl) return false;
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  return true;
}

function compile(id: string, frag: string): Prog | null {
  const g = gl!;
  const sh = (type: number, src: string) => {
    const s = g.createShader(type)!;
    g.shaderSource(s, src);
    g.compileShader(s);
    if (!g.getShaderParameter(s, g.COMPILE_STATUS)) console.error(`[fx ${id}]`, g.getShaderInfoLog(s));
    return s;
  };
  const prog = g.createProgram()!;
  g.attachShader(prog, sh(g.VERTEX_SHADER, VERT));
  g.attachShader(prog, sh(g.FRAGMENT_SHADER, HEADER + frag));
  g.bindAttribLocation(prog, 0, 'p');
  g.linkProgram(prog);
  if (!g.getProgramParameter(prog, g.LINK_STATUS)) {
    console.error(`[fx ${id}] link failed`, g.getProgramInfoLog(prog));
    return null;
  }
  const u = (n: string) => g.getUniformLocation(prog, n);
  return { prog, uRes: u('uRes'), uOff: u('uOff'), uTime: u('uTime'), uHue: u('uHue') };
}

/** Render shader `id` at w×h. Returns the GL canvas (draw its top-left w×h region) or null on failure. */
export function renderShader(id: string, frag: string, w: number, h: number, t: number, hueDeg: number) {
  if (!init()) return null;
  const g = gl!, c = canvas!;
  w = Math.min(MAX, Math.max(1, Math.round(w)));
  h = Math.min(MAX, Math.max(1, Math.round(h)));
  if (c.width < w || c.height < h) {
    c.width = Math.max(c.width, w);
    c.height = Math.max(c.height, h);
  }
  if (!programs.has(id)) programs.set(id, compile(id, frag));
  const p = programs.get(id);
  if (!p) return null;
  const y0 = c.height - h; // GL origin is bottom-left; put the region at the image's top-left
  g.viewport(0, y0, w, h);
  g.useProgram(p.prog);
  g.uniform2f(p.uRes, w, h);
  g.uniform2f(p.uOff, 0, y0);
  g.uniform1f(p.uTime, t);
  g.uniform1f(p.uHue, (hueDeg * Math.PI) / 180);
  g.enableVertexAttribArray(0);
  g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
  g.drawArrays(g.TRIANGLES, 0, 3);
  return c;
}
