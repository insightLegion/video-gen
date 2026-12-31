// The drawing kit. A film gets all of this as one argument: export default (kit) => ({ ... }).
// Everything is a function of the time, so the same second always gives the same picture.
import { createCanvas, GlobalFonts, loadImage } from '@napi-rs/canvas';
import opentype from 'opentype.js';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, parse } from 'node:path';

export const TAU = Math.PI * 2;
export const C = { cream: '#f4f0e8', ink: '#141414', white: '#ffffff', green: '#5fae7b', forest: '#0d5a3e', mint: '#b8efc9', pink: '#f08fa8', hot: '#ff4f9a', yellow: '#ffc62e', orange: '#ff6a2b', red: '#e8402a', blue: '#3f6bff', sky: '#8fd0ff', lilac: '#c7a6ff', plum: '#5a1846', navy: '#141a3c' };

// ---------------------------------------------------------------- numbers
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, k) => a + (b - a) * k;
/** How far x is between a and b, from 0 to 1. */
export const prog = (x, a, b) => clamp((x - a) / (b - a));
export const frac = (x) => x - Math.floor(x);
export const pick = (list, i) => list[((Math.floor(i) % list.length) + list.length) % list.length];
/** A number from 0 to 1 that looks random and is always the same for the same n. Do not use Math.random. */
export const rnd = (n) => frac(Math.sin(n * 127.1 + 311.7) * 43758.5453);
export const ease = {
  in: (x) => clamp(x) ** 3,
  out: (x) => 1 - (1 - clamp(x)) ** 3,
  io: (x) => { x = clamp(x); return x < .5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2; },
  back: (x, s = 1.9) => { x = clamp(x); return 1 + (s + 1) * (x - 1) ** 3 + s * (x - 1) ** 2; },
  spring: (x, f = 2.6, d = 6) => (x <= 0 ? 0 : 1 - Math.exp(-d * x) * Math.cos(f * TAU * x * .62)),
};
/** 1 on each beat, then it falls. */
export const kick = (b, k = 5) => Math.exp(-k * frac(Math.max(0, b)));

// ---------------------------------------------------------------- shapes: a radius for each angle, so each one can change into each other one
const N = 192, COS = Array.from({ length: N }, (_, i) => Math.cos((i / N) * TAU)), SIN = Array.from({ length: N }, (_, i) => Math.sin((i / N) * TAU));
const polar = (f) => Float64Array.from({ length: N }, (_, i) => f((i / N) * TAU));
export const shapes = {
  circle: polar(() => 1),
  cookie: polar((a) => .9 + .1 * Math.cos(8 * a)),
  cookie12: polar((a) => .92 + .08 * Math.cos(12 * a)),
  flower: polar((a) => .72 + .28 * Math.abs(Math.cos(4 * a)) ** .7),
  clover: polar((a) => .56 + .44 * Math.abs(Math.sin(2 * a)) ** .6),
  star: polar((a) => lerp(.45, 1, Math.abs(frac((a / TAU) * 5 + .25) * 2 - 1) ** 1.5)),
  burst: polar((a) => lerp(.7, 1, Math.abs(frac((a / TAU) * 14) * 2 - 1))),
  spark: polar((a) => .2 + .8 * Math.abs(Math.cos(2 * a)) ** 3.4),
  squircle: polar((a) => .92 / (Math.abs(Math.cos(a)) ** 4.5 + Math.abs(Math.sin(a)) ** 4.5) ** (1 / 4.5)),
  blob: polar((a) => .84 + .1 * Math.sin(3 * a + 1) + .07 * Math.sin(2 * a)),
};
const radii = (s) => { const r = typeof s === 'string' ? shapes[s] : s; if (!r) throw new Error(`There is no shape "${s}". Shapes: ${Object.keys(shapes).join(' ')}`); return r; };
export const morph = (a, b, k) => { a = radii(a); b = radii(b); return Float64Array.from(a, (v, i) => v + (b[i] - v) * clamp(k, -.2, 1.2)); };
/** The path of a shape, for g.fill(), g.stroke() or g.clip(). */
export function trace(g, shape, x, y, rx, rot = 0, ry = rx) {
  const s = radii(shape), c = Math.cos(rot), d = Math.sin(rot);
  g.beginPath();
  for (let i = 0; i < N; i++) { const u = COS[i] * s[i], v = SIN[i] * s[i]; g[i ? 'lineTo' : 'moveTo'](x + (u * c - v * d) * rx, y + (u * d + v * c) * ry); }
  g.closePath();
}
export function shape(g, name, x, y, r, color, rot = 0, ry = r) { if (r <= 0 || ry <= 0) return; trace(g, name, x, y, r, rot, ry); g.fillStyle = color; g.fill(); }
/** A rectangle with round corners: one radius, or one for each corner. */
export function rect(g, x, y, w, h, r, color) { if (w <= 0 || h <= 0) return; const max = Math.min(w, h) / 2; g.beginPath(); g.roundRect(x, y, w, h, Array.isArray(r) ? r.map((v) => Math.min(v, max)) : Math.min(r, max)); g.fillStyle = color; g.fill(); }
/** Draws with (x, y) as the origin. */
export function at(g, x, y, rot, scale, draw) { const [sx, sy] = Array.isArray(scale) ? scale : [scale, scale]; g.save(); g.translate(x, y); g.rotate(rot); g.scale(sx || 1e-4, sy || 1e-4); draw(); g.restore(); }
/** The whole frame in one colour, also when the camera moves. */
export const fill = (g, color) => { g.fillStyle = color; g.fillRect(-9999, -9999, 29999, 29999); };
/** Wide light rays from a point. */
export const rays = (g, x, y, color, n = 14, rot = 0) => { for (let i = 0; i < n; i++) at(g, x, y, rot + (i * TAU) / n, 1, () => { g.beginPath(); g.moveTo(0, 0); g.lineTo(4000, -4000 * Math.tan(Math.PI / n / 2)); g.lineTo(4000, 4000 * Math.tan(Math.PI / n / 2)); g.closePath(); g.fillStyle = color; g.fill(); }); };

