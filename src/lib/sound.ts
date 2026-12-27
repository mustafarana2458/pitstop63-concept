/** Small synthesised effects, so no audio files are downloaded. */
let ctx: AudioContext | null = null;
let idle: { gain: GainNode; stop: () => void } | null = null;

export function setIdle(on: boolean) {
  if (!on) {
    if (idle && ctx) { idle.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.15); setTimeout(idle.stop, 700); }
    idle = null;
    return;
  }
  ctx ??= new AudioContext();
  void ctx.resume();
  const gain = ctx.createGain();
  gain.gain.value = 0;
  gain.gain.setTargetAtTime(0.05, ctx.currentTime, 0.4);
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass"; lp.frequency.value = 170;
  const oscs = [42, 63, 84.5].map((f) => {
    const o = ctx!.createOscillator();
    o.type = "sawtooth"; o.frequency.value = f; o.connect(lp); o.start();
    return o;
  });
  lp.connect(gain).connect(ctx.destination);
  idle = { gain, stop: () => oscs.forEach((o) => o.stop()) };
}

/** Pass-by whoosh used when the drink changes. */
export function whoosh(dir: 1 | -1) {
  if (!ctx) return;
  const t = ctx.currentTime, len = 0.7;
  const buf = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource(); src.buffer = buf;
  const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 1.4;
  bp.frequency.setValueAtTime(1500, t); bp.frequency.exponentialRampToValueAtTime(220, t + len);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.12); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  const pan = ctx.createStereoPanner();
  pan.pan.setValueAtTime(0.8 * dir, t); pan.pan.linearRampToValueAtTime(-0.8 * dir, t + len);
  src.connect(bp).connect(g).connect(pan).connect(ctx.destination);
  src.start();
}
