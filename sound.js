// 효과음은 모두 그 자리에서 만들어 낸다(Web Audio). 목소리는 voice/*.mp3
let ac = null, out = null, engine = null, on = true;
const clips = {};

export function audio() { // 첫 터치 안에서 불러야 소리가 난다
  if (!ac) {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.connect(ac.destination);
    out = ac.createGain(); out.gain.value = on ? 1 : 0; out.connect(comp);
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
export function setSound(v) { on = v; if (out) out.gain.setTargetAtTime(v ? 1 : 0, ac.currentTime, 0.02); }
export const sleep = () => ac?.suspend(), wake = () => ac?.resume();

function tone(f1, f2, dur, { type = 'sine', vol = 0.2, at = 0 } = {}) {
  const a = audio(), t = a.currentTime + at, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
}
let noiseBuf = null;
function noise(dur, vol, { type = 'lowpass', f1 = 3000, f2 = 200, q = 0.7, at = 0 } = {}) {
  const a = audio(), t = a.currentTime + at, s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  if (!noiseBuf) { noiseBuf = a.createBuffer(1, a.sampleRate * 2, a.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  s.buffer = noiseBuf; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f1, t); f.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + dur + 0.02);
}
const notes = (list, step, o) => list.forEach((f, i) => tone(f, f, step * 2.2, { ...o, at: (o.at || 0) + i * step }));

export const sfx = {
  tap: () => tone(520, 700, 0.08, { vol: 0.15 }),
  tick: () => tone(440, 440, 0.18, { type: 'triangle', vol: 0.3 }),
  go: () => { tone(880, 880, 0.5, { type: 'triangle', vol: 0.3 }); noise(0.9, 0.25, { f1: 500, f2: 2400 }); },
  coin: () => { tone(988, 988, 0.07, { type: 'square', vol: 0.06 }); tone(1319, 1319, 0.22, { type: 'square', vol: 0.06, at: 0.06 }); },
  boom: () => { // 묵직한 쾅: 낮은 울림 + 부서지는 소리 + 쇳소리
    tone(130, 34, 0.6, { vol: 0.95 }); noise(0.5, 0.9, { f1: 5200, f2: 160 });
    for (const f of [311, 467, 743, 1187]) tone(f, f * 0.93, 0.28, { type: 'square', vol: 0.045 });
    for (let i = 0; i < 5; i++) noise(0.07, 0.18, { type: 'bandpass', f1: 2600, f2: 1800, q: 3, at: 0.14 + Math.random() * 0.5 });
  },
  wood: () => { for (let i = 0; i < 4; i++) noise(0.09, 0.5, { type: 'bandpass', f1: 500 + Math.random() * 700, f2: 300, q: 4, at: i * 0.035 + Math.random() * 0.03 }); tone(150, 70, 0.14, { vol: 0.35 }); },
  tin: () => { for (const f of [392, 620, 931]) tone(f, f * 0.96, 0.4, { type: 'triangle', vol: 0.12 }); noise(0.12, 0.35, { f1: 2500, f2: 500 }); },
  pop: () => { tone(300, 160, 0.1, { type: 'triangle', vol: 0.3 }); },
  big: () => { sfx.boom(); tone(80, 26, 1.3, { vol: 0.9 }); noise(1.5, 0.75, { f1: 3800, f2: 110 }); for (let i = 0; i < 16; i++) noise(0.1, 0.4, { type: 'bandpass', f1: 400 + Math.random() * 900, f2: 280, q: 4, at: 0.1 + Math.random() * 1.6 }); },
  boost: () => { // 부와아앙: 낮게 깔렸다가 치솟는 엔진 + 바람 + 반짝
    tone(70, 420, 1.3, { type: 'sawtooth', vol: 0.3 }); tone(105, 640, 1.3, { type: 'square', vol: 0.1 }); tone(220, 1500, 0.7, { type: 'sawtooth', vol: 0.13, at: 0.1 });
    noise(1.6, 0.6, { type: 'bandpass', f1: 300, f2: 4200, q: 0.8 }); tone(60, 30, 0.5, { vol: 0.8 });
    notes([784, 1047, 1319, 1568, 2093], 0.06, { type: 'triangle', vol: 0.12, at: 0.15 });
  },
  transform: () => { notes([523, 659, 784, 1047, 1319, 1568], 0.055, { type: 'triangle', vol: 0.2 }); noise(0.5, 0.14, { type: 'highpass', f1: 3000, f2: 7000 }); },
  buy: () => { notes([523, 659, 784, 1047], 0.1, { type: 'triangle', vol: 0.28 }); noise(0.4, 0.12, { type: 'highpass', f1: 5000, f2: 8000, at: 0.3 }); },
  no: () => tone(240, 170, 0.16, { type: 'triangle', vol: 0.2 }),
  count: () => tone(1200, 1200, 0.03, { type: 'square', vol: 0.03 }),
  win: () => notes([523, 659, 784, 1047, 784, 1047, 1319], 0.12, { type: 'triangle', vol: 0.28 }),
};

// 엔진 소리: 속도에 따라 높아진다. 작게.
export function engineOn() {
  const a = audio(); if (engine) return;
  const g = a.createGain(), f = a.createBiquadFilter(), os = [1, 1.01, 0.5].map(k => { const o = a.createOscillator(); o.type = 'sawtooth'; o.k = k; o.connect(f); o.start(); return o; });
  g.gain.value = 0; f.type = 'lowpass'; f.connect(g).connect(out); engine = { g, f, os };
}
export function engineSpeed(v, boost) { // v: m/s
  if (!engine) return; const t = ac.currentTime, hz = 55 + v * 2.1 + (v * 3 % 22) + (boost ? 45 : 0); // 톱니 모양으로 올라가 기어를 바꾸는 느낌
  for (const o of engine.os) o.frequency.setTargetAtTime(hz * o.k, t, 0.05);
  engine.f.frequency.setTargetAtTime(260 + v * 14, t, 0.05); engine.g.gain.setTargetAtTime(0.05 + (boost ? 0.06 : 0), t, 0.08);
}
export function engineOff() { if (!engine) return; const e = engine; engine = null; e.g.gain.setTargetAtTime(0, ac.currentTime, 0.12); setTimeout(() => e.os.forEach(o => o.stop()), 700); }

export const loadClip = name => clips[name] ??= fetch(`voice/${name}.mp3`).then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(b => audio().decodeAudioData(b)).catch(() => { delete clips[name]; return null; });
export async function say(name) {
  const buf = await loadClip(name); if (!buf) return;
  const s = audio().createBufferSource(), g = ac.createGain(); s.buffer = buf; g.gain.value = 1.5; s.connect(g).connect(out); s.start();
}
