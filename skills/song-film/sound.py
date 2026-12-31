#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.0", "scipy==1.18.0"]
# ///
"""The sound of a film that is cut to a song.

  sound.py beats SONG          prints the speed and the time of the first beat
  sound.py mix PLAN.json DIR   DIR/mix.wav, DIR/no-song.wav and DIR/sound.json (length and loudness of each line, for the pictures)
"""
import json, subprocess, sys, wave
from pathlib import Path
import numpy as np
from scipy.signal import butter, sosfilt, sosfiltfilt

SR = 44100
def load(path, ch=1):
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", str(ch), "-ar", str(SR), "-"], capture_output=True)
    if r.returncode: sys.exit(f"ffmpeg cannot read {path}: {r.stderr.decode(errors='replace').strip()[-300:]}")
    return np.frombuffer(r.stdout, np.float32).reshape(-1, ch).astype(np.float64)
def save(path, y):
    y = np.clip(y, -1, 1)
    with wave.open(str(path), "wb") as f: f.setnchannels(2); f.setsampwidth(3); f.setframerate(SR); f.writeframes((y * 8388607).astype("<i4").reshape(-1, 1).view(np.uint8).reshape(-1, 4)[:, :3].tobytes())
def band(y, lo=None, hi=None, both=True):
    sos = butter(2, [lo, hi] if lo and hi else lo or hi, "band" if lo and hi else "high" if lo else "low", fs=SR, output="sos")
    return (sosfiltfilt if both else sosfilt)(sos, y, axis=0)
env = lambda y, ms: np.sqrt(np.maximum(0, np.convolve(y * y, np.ones(int(ms * SR / 1000)) / int(ms * SR / 1000), "same")))

