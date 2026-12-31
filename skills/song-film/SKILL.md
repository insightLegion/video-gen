---
name: song-film
description: Make a hand-made promo film that is cut to a song - large moving words, shapes, characters, jokes and spoken lines, all on the beat, with each scene drawn in code. Use when the user gives a song or asks for a music video, a film "synced to the song", a funny or loud promo with their own mascot or real screens, a film with spoken lines in Indian or other languages, or a reel cover and thumbnail in the style of such a film. For a film from a web address or a short brief, with no drawing code, use launch-film.
---

# Song film

You write the scenes as code. The script finds the beat, mixes the song with the voices, draws, renders and checks.
`launch-film` is faster and needs fewer tokens. Use this skill when the song leads the film, or when each scene must be its own small joke.

`S=~/.claude/skills/song-film`. It needs Node 22, `uv` and `ffmpeg`. On Windows, write `node` before the script. A film is one folder.

## Make a film

1. **Listen with numbers.** `$S/film.mjs beats song.m4a` prints the speed and the start of bar 0. You cannot hear: ask the user which part of the song they want (the drop, the chorus) and at which second it starts. Bar = (second - first) / length of a bar.
2. `$S/film.mjs new acme song.m4a` writes `acme/film.mjs`, a small film that works. Read it once: it shows each part of a film. Without a song, a plain beat plays.
3. **Write the plan in beats before you draw.** One line for each scene: the beat, the words, what moves, the joke. Show it to the user when the film is longer than 30 seconds.
4. **Make the voices first.** Their length sets the length of a scene. Put the files in `acme/voice/`: recordings of the user, or any text-to-speech that the user has.
5. Write the scenes. After each two or three scenes: `$S/film.mjs sheet acme NAME` and look at `acme/moments.jpg`.
6. `$S/film.mjs sheet acme`. Correct each `LOOK` line and look at the whole film one time.
7. `$S/film.mjs render acme` in the background. It makes `film.mp4` and `film-no-song.mp4`, then reads the file again and checks frames, black, still pictures and loudness.
8. Covers: write them in `stills`, then `$S/film.mjs stills acme`.
9. Tell the user what you could not check: how it sounds, and if they have the right to use the song. A site can mute or block a film with a known song, so give them the file without the song too.

## The film

`export default (kit) => ({ ... })`. It can be `async`, for pictures: `const home = await kit.image('home.png')`.

| Field | Meaning |
|---|---|
| `size`, `bars`, `fps` | `[1920, 1080]`, the length of the film in bars, 60 |
| `song` | `{ file, bpm, first, play: [{ from, at, bars, fade }] }`. `from` is a bar of the song, `at` a bar of the film. Two parts can jump over a verse. A bar with no part is quiet |
| `scenes` | `{ name, beat, in, draw(g, b, t) }`. `b`: beats from the start of the scene. `t`: seconds from the start of the film. The scene before it is drawn until the new one covers it |
| `in` | how the scene comes: `['shape', beats, 'cookie', colours...]`, `['bars', beats, colour]`, `['tiles', beats, colour]`. Without it: a cut. The move ends on the beat of the scene |
| `lines` | `{ file, beat, who, text, sub, font, until, loud, w }`. `sub` is the meaning in English. `w` gives the second of each word when a line has pauses. A line with no file needs `d`, its length in seconds. `quiet: true`: no caption |
| `hit: true` | on a line: the song stops for half a beat, then the loud part of the voice and the beat come together. Put it on the first beat of a bar |
| `sounds` | `[beat, name, { vol, pan, arg }]`: pop thud whoosh suck ding click boing snare crash riser |
| `captions` | `{ font, scale, bottom, who: { you: { back, color, soft } } }`. Leave it out for a film with no captions |
| `stills` | `{ cover: { size: [1080, 1920], draw(g, w, h) } }` |

`g` is a canvas context, and all of canvas works. The kit adds:

| Part | Functions |
|---|---|
| Time | `prog(b, from, to)` · `ease.in out io back spring` · `lerp clamp frac pick` · `kick(b)`: 1 on each beat, then it falls · `rnd(n)`: random, but always the same · `loud(who, t)`: 0 to 1, for a mouth that moves with the voice |
| Shapes | `fill(g, colour)` · `shape(g, name, x, y, r, colour, turn)` · `morph(a, b, k)` · `trace` (a path, for `clip`) · `rect` · `rays` · `at(g, x, y, turn, scale, draw)`. Names: circle cookie cookie12 flower clover star burst spark squircle blob |
| Words | `shout(g, words, font, x, y, w, h, colour, { rings, each, stretch })` fills a box and never leaves it · `badge` (a word in a shape) · `bend` (Latin words that wave) · `text`, `width` |
| Pictures | `picture(g, img, x, y, h)` · `pixels(g, rows, colours, x, y, size)` for pixel art |

Fonts: each `.ttf` or `.otf` in `acme/fonts` has the name of its file. Take them from [Google Fonts](https://github.com/google/fonts): one loud display font, one for captions, and one for each script. Take a static file (`Name-ExtraBold.ttf`), not a variable one (`Name[wght].ttf`).

## Rules

Read `references/craft.md` before the first film: what went wrong in a real one, and what repaired it. The shortest form:

- Every cut is on a beat. Every large moment is on the first beat of a bar.
- One idea in a scene, and one thing that moves most. A scene has 6 to 16 beats.
- Use the real product: its real screens and its real words. Do not show a function that it does not have.
- Never use `Math.random` or the clock in a scene: parts of the film are drawn at the same time by different programs.
- Do not take apart words in Indian, Arabic or Thai scripts. `shout` moves them as whole words.
- Do not draw a mascot that the user does not have. Use theirs, or use shapes.
- A film without sound must still be clear: give each line `text`, and `sub` when it is not in English.
