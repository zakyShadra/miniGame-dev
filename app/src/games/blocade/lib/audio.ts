// SFX kecil Blocade disintesis WebAudio, tanpa berkas suara.
// Nada pendek gaya permainan papan digital: pop untuk gerak, ketuk
// untuk blokade, arpeggio naik untuk menang.

let ctx: AudioContext | null = null;
let muted = false;

export function setBlocadeMuted(m: boolean) {
  muted = m;
}

function ac(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function tone(
  freq: number,
  start: number,
  dur: number,
  type: OscillatorType,
  gain = 0.12,
) {
  const a = ac();
  if (!a || muted) return;
  const t0 = a.currentTime + start;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(g).connect(a.destination);
  osc.start(t0);
  osc.stop(t0 + dur);
}

export function sfxMove() {
  tone(520, 0, 0.09, "sine", 0.15);
  tone(780, 0.03, 0.08, "sine", 0.1);
}

export function sfxWall() {
  tone(190, 0, 0.08, "square", 0.08);
  tone(140, 0.05, 0.1, "square", 0.08);
}

export function sfxWin() {
  [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.16, "triangle", 0.14));
}

export function sfxDenied() {
  tone(160, 0, 0.12, "sawtooth", 0.06);
}