# ---------------------------------------------------------------- the beat of a song
def beats(path):
    """One speed for the whole song: the grid of beats that meets the most drum hits."""
    y = load(path)[:, 0]; hop = 128; n = 1024; rate = SR / hop
    frames = np.lib.stride_tricks.sliding_window_view(np.pad(y, (n // 2, n)), n)[::hop] * np.hanning(n)
    spec = np.empty((len(frames), 200))
    for i in range(0, len(frames), 4096): spec[i:i + 4096] = np.log1p(40 * np.abs(np.fft.rfft(frames[i:i + 4096], axis=1))[:, :200])
    rise = np.maximum(0, np.diff(spec, axis=0, prepend=spec[:1])); low, all_ = rise[:, :8].sum(1), rise.sum(1)
    hit = low / (low.std() + 1e-9) + all_ / (all_.std() + 1e-9); hit = np.maximum(0, hit - np.convolve(hit, np.ones(int(rate)) / int(rate), "same"))
    t = np.arange(len(hit)) / rate
    def score(bpms):      # the strength of the pulse at each speed, and its place
        return np.array([np.sum(hit * np.exp(-2j * np.pi * t * b / 60)) for b in bpms]) / (hit.sum() + 1e-9)
    slow = np.arange(70, 180, .02); s = np.abs(score(slow)); s = s * np.exp(-.5 * (np.log2(slow / 118) / .9) ** 2)
    best = slow[s.argmax()]; near = np.arange(best - .06, best + .06, .001); bpm = float(near[np.abs(score(near)).argmax()])
    if abs(bpm - round(bpm)) < .03: bpm = float(round(bpm))
    # The place of the beat: lay the whole song on one beat, and take the point where the drums start most often.
    B = 60 / bpm; phase = np.arange(0, B, .001); sharp = np.convolve(low / (low.std() + 1e-9) + .3 * hit, np.ones(3) / 3, "same")
    fold = np.array([np.interp(np.arange(p, t[-1], B), t, sharp).mean() for p in phase]); first = float(phase[fold.argmax()])
    # The beat that starts a bar: there the song changes most (a new part, a new chord), so the beats before and after it differ most.
    edges = np.arange(first, t[-1] - B, B); at = np.clip((edges * rate).astype(int), 0, len(spec) - 1)
    chunk = np.array([spec[i:i + int(B * rate)].mean(0) for i in at]); jump = np.zeros(len(chunk))
    for i in range(4, len(chunk) - 4): jump[i] = np.linalg.norm(chunk[i:i + 4].mean(0) - chunk[i - 4:i].mean(0))
    power = [np.sort(jump[k::4])[-12:].mean() for k in range(4)]; k = int(np.argmax(power))
    return bpm, first + k * B, float(max(power) / (sorted(power)[-2] + 1e-9)), len(y) / SR

# ---------------------------------------------------------------- effects, all of them made here
def effects():
    rng = np.random.default_rng(7); tt = lambda d: np.arange(int(d * SR)) / SR; noise = lambda d: rng.normal(0, 1, int(d * SR))
    def sweep(a, b, d, p=6): t = tt(d); return np.sin(2 * np.pi * np.cumsum(a * (b / a) ** (t / d)) / SR) * np.exp(-p * t / d)
    def whoosh(d=.45, lo=500, hi=5200):
        y, t, out = noise(d), tt(d) / d, 0
        for q in range(12): fc = lo * (hi / lo) ** ((q + .5) / 12); out = out + band(y, fc * .75, fc * 1.3, False) * np.exp(-((t * 12 - q - .5) / 2.2) ** 2)
        return out * np.sin(np.pi * t) ** 1.2 * .55
    snare = lambda: noise(.22) * np.exp(-22 * tt(.22)) * .55 + np.sin(2 * np.pi * 190 * tt(.22)) * np.exp(-26 * tt(.22)) * .5
    return {
        "pop": lambda f=500: sweep(f, f * 2.1, .09, 4) * .5,
        "thud": lambda: sweep(150, 42, .32, 5) * .9 + noise(.32) * np.exp(-60 * tt(.32)) * .12,
        "whoosh": whoosh, "suck": lambda: whoosh(.4, 4000, 400),
        "ding": lambda f=1320: (np.sin(2 * np.pi * f * tt(.9)) + .5 * np.sin(2 * np.pi * f * 2.76 * tt(.9)) * np.exp(-6 * tt(.9))) * np.exp(-5 * tt(.9)) * .35,
        "click": lambda: np.concatenate([noise(.002) * .5, np.zeros(1500), noise(.0016) * .3]),
        "boing": lambda: np.sin(2 * np.pi * np.cumsum(190 + 120 * np.exp(-5 * tt(.5)) * np.cos(2 * np.pi * 13 * tt(.5))) / SR) * np.exp(-7 * tt(.5)) * .6,
        "snare": snare, "crash": lambda: band(noise(1.5), 3200, both=False) * np.exp(-3.4 * tt(1.5)) * .42,
        "riser": lambda d=1.5: sweep(180, 1500, d, 0) * (tt(d) / d) ** 2 * .22,
    }
def plain_song(bpm, secs):
    """A simple beat with a bass, for a film that has no song yet."""
    fx, B = effects(), 60 / bpm; y = np.zeros(int((secs + 2) * SR)); rng = np.random.default_rng(3); t = np.arange(int(B * SR * .9)) / SR
    def put(x, s, v): j = int(s * SR); x = x[:max(0, len(y) - j)]; y[j:j + len(x)] += x * v
    for i in range(int(secs / B) + 1):
        put(fx["thud"](), i * B, .8 if i % 4 else 1.)
        if i % 2: put(fx["snare"](), i * B, .35)
        put(band(rng.normal(0, 1, 2600), 7000, both=False) * np.exp(-np.arange(2600) / 500), (i + .5) * B, .25)
        f = 55 * 2 ** ([0, 0, 3, 5][i // 4 % 4] / 12); put(sum(np.sin(2 * np.pi * f * h * t) / h for h in (1, 2, 3)) * np.exp(-3 * t), i * B, .28)
    return np.stack([y, y], 1)

# ---------------------------------------------------------------- the mix
def mix(plan, out):
    P = json.loads(Path(plan).read_text("utf-8")); out = Path(out); end, B = P["end"], P["B"]; n = int(end * SR); music = np.zeros((n, 2))
    whole = load(P["song"], 2) if P["song"] else None
    for c in P["parts"]:      # from: a second of the song, at: a second of the film
        if whole is None: x = plain_song(60 / B, c["d"])[:int(c["d"] * SR)].copy()
        else:
            x = whole[int(c["from"] * SR):int((c["from"] + c["d"]) * SR)].copy()
            if len(x) < (c["d"] - .1) * SR: sys.exit(f"the song has {len(whole) / SR:.1f} s, but a part needs {c['from'] + c['d']:.1f} s")
        for k, edge in ((int(.01 * SR), slice(None)), (int(c["fade"] * SR), slice(None, None, -1))): x[edge][:k] *= np.linspace(0, 1, k)[:, None]
        j = int(c["at"] * SR); x = x[:n - j]; music[j:j + len(x)] += x
    level = np.sqrt(np.mean(music[np.abs(music).max(1) > .01] ** 2)) if np.abs(music).max() > .01 else 1; music *= .2 / level
    voices, hits, lines = {}, np.zeros(n), []
    for l in P["lines"]:
        if not l["file"]: lines.append({"t": l["t"], "d": l["d"]}); continue
        y = band(load(l["file"])[:, 0], 95, both=False); e = env(y, 40)
        if e.max() < 1e-4: sys.exit(f"{l['file']} has no sound")
        y *= .135 / np.sqrt(np.mean(y[e > .25 * e.max()] ** 2)) * l["loud"] * (1.5 if l["hit"] else 1); y = np.tanh(y * 1.6) / 1.6
        # A hit starts early by its attack, so its loud part and the beat come together.
        t = l["t"] - (float(np.argmax(env(y, 12) > .5 * env(y, 12).max())) / SR if l["hit"] else 0); j = max(0, int(t * SR)); d = len(y) / SR
        if j >= n: sys.exit(f"{l['file']} starts after the end of the film")
        v = voices.setdefault(l["who"], np.zeros(n)); y = y[:n - j]; v[j:j + len(y)] += y
        if l["hit"]: hits[j:j + len(y)] += y
        lines.append({"t": t, "d": d})
    talk = sum(voices.values(), np.zeros(n))
    # The song gives way to a voice: fast down, slow up. Only the range of the singer goes far down, so the beat stays.
    on = env(talk - hits, 60) > .012; g = np.zeros(n); c = 0.; step = 64; up, down = step / (.035 * SR), step / (.28 * SR)
    for i in range(0, n, step): c = min(1, c + up) if on[i] else max(0, c - down); g[i:i + step] = c
    g = np.convolve(g, np.ones(900) / 900, "same")[:, None]; way = lambda db: 1 - g * (1 - 10 ** (db / 20)); low, high = band(music, hi=170), band(music, lo=6500)
    music = low * way(-3.5) + (music - low - high) * way(-16) + high * way(-9)
    fx = effects(); extra = np.zeros((n, 2)); hold = np.ones(n)
    def add(y, t, vol=1, pan=0):
        j = int(t * SR)
        if 0 <= j < n: y = y[:n - j]; extra[j:j + len(y), 0] += y * vol * min(1, 1 - pan); extra[j:j + len(y), 1] += y * vol * min(1, 1 + pan)
    # A hit word: the song stops for half a beat, then the beat and the word come together, and the song stays loud.
    for l in P["lines"]:
        if not l["hit"]: continue
        a = l["t"]; i, j = max(0, int((a - .5 * B) * SR)), int((a - .004) * SR); f = min(i, int(.03 * SR)); hold[i:j] = .1; hold[i - f:i] = np.linspace(1, .1, f)
        i, j = int(a * SR), min(n, int((a + .55) * SR)); w = np.ones(j - i); r = min(len(w), int(.18 * SR)); w[-r:] = np.linspace(1, 0, r); music[i:j] -= band(music[max(0, i - 4000):j], 500, 4200)[-(j - i):] * w[:, None] * .62
        add(fx["thud"](), a - .004, 1.05); add(fx["snare"](), a - .002, .5); add(fx["crash"](), a, .4)
    for s in P["sounds"]:
        if s["name"] not in fx: sys.exit(f"there is no sound \"{s['name']}\". Sounds: {' '.join(fx)}")
        add(fx[s["name"]](*([s["arg"]] if s.get("arg") else [])), s["t"], s["vol"], s["pan"])
    tail = np.clip((end - np.arange(n) / SR) / .25, 0, 1)[:, None]; speech = np.stack([talk, talk], 1) * 1.6; rest = extra * .42
    save(out / "mix.wav", (music * hold[:, None] * .6 + speech + rest) * tail * .7); save(out / "no-song.wav", (speech + rest) * tail * .7)
    frames = (np.arange(int(np.ceil(end * P["fps"]))) * SR / P["fps"]).astype(int).clip(max=n - 1); loud = {}
    for who, v in voices.items(): e = env(v, 35)[frames]; top = np.percentile(e[e > .01], 92) if (e > .01).any() else 1; loud[who] = [round(float(min(1, x / top)), 3) if x > .008 else 0 for x in e]
    (out / "sound.json").write_text(json.dumps({"lines": lines, "loud": loud}))

if __name__ == "__main__":
    if sys.argv[1:2] == ["beats"] and len(sys.argv) == 3:
        bpm, first, sure, secs = beats(sys.argv[2]); print(json.dumps({"bpm": round(bpm, 3), "first": round(first, 4), "bar": round(240 / bpm, 4), "secs": round(secs, 1), "sure": round(sure, 2)}))
    elif sys.argv[1:2] == ["mix"] and len(sys.argv) == 4: mix(sys.argv[2], sys.argv[3])
    else: sys.exit(__doc__)
