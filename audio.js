/* VÔ HẠN VỖ TAY — Procedural Audio Engine (Web Audio API) */
'use strict';

let _ctx = null, _master = null;

function _initCtx() {
  if (_ctx) { if (_ctx.state === 'suspended') _ctx.resume(); return; }
  try {
    _ctx = new (window.AudioContext || window.webkitAudioContext)();
    _master = _ctx.createGain();
    _master.gain.value = 0.28;
    _master.connect(_ctx.destination);
    _startAmbient();
  } catch (e) { console.warn('[audio] Không khởi tạo được Web Audio:', e); }
}

function _tone(freq, dur, type, vol, when) {
  if (!_ctx) return;
  const t = _ctx.currentTime + (when || 0);
  const osc = _ctx.createOscillator();
  const g = _ctx.createGain();
  osc.type = type || 'sine';
  osc.frequency.value = freq;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol || 0.3, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g); g.connect(_master);
  osc.start(t); osc.stop(t + dur + 0.05);
}

function _sweep(f1, f2, dur, type, vol) {
  if (!_ctx) return;
  const t = _ctx.currentTime;
  const osc = _ctx.createOscillator();
  const g = _ctx.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(f1, t);
  osc.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(vol || 0.3, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g); g.connect(_master);
  osc.start(t); osc.stop(t + dur + 0.05);
}

function _noise(dur, vol, filterFreq, when) {
  if (!_ctx) return;
  const t = _ctx.currentTime + (when || 0);
  const bufSize = Math.max(1, Math.floor(_ctx.sampleRate * dur));
  const buf = _ctx.createBuffer(1, bufSize, _ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
  const src = _ctx.createBufferSource();
  src.buffer = buf;
  const filter = _ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq || 2000;
  const g = _ctx.createGain();
  g.gain.setValueAtTime(vol || 0.3, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter); filter.connect(g); g.connect(_master);
  src.start(t); src.stop(t + dur + 0.05);
}

function _startAmbient() {
  if (!_ctx) return;
  const o1 = _ctx.createOscillator(); o1.type = 'sine'; o1.frequency.value = 55;
  const o2 = _ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = 82.5;
  const filter = _ctx.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = 280;
  const gain = _ctx.createGain(); gain.gain.value = 0.035;
  const lfo = _ctx.createOscillator(); lfo.frequency.value = 0.12;
  const lfoGain = _ctx.createGain(); lfoGain.gain.value = 0.018;
  lfo.connect(lfoGain); lfoGain.connect(gain.gain);
  o1.connect(filter); o2.connect(filter); filter.connect(gain); gain.connect(_master);
  o1.start(); o2.start(); lfo.start();
}

const soundEngine = {
  init() { _initCtx(); },
  playPickup() { _tone(880, 0.12, 'sine', 0.35); _tone(1320, 0.18, 'sine', 0.28, 0.07); },
  playClap(vol) {
    const v = Math.max(0.05, Math.min(1, vol || 1));
    _noise(0.07, v * 0.55, 7000); _noise(0.07, v * 0.35, 5500, 0.02); _noise(0.05, v * 0.25, 4000, 0.05);
  },
  playHakiBurst() { _sweep(60, 40, 1.6, 'sawtooth', 0.5); _tone(120, 1.6, 'sawtooth', 0.22); _noise(1.4, 0.16, 350); },
  playDomainExpansion() { [110, 165, 220, 277, 330].forEach((f, i) => _tone(f, 1.8, 'sawtooth', 0.1, i * 0.06)); _noise(1.8, 0.16, 500); _sweep(200, 50, 2, 'triangle', 0.18); },
  playTankRoar() { _sweep(120, 55, 1.8, 'sawtooth', 0.45); _noise(1.8, 0.25, 250); _tone(70, 1.8, 'square', 0.16, 0.15); },
  playGunshot() { _noise(0.14, 0.75, 4500); _sweep(400, 100, 0.1, 'square', 0.35); },
  playMemeLaugh() { [420, 400, 380, 360, 340, 320, 300, 280].forEach((f, i) => { _tone(f, 0.11, 'square', 0.16, i * 0.11); _tone(f * 1.02, 0.11, 'sine', 0.1, i * 0.11 + 0.03); }); },
  playBlackout() { _sweep(300, 60, 1.4, 'sine', 0.4); _noise(1.2, 0.15, 400); _tone(80, 1.5, 'sine', 0.25, 0.2); },
  playAlarm() { for (let i = 0; i < 5; i++) { _tone(1200, 0.12, 'square', 0.22, i * 0.26); _tone(900, 0.12, 'square', 0.18, i * 0.26 + 0.13); } },
  playTrap() { _sweep(300, 900, 0.4, 'sawtooth', 0.5); _noise(0.35, 0.45, 3000); _tone(500, 0.4, 'square', 0.3, 0.1); },
  playBaton() { _noise(0.08, 0.55, 6000); _sweep(1800, 600, 0.18, 'sawtooth', 0.28); _tone(2400, 0.08, 'square', 0.22, 0.02); },
  playCaught() { _sweep(90, 50, 2.2, 'sawtooth', 0.55); _tone(110, 2.2, 'square', 0.35); _noise(2, 0.2, 400); },
  playWin() { [262, 330, 392, 523, 659].forEach((f, i) => _tone(f, 0.42, 'sine', 0.28, i * 0.22)); _tone(784, 1, 'sine', 0.25, 1.1); },
  playGhost() { _sweep(400, 800, 1.2, 'sine', 0.22); _sweep(700, 350, 1.4, 'sine', 0.18, 0.2); _tone(600, 1.2, 'triangle', 0.15, 0.4); },
  playDoor() { _noise(0.35, 0.4, 700); _sweep(240, 160, 0.4, 'sawtooth', 0.25); },
  playBoom() { _noise(2.2, 1.0, 180); _sweep(120, 30, 2.8, 'sawtooth', 0.7); _sweep(200, 40, 2.4, 'square', 0.4); _noise(1.6, 0.45, 500); _tone(55, 3, 'sine', 0.55); }
};

window.soundEngine = soundEngine;