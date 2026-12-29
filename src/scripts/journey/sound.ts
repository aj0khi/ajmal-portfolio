// Every sound on the journey, made in code with the Web Audio API: no recordings, no files.
// Silent until the visitor turns it on (browsers require a click first, and so do manners).
// `play` is safe to call at any time; with sound off it does nothing.
export type Fx =
  | 'honk' | 'tick' | 'paint' | 'thud' | 'hop' | 'rock' | 'radio' | 'cloth' | 'kick' | 'cheer' | 'groan' | 'save'
  | 'smash' | 'rewind' | 'launch' | 'burst' | 'servo' | 'grab' | 'eat' | 'over' | 'slice' | 'beep' | 'ignite' | 'win' | 'whistle' | 'splash';
export type Loop = 'wind' | 'motor' | 'rumble' | 'space' | 'spray' | 'plasma' | 'train';

let context: AudioContext | null = null;
let master: GainNode;
let noise: AudioBuffer;
let on = false;
const loops = new Map<Loop, { gain: GainNode; tune?: (value: number) => void }>();

function start() {
  const audio = new AudioContext();
  context = audio;
  master = audio.createGain();
  master.gain.value = 0;
  const limiter = audio.createDynamicsCompressor();
  master.connect(limiter).connect(audio.destination);
  noise = audio.createBuffer(1, audio.sampleRate * 3, audio.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1;

  // The steady sounds run all the time at zero gain; `level` brings each one up.
  const hiss = (type: BiquadFilterType, frequency: number, q = 0.7) => {
    const source = audio.createBufferSource();
    source.buffer = noise; source.loop = true;
    const filter = audio.createBiquadFilter();
    filter.type = type; filter.frequency.value = frequency; filter.Q.value = q;
    source.connect(filter); source.start(0, Math.random() * 2);
    return filter;
  };
  const voice = (type: OscillatorType, frequency: number) => { const o = audio.createOscillator(); o.type = type; o.frequency.value = frequency; o.start(); return o; };
  const loop = (name: Loop, parts: AudioNode[], tune?: (value: number) => void) => {
    const gain = audio.createGain();
    gain.gain.value = 0;
    parts.forEach((part) => part.connect(gain));
    gain.connect(master);
    loops.set(name, { gain, tune });
  };
  const gust = hiss('lowpass', 420);
  const sway = voice('sine', 0.13); const depth = audio.createGain(); depth.gain.value = 170;
  sway.connect(depth).connect(gust.frequency);
  loop('wind', [gust]);
  // Electric drive: two detuned saws through a filter that opens with speed.
  const saws = [voice('sawtooth', 60), voice('sawtooth', 60.7)]; const body = audio.createBiquadFilter();
  body.type = 'lowpass'; body.frequency.value = 300;
  saws.forEach((saw) => saw.connect(body));
  loop('motor', [body], (speed) => {
    const t = audio.currentTime;
    saws.forEach((saw, i) => saw.frequency.setTargetAtTime((52 + speed * 8) * (1 + i * 0.012), t, 0.1));
    body.frequency.setTargetAtTime(260 + speed * 60, t, 0.1);
  });
  const roar = hiss('lowpass', 130); const crackle = hiss('bandpass', 700, 0.6); const some = audio.createGain(); some.gain.value = 0.22;
  crackle.connect(some);
  loop('rumble', [roar, some]);
  loop('space', [55, 82.5, 110.4].map((f) => { const g = audio.createGain(); g.gain.value = 0.33; voice('sine', f).connect(g); return g; }));
  loop('spray', [hiss('highpass', 2600)]);
  const buzz = audio.createBiquadFilter(); buzz.type = 'bandpass'; buzz.frequency.value = 340; buzz.Q.value = 1.2;
  [98, 98.9, 196.5].forEach((f) => voice('sawtooth', f).connect(buzz));
  loop('plasma', [buzz]);
  loop('train', [hiss('bandpass', 210, 0.8)]);
}

function tone(from: number, to: number, seconds: number, gain: number, type: OscillatorType = 'sine', delay = 0) {
  if (!context) return;
  const t = context.currentTime + delay;
  const o = context.createOscillator(); const g = context.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + seconds);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  o.connect(g).connect(master);
  o.start(t); o.stop(t + seconds + 0.05);
}
function hush(type: BiquadFilterType, from: number, to: number, seconds: number, gain: number, delay = 0, q = 0.8, attack = 0.008) {
  if (!context) return;
  const t = context.currentTime + delay;
  const source = context.createBufferSource(); source.buffer = noise; source.loop = true;
  const filter = context.createBiquadFilter(); const g = context.createGain();
  filter.type = type; filter.Q.value = q;
  filter.frequency.setValueAtTime(from, t);
  filter.frequency.exponentialRampToValueAtTime(to, t + seconds);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  source.connect(filter).connect(g).connect(master);
  source.start(t, Math.random() * 2); source.stop(t + seconds + 0.05);
}
const chord = (notes: number[], seconds: number, gain: number, type: OscillatorType, gap = 0) => notes.forEach((note, i) => tone(note, note, seconds, gain, type, i * gap));

