// Alle Klänge entstehen direkt im Gerät (WebAudio). Keine Tondateien, nichts übernommen.
let ctx = null, master = null, sfx = null, music = null, noiseBuf = null;
let musicTimer = null, musicNext = 0, musicBar = 0, ambTimer = null;

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

function tone(freq, t0, dur, { type = 'sine', vol = 0.2, attack = 0.005, to = null, dest = sfx } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(dest);
  o.start(t0); o.stop(t0 + dur + 0.05);
}

function noise(t0, dur, { vol = 0.2, type = 'lowpass', f0 = 800, f1 = null, q = 0.8, dest = sfx } = {}) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf; s.loop = true;
  f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t0);
  if (f1) f.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  s.connect(f); f.connect(g); g.connect(dest);
  s.start(t0, Math.random() * 1.5); s.stop(t0 + dur + 0.05);
}

// Ein Walzer in D-Dur, selber geschrieben. 16 Takte, je 3 Schläge.
const BEAT = 0.62;
const CHORDS = [
  [38, 66, 69], [38, 66, 69], [43, 67, 71], [38, 66, 69],
  [45, 64, 69], [45, 67, 73], [38, 66, 69], [38, 62, 66],
  [43, 67, 71], [43, 67, 71], [38, 66, 69], [47, 66, 71],
  [40, 67, 71], [45, 64, 69], [38, 66, 69], [38, 62, 66]
];
const MELODY = [
  [[66, 2], [69, 1]], [[74, 3]], [[71, 2], [67, 1]], [[69, 3]],
  [[64, 1], [69, 1], [73, 1]], [[76, 2], [73, 1]], [[74, 2], [69, 1]], [[66, 3]],
  [[67, 1], [71, 1], [74, 1]], [[76, 2], [74, 1]], [[69, 2], [66, 1]], [[74, 2], [71, 1]],
  [[67, 1], [71, 1], [76, 1]], [[73, 2], [76, 1]], [[74, 3]], []
];

function scheduleBar(bar, t0) {
  const ch = CHORDS[bar];
  tone(midi(ch[0]), t0, BEAT * 2.4, { type: 'triangle', vol: 0.16, attack: 0.02, dest: music });
  for (const b of [1, 2]) {
    tone(midi(ch[1] - 12), t0 + b * BEAT, BEAT * 0.9, { type: 'triangle', vol: 0.05, dest: music });
    tone(midi(ch[2] - 12), t0 + b * BEAT, BEAT * 0.9, { type: 'triangle', vol: 0.05, dest: music });
  }
  let t = t0;
  for (const [n, beats] of MELODY[bar]) {
    const d = beats * BEAT;
    tone(midi(n), t, d * 0.95, { type: 'sine', vol: 0.085, attack: 0.06, dest: music });
    tone(midi(n) * 2, t, d * 0.6, { type: 'sine', vol: 0.012, attack: 0.06, dest: music });
    t += d;
  }
}

function musicTick() {
  if (!ctx) return;
  while (musicNext < ctx.currentTime + 0.6) {
    scheduleBar(musicBar, musicNext);
    musicBar = (musicBar + 1) % CHORDS.length;
    musicNext += BEAT * 3;
  }
}

function ambientTick() {
  if (!ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime + 0.05;
  if (Math.random() < 0.55) {
    // Vogelzwitschern
    const base = 2400 + Math.random() * 1800, n = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
      tone(base * (1 + Math.random() * 0.2), t + i * 0.11, 0.08, { vol: 0.018, to: base * (1.25 + Math.random() * 0.3) });
    }
  }
  // Wind
  noise(t, 3.5, { vol: 0.02, f0: 300, f1: 520 + Math.random() * 300, q: 0.4 });
}

