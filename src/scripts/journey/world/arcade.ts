// The student lounge: four cabinets, all playable. Snake, and one for each of the builds this
// stop is about: Teach to Game (an opponent that learns while you play), AIRCADE (a tilting
// board) and Proofly (spot the record that was changed after it was signed).
import * as THREE from 'three';
import { closeup, type Shot } from '../closeup';
import { clockText, game, launchers, type Game } from '../game';
import { cursor, hitbox, hotspots } from '../play';
import { sound } from '../sound';
import { clamp, display, lerp, materialMaker } from '../util';
import { COURT, createLearner, SPEED, type Ball } from './learner';
import type { Interaction } from './sites';

const paint = materialMaker(0.6);
type Update = Interaction['update'];
const shade = <T extends THREE.Object3D>(object: T) => { object.traverse((part) => { part.castShadow = part.receiveShadow = true; }); return object; };
/** A camera position and target given in a group's own space. */
const inside = (group: THREE.Object3D, x: number, y: number, z: number) => { group.updateWorldMatrix(true, false); return group.localToWorld(new THREE.Vector3(x, y, z)); };
const W = 256; const H = 208;
interface Cabinet { cabinet: THREE.Group; c: CanvasRenderingContext2D; texture: THREE.CanvasTexture; accent: string; knob: THREE.Mesh }

