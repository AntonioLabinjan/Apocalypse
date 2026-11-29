// Fully procedural audio (Web Audio API): ambience, thunder, ability / combat / boss sounds. No assets.
let ctx, master, nbuf, muted = false;
export const isMuted = () => muted;
export function toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.7; return muted; }

export function initAudio() {
  if (ctx) { ctx.resume?.(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  ctx = new AC(); master = ctx.createGain(); master.gain.value = muted ? 0 : 0.7; master.connect(ctx.destination);
  nbuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = nbuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  ambience();
}

function env(g, t, peak, dur, att = 0.01) {
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
}
function noise(dur, { f0 = 800, f1 = f0, type = 'lowpass', gain = 0.3, q = 1, delay = 0 } = {}) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime + delay;
  s.buffer = nbuf; s.loop = true; f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(f1, 20), t + dur);
  env(g, t, gain, dur, Math.min(0.03, dur / 4));
  s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.05);
}
function tone(f0, dur, { f1 = f0, type = 'sine', gain = 0.2, delay = 0 } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + delay;
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(f1, 20), t + dur);
  env(g, t, gain, dur); o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
}
function ambience() {
  // Low infernal drone (two detuned saws) + wind, with a slow swell
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 150;
  const dg = ctx.createGain(); dg.gain.value = 0.14; lp.connect(dg); dg.connect(master);
  for (const f of [49, 49.6, 73.4]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(lp); o.start(); }
  const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.08; lg.gain.value = 60; lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
  const w = ctx.createBufferSource(), wf = ctx.createBiquadFilter(), wg = ctx.createGain();
  w.buffer = nbuf; w.loop = true; wf.type = 'bandpass'; wf.frequency.value = 420; wf.Q.value = 0.6; wg.gain.value = 0.05;
  w.connect(wf); wf.connect(wg); wg.connect(master); w.start();
  const thunder = () => { if (ctx && !muted) { noise(3, { f0: 400, f1: 50, gain: 0.5 }); tone(42, 2.5, { f1: 28, gain: 0.5 }); } setTimeout(thunder, 6000 + Math.random() * 9000); };
  setTimeout(thunder, 4500);
}

const S = fn => (...a) => { if (ctx && !muted) fn(...a); };
export const sfx = {
  pickup: S(() => { tone(660, 0.15, { type: 'triangle', gain: 0.1 }); tone(990, 0.25, { gain: 0.08, delay: 0.08 }); }),
  start: S(() => { tone(45, 4, { f1: 30, gain: 0.7 }); noise(4, { f0: 300, f1: 40, gain: 0.5 }); tone(220, 3, { f1: 440, type: 'triangle', gain: 0.08, delay: 0.5 }); }),
  bolt: S(() => { tone(1300, 0.2, { f1: 300, type: 'triangle', gain: 0.1 }); noise(0.15, { f0: 5000, f1: 1500, type: 'highpass', gain: 0.06 }); }),
  beam: S(() => { tone(220, 0.7, { f1: 900, type: 'sawtooth', gain: 0.12 }); noise(0.7, { f0: 600, f1: 5000, type: 'bandpass', gain: 0.25 }); tone(60, 0.6, { f1: 30, gain: 0.45 }); }),
  judgCharge: S(() => tone(110, 0.5, { f1: 520, type: 'sawtooth', gain: 0.12 })),
  judg: S(() => { tone(70, 1.4, { f1: 25, gain: 0.9 }); noise(1.4, { f0: 2500, f1: 80, gain: 0.6 }); tone(880, 1.2, { f1: 1760, type: 'triangle', gain: 0.07 }); }),
  hit: S(() => { noise(0.12, { f0: 1600, f1: 300, gain: 0.22 }); tone(150, 0.1, { f1: 60, type: 'square', gain: 0.1 }); }),
  kill: S(() => { noise(0.6, { f0: 1200, f1: 100, gain: 0.3 }); tone(110, 0.5, { f1: 40, type: 'sawtooth', gain: 0.15 }); }),
  hurt: S(() => { tone(90, 0.3, { f1: 40, gain: 0.5 }); noise(0.25, { f0: 800, f1: 150, gain: 0.3 }); }),
  dash: S(() => { noise(0.25, { f0: 600, f1: 5000, type: 'bandpass', gain: 0.2 }); tone(500, 0.2, { f1: 1500, type: 'triangle', gain: 0.06 }); }),
  roar: S(() => { tone(75, 1.6, { f1: 38, type: 'sawtooth', gain: 0.35 }); tone(112, 1.4, { f1: 55, type: 'square', gain: 0.1 }); noise(1.6, { f0: 900, f1: 120, type: 'bandpass', gain: 0.4, q: 2 }); }),
  slam: S(() => { tone(60, 1.1, { f1: 22, gain: 1 }); noise(1, { f0: 1800, f1: 60, gain: 0.7 }); }),
  stomp: S(() => { tone(55, 0.35, { f1: 28, gain: 0.55 }); noise(0.2, { f0: 400, f1: 80, gain: 0.25 }); }),
  fire: S(() => { noise(0.6, { f0: 3000, f1: 400, type: 'bandpass', gain: 0.3 }); tone(160, 0.5, { f1: 70, type: 'sawtooth', gain: 0.12 }); })
};
