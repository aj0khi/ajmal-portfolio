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
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
    const accent = ['#46e0b0', '#ff8a3c', '#8a7dff', '#ff5f8f'][i];
    // The cabinet's side profile, cut from one sheet and given its width.
    const side = new THREE.Shape(([[0.5, 0], [0.5, 0.95], [0.72, 1.08], [0.68, 1.2], [0.3, 1.32], [0.12, 2.0], [0.42, 2.12], [0.4, 2.42], [-0.5, 2.42], [-0.5, 0]] as const).map(([a, b]) => new THREE.Vector2(a, b)));
    const panel = new THREE.ExtrudeGeometry(side, { depth: 0.06, bevelEnabled: false }); const inner = new THREE.ExtrudeGeometry(side, { depth: 1.1, bevelEnabled: false });
    const trim = paint(accent, { roughness: 0.4 }); const black = paint('#15161b', { roughness: 0.45 });
    const turn = (g: THREE.BufferGeometry, m: THREE.Material, at: number, s = 1) => { const mesh = new THREE.Mesh(g, m); mesh.rotation.y = -Math.PI / 2; mesh.position.x = at; mesh.scale.set(s, s, 1); cabinet.add(mesh); return mesh; };
    turn(inner, black, 0.55, 0.985); turn(panel, trim, 0.62); turn(panel, trim, -0.56);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.62), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false })); glass.position.set(0, 1.665, 0.232); glass.rotation.x = -0.26; cabinet.add(glass);
    const marquee = document.createElement('canvas'); marquee.width = 512; marquee.height = 128; const m = marquee.getContext('2d')!;
    const title = ['SNAKE', 'AIRCADE', 'PROOFLY', 'TEACH'][i]; const sign = new THREE.CanvasTexture(marquee); sign.colorSpace = THREE.SRGBColorSpace;
    const letter = () => { m.fillStyle = '#0c0d12'; m.fillRect(0, 0, 512, 128); m.fillStyle = accent; m.font = `800 92px ${display()}`; m.textAlign = 'center'; m.textBaseline = 'middle'; m.fillText(title, 256, 70); sign.needsUpdate = true; };
    letter(); document.fonts?.ready.then(letter, () => undefined);
    const head = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 0.27), new THREE.MeshBasicMaterial({ map: sign, toneMapped: false })); head.position.set(0, 2.265, 0.43); head.rotation.x = 0.06; cabinet.add(head);
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.13, 10), paint('#c9ccd0', { metalness: 0.8 })); stick.position.set(-0.24, 1.24, 0.5); const knob = new THREE.Mesh(new THREE.SphereGeometry(0.042, 16, 12), paint('#d8342c', { roughness: 0.25 })); knob.position.set(-0.24, 1.31, 0.5); cabinet.add(stick, knob);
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

  const others = [tiltRun(screens[1]), proofRead(screens[2]), teach(screens[3])];
  let drawn = -1;
  return (time, dt, active) => {
    if (active < 0.05) return;
    clock += dt; others.forEach((run) => run(time, dt, active));
    // Left alone, the cabinet plays itself toward the food.
    if (!playing && !over && clock > 0.13) { const h = body[0]; const dx = Math.sign(food.x - h.x); const dy = Math.sign(food.y - h.y); if (dx && way.x !== -dx) steer(dx, 0); else if (dy && way.y !== -dy) steer(0, dy); }
    const pace = playing ? Math.max(0.075, 0.15 - body.length * 0.0022) : 0.14;
    if (clock > pace) { clock = 0; if (waiting) return void (time - drawn > 0.05 && (drawn = time, paintSnake(time))); if (!over) step(); else if (!playing) reset(); }
    if (time - drawn > 0.05) { drawn = time; paintSnake(time); }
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