export function arcade(lounge: THREE.Group, spots: [number, number][]): Update {
  const screens = spots.map(([x, z], i) => {
    const cabinet = new THREE.Group(); cabinet.position.set(x, 0.2, z);
    const canvas = document.createElement('canvas'); canvas.width = W * 2; canvas.height = H * 2; canvas.getContext('2d')!.scale(2, 2);
    // No smaller copies for the distance: making them on every redraw cost more than the drawing.
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.generateMipmaps = false; texture.minFilter = THREE.LinearFilter;
    const accent = ['#46e0b0', '#ff8a3c', '#8a7dff', '#ff5f8f', '#ffd23a'][i];
    // The cabinet's side profile, cut from one sheet and given its width.
    const side = new THREE.Shape(([[0.5, 0], [0.5, 0.95], [0.72, 1.08], [0.68, 1.2], [0.3, 1.32], [0.12, 2.0], [0.42, 2.12], [0.4, 2.42], [-0.5, 2.42], [-0.5, 0]] as const).map(([a, b]) => new THREE.Vector2(a, b)));
    const panel = new THREE.ExtrudeGeometry(side, { depth: 0.06, bevelEnabled: false }); const inner = new THREE.ExtrudeGeometry(side, { depth: 1.1, bevelEnabled: false });
    const trim = paint(accent, { roughness: 0.4 }); const black = paint('#15161b', { roughness: 0.45 });
    const turn = (g: THREE.BufferGeometry, m: THREE.Material, at: number, s = 1) => { const mesh = new THREE.Mesh(g, m); mesh.rotation.y = -Math.PI / 2; mesh.position.x = at; mesh.scale.set(s, s, 1); cabinet.add(mesh); return mesh; };
    turn(inner, black, 0.55, 0.985); turn(panel, trim, 0.62); turn(panel, trim, -0.56);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.62), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false })); glass.position.set(0, 1.665, 0.232); glass.rotation.x = -0.26; cabinet.add(glass);
    const marquee = document.createElement('canvas'); marquee.width = 512; marquee.height = 128; const m = marquee.getContext('2d')!;
    const title = ['SNAKE', 'AIRCADE', 'PROOFLY', 'TEACH', 'edge_case'][i]; const sign = new THREE.CanvasTexture(marquee); sign.colorSpace = THREE.SRGBColorSpace;
    const letter = () => { m.fillStyle = '#0c0d12'; m.fillRect(0, 0, 512, 128); m.fillStyle = accent; m.font = `800 92px ${display()}`; m.textAlign = 'center'; m.textBaseline = 'middle'; m.fillText(title, 256, 70); sign.needsUpdate = true; };
    letter(); document.fonts?.ready.then(letter, () => undefined);
    const head = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 0.27), new THREE.MeshBasicMaterial({ map: sign, toneMapped: false })); head.position.set(0, 2.265, 0.43); head.rotation.x = 0.06; cabinet.add(head);
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.13, 10), paint('#c9ccd0', { metalness: 0.8 })); stick.position.set(-0.24, 1.24, 0.5); const knob = new THREE.Mesh(new THREE.SphereGeometry(0.042, 16, 12), paint('#b3392b', { roughness: 0.25 })); knob.position.set(-0.24, 1.31, 0.5); cabinet.add(stick, knob);
    [0.08, 0.2, 0.32].forEach((bx, b) => { const button = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.03, 16), paint(['#f2a541', accent, '#f3eee4'][b], { roughness: 0.3 })); button.position.set(bx, 1.245 - (b === 1 ? 0.012 : 0), 0.5 + (b === 1 ? 0.03 : 0)); button.rotation.x = 0.3; cabinet.add(button); });
    shade(cabinet); lounge.add(cabinet);
    return { cabinet, c: canvas.getContext('2d')!, texture, accent, knob };
  });

  const N = 16; const M = 13; const cell = 16;
  type Cell = { x: number; y: number };
  let body: Cell[] = []; let way: Cell = { x: 1, y: 0 }; let turns: Cell[] = []; let food: Cell = { x: 11, y: 6 }; let over = false; let clock = 0; let best = 0; let playing = false; let waiting = false;
  const grow = () => { do food = { x: Math.floor(Math.random() * N), y: 1 + Math.floor(Math.random() * (M - 1)) }; while (body.some((b) => b.x === food.x && b.y === food.y)); };
  const reset = () => { body = [{ x: 5, y: 6 }, { x: 4, y: 6 }, { x: 3, y: 6 }]; way = { x: 1, y: 0 }; turns = []; over = false; grow(); };
  reset();
  const steer = (x: number, y: number) => { const last = turns[turns.length - 1] ?? way; if (turns.length < 3 && last.x !== -x && last.y !== -y && !(last.x === x && last.y === y)) turns.push({ x, y }); };
  const [main] = screens;
  const paintSnake = (time: number) => {
    const c = main.c; c.fillStyle = '#07120f'; c.fillRect(0, 0, W, H);
    c.fillStyle = 'rgba(70,224,176,0.07)'; for (let y = 1; y < M; y += 1) for (let x = y % 2; x < N; x += 2) c.fillRect(x * cell, y * cell, cell, cell);
    c.fillStyle = '#ff6a5c'; c.beginPath(); c.arc(food.x * cell + 8, food.y * cell + 8, 5 + Math.sin(time * 6), 0, 7); c.fill();
    body.forEach((b, i) => { c.fillStyle = i ? `hsl(${160 - i * 1.6} 70% ${Math.max(30, 60 - i)}%)` : '#d9ffee'; c.beginPath(); c.roundRect(b.x * cell + 1, b.y * cell + 1, cell - 2, cell - 2, 5); c.fill(); });
    c.fillStyle = '#0c1f1a'; c.fillRect(0, 0, W, cell); c.font = `800 14px ${display()}`; c.textBaseline = 'middle'; c.fillStyle = '#46e0b0'; c.textAlign = 'left'; c.fillText(`SCORE ${body.length - 3}`, 6, 9); c.textAlign = 'right'; c.fillText(`BEST ${best}`, W - 6, 9);
    if (over || !playing || waiting) { c.fillStyle = 'rgba(4,8,8,0.66)'; c.fillRect(0, 78, W, 58); c.textAlign = 'center'; c.fillStyle = '#f3eee4'; c.font = `800 26px ${display()}`; c.fillText(over ? 'GAME OVER' : waiting ? 'READY' : 'INSERT COIN', W / 2, 98); if (over || Math.sin(time * 4) > -0.3) { c.font = `800 14px ${display()}`; c.fillStyle = '#46e0b0'; c.fillText(over ? 'SPACE TO PLAY AGAIN' : waiting ? 'STEER TO START' : 'CLICK TO PLAY', W / 2, 121); } }
    main.texture.needsUpdate = true;
  };
  const step = () => {
    way = turns.shift() ?? way; const head = { x: body[0].x + way.x, y: body[0].y + way.y };
    if (head.x < 0 || head.x >= N || head.y < 1 || head.y >= M || body.slice(0, -1).some((b) => b.x === head.x && b.y === head.y)) { over = true; best = Math.max(best, body.length - 3); if (playing) sound.play('over'); return; }
    body.unshift(head);
    if (head.x === food.x && head.y === food.y) { grow(); if (playing) sound.play('eat'); } else body.pop();
  };
  const at = main.cabinet;
  const shot: Shot = {
    stop: 'lounge', eye: inside(at, 0, 1.88, 1.75), look: inside(at, 0, 1.63, 0.2), fov: 34, holds: true, hint: 'Arrows or WASD to steer. Swipe on a phone.',
    key: (name) => {
      const turn = ({ arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] } as Record<string, [number, number]>)[name];
      if (turn) { waiting = false; steer(...turn); return true; }
      if (name === ' ' || name === 'enter') { if (over) reset(); return true; }
      return false;
    },
    leave: () => { playing = false; reset(); }
  };
  const play = () => { if (closeup.current === shot) { if (over) reset(); return; } reset(); playing = waiting = true; closeup.enter(shot); sound.play('beep'); };
  const grip = hitbox(1.3, 2.5, 1.3, 0, 1.25, 0); at.add(grip);
  hotspots.push({ target: grip, stop: 'lounge', label: () => 'Play Snake', lift: 1.3, ready: () => closeup.current !== shot, act: play });
  const face = hitbox(1, 0.8, 0.1, 0, 1.66, 0.3); at.add(face);
  let begun: THREE.Vector3 | null = null; const probe = new THREE.Plane(); const p = new THREE.Vector3();
  const touch = (ray: THREE.Ray) => { probe.setFromNormalAndCoplanarPoint(ray.direction, inside(at, 0, 1.66, 0.25)); return ray.intersectPlane(probe, p) ? at.worldToLocal(p.clone()) : null; };
  hotspots.push({ target: face, stop: 'lounge', label: () => 'Steer', bare: true, ready: () => closeup.current === shot, act: () => { if (over) reset(); },
    drag: { start: (ray) => { begun = touch(ray); }, move: (ray) => { const now = touch(ray); if (!now || !begun) return; const dx = now.x - begun.x; const dy = now.y - begun.y; if (Math.max(Math.abs(dx), Math.abs(dy)) < 0.09) return; waiting = false; if (Math.abs(dx) > Math.abs(dy)) steer(Math.sign(dx), 0); else steer(0, -Math.sign(dy)); begun = now; } } });

  const others = [tiltRun(screens[1]), proofRead(screens[2]), teach(screens[3]), edgeCase(screens[4])]; const back = oldComputer(lounge);
  let drawn = -1; let beat = 0; let turn_ = 0; const late = others.map(() => 0);
  return (time, dt, active) => {
    if (active < 0.05) return;
    clock += dt; back(time);
    // From the road the screens are thumbnails: they take turns, a few pictures a second. The one
    // being played runs at full speed.
    const busy = closeup.current !== null; beat += dt; others.forEach((run, i) => { late[i] += dt; if (busy || (turn_ % others.length === i && beat > 0.045)) { run(time, busy ? dt : late[i], active); late[i] = 0; } }); if (beat > 0.045) { beat = 0; turn_ += 1; }
    // Left alone, the cabinet plays itself toward the food.
    if (!playing && !over && clock > 0.13) { const h = body[0]; const dx = Math.sign(food.x - h.x); const dy = Math.sign(food.y - h.y); if (dx && way.x !== -dx) steer(dx, 0); else if (dy && way.y !== -dy) steer(0, dy); }
    const pace = playing ? Math.max(0.075, 0.15 - body.length * 0.0022) : 0.14;
    if (clock > pace) { clock = 0; if (waiting) return void (time - drawn > 0.05 && (drawn = time, paintSnake(time))); if (!over) step(); else if (!playing) reset(); }
    if (time - drawn > (playing ? 0.05 : 0.14)) { drawn = time; paintSnake(time); }
    main.knob.position.x = lerp(main.knob.position.x, -0.24 + (playing ? way.x * 0.03 : 0), 0.3);
  };
}