// ---------------------------------------------------------------- pictures
/** Pixel art from lines of letters. `colors` gives a colour for each letter; other letters stay empty. The middle is on (x, y). */
export function pixels(g, rows, colors, x, y, px) {
  const w = Math.max(...rows.map((r) => r.length)), x0 = x - (w * px) / 2, y0 = y - (rows.length * px) / 2;
  rows.forEach((row, j) => [...row].forEach((l, i) => { if (colors[l]) { g.fillStyle = colors[l]; g.fillRect(x0 + i * px, y0 + j * px, px + .6, px + .6); } }));
}
/** A picture with its middle on (x, y) and the height h. */
export function picture(g, img, x, y, h, { rot = 0, scale = 1, radius = 0 } = {}) {
  const w = (img.width / img.height) * h;
  at(g, x, y, rot, scale, () => { if (radius) { g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, radius); g.clip(); } g.drawImage(img, -w / 2, -h / 2, w, h); });
}

// ---------------------------------------------------------------- words
const FILES = {}, OUTLINES = {}, RUNS = new Map(), INKS = new Map(), GRAPHEMES = new Intl.Segmenter('en', { granularity: 'grapheme' });
/** Each file in the folder `fonts` of the film is a font with the name of the file. */
export function useFonts(dir) {
  if (!existsSync(dir)) return;
  for (const f of readdirSync(dir)) if (/\.(ttf|otf)$/i.test(f)) { FILES[parse(f).name] = join(dir, f); GlobalFonts.registerFromPath(join(dir, f), parse(f).name); }
}
const known = (f) => { if (!FILES[f]) throw new Error(`There is no font "${f}" in the folder fonts. Fonts: ${Object.keys(FILES).join(' ') || 'none'}`); return f; };
const set = (g, f, size) => { g.font = `${size}px "${known(f)}"`; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; };
export const width = (g, f, s, size) => { set(g, f, size); return g.measureText(s).width; };
export function text(g, f, s, x, y, size, color, align = 'left') { set(g, f, size); g.textAlign = align; g.fillStyle = color; g.fillText(s, x, y); }

