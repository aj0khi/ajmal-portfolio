// The opponent on the Teach to Game cabinet: tabular Q-learning, the simplest cousin of the PPO
// runs in the real project. It starts out knowing nothing. The only signal it ever gets is +1 for
// returning the ball and -1 for missing it, and between rallies it practises against a wall.
export const COURT = { w: 256, h: 176, paddle: 34, x: 236 };
export interface Ball { x: number; y: number; vx: number; vy: number }

export function createLearner(random: () => number = Math.random) {
  const [D, V, X, A] = [11, 3, 5, 3];
  const q = new Float32Array(D * V * X * A); let rallies = 0; let sight = 0.6; // how often it tries something at random
  const recent: number[] = [];
  const state = (ball: Ball, y: number) => {
    const d = Math.max(0, Math.min(D - 1, Math.round((ball.y - y) / 9) + 5)); const v = ball.vy < -25 ? 0 : ball.vy > 25 ? 2 : 1;
    const x = ball.vx < 0 ? 0 : Math.min(X - 1, 1 + Math.floor((ball.x / COURT.x) * (X - 1)));
    return (d * V + v) * X + x;
  };
  const best = (s: number) => { let pick = 1; for (let a = 0; a < A; a += 1) if (q[s * A + a] > q[s * A + pick] + 1e-6) pick = a; return pick; };
  let last = -1; let did = 1;
  const learn = (reward: number, now: number, end: boolean) => { if (last < 0) return; const k = last * A + did; const goal = reward + (end ? 0 : 0.96 * q[now * A + best(now)]); q[k] += 0.2 * (goal - q[k]); };
  /** Looks, learns from what its last move led to, and moves: -1 up, 0 stay, 1 down. */
  const act = (ball: Ball, y: number, explore = sight) => { const s = state(ball, y); learn(0, s, false); last = s; did = random() < explore ? Math.floor(random() * A) : best(s); return did - 1; };
  const reward = (hit: boolean) => { learn(hit ? 1 : -1, 0, true); last = -1; };
  /** Practice: the ball served from a wall, played out in memory, a few hundred serves at a time. */
  const practise = (serves: number) => {
    let hits = 0;
    for (let n = 0; n < serves; n += 1) {
      const speed = 130 + random() * 130; const angle = (random() - 0.5) * 1.5; const ball: Ball = { x: 20, y: 20 + random() * (COURT.h - 40), vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed }; let y = COURT.h * (0.2 + random() * 0.6);
      while (ball.x < COURT.x) { y = Math.max(17, Math.min(COURT.h - 17, y + act(ball, y) * SPEED / 15)); ball.x += ball.vx / 15; ball.y += ball.vy / 15; if (ball.y < 4 || ball.y > COURT.h - 4) { ball.vy *= -1; ball.y = Math.max(4, Math.min(COURT.h - 4, ball.y)); } }
      const hit = Math.abs(ball.y - y) < COURT.paddle / 2 + 4; if (hit) hits += 1; reward(hit);
    }
    return hits / serves;
  };
  return {
    act, reward, practise,
    /** A rally is over: explore a little less, practise a little more. */
    rally(won: boolean) { rallies += 1; sight = Math.max(0.03, 0.6 * 0.82 ** rallies); recent.push(won ? 1 : 0); if (recent.length > 12) recent.shift(); return practise(30 + rallies * 20); },
    get rallies() { return rallies; },
    get form() { return recent.length ? recent.reduce((a, b) => a + b, 0) / recent.length : 0; }
  };
}
export const SPEED = 150; // how fast its paddle can move, pixels a second