// What the three games share: the view of the glass, the ring over the cabinet, where the visitor
// is pointing on the screen (in its own pixels), and a title screen while nobody's playing.
function station(unit: Cabinet, def: Omit<Game, 'shot'>, label: string) {
  const { cabinet, c, texture, accent } = unit;
  const whole: Game = { ...def, shot: { stop: 'lounge', wide: 1.3, eye: inside(cabinet, 0, 1.9, 1.72), look: inside(cabinet, 0, 1.64, 0.2), fov: 36, hint: '' } };
  const open = () => game.open(whole); launchers[def.id as 'teach'] = open;
  const grip = hitbox(1.3, 2.5, 1.3, 0, 1.25, 0); cabinet.add(grip); hotspots.push({ target: grip, stop: 'lounge', label: () => label, lift: 1.3, ready: () => !closeup.current, act: open });
  const face = hitbox(3, 2.4, 0.02, 0, 1.66, 0.24); face.rotation.x = -0.26; cabinet.add(face);
  const plane = new THREE.Plane(); const n = new THREE.Vector3(); const p = new THREE.Vector3(); let stamp = 0; let tapped: { x: number; y: number } | null = null;
  const where = () => { face.updateWorldMatrix(true, false); n.set(0, 0, 1).transformDirection(face.matrixWorld); p.setFromMatrixPosition(face.matrixWorld); plane.setFromNormalAndCoplanarPoint(n, p); if (!cursor.ray.intersectPlane(plane, p)) return null; face.worldToLocal(p); return { x: (p.x / 0.92 + 0.5) * W, y: (0.5 - p.y / 0.62) * H }; };
  hotspots.push({ target: face, stop: 'lounge', label: () => 'Play', bare: true, ready: () => game.current === whole, drag: { start: () => { tapped = where(); }, move: () => undefined } });
  return {
    whole, c, accent,
    /** Where the pointer is, if it has moved since last asked. */
    pointer() { if (stamp === cursor.stamp) return null; stamp = cursor.stamp; return where(); },
    tap() { const t = tapped; tapped = null; return t; },
    flush() { texture.needsUpdate = true; },
    title(time: number, words: string) { c.fillStyle = 'rgba(4,6,12,0.55)'; c.fillRect(0, 84, W, 46); c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `800 24px ${display()}`; c.fillStyle = '#ffffff'; c.fillText(words, W / 2, 100); if (Math.sin(time * 4) > -0.3) { c.font = `800 13px ${display()}`; c.fillStyle = accent; c.fillText('CLICK TO PLAY', W / 2, 119); } }
  };
}

