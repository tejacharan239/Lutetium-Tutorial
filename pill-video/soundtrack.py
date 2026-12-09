# -*- coding: utf-8 -*-
"""Synthesise the 30 s soundtrack: a soft marimba/pad music bed plus foley cued to
the animation clock in scene.js (pill click, glass clink, gulps, exhale, set-down,
thumbs-up chime). Pure numpy; deterministic.

    python3 soundtrack.py out/audio.wav
"""
import sys, wave
import numpy as np

SR, DUR = 48000, 30.0
N = int(SR * DUR)
rng = np.random.default_rng(7)
t_all = np.arange(N) / SR
L = np.zeros(N); R = np.zeros(N)


def add(sig, at, gain=1.0, pan=0.0):
    i = int(at * SR)
    if i >= N: return
    sig = sig[:N - i] * gain
    L[i:i + len(sig)] += sig * np.sqrt((1 - pan) / 2) * 1.414
    R[i:i + len(sig)] += sig * np.sqrt((1 + pan) / 2) * 1.414


def env(n, a, d):
    t = np.arange(n) / SR
    return np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / d)


def fft_filter(x, lo=None, hi=None):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR)
    m = np.ones_like(f)
    if lo: m *= 1 / (1 + (lo / np.maximum(f, 1)) ** 4)
    if hi: m *= 1 / (1 + (f / hi) ** 4)
    return np.fft.irfft(X * m, len(x))


def midi(n): return 440 * 2 ** ((n - 69) / 12)

# ------------------------------------------------------------------ music bed
BPM = 96; beat = 60 / BPM; bar = 4 * beat
chords = [[48, 55, 59, 64, 67], [45, 52, 55, 60, 64], [41, 48, 52, 57, 64], [43, 50, 55, 59, 62]]   # Cmaj7 Am7 Fmaj7 G6
music = np.zeros(N)
bars = int(DUR / bar) + 1
for b in range(bars):
    ch = chords[(b // 1) % 4]
    t0 = b * bar
    # warm pad: detuned sines with slow swell
    n = int(bar * SR * 1.15); t = np.arange(n) / SR
    pad = sum(np.sin(2 * np.pi * midi(k) * (1 + d) * t) for k in ch[1:] for d in (-.0015, .0015))
    pad *= np.minimum(1, t / .5) * np.minimum(1, np.maximum(0, (bar * 1.15 - t) / .6)) * .035
    i = int(t0 * SR); m = min(n, N - i)
    if m > 0: music[i:i + m] += pad[:m]
    # bass on beats 1 and 3
    for k in (0, 2):
        bt = t0 + k * beat; nb = int(beat * 1.8 * SR); tb = np.arange(nb) / SR
        s = np.sin(2 * np.pi * midi(ch[0] - 12) * tb) * env(nb, .01, .5) * .16
        i = int(bt * SR); m = min(nb, N - i)
        if m > 0: music[i:i + m] += s[:m]
    # marimba arpeggio on eighth notes, a light swing
    pattern = [2, 3, 4, 3, 1, 3, 4, 2]
    for k, p in enumerate(pattern):
        if (b % 2 == 1 and k in (6, 7)): continue
        nt = t0 + k * beat / 2 + (beat * .06 if k % 2 else 0)
        f = midi(ch[p] + 12); nm = int(.9 * SR); tm = np.arange(nm) / SR
        s = (np.sin(2 * np.pi * f * tm) + .25 * np.sin(2 * np.pi * f * 4 * tm) * np.exp(-tm / .04)) * env(nm, .002, .22)
        i = int(nt * SR); m = min(nm, N - i)
        if m > 0: music[i:i + m] += s[:m] * (.09 if k % 2 else .11)
# duck the bed under the drinking so the gulps read, and lift it for the finale
duck = np.interp(t_all, [0, 13.6, 14.3, 18.2, 19.0, 22.5, 23.0, 30], [1, 1, .45, .45, .9, .9, 1.1, 1.1])
fade = np.interp(t_all, [0, .6, 28.6, 30], [0, 1, 1, 0])
music *= duck * fade
# a touch of stereo width: short Haas delay on the right
d = int(.011 * SR)
L += music; R[d:] += music[:-d]

# ------------------------------------------------------------------ foley
def click(f=3200, dec=.03, noise=.3):
    n = int(.15 * SR); t = np.arange(n) / SR
    return (np.sin(2 * np.pi * f * t) + np.sin(2 * np.pi * f * 1.51 * t) * .5 + rng.normal(0, noise, n) * np.exp(-t / .004)) * env(n, .0005, dec)

def clink(f=2100, ring=.35):
    n = int(1.2 * SR); t = np.arange(n) / SR
    parts = [(1, 1), (2.32, .5), (4.25, .3), (6.1, .15)]
    s = sum(a * np.sin(2 * np.pi * f * k * t) * np.exp(-t / (ring / k ** .5)) for k, a in parts)
    thump = np.sin(2 * np.pi * 140 * t) * np.exp(-t / .03) * 1.2
    return (s * .5 + thump) * env(n, .0008, 1.5)

def gulp():
    n = int(.4 * SR); t = np.arange(n) / SR
    f = 190 * np.exp(-t / .08) + 70
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, .012, .09)
    glk = fft_filter(rng.normal(0, 1, n), lo=300, hi=1400) * env(n, .004, .025) * .9
    return body + glk

def slosh(dur):
    n = int(dur * SR); t = np.arange(n) / SR
    x = fft_filter(rng.normal(0, 1, n), lo=400, hi=2500)
    am = .5 + .5 * np.sin(2 * np.pi * 3.1 * t) * np.sin(2 * np.pi * .7 * t)
    return x * am * np.sin(np.pi * t / dur) ** 2

def exhale(dur=.9):
    n = int(dur * SR); t = np.arange(n) / SR
    x = fft_filter(rng.normal(0, 1, n), lo=500, hi=3000)
    v = sum(np.sin(2 * np.pi * 150 * k * t) * a for k, a in [(1, .3), (5, .5), (8, .35)])   # a faint "ahh" formant
    return (x * .7 + v * .12) * np.minimum(1, t / .08) * np.exp(-t / .35)

def chime():
    out = np.zeros(int(1.6 * SR))
    for i, k in enumerate([84, 88, 91, 96]):
        n = int(1.2 * SR); t = np.arange(n) / SR; f = midi(k)
        s = (np.sin(2 * np.pi * f * t) + .3 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t / .08)) * env(n, .002, .4)
        j = int(i * .07 * SR); out[j:j + n] += s[:len(out) - j]
    return out

