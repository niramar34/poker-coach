// Poker Coach © 2026 Nir Amar. All rights reserved. Unauthorised copying or reuse is prohibited.
/**
 * Tiny synthesized sound effects via the Web Audio API — no audio files,
 * nothing to download, works offline. Muted from Settings.
 */
let enabled = true;
let ctx: AudioContext | null = null;

export const setSoundEnabled = (on: boolean) => { enabled = on; };

function audio(): AudioContext | null {
  if (!enabled) return null;
  try {
    if (!ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, dur: number, type: OscillatorType, gain: number, delay = 0, slideTo?: number) {
  const a = audio();
  if (!a) return;
  const t0 = a.currentTime + delay;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(a.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur: number, gain: number, delay = 0) {
  const a = audio();
  if (!a) return;
  const len = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.createBufferSource();
  const g = a.createGain();
  const f = a.createBiquadFilter();
  f.type = 'highpass';
  f.frequency.value = 2000;
  src.buffer = buf;
  g.gain.value = gain;
  src.connect(f).connect(g).connect(a.destination);
  src.start(a.currentTime + delay);
}

export const sfx = {
  deal: () => noise(0.06, 0.25),
  check: () => { tone(220, 0.06, 'square', 0.05); tone(220, 0.06, 'square', 0.05, 0.09); },
  chips: () => { for (let i = 0; i < 3; i++) tone(2400 + i * 300, 0.04, 'triangle', 0.08, i * 0.035); },
  fold: () => noise(0.12, 0.12),
  turn: () => tone(660, 0.12, 'sine', 0.08),
  win: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, 'triangle', 0.09, i * 0.09)); },
  lose: () => tone(330, 0.3, 'sine', 0.07, 0, 196),
  correct: () => { tone(784, 0.1, 'sine', 0.1); tone(1047, 0.15, 'sine', 0.1, 0.08); },
  wrong: () => tone(196, 0.25, 'sawtooth', 0.05),
};