// ---------- Teach to Game: it starts out hopeless, and learns from every rally ----------
function teach(unit: Cabinet): Update {
  let coach = createLearner(); let mine = COURT.h / 2; let its = COURT.h / 2; let me = 0; let it = 0; let up = false; let down = false; let wait = 0; let clock = 0; let flash = 0; let skill = 0; let note = '';
  const ball: Ball = { x: 128, y: 80, vx: 0, vy: 0 }; const trail: { x: number; y: number }[] = []; const TOP = 24;
  const serve = (toward: number) => { const speed = 118 + Math.min(110, clock * 2.4); const angle = (Math.random() - 0.5) * 1.1; ball.x = 128; ball.y = 40 + Math.random() * (COURT.h - 80); ball.vx = Math.cos(angle) * speed * toward; ball.vy = Math.sin(angle) * speed; trail.length = 0; wait = 0.55; };
  const s = station(unit, {
    id: 'teach', title: 'Teach to Game', rule: 'Score past it before it beats you three times. It knows nothing yet, and it learns from every rally.', show: (points) => `${points} points`,
    pads: [{ label: 'Up', key: 'w', side: 'left' }, { label: 'Down', key: 's', side: 'right' }],
    ready: () => { coach = createLearner(); me = it = 0; clock = 0; skill = 0; mine = its = COURT.h / 2; note = ''; serve(1); }, key: (name, on) => { if (name === 'w' || name === 'arrowup') up = on; if (name === 's' || name === 'arrowdown') down = on; }, leave: () => { up = down = false; }, peek: () => ({ ball: { ...ball }, mine, skill, rallies: coach.rallies })
  }, 'Play against a learner');
  const over = (won: boolean) => { skill = coach.rally(won); };
  let think = 0; let move = 0; let drawn = 0;
  return (time, dt) => {
    const on = game.on('teach'); const here = game.current === s.whole;
    if (on || !here) {
      clock += dt; const point = here ? s.pointer() : null; if (point) mine = point.y - TOP; mine += ((down ? 1 : 0) - (up ? 1 : 0)) * 190 * dt; if (!here) mine += clamp(ball.y - mine, -120 * dt, 120 * dt); mine = clamp(mine, 17, COURT.h - 17);
      flash = Math.max(0, flash - dt);
      if (wait > 0) wait -= dt; else {
        ball.x += ball.vx * dt; ball.y += ball.vy * dt; trail.unshift({ x: ball.x, y: ball.y }); if (trail.length > 10) trail.pop();
        if (ball.y < 4 || ball.y > COURT.h - 4) { ball.vy = Math.abs(ball.vy) * (ball.y < 4 ? 1 : -1); ball.y = clamp(ball.y, 4, COURT.h - 4); }
        think -= dt; if (think <= 0) { think = 1 / 15; move = coach.act(ball, its); } // it looks and decides fifteen times a second
        its = clamp(its + move * SPEED * dt, 17, COURT.h - 17);
        const bounce = (y: number, way: number) => { const speed = Math.min(330, Math.hypot(ball.vx, ball.vy) * 1.045); const angle = clamp((ball.y - y) / 20, -1, 1) * 0.95; ball.vx = Math.cos(angle) * speed * way; ball.vy = Math.sin(angle) * speed; if (here) sound.play('tick'); };
        if (ball.vx < 0 && ball.x < 20) { if (Math.abs(ball.y - mine) < COURT.paddle / 2 + 4) { ball.x = 20; bounce(mine, 1); } else if (ball.x < 6) { it += here ? 1 : 0; note = 'IT SCORES'; flash = 0.9; if (here) sound.play('over'); over(true); serve(-1); } }
        if (ball.vx > 0 && ball.x > COURT.x) { if (Math.abs(ball.y - its) < COURT.paddle / 2 + 4) { coach.reward(true); ball.x = COURT.x; bounce(its, -1); } else if (ball.x > 250) { coach.reward(false); me += here ? 1 : 0; note = 'YOU SCORE'; flash = 0.9; if (here) sound.play('eat'); over(false); serve(1); } }
      }
      if (on) {
        game.status(`${3 - it} ${it === 2 ? 'life' : 'lives'}`, `${me} scored`, it === 2);
        if (it >= 3 || me >= 25) game.finish(me, me >= 13 ? 3 : me >= 8 ? 2 : me >= 4 ? 1 : 0, `It practised itself from nothing to returning ${Math.round(skill * 100)}% of serves in ${coach.rallies} rallies.`);
      }
    }
    if (time - drawn < 0.03) return; drawn = time;
    const { c } = s; c.fillStyle = '#12060d'; c.fillRect(0, 0, W, H); c.save(); c.translate(0, TOP); c.strokeStyle = 'rgba(255,95,143,0.35)'; c.setLineDash([5, 6]); c.beginPath(); c.moveTo(128, 0); c.lineTo(128, COURT.h); c.stroke(); c.setLineDash([]);
    trail.forEach((t, i) => { c.globalAlpha = 0.4 * (1 - i / 10); c.fillStyle = '#ffd9e5'; c.beginPath(); c.arc(t.x, t.y, 4 - i * 0.25, 0, 7); c.fill(); }); c.globalAlpha = 1;
    c.shadowBlur = 10; c.shadowColor = '#7fe8ff'; c.fillStyle = '#bff4ff'; c.fillRect(10, mine - 17, 6, 34); c.shadowColor = s.accent; c.fillStyle = s.accent; c.fillRect(COURT.x + 4, its - 17, 6, 34); c.shadowColor = '#fff'; c.fillStyle = '#fff'; c.beginPath(); c.arc(ball.x, ball.y, 4, 0, 7); c.fill(); c.shadowBlur = 0; c.restore();
    c.fillStyle = '#260c18'; c.fillRect(0, 0, W, TOP - 4); c.textBaseline = 'middle'; c.font = `800 13px ${display()}`; c.textAlign = 'left'; c.fillStyle = '#bff4ff'; c.fillText(`YOU ${me}`, 6, 11); c.textAlign = 'right'; c.fillStyle = s.accent; c.fillText(`IT ${it}`, W - 6, 11);
    c.fillStyle = '#4a1a2e'; c.fillRect(66, 7, 124, 8); c.fillStyle = s.accent; c.fillRect(66, 7, 124 * skill, 8); c.textAlign = 'center'; c.fillStyle = '#ffffff'; c.font = `800 9px ${display()}`; c.fillText(coach.rallies ? `LEARNED ${Math.round(skill * 100)}%` : 'UNTRAINED', 128, 11.5);
    if (flash > 0 && here) { c.font = `800 26px ${display()}`; c.fillStyle = '#ffffff'; c.globalAlpha = Math.min(1, flash * 2); c.fillText(note, 128, 112); c.globalAlpha = 1; }
    if (!here) s.title(time, 'IT LEARNS'); s.flush();
  };
}

