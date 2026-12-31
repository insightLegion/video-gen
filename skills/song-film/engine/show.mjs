// Puts the scenes, the ways between them and the captions together: show(film, sound) gives draw(g, t).
import { at, clamp, ease, fill, prog, rect, shape, text, trace, width, TAU } from './kit.mjs';

/** How a scene comes in: ['shape', beats, name, colours...], ['bars', beats, colour], ['tiles', beats, colour]. Without it: a cut. */
const COMES = {
  shape(g, k, [, , name, ...colors], W, H, next) {
    const e = ease.in(k) * .75 + k * .25, R = Math.hypot(W, H) * 1.5, r = (lag) => R * Math.max(0, e - lag) ** 1.25;
    colors.forEach((c, j) => shape(g, name, W / 2, H / 2, r(j * .07), c, k * 1.6 + j * .2));
    const last = r(colors.length * .07 + .03) * 1.12; if (last > 0) { trace(g, name, W / 2, H / 2, last, k * 1.6 + .5); g.clip(); next(); }
  },
  bars(g, k, [, , color], W, H, next) {
    const n = 8, w = W / n, path = (lag) => { g.beginPath(); for (let j = 0; j < n; j++) { const q = ease.io(clamp(k * 1.7 - j * .07 - lag)), h = (H + 160) * q; if (h > 1) g.roundRect(j * w - 1, j % 2 ? H - h + 80 : -80, w + 2, h, 80 * (1 - q)); } };
    path(0); g.fillStyle = color; g.fill(); path(.2); g.clip(); next();
  },
  tiles(g, k, [, , color], W, H, next) {
    const s = Math.max(W, H) / 16, nx = Math.ceil(W / s), ny = Math.ceil(H / s), far = nx + ny / 2;
    const path = (lag) => { g.beginPath(); for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const q = ease.out(clamp(k * 2.1 - ((x + Math.abs(y - ny / 2)) / far) * .8 - lag)) * s * .74, cx = (x + .5) * s, cy = (y + .5) * s; if (q > s * .55) g.rect(cx - s / 2 - 1, cy - s / 2 - 1, s + 2, s + 2); else if (q > .5) { g.moveTo(cx + q, cy); g.arc(cx, cy, q, 0, TAU); } } };
    path(0); g.fillStyle = color; g.fill(); path(.3); g.clip(); next();
  },
};
export const WAYS = Object.keys(COMES);

/** What people say, for a film without sound. The pill is as wide as its longest line, and each word becomes dark when it is spoken. */
function captions(g, t, film, sound, W, H) {
  const look = film.captions; if (!look) return;
  const list = film.lines.map((l, i) => ({ ...l, ...sound.lines[i] })).filter((l) => l.text && !l.quiet);
  list.forEach((l, i) => {
    const end = Math.min(l.t + l.d + .25, list[i + 1]?.t ?? 1e9, l.until ?? 1e9); if (t < l.t || t > end) return;
    const who = look.who?.[l.who] ?? {}, f = l.font ?? look.font, u = Math.min(W / 1920, 1) * (look.scale ?? (W < H ? 1.6 : 1)), size = 50 * u, small = 32 * u, words = l.text.split(' ');
    const w = Math.max(width(g, f, l.text, size), l.sub ? width(g, look.font, l.sub, small) : 0) + 110 * u, h = (l.sub ? 146 : 104) * u, k = ease.spring((t - l.t) / .35) * (1 - ease.in(prog(t, end - .15, end)));
    at(g, W / 2, H - (look.bottom ?? 44 * u) - h / 2, 0, k, () => {
      rect(g, -w / 2 + 5 * u, -h / 2 + 10 * u, w, h, 52 * u, 'rgba(20,20,20,.17)'); rect(g, -w / 2, -h / 2, w, h, 52 * u, who.back ?? '#ffffff');
      let x = -w / 2 + 55 * u;
      words.forEach((o, j) => { const s = l.t + (l.w ? l.w[j] : .05 + Math.max(.1, l.d - .35) * (j / words.length)); g.globalAlpha = .16 + .84 * ease.out(prog(t, s - .06, s + .06)); text(g, f, o, x, (l.sub ? 4 : 18) * u, size, who.color ?? '#141414'); x += width(g, f, o + ' ', size); });
      g.globalAlpha = 1; if (l.sub) text(g, look.font, l.sub, -w / 2 + 55 * u, 50 * u, small, who.soft ?? '#6d6d6d');
    });
  });
}
export function show(film, sound) {
  const { scenes, B, W, H } = film;
  const one = (g, i, t) => {
    g.save();
    try { scenes[i].draw(g, (t - scenes[i].t) / B, t); } catch (e) { const line = e.stack?.match(/film\.mjs[^:]*:(\d+):\d+\)?$/m)?.[1]; throw Object.assign(new Error(`${scenes[i].name}, at ${t.toFixed(2)} s${line ? `, film.mjs line ${line}` : ''}: ${e.message}`), { plain: true }); }
    g.restore();
  };
  return (g, t) => {
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; fill(g, '#000000');
    let i = scenes.length - 1; while (i > 0 && t < scenes[i].t - 1e-6) i--;
    one(g, i, t);
    const next = scenes[i + 1]; if (next?.in) { const k = 1 - (next.t - t) / (next.in[1] * B); if (k > 0) { g.save(); COMES[next.in[0]](g, k, next.in, W, H, () => one(g, i + 1, t)); g.restore(); } }
    captions(g, t, film, sound, W, H);
  };
}