const effects: Record<Fx, () => void> = {
  honk: () => { [0, 0.2].forEach((d) => [392, 494].forEach((f) => tone(f, f * 0.99, d ? 0.34 : 0.13, 0.13, 'square', d))); },
  tick: () => tone(1500, 900, 0.05, 0.08, 'triangle'),
  paint: () => { hush('highpass', 3000, 5200, 0.55, 0.16, 0, 0.7, 0.04); tone(300, 620, 0.4, 0.04, 'triangle', 0.1); },
  thud: () => { tone(95, 38, 0.34, 0.5); hush('lowpass', 500, 90, 0.3, 0.3); },
  hop: () => { hush('bandpass', 380, 1500, 0.5, 0.3, 0, 0.9, 0.03); tone(120, 260, 0.35, 0.1, 'triangle'); },
  rock: () => chord([659, 988, 1319, 1976], 0.9, 0.09, 'sine', 0.07),
  win: () => chord([523, 659, 784, 1047, 1319, 1568], 1.1, 0.1, 'triangle', 0.09),
  radio: () => { hush('bandpass', 1900, 1700, 0.5, 0.09, 0, 3); tone(2525, 2525, 0.24, 0.05, 'sine', 0.5); },
  splash: () => { hush('bandpass', 1500, 520, 0.16, 0.2, 0, 0.9); tone(620, 210, 0.09, 0.07, 'sine'); },
  cloth: () => hush('bandpass', 700, 260, 0.35, 0.22, 0, 0.7, 0.05),
  kick: () => { tone(170, 60, 0.12, 0.5); hush('bandpass', 1100, 500, 0.07, 0.25); },
  cheer: () => { hush('bandpass', 900, 1250, 2.4, 0.34, 0, 0.6, 0.35); hush('bandpass', 1800, 1500, 1.9, 0.13, 0.15, 0.8, 0.4); },
  groan: () => hush('bandpass', 620, 280, 1.3, 0.24, 0, 0.9, 0.2),
  save: () => { hush('bandpass', 900, 300, 0.12, 0.35); hush('bandpass', 700, 420, 1.2, 0.18, 0.1, 0.7, 0.25); },
  whistle: () => { tone(2350, 2300, 0.3, 0.07, 'square'); tone(2470, 2420, 0.3, 0.05, 'square'); },
  smash: () => { hush('highpass', 1400, 4200, 0.5, 0.35); tone(140, 45, 0.3, 0.5); [0.06, 0.13, 0.21, 0.33].forEach((d) => tone(1700 + d * 5000, 900, 0.09, 0.06, 'triangle', d)); },
  rewind: () => { tone(220, 1500, 0.9, 0.06, 'sawtooth'); hush('bandpass', 700, 4200, 0.9, 0.12); },
  launch: () => { hush('bandpass', 500, 2800, 0.95, 0.1, 0, 2, 0.1); tone(400, 1500, 0.95, 0.025); },
  burst: () => { tone(110, 34, 0.7, 0.42); hush('lowpass', 1800, 160, 0.9, 0.35); hush('highpass', 4200, 7000, 1.3, 0.06, 0.12, 0.7, 0.1); },
  servo: () => tone(230, 330, 0.14, 0.03, 'sawtooth'),
  grab: () => { tone(420, 280, 0.08, 0.12, 'square'); hush('bandpass', 2500, 1500, 0.05, 0.15); },
  eat: () => { tone(520, 1040, 0.09, 0.12, 'square'); },
  over: () => chord([392, 330, 262], 0.28, 0.09, 'square', 0.14),
  slice: () => { hush('bandpass', 1500, 5200, 0.4, 0.4, 0, 0.8); tone(700, 90, 0.35, 0.16, 'sawtooth'); },
  beep: () => tone(880, 880, 0.16, 0.12, 'square'),
  ignite: () => { hush('lowpass', 80, 900, 1.4, 0.7, 0, 0.7, 0.5); tone(40, 70, 1.4, 0.4); }
};

export const sound = {
  get on() { return on; },
  toggle() {
    if (!context) start();
    on = !on;
    void context!.resume();
    master.gain.setTargetAtTime(on ? 0.7 : 0, context!.currentTime, 0.08);
    return on;
  },
  /** Silence without changing the visitor's choice: a hidden tab, mostly. */
  rest(quiet: boolean) { if (context && on) master.gain.setTargetAtTime(quiet ? 0 : 0.7, context.currentTime, 0.1); },
  play(name: Fx) { if (on) effects[name](); },
  /** Set a steady sound's loudness (0 silences it), and for the motor, its speed. */
  level(name: Loop, gain: number, tuned?: number) {
    if (!context || !on) return;
    const loop = loops.get(name)!;
    loop.gain.gain.setTargetAtTime(gain, context.currentTime, 0.12);
    if (tuned !== undefined) loop.tune?.(tuned);
  }
};
