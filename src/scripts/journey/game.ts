// One set of rules for every game on the trip: open it, three beats to get ready, play, then a
// result with up to three stars and the visitor's best. Each game brings its own scene and
// scoring; this keeps the clock, the state and what's remembered. gamehud.ts draws it.
import { closeup, type Shot } from './closeup';
import { keep } from './keep';
import { sound } from './sound';

/** A button on the screen, for thumbs; it presses and releases `key` like the keyboard would. */
export interface Pad { label: string; key: string; hold?: boolean; side?: 'left' | 'right' }
export interface Game {
  id: string;
  title: string;
  /** What to do, in one line. */
  rule: string;
  /** Where the camera goes; the Moon games move their own. */
  shot?: Shot;
  pads?: Pad[];
  /** Best is the smallest score (a time) rather than the largest. */
  low?: boolean;
  show: (score: number) => string;
  /** Set the board out, before the countdown. */
  ready: () => void;
  go?: () => void;
  key?: (name: string, down: boolean) => void;
  leave?: () => void;
  /** The state of play, for the tests that play it. */
  peek?: () => Record<string, unknown>;
}
export interface Result { score: number; stars: number; line: string; best: boolean; bestScore: number }
type Phase = 'off' | 'ready' | 'on' | 'done';

export const GAMES = ['hoop', 'edge', 'skip', 'wash', 'comfort', 'keeper', 'steady', 'tamper', 'teach', 'aircade', 'proofly', 'bus', 'slice', 'land', 'craters'] as const;
export type GameId = (typeof GAMES)[number];
const stars = new Map<string, number>((keep.get('stars') ?? '').split(',').filter(Boolean).map((pair) => { const [id, n] = pair.split(':'); return [id, Math.min(3, Math.max(0, Number(n) || 0))]; }));

let current: Game | null = null; let phase: Phase = 'off'; let count = 0; let beat = 0; let result: Result | null = null;
let left = ''; let right = ''; let alarm = false;
const watchers: (() => void)[] = [];
const tell = () => watchers.forEach((run) => run());

export const game = {
  get current() { return current; },
  get phase() { return phase; },
  get beat() { return beat; },
  get result() { return result; },
  get text() { return { left, right, alarm }; },
  /** True while this game is being played. */
  on: (id: string) => phase === 'on' && current?.id === id,
  open(next: Game) {
    if (current && current !== next) game.leave();
    current = next; phase = 'ready'; count = 2.1; beat = 3; result = null; left = right = ''; alarm = false;
    if (next.shot) closeup.enter(next.shot);
    next.ready(); sound.play('beep'); tell();
  },
  /** Once a frame. */
  update(dt: number) {
    if (phase !== 'ready' || !current) return;
    count -= dt; const now = Math.max(0, Math.ceil(count / 0.7));
    if (now === beat) return;
    beat = now;
    if (beat > 0) sound.play('beep'); else { phase = 'on'; sound.play('whistle'); current.go?.(); }
    tell();
  },
  /** The two live readings: usually what's left and what's scored. */
  status(a: string, b: string, urgent = false) { if (a === left && b === right && urgent === alarm) return; left = a; right = b; alarm = urgent; tell(); },
  finish(score: number, won: number, line: string) {
    if (phase !== 'on' || !current) return;
    phase = 'done';
    const { id, low } = current; const kept = keep.get(`best:${id}`); const was = kept === null ? null : Number(kept);
    const best = won > 0 && (was === null || !Number.isFinite(was) || (low ? score < was : score > was));
    if (best) keep.set(`best:${id}`, String(score));
    if (won > (stars.get(id) ?? 0)) { stars.set(id, won); keep.set('stars', [...stars].map(([k, n]) => `${k}:${n}`).join(',')); }
    result = { score, stars: won, line, best, bestScore: best || was === null ? score : was };
    sound.play(won > 1 ? 'win' : won ? 'cheer' : 'over'); tell();
  },
  again() { if (current && phase === 'done') game.open(current); },
  leave() {
    const was = current; if (!was) return;
    current = null; phase = 'off'; result = null; was.leave?.();
    if (was.shot && closeup.current === was.shot) closeup.leave();
    tell();
  },
  key(name: string, down: boolean) { if (phase === 'on') current?.key?.(name, down); },
  stars: (id: string) => stars.get(id) ?? 0,
  get total() { let sum = 0; GAMES.forEach((id) => { sum += stars.get(id) ?? 0; }); return sum; },
  watch(run: () => void) { watchers.push(run); }
};
// Scrolling on, Escape and Done all close the close-up, and the game goes with it.
closeup.watch((shot) => { if (current?.shot && shot !== current.shot) game.leave(); });
export const clockText = (seconds: number) => `${Math.max(0, seconds).toFixed(1)} s`;
/** How each game is started, filled in by whoever builds its scene. */
export const launchers: Partial<Record<GameId, () => void>> = {};
