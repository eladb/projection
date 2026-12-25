/** GPU effects: each is a GLSL mainImage(out vec3 col, vec2 fc) using uRes/uTime and helpers from gl.ts. */
import type { Scene } from './types';
import { renderShader } from '../gl';

/** Shaders render at most this many pixels on the long edge, then upscale (projector is ~720p). */
const SHADER_MAX_EDGE = 1280;

function shaderScene(id: string, name: string, frag: string): Scene {
  return {
    id, name, category: 'effect',
    draw({ ctx, w, h, t, hue }) {
      const k = Math.min(1, SHADER_MAX_EDGE / Math.max(w, h));
      const rw = Math.round(w * k), rh = Math.round(h * k);
      const src = renderShader(id, frag, rw, rh, t, hue);
      if (!src) {
        ctx.fillStyle = '#300';
        ctx.fillRect(0, 0, w, h);
        return;
      }
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(src, 0, 0, rw, rh, 0, 0, w, h);
    },
  };
}

export const shaderEffects: Scene[] = [
  shaderScene('plasma', 'Plasma', `
void mainImage(out vec3 col, vec2 fc) {
  vec2 uv = fc / uRes.y; float t = uTime;
  vec2 c = vec2(.5 * uRes.x / uRes.y, .5);
  float v = sin(uv.x * 6. + t) + sin(uv.y * 5. - t * 1.3) + sin((uv.x + uv.y) * 4. + t * .7)
          + sin(length(uv - c) * 10. - t * 2.);
  col = pal(v * .25 + t * .05);
}`),

  shaderScene('tunnel', 'Neon tunnel', `
void mainImage(out vec3 col, vec2 fc) {
  vec2 p = (2. * fc - uRes) / uRes.y;
  float a = atan(p.y, p.x), r = length(p);
  vec2 uv = vec2(a / PI, .35 / r + uTime * .6);
  float gx = pow(abs(sin(uv.x * 8. * PI)), 40.);
  float gy = pow(abs(sin(uv.y * 2. * PI)), 30.);
  col = pal(uv.y * .15 + .6) * (gx + gy) * 1.6 * smoothstep(0., .5, r);
  col += pal(uv.y * .15) * .12 / (r + .2);
}`),

  shaderScene('aurora', 'Aurora', `
void mainImage(out vec3 col, vec2 fc) {
  vec2 uv = fc / uRes;
  col = vec3(.0, .01, .04) + vec3(0., .02, .06) * uv.y;
  float s = step(.996, hash(floor(fc / 2.))) * (.5 + .5 * sin(uTime * 3. + hash(floor(fc)) * 40.));
  col += s * .8 * uv.y;
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float n = fbm(vec2(uv.x * 2.5 + fi * 1.7, uTime * .12 + fi));
    float y = .35 + .4 * n + fi * .04;
    float d = uv.y - y;
    float curtain = exp(-abs(d) * 18.) + smoothstep(0., .35, d) * exp(-d * 4.) * .25;
    float rays = .6 + .4 * sin(uv.x * 90. + n * 20. + uTime);
    col += mix(vec3(.1, 1., .5), vec3(.6, .2, 1.), fi / 3. + d) * curtain * rays * .35;
  }
}`),

  shaderScene('kaleido', 'Kaleidoscope', `
void mainImage(out vec3 col, vec2 fc) {
  vec2 p = (2. * fc - uRes) / uRes.y;
  float a = atan(p.y, p.x) + uTime * .1, r = length(p);
  float n = 8.; a = mod(a, 2. * PI / n); a = abs(a - PI / n);
  p = r * vec2(cos(a), sin(a)) * 1.3;
  vec3 acc = vec3(0);
  for (int i = 0; i < 7; i++) {
    p = abs(p) / dot(p, p) - vec2(.85 + .1 * sin(uTime * .21), .6 + .1 * cos(uTime * .17));
    acc += pal(length(p) * .2 + float(i) * .07 + uTime * .05) * exp(-length(p) * 1.5);
  }
  col = acc * .6 * smoothstep(1.6, .2, r);
}`),

  shaderScene('liquid', 'Liquid metal', `
void mainImage(out vec3 col, vec2 fc) {
  vec2 uv = fc / uRes.y * 2.5; float t = uTime * .5;
  vec2 q = vec2(fbm(uv + t * .2), fbm(uv + vec2(5.2, 1.3) - t * .15));
  vec2 r = vec2(fbm(uv + 4. * q + vec2(1.7, 9.2) + t * .3), fbm(uv + 4. * q + vec2(8.3, 2.8) - t * .25));
  float f = fbm(uv + 4. * r);
  col = mix(vec3(.05, .1, .3), vec3(.2, .7, 1.), clamp(f * f * 3., 0., 1.));
  col = mix(col, vec3(1., .5, .8), clamp(length(q) * .6, 0., 1.) * .5);
  col = mix(col, vec3(1.), clamp(pow(length(r), 4.) * .25, 0., 1.));
  col *= f * 1.6 + .2;
}`),

  shaderScene('synthwave', 'Synthwave', `
void mainImage(out vec3 col, vec2 fc) {
  vec2 uv = (2. * fc - uRes) / uRes.y;
  float hor = -.1;
  if (uv.y > hor) {
    col = mix(vec3(.9, .2, .5), vec3(.08, .0, .2), smoothstep(hor, .9, uv.y));
    vec2 sp = uv - vec2(0., .32); float d = length(sp);
    float sun = smoothstep(.43, .42, d);
    float bands = step(.35, fract((uv.y - .32) * 12. + uTime * .25));
    sun *= uv.y > .3 ? 1. : bands;
    col = mix(col, mix(vec3(1., .9, .2), vec3(1., .2, .55), smoothstep(.7, -.1, uv.y)), sun);
    col += vec3(1., .3, .6) * exp(-6. * max(d - .43, 0.)) * .35 * (1. - sun);
  } else {
    float z = .5 / (hor - uv.y);
    vec2 c = vec2(uv.x * z, z + uTime * 1.5);
    vec2 gd = abs(fract(c - .5) - .5) / fwidth(c);
    float line = 1. - min(min(gd.x, gd.y), 1.);
    col = vec3(.04, 0., .08) + vec3(1., .2, .85) * line * exp(-.12 * z);
    col += vec3(1., .3, .6) * exp(-(hor - uv.y) * 25.) * .6;
  }
}`),

  shaderScene('voronoi', 'Cells', `
void mainImage(out vec3 col, vec2 fc) {
  vec2 uv = fc / uRes.y * 5.;
  vec2 i = floor(uv), f = fract(uv);
  float md = 8., md2 = 8.; vec2 mo = vec2(0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y); vec2 o = hash2(i + g);
    o = .5 + .5 * sin(uTime + 6.2831 * o);
    vec2 r = g + o - f; float d = dot(r, r);
    if (d < md) { md2 = md; md = d; mo = i + g; } else if (d < md2) md2 = d;
  }
  float edge = sqrt(md2) - sqrt(md);
  col = pal(hash(mo) * .6 + uTime * .03) * (.35 + .65 * (1. - sqrt(md)));
  col *= smoothstep(.0, .08, edge);
  col += vec3(1.) * smoothstep(.05, .0, edge) * .9;
}`),

  shaderScene('caustics', 'Water caustics', `
void mainImage(out vec3 col, vec2 fc) {
  vec2 uv = fc / uRes.y;
  vec2 p = mod(uv * 6.2831 * 1.2, 6.2831) - 250.;
  vec2 i = p; float c = 1., inten = .005;
  for (int n = 0; n < 5; n++) {
    float t = uTime * .5 * (1. - (3.5 / float(n + 1)));
    i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
    c += 1. / length(vec2(p.x / (sin(i.x + t) / inten), p.y / (cos(i.y + t) / inten)));
  }
  c /= 5.; c = 1.17 - pow(c, 1.4);
  col = clamp(vec3(pow(abs(c), 8.)) + vec3(0., .3, .5), 0., 1.);
}`),

  shaderScene('fire', 'Fire', `
void mainImage(out vec3 col, vec2 fc) {
  vec2 uv = fc / uRes;
  vec2 q = vec2(uv.x * uRes.x / uRes.y * 3., uv.y * 2.5 - uTime * 1.6);
  float n = fbm(q + fbm(q * 1.5 + uTime * .3));
  float f = clamp(n * 1.4 - uv.y * 1.1 + .15, 0., 1.);
  f = pow(f, 1.4) * 1.5;
  col = vec3(f * 1.4, pow(f, 2.) * 1.1, pow(f, 5.) * .9);
}`),

  shaderScene('rings', 'Sonar rings', `
void mainImage(out vec3 col, vec2 fc) {
  vec2 p = (2. * fc - uRes) / uRes.y;
  float r = length(p) + .04 * sin(atan(p.y, p.x) * 6. + uTime);
  float k = r * 4. - uTime * 1.2;
  float g = pow(abs(fract(k) * 2. - 1.), 14.);
  col = pal(floor(k + .5) * .13 + .55) * g * 1.4 * smoothstep(2.2, .0, r);
}`),

  shaderScene('moire', 'Op-art moiré', `
void mainImage(out vec3 col, vec2 fc) {
  vec2 p = (2. * fc - uRes) / uRes.y; float t = uTime * .5;
  float a = sin(length(p - vec2(sin(t * .6) * .5, cos(t * .4) * .2)) * 70.);
  float b = sin(length(p + vec2(sin(t * .74) * .5, cos(t * .5) * .3)) * 70.);
  float v = smoothstep(-.15, .15, a * b);
  col = mix(vec3(0.), vec3(1.), v);
}`),

  shaderScene('truchet', 'Neon truchet', `
void mainImage(out vec3 col, vec2 fc) {
  vec2 uv = fc / uRes.y * 7. + vec2(uTime * .25, uTime * .1);
  vec2 id = floor(uv), f = fract(uv) - .5;
  if (hash(id) > .5) f.x = -f.x;
  float d1 = abs(length(f - .5) - .5), d2 = abs(length(f + .5) - .5);
  float d = min(d1, d2);
  float ang = d1 < d2 ? atan(f.y - .5, f.x - .5) : atan(f.y + .5, f.x + .5);
  float flow = .5 + .5 * sin(ang * 4. + uTime * 4. + (id.x + id.y) * 1.5);
  col = pal(hash(id) * .3 + uTime * .05 + .5) * (smoothstep(.06, .0, d) + .015 / (d + .01) * .5) * (.4 + .6 * flow);
}`),

  shaderScene('flare', 'Red flare', `
void mainImage(out vec3 col, vec2 fc) {
  vec2 uv = fc / uRes; float asp = uRes.x / uRes.y;
  vec2 q = vec2(uv.x * asp * 2.5, uv.y * 2. - uTime * .9);
  float smoke = fbm(q + fbm(q * 1.7 + uTime * .2) * 1.5);
  float base = smoothstep(.9, .0, uv.y);
  float d = smoke * (.4 + base);
  col = vec3(.9, .02, .05) * d * 1.4;
  col += vec3(1., .55, .45) * pow(clamp(d - .45, 0., 1.) * 2.2, 3.);
  // rising sparks
  vec2 g = vec2(uv.x * asp * 18., uv.y * 10. - uTime * 3.);
  vec2 id = floor(g), f = fract(g) - .5;
  float h = hash(id);
  vec2 o = (hash2(id + 3.) - .5) * .6;
  float spark = step(.86, h) * smoothstep(.09, .0, length(f - o)) * (.5 + .5 * sin(uTime * 9. + h * 40.));
  col += vec3(1., .85, .75) * spark * (1. - uv.y * .6);
}`),

  shaderScene('wash', 'Color wash', `
void mainImage(out vec3 col, vec2 fc) {
  vec2 uv = fc / uRes;
  col = pal(uTime * .04 + uv.x * .35 + .15 * sin(uv.y * 3. + uTime * .3));
}`),
];
