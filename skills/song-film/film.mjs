#!/usr/bin/env node
/* A film cut to a song: you write the scenes as code, this script does all the rest.

  film.mjs beats song.m4a          the speed of the song and the time of its first bar
  film.mjs new acme [song.m4a]     the folder acme with a small film that works, to write over
  film.mjs sheet acme              check the plan and draw acme/sheet.jpg: four moments of each scene
  film.mjs sheet acme 12.4 12.5    only these seconds, larger, in acme/moments.jpg   (scene names also work)
  film.mjs stills acme             the covers and thumbnails of the film: acme/NAME.png
  film.mjs render acme             acme/film.mp4 and acme/film-no-song.mp4, then checked   (--draft: fast, 30 fps)
  film.mjs test                    makes the small film and checks this skill */
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url)), SELF = fileURLToPath(import.meta.url);
const stop = (s) => { console.error(s); process.exit(1); };
function run(cmd, args, { quiet, ...o } = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 28, ...o });
  if (r.error) stop(r.error.code === 'ENOENT' ? `${cmd} is not installed. This skill needs Node 22, uv and ffmpeg.` : String(r.error));
  if (r.status && !quiet) stop(`${cmd} stopped: ${(r.stderr || r.stdout || '').trim().slice(-1500)}`);
  return r;
}
const sound = (...a) => run('uv', ['run', '-q', '--script', join(HERE, 'sound.py'), ...a]).stdout;

// ---------------------------------------------------------------- read the film
let kit;
async function open(dir, { still = false } = {}) {
  if (!existsSync(join(HERE, 'node_modules'))) { console.log('First use: fetching the two packages'); run('npm', ['ci', '--no-audit', '--no-fund'], { cwd: HERE, shell: process.platform === 'win32' }); }
  kit = await import('./engine/kit.mjs'); const { show, WAYS } = await import('./engine/show.mjs');
  dir = resolve(dir); const file = join(dir, 'film.mjs'); if (!existsSync(file)) stop(`${file} does not exist. Start with: film.mjs new ${basename(dir)}`);
  kit.useFonts(join(dir, 'fonts')); const cache = join(dir, '.cache'); mkdirSync(cache, { recursive: true });
  let heard = { lines: [], loud: {} };
  const make = (await import(pathToFileURL(file))).default;
  const film = await make({ ...kit, dir, image: (f) => kit.loadImage(join(dir, f)), loud: (who, t) => heard.loud[who]?.[Math.floor(t * 60)] ?? 0 });
  const wrong = [], look = [], song = film.song ?? {}; [film.W, film.H] = film.size ??= [1920, 1080];
  if (!(song.bpm > 0)) stop('song.bpm is missing. "film.mjs beats SONG" prints it.');
  const B = film.B = 60 / song.bpm, BAR = 4 * B, end = film.end = film.bars * BAR; if (!(end > 0)) stop('bars is missing: the length of the film in bars.');
  const path = (f) => { const p = join(dir, f); if (!existsSync(p)) wrong.push(`${f} is not in ${dir}`); return p; };
  if (!film.scenes?.length) stop('scenes is empty.');
  film.scenes.forEach((s, i) => {
    s.t = s.beat * B; s.name ??= `scene ${i + 1}`; if (typeof s.draw !== 'function') wrong.push(`${s.name}: draw(g, b, t) is missing`);
    if (i ? !(s.beat > film.scenes[i - 1].beat) : s.beat !== 0) wrong.push(`${s.name}: beat ${s.beat}. The first scene starts at beat 0, and each scene starts after the one before it`);
    if (s.in && !WAYS.includes(s.in[0])) wrong.push(`${s.name}: there is no way in "${s.in[0]}". Ways: ${WAYS.join(' ')}. Leave out "in" for a cut`);
    if (s.t >= end) wrong.push(`${s.name} starts after the end of the film`); if (s.beat % 1) look.push(`${s.name} starts at beat ${s.beat}, between two beats`);
  });
  film.lines = (film.lines ?? []).map((l) => {
    const o = { who: 'you', loud: 1, ...l, t: l.beat * B, until: l.until === undefined ? undefined : l.until * B, file: l.file ? path(l.file) : null, hit: !!l.hit };
    if (!o.file && !(o.d > 0)) wrong.push(`the line at beat ${l.beat} has no file, so it needs d: its length in seconds`);
    if (o.hit && l.beat % 4) look.push(`the hit at beat ${l.beat} is not on the first beat of a bar`);
    if (l.w && l.w.length !== l.text.split(' ').length) wrong.push(`the line at beat ${l.beat}: w has ${l.w.length} times, but the text has ${l.text.split(' ').length} words`);
    return o;
  }).sort((a, b) => a.t - b.t);
  const parts = (song.play ?? [{ from: 0, at: 0, bars: film.bars }]).map((p) => ({ from: (song.first ?? 0) + p.from * BAR, at: p.at * BAR, d: Math.min(p.bars, film.bars - p.at) * BAR, fade: p.fade ?? .02 }));
  const plan = { song: song.file ? path(song.file) : null, B, end, fps: 60, parts, lines: film.lines.map(({ file, who, t, d = 0, hit, loud }) => ({ file, who, t, d, hit, loud })), sounds: (film.sounds ?? []).map(([beat, name, o = {}]) => ({ t: beat * B, name, vol: o.vol ?? 1, pan: o.pan ?? 0, arg: o.arg })) };
  if (wrong.length) stop(wrong.join('\n'));
  if (!still) {
    const key = JSON.stringify([plan, statSync(join(HERE, 'sound.py')).mtimeMs, ...[plan.song, ...plan.lines.map((l) => l.file)].filter(Boolean).map((f) => statSync(f).mtimeMs)]), old = join(cache, 'plan.key');
    if (!existsSync(join(cache, 'sound.json')) || !existsSync(old) || readFileSync(old, 'utf8') !== key) { writeFileSync(join(cache, 'plan.json'), JSON.stringify(plan)); sound('mix', join(cache, 'plan.json'), cache); writeFileSync(old, key); }
    heard = JSON.parse(readFileSync(join(cache, 'sound.json'), 'utf8'));
    film.lines.forEach((l, i) => {
      const { t, d } = heard.lines[i], next = heard.lines[i + 1], name = l.text ?? basename(l.file ?? 'a line');
      if (t + d > end + .05) look.push(`"${name}" ends ${(t + d - end).toFixed(1)} s after the film`);
      if (next && next.t < t + d - .12 && film.lines[i + 1].who !== 'crowd') look.push(`"${name}" (${t.toFixed(2)} to ${(t + d).toFixed(2)} s) and the next line at ${next.t.toFixed(2)} s are spoken together`);
      if (l.text && film.captions && !l.quiet) { const g = kit.createCanvas(8, 8).getContext('2d'), u = Math.min(film.W / 1920, 1) * (film.captions.scale ?? (film.W < film.H ? 1.6 : 1)), w = Math.max(kit.width(g, l.font ?? film.captions.font, l.text, 50 * u), l.sub ? kit.width(g, film.captions.font, l.sub, 32 * u) : 0) + 110 * u; if (w > film.W - 40) look.push(`the caption "${name}" is ${Math.round(w)} wide, and the frame is ${film.W}: use fewer words or two lines`); }
    });
  }
  return { film, dir, cache, look, draw: show(film, heard) };
}

