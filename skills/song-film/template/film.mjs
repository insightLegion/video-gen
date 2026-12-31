// A small film that works. Write your own scenes over it.
// b counts beats from the start of the scene, t counts seconds from the start of the film.
export default (kit) => {
  const { C, TAU, ease, prog, lerp, kick, rnd, fill, shape, rect, at, rays, morph, shout, badge, bend, text, loud } = kit, W = 1920, H = 1080;

  /** A large word with a jump on each beat. */
  function hello(g, b, t) {
    fill(g, C.hot); rays(g, W / 2, H / 2, '#ff6bab', 14, t * .06);
    const s = ease.spring(b / 1.5) * (1 + .04 * kick(b));
    at(g, W / 2, H / 2, 0, s, () => { shape(g, morph('cookie', 'flower', .5 + .5 * Math.sin(t)), 0, 0, 470, C.ink, t * .3); shout(g, 'HELLO', 'bagel', 0, 0, 1500, 520, C.cream, { rings: [C.ink, C.blue], each: (i) => ({ dy: -46 * kick(b - i * .12, 6), rot: .05 * Math.sin(b * 3 + i) }) }); });
  }
  /** What the product does: the user speaks, and the thing appears. */
  function task(g, b, t) {
    fill(g, C.yellow); shape(g, 'burst', 1640, 190, 330, C.orange, t * .25); shape(g, 'circle', 1640, 190, 200, C.red);
    const drop = ease.spring(prog(b, .4, 2.4));
    at(g, 720, lerp(-400, 430, drop), -.05 + .02 * Math.sin(t * 2), 1, () => { rect(g, -262, -258, 540, 560, 44, 'rgba(20,20,20,.16)'); rect(g, -270, -270, 540, 560, 44, C.white); rect(g, -270, -270, 540, 130, [44, 44, 0, 0], C.blue); text(g, 'mukta', 'बिजली का बिल', 0, -184, 66, C.white, 'center'); text(g, 'mukta', '₹1,240', 0, 40, 140, C.ink, 'center'); rect(g, -150, 120, 300, 76, 38, C.hot); text(g, 'mukta', '5 January', 0, 172, 46, C.white, 'center'); });
    const p = ease.back(prog(b, 2.6, 3.4)); badge(g, 'cookie12', '9:00', 'dela', 1200, 610, 190 * p, C.ink, C.cream, { rot: t * .4 });
  }
  /** The answer. A script with joined letters moves as one word. */
  function done(g, b, t) {
    fill(g, C.green); for (let i = 0; i < 26; i++) shape(g, ['star', 'spark', 'clover'][i % 3], rnd(i) * W, ((rnd(i + 50) * H + t * (90 + 160 * rnd(i + 9))) % (H + 160)) - 80, 26 + 30 * rnd(i + 3), [C.yellow, C.cream, C.mint][i % 3], t * 2 + i);
    at(g, W / 2, H / 2, 0, ease.spring(b / 1.4), () => shout(g, 'हो गया!', 'mukta', 0, -40, 1400, 560, C.cream, { rings: [C.ink, C.hot], each: (i) => ({ dy: -26 * kick(b - i * .25), rot: .03 * Math.sin(t * 5 + i) }) }));
  }
  /** The hit: the song stops for half a beat, then the word and the beat come together. */
  function and(g, b, t) {
    fill(g, C.orange); rays(g, W / 2, H / 2, '#ff8a57', 14, -t * .2);
    const s = lerp(1.5, 1, ease.out(b / .5)); at(g, W / 2, H / 2, -.03, s, () => bend(g, 'bagel', 'AND?', -800, -330, 1600, 660, C.ink, (u, v) => [u, v + .09 * Math.sin(u * 7 + t * 5)]));
  }
  /** The end stands long enough to be read, and it is not black. */
  function end(g, b, t) {
    fill(g, C.navy); for (let i = 0; i < 40; i++) shape(g, 'spark', rnd(i) * W, rnd(i + 80) * H, 7 + 9 * Math.abs(Math.sin(t * 1.5 + i)), C.lilac);
    at(g, W / 2, 470, 0, ease.spring(b / 1.6), () => shout(g, 'Your name', 'bagel', 0, 0, 1100, 280, C.cream)); const k = ease.out(prog(b, 1.5, 2.5)); g.globalAlpha = k; text(g, 'mukta', 'your-site.com', W / 2, 740 + 30 * (1 - k), 64, C.hot, 'center');
  }

  return {
    size: [W, H],
    bars: 8,
    // from: a bar of the song, at: a bar of the film. No file: a plain beat.
    song: { bpm: 120, first: 0, play: [{ from: 0, at: 0, bars: 8, fade: .4 }] },
    captions: { font: 'mukta', who: { you: { back: C.white, color: C.ink }, it: { back: C.ink, color: C.cream, soft: '#b9b9b9' } } },
    scenes: [
      { name: 'hello', beat: 0, draw: hello },
      { name: 'task', beat: 6, in: ['shape', 1, 'cookie', C.cream, C.orange], draw: task },
      { name: 'done', beat: 16, in: ['tiles', 1, C.ink], draw: done },
      { name: 'and', beat: 20, draw: and },
      { name: 'end', beat: 24, in: ['bars', 1, C.hot], draw: end },
    ],
    // With a file, leave out d: the script measures it. hit: true puts the loud part of the file on the beat.
    lines: [
      { d: 2.6, beat: 7, who: 'you', text: 'कल सुबह बिल भरना याद दिलाना!', sub: 'Remind me to pay the bill tomorrow morning.' },
      { d: .8, beat: 16.5, who: 'it', text: 'Done!' },
    ],
    sounds: [[0, 'crash', { vol: .5 }], [1, 'pop'], [5.6, 'whoosh', { vol: .5 }], [7.2, 'boing', { vol: .6 }], [8.8, 'pop', { arg: 700 }], [16, 'ding'], [20, 'thud'], [20, 'crash', { vol: .6 }], [23.4, 'whoosh', { vol: .5 }], [25.6, 'ding', { arg: 1568, vol: .6 }]],
    stills: {
      cover: { size: [1080, 1920], draw(g, w, h) { fill(g, C.hot); shape(g, 'cookie', w / 2, h / 2, 430, C.cream, .2); shout(g, 'And?', 'bagel', w / 2, h / 2, 640, 330, C.ink); } },
      thumbnail: { size: [1280, 720], draw(g, w, h) { fill(g, C.yellow); shape(g, 'cookie', 360, h / 2, 290, C.ink, .2); badge(g, 'cookie', 'हाँ!', 'mukta', 360, h / 2, 265, C.hot, C.cream, { rot: .2 }); shout(g, 'And?', 'bagel', 930, h / 2, 560, 300, C.ink); } },
    },
  };
};