def whoosh(dur=.6):
    n = int(dur * SR); t = np.arange(n) / SR
    return fft_filter(rng.normal(0, 1, n), lo=800, hi=6000) * np.sin(np.pi * t / dur) ** 3

add(click(), 5.75, .10, -.2)                  # fingers take the pill off the saucer
add(click(4200, .02, .2), 5.78, .05, -.2)
add(click(900, .05, .5), 9.27, .06)           # pill onto the tongue
add(clink(2300, .3), 11.86, .18, .25)         # glass lifted off the counter
add(slosh(1.3), 12.0, .05, .2)
add(slosh(.9), 13.2, .045, .1)
for g in (15.2, 16.5, 17.65):                 # gulps while drinking
    add(gulp(), g - .08, .5)
add(exhale(), 18.75, .16)                     # "ahh"
add(clink(1900, .4), 20.55, .2, .25)          # glass set down
add(gulp(), 21.52, .38)                       # the final swallow
add(chime(), 22.78, .09, -.3)                 # thumbs up
add(whoosh(), 24.4, .05)                      # title card

# ------------------------------------------------------------------ room + master
ir_n = int(1.1 * SR); ir_t = np.arange(ir_n) / SR
for ch, seed in ((L, 1), (R, 2)):
    ir = np.random.default_rng(seed).normal(0, 1, ir_n) * np.exp(-ir_t / .28)
    ir = fft_filter(ir, hi=5000); ir /= np.sqrt((ir ** 2).sum())
    wet = np.fft.irfft(np.fft.rfft(ch, N + ir_n) * np.fft.rfft(ir, N + ir_n), N + ir_n)[:N]
    ch += wet * .16
mix = np.stack([L, R], 1)
mix *= np.interp(t_all, [0, .3, 29.3, 30], [0, 1, 1, 0])[:, None]
peak = np.abs(mix).max(); mix *= .89 / peak
pcm = (np.tanh(mix * 1.05) / np.tanh(1.05) * 32767).astype('<i2')
with wave.open(sys.argv[1], 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print('wrote', sys.argv[1], f'peak {peak:.2f}')