// ---------- AIRCADE: tilt the board, drop through the gaps ----------
function tiltRun(unit: Cabinet): Update {
  interface Shelf { y: number; gap: number; wide: number; seen: boolean; hue: number }
  let shelves: Shelf[] = []; let x = 128; let y = 60; let vx = 0; let vy = 0; let tilt = 0; let want = 0; let floors = 0; let pace = 26; let left = false; let right = false; let stage = 0; const R = 7;
  const add = (at: number) => { const wide = Math.max(34, 62 - floors * 0.5); shelves.push({ y: at, gap: 18 + wide / 2 + Math.random() * (W - 36 - wide), wide, seen: false, hue: 18 + ((floors + shelves.length) * 9) % 40 }); };
  const reset = () => { shelves = []; for (let i = 0; i < 6; i += 1) add(110 + i * 44); x = 128; y = 60; vx = vy = tilt = want = 0; floors = 0; pace = 26; };
  reset();
  const s = station(unit, {
    id: 'aircade', title: 'Tilt run', rule: 'Lean the board to roll the ball through the gaps. Don’t let it ride off the top.', show: (n) => `${n} floors`,
    pads: [{ label: 'Lean left', key: 'a', side: 'left' }, { label: 'Lean right', key: 'd', side: 'right' }],
    ready: reset, key: (name, on) => { if (name === 'a' || name === 'arrowleft') left = on; if (name === 'd' || name === 'arrowright') right = on; if (on) want = 0; }, leave: () => { left = right = false; }, peek: () => ({ x, y, gap: shelves.find((shelf) => shelf.y > y)?.gap, floors })
  }, 'Play the tilt run');
  let drawn = 0;
  return (time, dt) => {
    const on = game.on('aircade'); const here = game.current === s.whole;
    if (on || !here) {
      const point = here ? s.pointer() : null; if (point) want = clamp((point.x - 128) / 90, -1, 1);
      if (!here) { const next = shelves.find((shelf) => shelf.y > y); want = next ? clamp((next.gap - x) / 34, -1, 1) : 0; }
      const lean = left || right ? (right ? 1 : 0) - (left ? 1 : 0) : want; tilt += (lean - tilt) * (1 - Math.exp(-dt * 9));
      const steps = 3; const h = dt / steps;
      for (let k = 0; k < steps; k += 1) {
        shelves.forEach((shelf) => { shelf.y -= pace * h; }); vx += tilt * 520 * h; vx *= Math.exp(-h * 1.7); vy = Math.min(230, vy + 520 * h); x += vx * h; y += vy * h;
        if (x < R) { x = R; vx = Math.abs(vx) * 0.45; } if (x > W - R) { x = W - R; vx = -Math.abs(vx) * 0.45; }
        shelves.forEach((shelf) => { const over = Math.abs(x - shelf.gap) > shelf.wide / 2 - 2; if (over && y + R > shelf.y && y - vy * h + R <= shelf.y + 5 + pace * h) { y = shelf.y - R; if (vy > 90 && here) sound.play('tick'); vy = -pace; } else if (!shelf.seen && y > shelf.y + 6) { shelf.seen = true; floors += 1; if (here) sound.play('eat'); } });
      }
      pace = 26 + Math.min(58, floors * 1.05); if (y > 150) { const up = (y - 150) * (1 - Math.exp(-dt * 6)); y -= up; shelves.forEach((shelf) => { shelf.y -= up; }); }
      shelves = shelves.filter((shelf) => shelf.y > 6); while (shelves.length < 7) add((shelves[shelves.length - 1]?.y ?? 120) + 44);
      if (on) { game.status(`${Math.round(pace)} px/s`, `${floors} floors`, y < 50); }
      if (y < 26) { if (on) game.finish(floors, floors >= 38 ? 3 : floors >= 22 ? 2 : floors >= 10 ? 1 : 0, 'The real AIRCADE reads the lean from AirPods. Here your hand will do.'); else if (!here) reset(); }
    }
    stage += (tilt * 0.13 - stage) * 0.3;
    if (time - drawn < 0.03) return; drawn = time;
    const { c } = s; const back = c.createLinearGradient(0, 0, 0, H); back.addColorStop(0, '#2a0f06'); back.addColorStop(1, '#0d0504'); c.fillStyle = back; c.fillRect(0, 0, W, H);
    c.save(); c.translate(128, 104); c.rotate(stage); c.translate(-128, -104);
    shelves.forEach((shelf) => { c.fillStyle = `hsl(${shelf.hue} 95% 58%)`; c.shadowColor = c.fillStyle; c.shadowBlur = 7; const a = shelf.gap - shelf.wide / 2; const b = shelf.gap + shelf.wide / 2; c.fillRect(-30, shelf.y, a + 30, 5); c.fillRect(b, shelf.y, W + 30 - b, 5); }); c.shadowBlur = 12; c.shadowColor = '#fff'; const shine = c.createRadialGradient(x - 2, y - 3, 1, x, y, R); shine.addColorStop(0, '#fff'); shine.addColorStop(1, '#ffc79a'); c.fillStyle = shine; c.beginPath(); c.arc(x, y, R, 0, 7); c.fill(); c.shadowBlur = 0; c.restore();
    for (let i = 0; i < 16; i += 1) { c.fillStyle = 'rgba(255,60,40,0.75)'; c.beginPath(); c.moveTo(i * 16, 0); c.lineTo(i * 16 + 8, 10); c.lineTo(i * 16 + 16, 0); c.fill(); }
    if (!here) s.title(time, 'TILT RUN'); s.flush();
  };
}