// ---------------------------------------------------------------- look at it
async function sheet(dir, want) {
  const { film, draw, look, dir: d } = await open(dir), { W, H, B, scenes, end } = film; let list = [];
  const moments = (s, i) => { const to = scenes[i + 1]?.t ?? end, from = s.t, n = to - from; return [from + Math.min(.3 * B, n * .1), from + n * .33, from + n * .66, to - Math.min(.35 * B, n * .1)].map((t) => [t, s.name]); };
  if (want.length) for (const w of want) { const i = scenes.findIndex((s) => s.name === w); if (i >= 0) list.push(...moments(scenes[i], i)); else if (w !== '' && +w >= 0 && +w < end) list.push([+w, `beat ${(+w / B).toFixed(2)}`]); else stop(`There is no scene and no second "${w}". Scenes: ${scenes.map((s) => s.name).join(', ')}`); }
  else list = scenes.flatMap(moments);
  const cols = want.length ? Math.min(3, list.length) : 4, w = Math.floor((want.length ? 2100 : 1920) / cols), h = Math.round((w * H) / W), c = kit.createCanvas(W, H), g = c.getContext('2d'), o = kit.createCanvas(w * cols, (h + 26) * Math.ceil(list.length / cols)), p = o.getContext('2d');
  p.fillStyle = '#141414'; p.fillRect(0, 0, o.width, o.height); p.imageSmoothingQuality = 'high';
  list.forEach(([t, name], i) => { draw(g, t); const x = (i % cols) * w, y = Math.floor(i / cols) * (h + 26); p.drawImage(c, x + 2, y + 24, w - 4, h); p.fillStyle = '#ffffff'; p.font = '16px sans-serif'; p.fillText(`${t.toFixed(2)} s  ${name}`, x + 6, y + 17); });
  const out = join(d, want.length ? 'moments.jpg' : 'sheet.jpg'); writeFileSync(out, await o.encode('jpeg', 88));
  look.forEach((l) => console.log('LOOK', l)); console.log(`${out}: ${list.length} moments, the film has ${end.toFixed(1)} s`);
}
async function stills(dir) {
  const { film, dir: d } = await open(dir, { still: true }); const all = Object.entries(film.stills ?? {}); if (!all.length) stop('The film has no stills.');
  for (const [name, s] of all) { const c = kit.createCanvas(...s.size), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; s.draw(g, ...s.size); writeFileSync(join(d, `${name}.png`), await c.encode('png')); console.log(join(d, `${name}.png`), s.size.join(' x ')); }
}