export const audio = {
  muted: false,
  ready: false,
  unlock() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { ctx = new AC(); } catch (e) { return; }
      master = ctx.createGain(); master.gain.value = this.muted ? 0 : 0.9; master.connect(ctx.destination);
      sfx = ctx.createGain(); sfx.gain.value = 1; sfx.connect(master);
      music = ctx.createGain(); music.gain.value = 0.55; music.connect(master);
      const len = ctx.sampleRate * 2;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.ready = true;
    }
    if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
  },
  startMusic() {
    if (!ctx || musicTimer) return;
    musicNext = ctx.currentTime + 0.4; musicBar = 0;
    musicTimer = setInterval(musicTick, 200);
    ambTimer = setInterval(ambientTick, 2600);
  },
  setMuted(m) {
    this.muted = m;
    if (master) master.gain.value = m ? 0 : 0.9;
  },
  step() { if (!ctx) return; noise(ctx.currentTime, 0.06, { vol: 0.05 + Math.random() * 0.03, f0: 500 + Math.random() * 300 }); },
  swish(n = 0) { if (!ctx) return; noise(ctx.currentTime, 0.17, { vol: 0.16, type: 'bandpass', f0: 500 + n * 150, f1: 2600, q: 1.4 }); },
  hit(strong = false) {
    if (!ctx) return; const t = ctx.currentTime;
    tone(strong ? 150 : 180, t, 0.14, { vol: 0.5, to: 55 });
    noise(t, 0.12, { vol: 0.28, type: 'bandpass', f0: 3200, f1: 900, q: 0.7 });
  },
  clang() {
    if (!ctx) return; const t = ctx.currentTime;
    for (const [f, v] of [[540, 0.2], [1290, 0.14], [2170, 0.1], [3400, 0.05]]) tone(f, t, 0.32, { type: 'triangle', vol: v });
    noise(t, 0.05, { vol: 0.2, type: 'highpass', f0: 2500 });
  },
  hurt() { if (!ctx) return; tone(320, ctx.currentTime, 0.28, { type: 'sawtooth', vol: 0.16, to: 110 }); },
  roll() { if (!ctx) return; noise(ctx.currentTime, 0.28, { vol: 0.12, f0: 280, f1: 1100 }); },
  jump() { if (!ctx) return; tone(300, ctx.currentTime, 0.14, { vol: 0.09, to: 520 }); },
  land() { if (!ctx) return; noise(ctx.currentTime, 0.1, { vol: 0.14, f0: 260 }); tone(90, ctx.currentTime, 0.1, { vol: 0.2, to: 50 }); },
  blip() { if (!ctx) return; tone(700 + Math.random() * 180, ctx.currentTime, 0.04, { type: 'triangle', vol: 0.05 }); },
  pickup() {
    if (!ctx) return; const t = ctx.currentTime;
    tone(1318.5, t, 0.12, { vol: 0.14 }); tone(1760, t + 0.08, 0.2, { vol: 0.14 }); tone(2637, t + 0.16, 0.3, { vol: 0.07 });
  },
  lock() { if (!ctx) return; tone(880, ctx.currentTime, 0.07, { type: 'triangle', vol: 0.1, to: 1320 }); },
  unlockSound() { if (!ctx) return; tone(990, ctx.currentTime, 0.08, { type: 'triangle', vol: 0.08, to: 600 }); },
  warn() { if (!ctx) return; const t = ctx.currentTime; for (let i = 0; i < 4; i++) noise(t + i * 0.16, 0.07, { vol: 0.1, type: 'bandpass', f0: 1500, q: 3 }); },
  rumble() { if (!ctx) return; noise(ctx.currentTime, 1.4, { vol: 0.3, f0: 70, f1: 160 }); tone(60, ctx.currentTime, 1.2, { vol: 0.25, to: 38 }); },
  thump() { if (!ctx) return; tone(80, ctx.currentTime, 0.22, { vol: 0.4, to: 40 }); noise(ctx.currentTime, 0.12, { vol: 0.15, f0: 200 }); },
  // Eigene kleine Fanfare, wenn man etwas Besonderes bekommt.
  fanfare() {
    if (!ctx) return; const t = ctx.currentTime;
    const seq = [[74, 0], [78, 0.16], [76, 0.32], [81, 0.48], [86, 0.72]];
    for (const [n, d] of seq) {
      tone(midi(n), t + d, n === 86 ? 1.3 : 0.26, { type: 'triangle', vol: 0.16, attack: 0.01 });
      tone(midi(n - 12), t + d, n === 86 ? 1.3 : 0.26, { type: 'sine', vol: 0.1 });
    }
  },
  // Glockenklang: Grundton mit den typischen Teiltönen einer Glocke.
  bell(vol = 1) {
    if (!ctx) return; const t = ctx.currentTime + 0.01, f = 587.33;
    const parts = [[0.5, 0.18, 2.4], [1, 0.42, 2.0], [1.19, 0.2, 1.4], [1.5, 0.12, 1.1], [2, 0.24, 1.3], [2.51, 0.1, 0.7], [3.01, 0.08, 0.55], [4.1, 0.05, 0.35]];
    for (const [r, v, d] of parts) tone(f * r, t, d, { vol: v * 0.55 * vol, attack: 0.004 });
    noise(t, 0.03, { vol: 0.08 * vol, type: 'highpass', f0: 3000 });
  },
  // Klangstein: ein Ton wie eine kleine Glocke, in der Höhe n (Halbtöne)
  chime(n = 74, vol = 1) {
    if (!ctx) return; const t = ctx.currentTime + 0.01, f = midi(n);
    for (const [r, v, d] of [[1, 0.42, 1.6], [2, 0.2, 1.0], [2.76, 0.12, 0.7], [0.5, 0.14, 1.8], [5.4, 0.05, 0.3]]) tone(f * r, t, d, { vol: v * 0.5 * vol, attack: 0.004 });
    noise(t, 0.03, { vol: 0.06 * vol, type: 'highpass', f0: 2600 });
  },
  crumble() { if (!ctx) return; const t = ctx.currentTime; noise(t, 0.9, { vol: 0.34, f0: 240, f1: 90 }); for (let i = 0; i < 5; i++) noise(t + 0.08 + i * 0.11, 0.12, { vol: 0.16, type: 'bandpass', f0: 500 + Math.random() * 500, q: 2 }); tone(70, t, 0.5, { vol: 0.3, to: 36 }); },
  success() {
    if (!ctx) return; const t = ctx.currentTime;
    [74, 78, 81, 86, 90].forEach((n, i) => tone(midi(n), t + i * 0.09, 0.5, { vol: 0.1, type: 'triangle' }));
  }
};