// ---------- Proofly: was this record changed after it was signed? ----------
function proofRead(unit: Cabinet): Update {
  const NAMES = ['M. Osei', 'P. Nair', 'L. Tran', 'S. Khan', 'R. Diaz', 'J. Beck', 'A. Roy']; const SKILLS = ['First aid', 'Coaching', 'Carpentry', 'Tutoring', 'Translation', 'Event crew', 'Food safety']; const PLACES = ['Food bank', 'Rink', 'Library', 'Shelter', 'Trail crew', 'Clinic'];
  type Card = [string, string, string, string]; let signed: Card = ['', '', '', '']; let shown: Card = signed; let forged = false; let left = 35; let right = 0; let wrong = 0; let flash = 0; let ok = true; const LENGTH = 35;
  const any = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];
  const deal = () => {
    signed = [any(NAMES), any(SKILLS), any(PLACES), `${12 + Math.floor(Math.random() * 87)} hours`]; shown = [...signed]; forged = Math.random() < 0.5; if (!forged) return;
    const k = Math.floor(Math.random() * 4);
    if (k === 3) { const digits = signed[3].slice(0, 2); const swapped = digits[1] + digits[0]; shown[3] = `${swapped !== digits && swapped[0] !== '0' ? swapped : Number(digits) + 1} hours`; }
    else { const word = signed[k]; if (right > 5) { const i = 1 + Math.floor(Math.random() * (word.length - 2)); const swap = word.slice(0, i) + word[i + 1] + word[i] + word.slice(i + 2); shown[k] = swap !== word && !swap.includes('  ') ? swap : `${word}s`; } else shown[k] = any([NAMES, SKILLS, PLACES][k].filter((other) => other !== word)); }
  };
  deal();
  const answer = (says: boolean) => { if (flash > 0 || !game.on('proofly')) return; ok = says === forged; flash = ok ? 0.22 : 0.8; if (ok) { right += 1; sound.play('eat'); } else { wrong += 1; left -= 3; sound.play('over'); } };
  const s = station(unit, {
    id: 'proofly', title: 'Proof reader', rule: 'Left was signed. Right is what they showed you. Real, or changed?', show: (n) => `${n} checked`,
    pads: [{ label: 'Changed', key: 'a', side: 'left' }, { label: 'Real', key: 'd', side: 'right' }],
    ready: () => { left = LENGTH; right = wrong = 0; flash = 0; deal(); }, key: (name, on) => { if (!on) return; if (name === 'a' || name === 'arrowleft') answer(true); if (name === 'd' || name === 'arrowright') answer(false); }, peek: () => ({ forged, flash })
  }, 'Play proof reader');
  let drawn = 0;
  const record = (x: number, card: Card, title: string, tone: string, marks: boolean) => {
    const { c } = s; c.fillStyle = '#f3f0ff'; c.beginPath(); c.roundRect(x, 26, 116, 124, 6); c.fill(); c.fillStyle = tone; c.beginPath(); c.roundRect(x, 26, 116, 20, [6, 6, 0, 0]); c.fill(); c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = '#ffffff'; c.font = `800 13px ${display()}`; c.fillText(title, x + 8, 37);
    card.forEach((text, i) => { if (marks && signed[i] !== shown[i]) { c.fillStyle = '#ffc4bd'; c.fillRect(x + 4, 50 + i * 24, 108, 22); } c.fillStyle = '#191338'; c.font = `800 17px ${display()}`; c.fillText(text, x + 8, 62 + i * 24); });
  };
  return (time, dt) => {
    const here = game.current === s.whole; const tap = s.tap();
    if (here) {
      if (tap && tap.y > 152) answer(tap.x < 128);
      if (game.phase === 'on') { left -= dt; if (flash > 0) { flash -= dt; if (flash <= 0) deal(); } game.status(clockText(left), `${right} right`, left < 6); if (left <= 0) game.finish(right, right >= 18 ? 3 : right >= 12 ? 2 : right >= 6 ? 1 : 0, wrong ? 'A signature check does this in a millisecond, and never blinks.' : 'No mistakes. A signature check is faster, but not more accurate.'); }
    } else if (Math.floor(time / 2.5) !== Math.floor((time - dt) / 2.5)) deal();
    if (time - drawn < 0.05) return; drawn = time;
    const { c } = s; c.fillStyle = '#0d0a20'; c.fillRect(0, 0, W, H); c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `800 13px ${display()}`; c.fillStyle = '#b8adff'; c.fillText('SAME RECORD?', 128, 13);
    record(8, signed, 'Signed', '#4a3bd0', false); record(132, shown, 'Shown', '#2a2550', flash > 0 && !ok);
    [['CHANGED', '#ff5a4a', 8, true], ['REAL', '#2fc795', 132, false]].forEach(([word, tone, x, says]) => { const lit = flash > 0 && (says === forged); c.globalAlpha = flash > 0 && !lit ? 0.3 : 1; c.fillStyle = tone as string; c.beginPath(); c.roundRect(x as number, 160, 116, 36, 6); c.fill(); c.fillStyle = '#0d0a20'; c.textAlign = 'center'; c.font = `800 20px ${display()}`; c.fillText(word as string, (x as number) + 58, 179); c.globalAlpha = 1; });
    if (!here) s.title(time, 'PROOF READER'); s.flush();
  };
}