/** Scripts whose letters join or stack. A part of a word that is drawn alone is cut or has the wrong form, so these words move whole. */
const JOINED = /[\u0600-\u08ff\u0900-\u0dff\u0e00-\u109f\u1780-\u17ff]/;
function ink(g, s, f) {
  const key = f + '|' + s; if (INKS.has(key)) return INKS.get(key);
  set(g, f, 300); const m = g.measureText(s), l = m.actualBoundingBoxLeft, a = m.actualBoundingBoxAscent;
  const list = JOINED.test(s) ? s.split(/(\s+)/).filter(Boolean) : [...GRAPHEMES.segment(s)].map((q) => q.segment);
  let before = ''; const parts = list.map((p) => { const x = before ? g.measureText(before).width : 0; before += p; return [p, x, g.measureText(p).width]; });
  const v = { l, a, w: l + m.actualBoundingBoxRight, h: a + m.actualBoundingBoxDescent, parts }; INKS.set(key, v); return v;
}
/** Large words of any script. They fill the box w x h around (cx, cy) and never leave it.
 *  rings: lines of colour around the letters. stretch: how much wider or higher than normal a letter can be.
 *  each(i, n): { dx, dy, rot, s } moves one letter, or one word in a script with joined letters. */
export function shout(g, s, f, cx, cy, w, h, color, { rings = [], lw = 20, stretch = 1.75, each } = {}) {
  w -= rings.length * lw * 2; h -= rings.length * lw * 2; if (w <= 4 || h <= 4) return;
  const q = ink(g, s, f), k = Math.min(w / q.w, h / q.h), sx = Math.min(w / q.w, k * stretch), sy = Math.min(h / q.h, k * stretch), m = Math.sqrt(sx * sy), x0 = q.l - q.w / 2, y0 = q.a - q.h / 2;
  at(g, cx, cy, 0, [sx, sy], () => {
    set(g, f, 300); g.lineJoin = 'round';
    for (let r = rings.length; r >= 0; r--) {
      const put = (c, x, y) => (r ? g.strokeText(c, x, y) : g.fillText(c, x, y));
      if (r) { g.strokeStyle = rings[r - 1]; g.lineWidth = (2 * lw * r) / m; } else g.fillStyle = color;
      if (!each) { put(s, x0, y0); continue; }
      q.parts.forEach(([c, x, cw], i) => { const o = each(i, q.parts.length) ?? {}, my = y0 - q.a * .3; at(g, x0 + x + cw / 2 + (o.dx ?? 0) / sx, my + (o.dy ?? 0) / sy, o.rot ?? 0, o.s ?? 1, () => put(c, -cw / 2, y0 - my)); });
    }
  });
}
/** A word in a shape. The narrowest part of the shape sets the size, so the word stays inside. */
export function badge(g, name, s, f, x, y, r, back, color, { rot = 0, size = .9 } = {}) {
  shape(g, name, x, y, r, back, rot); const q = ink(g, s, f), a = q.w / q.h, h = (2 * Math.min(...radii(name)) * size * r) / Math.hypot(a, 1); shout(g, s, f, x, y, h * a, h, color);
}
/** Latin words as a path that can bend. warp(u, v) gives a new place for each point, from 0 to 1. This has no rules for joined scripts: use shout for them. */
export function bend(g, f, s, x, y, w, h, color, warp = (u, v) => [u, v]) {
  if (JOINED.test(s)) throw new Error(`bend cannot draw "${s}": the letters of this script join. Use shout.`);
  if (w <= 0 || h <= 0) return; const key = f + '|' + s;
  if (!RUNS.has(key)) { const b = readFileSync(FILES[known(f)]); OUTLINES[f] ??= opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); const p = OUTLINES[f].getPath(s, 0, 0, 1000); RUNS.set(key, [p.commands, p.getBoundingBox()]); }
  const [cmds, b] = RUNS.get(key), P = (px, py) => { const [u, v] = warp((px - b.x1) / (b.x2 - b.x1), (py - b.y1) / (b.y2 - b.y1)); return [x + u * w, y + v * h]; };
  g.beginPath(); let last = [0, 0];
  for (const c of cmds) {
    if (c.type === 'M') g.moveTo(...P(c.x, c.y));
    else if (c.type === 'L') for (let i = 1; i <= 5; i++) g.lineTo(...P(lerp(last[0], c.x, i / 5), lerp(last[1], c.y, i / 5)));
    else if (c.type === 'Q') g.quadraticCurveTo(...P(c.x1, c.y1), ...P(c.x, c.y));
    else if (c.type === 'C') g.bezierCurveTo(...P(c.x1, c.y1), ...P(c.x2, c.y2), ...P(c.x, c.y));
    else g.closePath();
    if (c.x !== undefined) last = [c.x, c.y];
  }
  g.fillStyle = color; g.fill();
}
export { createCanvas, loadImage };