// ---------------------------------------------------------------- render
async function part(dir, from, to, file, fps, crf, preset) {      // one worker
  const { film, draw } = await open(dir), { W, H } = film, c = kit.createCanvas(W, H), g = c.getContext('2d');
  const f = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', fps, '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:v', 'libx264', '-threads', '2', '-crf', crf, '-preset', preset, '-g', String(2 * fps), '-bf', '2', file], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = once(f, 'close');
  for (let i = +from; i < +to; i++) { draw(g, i / fps); const d = g.getImageData(0, 0, W, H).data; if (!f.stdin.write(Buffer.from(d.buffer, d.byteOffset, d.byteLength))) await once(f.stdin, 'drain'); }
  f.stdin.end(); if ((await done)[0]) process.exit(1);
}
async function render(dir, { draft = false } = {}) {
  const { film, look, dir: d, cache } = await open(dir); look.forEach((l) => console.log('LOOK', l));
  const fps = draft ? 30 : film.fps ?? 60, n = Math.round(film.end * fps), size = draft ? 90 : 180, jobs = [], began = Date.now(), tmp = join(cache, 'parts'); rmSync(tmp, { recursive: true, force: true }); mkdirSync(tmp);
  for (let a = 0; a < n; a += size) jobs.push([a, Math.min(n, a + size), join(tmp, `${String(a).padStart(6, '0')}.mp4`)]);
  const files = jobs.map((j) => j[2]), workers = Math.max(1, Math.min(jobs.length, +process.env.WORKERS || Math.ceil(availableParallelism() * .75)));
  await Promise.all(Array.from({ length: workers }, async () => { for (let j; (j = jobs.shift());) { const p = spawn(process.execPath, [SELF, 'part', d, ...j.map(String), String(fps), draft ? '26' : '16', draft ? 'ultrafast' : 'medium'], { stdio: 'inherit' }); if ((await once(p, 'close'))[0]) stop(`The frames ${j[0]} to ${j[1]} did not come out.`); } }));
  writeFileSync(join(tmp, 'list.txt'), files.map((f) => `file '${basename(f)}'`).join('\n')); run('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', join(tmp, 'list.txt'), '-c', 'copy', join(tmp, 'film.mp4')]);
  let bad = 0;
  for (const [wav, name] of [['mix.wav', 'film.mp4'], ['no-song.wav', 'film-no-song.mp4']]) {
    const src = join(cache, wav), out = join(d, name), loud = measure(src), quiet = !Number.isFinite(loud.i);
    // The limiter takes some loudness away, so the level is set again until it is right.
    let up = -14 - loud.i; const chain = () => `volume=${up.toFixed(2)}dB,aresample=176400,alimiter=limit=0.78:level=false:attack=2:release=60,aresample=48000`;
    if (!quiet) for (let i = 0; i < 4; i++) { const miss = -14 - measure(src, chain() + ',').i; if (Math.abs(miss) < .2) break; up += miss; }
    const af = quiet ? [] : ['-af', chain()];
    run('ffmpeg', ['-v', 'error', '-y', '-i', join(tmp, 'film.mp4'), '-i', src, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', ...af, '-c:a', 'aac', '-b:a', '256k', '-t', String(film.end), '-movflags', '+faststart', out]);
    if (name === 'film.mp4') bad = check(out, n, film); else console.log(out);
  }
  rmSync(tmp, { recursive: true, force: true }); console.log(`${((Date.now() - began) / 1000).toFixed(0)} s with ${workers} workers`); return bad;
}
function measure(f, before = '') { const e = run('ffmpeg', ['-hide_banner', '-nostats', '-i', f, '-map', '0:a', '-af', `${before}ebur128=peak=true`, '-f', 'null', '-']).stderr, get = (re) => { const m = [...e.matchAll(re)].at(-1); return m ? +m[1] : NaN; }; const i = get(/I:\s+(-?[\d.]+) LUFS/g); return { i: i <= -69 ? NaN : i, peak: get(/Peak:\s+(-?[\d.]+) dBFS/g) }; }
/** Reads the finished file again: all frames are there, nothing is black or stands still for long, and the loudness is right. */
function check(out, frames, film) {
  const j = JSON.parse(run('ffprobe', ['-v', 'error', '-count_packets', '-show_entries', 'stream=codec_type,nb_read_packets,width,height,duration', '-of', 'json', out]).stdout).streams, v = j.find((s) => s.codec_type === 'video'), l = measure(out), bad = [];
  const e = run('ffmpeg', ['-hide_banner', '-nostats', '-i', out, '-vf', 'scale=480:-2,blackdetect=d=0.2:pix_th=0.06,freezedetect=n=0.0002:d=1.5', '-an', '-f', 'null', '-']).stderr;
  if (+v.nb_read_packets !== frames) bad.push(`${v.nb_read_packets} frames in the file, ${frames} in the plan`);
  for (const m of e.matchAll(/black_start:([\d.]+) black_end:([\d.]+)/g)) bad.push(`black from ${m[1]} to ${m[2]} s`);
  for (const m of e.matchAll(/freeze_start: ([\d.]+)/g)) bad.push(`nothing moves from ${m[1]} s`);
  if (Number.isFinite(l.i) && Math.abs(l.i + 14) > 1.2) bad.push(`loudness ${l.i} LUFS, not -14`); if (l.peak > -.5) bad.push(`the peak is ${l.peak} dBFS`);
  bad.forEach((b) => console.log('LOOK', b)); console.log(`${out}: ${film.end.toFixed(1)} s, ${v.width} x ${v.height}, ${v.nb_read_packets} frames, ${l.i} LUFS, peak ${l.peak} dBFS`); return bad.length;
}

// ---------------------------------------------------------------- start and test
const FONTS = { bagel: 'bagelfatone/BagelFatOne-Regular', dela: 'delagothicone/DelaGothicOne-Regular', mukta: 'mukta/Mukta-ExtraBold' };
async function create(dir, song) {
  dir = resolve(dir); if (existsSync(join(dir, 'film.mjs'))) stop(`${dir} has a film.`);
  mkdirSync(join(dir, 'fonts'), { recursive: true }); mkdirSync(join(dir, 'voice'), { recursive: true });
  let code = readFileSync(join(HERE, 'template', 'film.mjs'), 'utf8');
  if (song) { const b = JSON.parse(sound('beats', song)), file = `song${song.slice(song.lastIndexOf('.'))}`; copyFileSync(song, join(dir, file)); code = code.replace(/song: \{.*\},/, () => `song: { file: '${file}', bpm: ${b.bpm}, first: ${b.first}, play: [{ from: 0, at: 0, bars: 8, fade: .4 }] },`); tell(b); }
  for (const [name, path] of Object.entries(FONTS)) { const r = await fetch(`https://raw.githubusercontent.com/google/fonts/main/ofl/${path}.ttf`); if (!r.ok) stop(`The font ${path} did not come: ${r.status}`); writeFileSync(join(dir, 'fonts', `${name}.ttf`), Buffer.from(await r.arrayBuffer())); }
  writeFileSync(join(dir, 'film.mjs'), code); console.log(`${join(dir, 'film.mjs')} is a small film that works. Write your scenes over it.`);
}
const tell = (b) => console.log(`${b.bpm} beats in a minute, bar 0 starts at ${b.first} s, one bar is ${b.bar} s, the song has ${b.secs} s${b.sure < 1.1 ? '\nLOOK it is not clear which beat starts a bar. Ask the user to count along' : ''}`);
async function test() {
  const top = mkdtempSync(join(tmpdir(), 'song-film-')), dir = join(top, 'small'); await create(dir); await sheet(dir, []); await stills(dir);
  const bad = await render(dir, { draft: true }), b = JSON.parse(sound('beats', join(dir, 'film.mp4'))); if (Math.abs(b.bpm - 120) > .1) stop(`the beat of the test film is 120, and beats finds ${b.bpm}`);
  if (bad) stop('The small film has faults.'); rmSync(top, { recursive: true, force: true }); console.log('all good');
}
process.on('uncaughtException', (e) => stop(e.plain ? e.message : e.stack));
const [how, ...a] = process.argv.slice(2), plain = a.filter((x) => !x.startsWith('--'));
if (how === 'beats' && a[0]) tell(JSON.parse(sound('beats', a[0])));
else if (how === 'new' && a[0]) await create(a[0], a[1]);
else if (how === 'sheet' && a[0]) await sheet(plain[0], plain.slice(1));
else if (how === 'stills' && a[0]) await stills(a[0]);
else if (how === 'render' && plain[0]) await render(plain[0], { draft: a.includes('--draft') });
else if (how === 'part') await part(...a.slice(0, 4), +a[4], a[5], a[6]);
else if (how === 'test') await test();
else { console.log(readFileSync(SELF, 'utf8').match(/\/\*([\s\S]*?)\*\//)[1].trim()); process.exit(how ? 1 : 0); }