// ---------- edge_case: the rarer your answer, the deeper it digs ----------
// The daily game Ajmal built with Farhad Alizada at the Megabyte Hackathon. The questions, how
// often people give each answer, the scoring and the six layers are the project's own; there you
// type the answer, here you pick it.
const ASKED: [string, string, string[]][] = [
  ['Name a programming language', 'python:30 javascript:22 java:10 c++:8 typescript:6 rust:5 go:4', ['zig', 'ocaml', 'nim', 'fortran', 'haskell', 'erlang']],
  ['Name an HTTP status code', '404:40 200:25 500:15 418:5 403:4 401:3', ['226', '207', '100', '208', '103']],
  ['Name a git command', 'commit:30 push:20 pull:12 add:8 status:6 clone:5', ['cherry-pick', 'reset', 'stash', 'remote', 'switch']],
  ['Name a terminal command', 'ls:35 cd:25 sudo:8 mkdir:5 grep:5 cat:4', ['chown', 'less', 'chmod', 'kill', 'touch']],
  ['Name a sorting algorithm', 'bubble sort:35 quicksort:25 merge sort:18 insertion sort:6', ['gnome sort', 'timsort', 'bogosort', 'comb sort', 'stooge sort']],
  ['Name a data structure', 'array:30 linked list:18 stack:12 hash map:10 queue:8', ['bloom filter', 'fenwick tree', 'skip list', 'ring buffer', 'trie']],
  ['Name a code editor', 'vs code:45 vim:12 neovim:6 sublime text:5 emacs:4', ['kakoune', 'helix', 'zed', 'nano', 'atom']],
  ['Name a JavaScript library', 'react:40 vue:12 angular:10 svelte:6 jquery:6 express:4', ['qwik', 'htmx', 'backbone', 'alpine', 'lit']]
];
const LAYERS: [string, number, string][] = [['userland', 0, '#3b6fd8'], ['framework', 15, '#2a9d8f'], ['runtime', 30, '#8a5cd6'], ['kernel', 50, '#c0563a'], ['firmware', 70, '#7a5a2a'], ['silicon', 90, '#ffd23a']];
function edgeCase(unit: Cabinet): Update {
  type Round = { ask: string; picks: { word: string; points: number }[]; top: number };
  const TIME = 9; let order: number[] = []; let round = 0; let now: Round = { ask: '', picks: [], top: 0 }; let left = TIME; let score = 0; let chosen = -1; let shown = 0; let dug = 0; let hover = -1;
  const deal = () => {
    const [ask, counts, rare] = ASKED[order[round % order.length]]; // "bubble sort:35" has a space in it, so the pairs are read by their numbers.
    const pairs = [...counts.matchAll(/([^:]+?):(\d+)\s?/g)].map(([, word, n]) => [word.trim(), Number(n)] as const); const all = pairs.reduce((sum, [, n]) => sum + n, 0);
    const worth = (n: number) => Math.round(Math.min(100, Math.max(0, -Math.log10((n + 1) / (all + 1)) * 50)));
    const mixed = [...pairs].sort(() => Math.random() - 0.5).slice(0, 3).map(([word, n]) => ({ word, points: worth(n) })); mixed.push({ word: rare[Math.floor(Math.random() * rare.length)], points: worth(0) }); mixed.sort(() => Math.random() - 0.5);
    now = { ask, picks: mixed, top: Math.max(...mixed.map(({ points }) => points)) }; left = TIME; chosen = -1; dug = 0;
  };
  const reset = () => { order = ASKED.map((_, i) => i).sort(() => Math.random() - 0.5); round = score = 0; deal(); };
  reset();
  const pick = (i: number) => { if (chosen >= 0 || !game.on('edge')) return; chosen = i; shown = 0; const { points } = now.picks[i]; score += points; sound.play(points === now.top ? 'rock' : points > 40 ? 'eat' : 'tick'); };
  const s = station(unit, {
    id: 'edge', title: 'Dig deeper', rule: 'Pick the answer the fewest people would say. Rarer digs deeper, all the way to silicon.', show: (n) => `${n} points`, pads: ['1', '2', '3', '4'].map((key, i) => ({ label: key, key, side: i < 2 ? 'left' as const : 'right' as const })),
    ready: reset, key: (name, on) => { if (on && /^[1-4]$/.test(name)) pick(Number(name) - 1); }, peek: () => ({ points: now.picks.map(({ points }) => points), chosen, round })
  }, 'Play edge_case');
  const box = (i: number) => ({ x: 46 + (i % 2) * 103, y: 88 + Math.floor(i / 2) * 50 }); let drawn = 0;
  return (time, dt) => {
    const here = game.current === s.whole; const tap = s.tap(); const point = here ? s.pointer() : null; const over = (q: { x: number; y: number }) => now.picks.findIndex((_, i) => { const b = box(i); return q.x > b.x && q.x < b.x + 98 && q.y > b.y && q.y < b.y + 44; });
    if (point) hover = over(point); if (tap) { const i = over(tap); if (i >= 0) pick(i); }
    if (here && game.phase === 'on') {
      if (chosen < 0) { left -= dt; if (left <= 0) { chosen = 9; shown = 0; sound.play('over'); } } else { shown += dt; if (shown > 1.5) { round += 1; if (round >= ASKED.length) game.finish(score, score >= 740 ? 3 : score >= 560 ? 2 : score >= 340 ? 1 : 0, 'The real edge_case is five questions a day, and it makes you type.'); else deal(); } }
      game.status(chosen < 0 ? clockText(left) : `${Math.min(ASKED.length, round + 1)} of ${ASKED.length}`, `${score} points`, chosen < 0 && left < 3);
    } else if (!here && Math.floor(time / 4) !== Math.floor((time - dt) / 4)) { round += 1; deal(); }
    const goal = chosen >= 0 && chosen < 4 ? now.picks[chosen].points : 0; dug += (goal - dug) * (1 - Math.exp(-dt * 5));
    if (time - drawn < 0.03) return; drawn = time; const { c } = s; c.fillStyle = '#0d1117'; c.fillRect(0, 0, W, H);
    // The shaft down the left side, six layers deep, and the drill.
    LAYERS.forEach(([name, from, tone], i) => { const y = 8 + from * 1.9; const to = 8 + (LAYERS[i + 1]?.[1] ?? 103) * 1.9; c.fillStyle = tone; c.globalAlpha = dug >= from - 1 && chosen >= 0 ? 1 : 0.34; c.fillRect(6, y, 32, to - y - 1); c.globalAlpha = 1; c.save(); c.translate(22, (y + to) / 2); if (to - y < 24) { c.scale(0.8, 0.8); } c.fillStyle = i === 5 ? '#1a1400' : '#fff'; c.font = `700 8px ${display()}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(name.toUpperCase(), 0, 0, 30); c.restore(); });
    const bit = 8 + dug * 1.9; c.fillStyle = '#e8edf5'; c.fillRect(20, 4, 4, bit - 4); c.beginPath(); c.moveTo(14, bit); c.lineTo(30, bit); c.lineTo(22, bit + 10); c.fill();
    c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = s.accent; c.font = `800 11px ${display()}`; c.fillText(`QUESTION ${Math.min(ASKED.length, (round % ASKED.length) + 1)}`, 46, 17); c.fillStyle = '#ffffff'; c.font = `800 20px ${display()}`; c.fillText(now.ask, 46, 38, 200);
    c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(46, 58, 201, 5); c.fillStyle = left < 3 ? '#ff5a3c' : s.accent; c.fillRect(46, 58, 201 * Math.max(0, left / TIME), 5);
    now.picks.forEach(({ word, points }, i) => { const b = box(i); const done = chosen >= 0; const mine = chosen === i; const bestOne = points === now.top; c.fillStyle = done ? (bestOne ? '#ffd23a' : mine ? '#ff7a5c' : '#1b2230') : hover === i ? '#2c3a56' : '#1b2230'; c.beginPath(); c.roundRect(b.x, b.y, 98, 44, 6); c.fill(); c.strokeStyle = done && bestOne ? '#ffd23a' : '#3a4a68'; c.lineWidth = 1.5; c.stroke(); const dark = done && (bestOne || mine); c.fillStyle = dark ? '#14120a' : '#8fa3c4'; c.font = `800 10px ${display()}`; c.textAlign = 'left'; c.fillText(String(i + 1), b.x + 6, b.y + 10); c.textAlign = 'center'; c.fillStyle = dark ? '#14120a' : '#ffffff'; c.font = `800 18px ${display()}`; c.fillText(word, b.x + 49, b.y + (done ? 18 : 24), 88); if (done) { c.font = `800 12px ${display()}`; c.fillText(`${points}`, b.x + 49, b.y + 35); } });
    if (!here) s.title(time, 'DIG DEEPER'); s.flush();
  };
}

// ---------- The old computer in the corner, still running AjmalOS ----------
// This site used to be a made-up 2000s desktop. The machine boots, sits on its teal desktop, and
// opens the working one (AjmalOS.astro) when it's clicked.
function oldComputer(lounge: THREE.Group): (time: number) => void {
  const group = new THREE.Group(); group.position.set(-8.05, 0.2, -1.75); group.rotation.y = 0.42; lounge.add(group); const beige = paint('#d8cdb0', { roughness: 0.62 }); const shade_ = paint('#b9ad8d', { roughness: 0.7 }); const wood = paint('#7a4f2c', { roughness: 0.6 }); const dark = paint('#1d1f24', { roughness: 0.6 });
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, rx = 0) => { const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); mesh.position.set(x, y, z); mesh.rotation.x = rx; mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); return mesh; };
  box(1.7, 0.06, 0.85, wood, 0, 0.78, 0); [-0.78, 0.78].forEach((x) => box(0.06, 0.78, 0.76, wood, x, 0.39, 0)); box(0.66, 0.15, 0.58, beige, -0.12, 0.885, -0.06); box(0.2, 0.02, 0.01, dark, 0.02, 0.9, 0.235); box(0.05, 0.02, 0.01, paint('#27d17f', { emissive: '#27d17f', emissiveIntensity: 1 }), 0.14, 0.855, 0.235);
  box(0.72, 0.6, 0.18, beige, -0.12, 1.3, 0.14); box(0.6, 0.5, 0.34, shade_, -0.12, 1.3, -0.12); box(0.36, 0.34, 0.16, shade_, -0.12, 1.3, -0.34); box(0.62, 0.025, 0.2, shade_, -0.12, 0.985, 0.1);
  box(0.74, 0.035, 0.24, beige, -0.12, 0.83, 0.36, 0.06); for (let r = 0; r < 4; r += 1) box(0.68, 0.012, 0.042, shade_, -0.12, 0.853 + (3 - r) * 0.003, 0.29 + r * 0.05, 0.06); box(0.09, 0.035, 0.14, beige, 0.42, 0.83, 0.37); box(0.3, 0.42, 0.42, beige, 0.62, 1.02, -0.05);
  const canvas = document.createElement('canvas'); canvas.width = 320; canvas.height = 240; const c = canvas.getContext('2d')!; const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.generateMipmaps = false; map.minFilter = THREE.LinearFilter;
  const glass = new THREE.PlaneGeometry(0.56, 0.42, 12, 10); const p = glass.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i += 1) p.setZ(i, 0.03 * (1 - (p.getX(i) / 0.36) ** 2 - (p.getY(i) / 0.3) ** 2)); const screen = new THREE.Mesh(glass, new THREE.MeshBasicMaterial({ map, toneMapped: false })); screen.position.set(-0.12, 1.32, 0.234); group.add(screen);
  const grip = hitbox(1.8, 1.5, 1, 0, 1.1, 0.05); group.add(grip); hotspots.push({ target: grip, stop: 'lounge', label: () => 'Boot AjmalOS', lift: 0.75, ready: () => !closeup.current, act: () => dispatchEvent(new CustomEvent('journey:open', { detail: 'kiosk-ajmalos' })) });
  const FACES: [string, string][] = [['#2f6fd0', 'My Work'], ['#c4901f', 'Notes'], ['#5a35b8', 'Research'], ['#1c1e22', 'Terminal'], ['#5d7f8f', 'Recycle']];
  let drawn = -9;
  return (time) => {
    if (time - drawn < 0.2) return; drawn = time; const t = time % 26; c.font = '700 12px "Courier New", monospace'; c.textBaseline = 'middle';
    if (t < 4.6) { c.fillStyle = '#1c2622'; c.fillRect(0, 0, 320, 240); c.textAlign = 'center'; c.fillStyle = '#a8c08a'; c.font = '700 34px "Courier New", monospace'; c.fillText('AJMALOS', 160, 104); c.font = '700 10px "Courier New", monospace'; c.fillText(['CHECKING LOCAL ARCHIVE...', 'MOUNTING PROJECTS...', 'STARTING AJMALOS...', 'READY.'][Math.min(3, Math.floor(t / 1.15))], 160, 132); c.fillStyle = '#3c5a50'; c.fillRect(100, 146, 120, 4); c.fillStyle = '#5aa6c4'; c.fillRect(100, 146, 120 * Math.min(1, t / 4), 4); }
    else {
      c.fillStyle = '#008080'; c.fillRect(0, 0, 320, 240); FACES.forEach(([tone, name], i) => { c.fillStyle = '#c0c0c0'; c.fillRect(14, 12 + i * 41, 24, 24); c.fillStyle = tone; c.fillRect(17, 15 + i * 41, 18, 18); c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = '8px Arial, sans-serif'; c.fillText(name, 26, 43 + i * 41); });
      c.fillStyle = '#c0c0c0'; c.fillRect(66, 26, 236, 158); c.fillStyle = '#000080'; c.fillRect(68, 28, 232, 14); c.fillStyle = '#fff'; c.textAlign = 'left'; c.font = '700 9px Arial, sans-serif'; c.fillText('MY WORK / FILE EXPLORER', 74, 35); c.fillStyle = '#fff'; c.fillRect(70, 46, 228, 134); c.fillStyle = '#111'; c.font = '700 21px "Times New Roman", serif'; c.fillText('Things I have', 82, 68); c.fillStyle = '#000080'; c.fillText('built or touched.', 82, 92); ['#255f70', '#efe8cc', '#efe8cc'].forEach((tone, i) => { c.fillStyle = tone; c.fillRect(82 + i * 70, 116, 64, 44); });
      c.fillStyle = '#c0c0c0'; c.fillRect(0, 220, 320, 20); c.fillStyle = '#000080'; c.font = '700 9px Arial, sans-serif'; c.fillText('START', 12, 230); c.fillStyle = '#111'; c.textAlign = 'right'; c.fillText(new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), 312, 230);
    }
    c.fillStyle = 'rgba(0,0,0,0.13)'; for (let y = 0; y < 240; y += 3) c.fillRect(0, y, 320, 1); const roll = (time * 44) % 300 - 40; c.fillStyle = 'rgba(255,255,255,0.05)'; c.fillRect(0, roll, 320, 34); map.needsUpdate = true;
  };
}
