// The games played at the stops, each one a small, playable version of what's built there:
// holding a house at temperature, steadying a remote arm, finding the tampered block, clearing a
// CAN bus in priority order, and slicing rock with the preprint's plasma blade.
import * as THREE from 'three';
import type { Shot } from '../closeup';
import { clockText, game, launchers, type Game } from '../game';
import { cursor, hitbox, hotspots } from '../play';
import { sound } from '../sound';
import { clamp, display, fbm, lerp, materialMaker, seeded, smoothstep, softDot } from '../util';
import { holoBoard } from './holo';
import type { Interaction } from './sites';

type Update = Interaction['update'];
const paint = materialMaker(0.6);
const at = (group: THREE.Object3D, x: number, y: number, z: number) => { group.updateWorldMatrix(true, false); return group.localToWorld(new THREE.Vector3(x, y, z)); };
const starsFor = (value: number, [one, two, three]: [number, number, number]) => (value >= three ? 3 : value >= two ? 2 : value >= one ? 1 : 0);

/** Sparks and spray: points thrown out from a spot, falling, each with its own colour. */
export function burster(parent: THREE.Object3D, count: number, size: number, gravity: number, additive = true) {
  const position = new Float32Array(count * 3).fill(-999); const colour = new Float32Array(count * 3); const speed = new Float32Array(count * 3); const life = new Float32Array(count);
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.BufferAttribute(position, 3)); geometry.setAttribute('color', new THREE.BufferAttribute(colour, 3));
  const points = new THREE.Points(geometry, new THREE.PointsMaterial({ map: softDot(), size, vertexColors: true, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: !additive }));
  points.frustumCulled = false; points.visible = false; parent.add(points);
  let next = 0; let alive = 0; const tint = new THREE.Color();
  return {
    throw(x: number, y: number, z: number, n: number, force: number, paintIt: THREE.ColorRepresentation, up = 0.5, seconds = 0.8) {
      tint.set(paintIt); alive = Math.max(alive, seconds * 1.3); points.visible = true;
      for (let i = 0; i < n; i += 1) {
        const k = next; next = (next + 1) % count; const a = Math.random() * 6.283; const u = Math.random() * 2 - 1; const r = Math.sqrt(1 - u * u); const f = force * (0.3 + Math.random() * 0.7); const shine = 0.55 + Math.random() * 0.7;
        position.set([x, y, z], k * 3); speed.set([Math.cos(a) * r * f, (u * 0.7 + up) * f, Math.sin(a) * r * f], k * 3); colour.set([tint.r * shine, tint.g * shine, tint.b * shine], k * 3); life[k] = seconds * (0.5 + Math.random() * 0.8);
      }
      geometry.attributes.color.needsUpdate = true;
    },
    update(dt: number) {
      if (alive <= 0) { points.visible = false; return; }
      alive -= dt;
      for (let k = 0; k < count; k += 1) {
        if (life[k] <= 0) continue;
        life[k] -= dt; if (life[k] <= 0) { position[k * 3 + 1] = -999; continue; }
        speed[k * 3 + 1] -= gravity * dt; for (let j = 0; j < 3; j += 1) position[k * 3 + j] += speed[k * 3 + j] * dt;
      }
      geometry.attributes.position.needsUpdate = true;
    }
  };
}

// ---------- HVAC Express: hold the house at 21 while the weather swings ----------
export function comfortGame(house: THREE.Group): { update: Update; weather: () => number | null } {
  const shot: Shot = { stop: 'hvac', wide: 15, eye: at(house, -1.2, 4.8, 24), look: at(house, 0.2, 3.5, 5), fov: 42, hint: '' };
  const board = holoBoard(house, 'hvac', 5.4, 2.5, () => false, () => undefined);
  board.group.position.set(-2.3, 4.8, 9.4); board.group.rotation.y = 0.12;
  // Air from the vents: warm or cool, thrown out over the lawn.
  const COUNT = 220; const flow = new Float32Array(COUNT * 3); const seeds = Float32Array.from({ length: COUNT * 3 }, seeded(5)); const air = new THREE.BufferGeometry(); air.setAttribute('position', new THREE.BufferAttribute(flow, 3));
  const breath = new THREE.PointsMaterial({ map: softDot(), size: 0.42, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, color: '#ff9a4a' }); const jet = new THREE.Points(air, breath); jet.frustumCulled = false; jet.visible = false; house.add(jet);
  const LENGTH = 32; let time = 0; let inside = 21; let outside = 8; let plant = 0; let good = 0; let gustAt = 0; let goal = 8; let news = ''; const press = { heat: false, cool: false }; const past: number[] = [];
  const def: Game = {
    id: 'comfort', title: 'Hold it at 21', rule: 'Heat against the cold snaps, cool against the chinooks. Stay in the green.', shot,
    pads: [{ label: 'Cool', key: 'a', side: 'left' }, { label: 'Heat', key: 'd', side: 'right' }],
    show: (score) => `${Math.round(score)}% comfortable`,
    ready: () => { time = 0; inside = 21; outside = goal = 8; plant = 0; good = 0; gustAt = 0.6; news = ''; past.length = 0; press.heat = press.cool = false; board.group.visible = true; },
    key: (name, down) => { if (name === 'd' || name === 'arrowright' || name === 'arrowup' || name === 'w') press.heat = down; if (name === 'a' || name === 'arrowleft' || name === 'arrowdown' || name === 's') press.cool = down; },
    leave: () => { board.group.visible = false; jet.visible = false; }, peek: () => ({ inside, outside })
  };
  launchers.comfort = () => game.open(def);
  const draw = () => {
    const { c, W, H } = board; const fit = Math.abs(inside - 21) <= 0.8;
    c.clearRect(0, 0, W, H); c.fillStyle = 'rgba(9,14,28,0.86)'; c.beginPath(); c.roundRect(0, 0, W, H, 34); c.fill();
    const x = (t: number) => 60 + ((clamp(t, 11, 31) - 11) / 20) * (W - 120);
    const heat = c.createLinearGradient(60, 0, W - 60, 0); heat.addColorStop(0, '#3f8cff'); heat.addColorStop(0.42, '#8fd8ff'); heat.addColorStop(0.5, '#46e0b0'); heat.addColorStop(0.58, '#ffd07a'); heat.addColorStop(1, '#ff4a2c');
    c.globalAlpha = 0.35; c.fillStyle = heat; c.beginPath(); c.roundRect(60, 300, W - 120, 46, 23); c.fill(); c.globalAlpha = 1;
    c.fillStyle = '#46e0b0'; c.beginPath(); c.roundRect(x(20.2), 292, x(21.8) - x(20.2), 62, 12); c.fill();
    c.fillStyle = '#ffffff'; c.shadowColor = '#ffffff'; c.shadowBlur = 24; c.beginPath(); c.roundRect(x(inside) - 8, 276, 16, 94, 8); c.fill(); c.shadowBlur = 0;
    c.textBaseline = 'alphabetic'; c.textAlign = 'left'; c.font = `800 190px ${display()}`; c.fillStyle = fit ? '#8ff5d3' : inside > 21 ? '#ffb27a' : '#9cc9ff'; c.fillText(`${inside.toFixed(1)}°`, 56, 236);
    c.textAlign = 'right'; c.font = `800 62px ${display()}`; c.fillStyle = outside > 21 ? '#ffb27a' : '#9cc9ff'; c.fillText(`${Math.round(outside)}° outside`, W - 60, 120); c.fillStyle = '#f3eee4'; c.font = `800 54px ${display()}`; c.fillText(news, W - 60, 204);
    c.strokeStyle = 'rgba(243,238,228,0.75)'; c.lineWidth = 5; c.beginPath(); past.forEach((t, i) => { const px = 60 + (i / 130) * (W - 120); const py = 428 - clamp((t - 21) / 8, -1, 1) * 32; if (i) c.lineTo(px, py); else c.moveTo(px, py); }); c.stroke();
    board.flush();
  };
  let drawn = 0;
  const update: Update = (_now, dt) => {
    const playing = game.on('comfort'); const mine = game.current === def;
    if (!mine) return;
    if (playing) {
      time += dt; gustAt -= dt;
      if (gustAt <= 0) { const warm = goal < 15; const hard = 0.6 + time / LENGTH * 0.7; goal = warm ? 21 + 20 * hard * (0.7 + Math.random() * 0.4) : 21 - 30 * hard * (0.7 + Math.random() * 0.4); news = warm ? 'Chinook' : 'Cold snap'; gustAt = 3.4 - (time / LENGTH) * 1.3 + Math.random(); sound.play('cloth'); }
      outside = lerp(outside, goal, 1 - Math.exp(-dt * 1.5));
      const ask = (press.heat ? 1 : 0) - (press.cool ? 1 : 0); plant += (ask - plant) * (1 - Math.exp(-dt * 5));
      inside += ((outside - inside) * 0.085 + plant * 5.4) * dt;
      if (Math.abs(inside - 21) <= 0.8) good += dt;
      if (past.length > 130) past.shift(); past.push(inside);
      game.status(clockText(LENGTH - time), `${Math.round((good / Math.max(0.1, time)) * 100)}%`, LENGTH - time < 5);
      if (time >= LENGTH) { const score = (good / LENGTH) * 100; const won = starsFor(score, [55, 74, 90]); game.finish(score, won, won === 3 ? 'Nobody upstairs noticed a thing.' : won ? 'Comfortable, mostly. A thermostat would call that a draft.' : 'The house felt every gust. Short taps beat long holds.'); }
    } else plant *= Math.exp(-dt * 4);
    jet.visible = Math.abs(plant) > 0.05; breath.opacity = Math.min(0.5, Math.abs(plant) * 0.55); breath.color.set(plant > 0 ? '#ff8a3a' : '#59b4ff');
    if (jet.visible) { for (let i = 0; i < COUNT; i += 1) { const t = (seeds[i * 3] + _now * (0.35 + seeds[i * 3 + 1] * 0.4)) % 1; const side = seeds[i * 3 + 2] * 2 - 1; flow.set([1.6 + side * (0.6 + t * 4.2), 0.5 + t * (plant > 0 ? 3.4 : 0.9) + Math.sin(_now * 3 + i) * 0.12, 4.9 + t * 7], i * 3); } air.attributes.position.needsUpdate = true; }
    if (_now - drawn > 0.04) { drawn = _now; draw(); }
  };
  return { update, weather: () => (game.current === def ? clamp((21 - outside) / 26, -1, 1.1) : null) };
}

// ---------- WayBionic: a steady hand, down a delayed line ----------
interface ArmRig { reach: (target: THREE.Vector3 | null) => void; tip: (out: THREE.Vector3) => THREE.Vector3 | null }
export function steadyGame(lab: THREE.Group, arm: ArmRig): { update: Update; busy: () => boolean } {
  const shot: Shot = { stop: 'waybionic', wide: 7.2, eye: at(lab, 4, 4.0, 18), look: at(lab, 4, 3.2, 6), fov: 34, hint: '' };
  const PLACES: [number, number][] = [[2.4, 3.4], [5.7, 3.7], [4.1, 4.7], [2.6, 4.3], [5.9, 2.7], [3.2, 2.9], [5.2, 4.5], [2.2, 2.6], [4.4, 3.1]];
  const DELAY = 0.45; const Z = 7.1; const LIMIT = 75;
  const stage = new THREE.Group(); stage.visible = false; lab.add(stage);
  const ringMaterial = new THREE.MeshBasicMaterial({ color: '#46e0b0', transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 12, 48), ringMaterial); const fill = new THREE.Mesh(new THREE.CircleGeometry(0.4, 40), ringMaterial.clone()); const next = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.02, 8, 40), ringMaterial.clone());
  const wish = new THREE.Mesh(new THREE.RingGeometry(0.13, 0.17, 32), new THREE.MeshBasicMaterial({ color: '#ffcf85', transparent: true, depthWrite: false, depthTest: false, toneMapped: false })); wish.renderOrder = 6;
  stage.add(ring, fill, next, wish); const sparks = burster(stage, 160, 0.16, 3);
  const plane = new THREE.Plane(); const outward = new THREE.Vector3(); const through = new THREE.Vector3(); const spot = new THREE.Vector3(); const tool = new THREE.Vector3(); const goal = new THREE.Vector3();
  let time = 0; let found = 0; let held = 0; let stamp = -1; const line: { t: number; x: number; y: number }[] = []; const want = { x: 4, y: 3.6 };
  const def: Game = {
    id: 'steady', title: 'Steady hands', rule: 'Move the arm to each ring and hold still. Halfway through, the signal starts arriving late.', shot, low: true, show: clockText,
    ready: () => { time = found = held = 0; line.length = 0; want.x = 4; want.y = 3.6; stage.visible = true; stamp = cursor.stamp; },
    leave: () => { stage.visible = false; arm.reach(null); }, peek: () => { const [x, y] = PLACES[Math.min(found, PLACES.length - 1)]; return { found, held, tool: [tool.x, tool.y], at: at(lab, x, y, Z).toArray() }; }
  };
  launchers.steady = () => game.open(def);
  const catcher = hitbox(14, 9, 0.1, 4, 4, Z); lab.add(catcher);
  hotspots.push({ target: catcher, stop: 'waybionic', label: () => 'Move the arm', bare: true, ready: () => game.current === def, drag: { move: () => undefined } });
  const update: Update = (now, dt) => {
    if (game.current !== def) return;
    if (stamp !== cursor.stamp) {
      stamp = cursor.stamp; lab.updateWorldMatrix(true, false); outward.set(0, 0, 1).transformDirection(lab.matrixWorld); through.set(0, 0, Z).applyMatrix4(lab.matrixWorld); plane.setFromNormalAndCoplanarPoint(outward, through);
      if (cursor.ray.intersectPlane(plane, spot)) { lab.worldToLocal(spot); want.x = clamp(spot.x, 1.2, 6.8); want.y = clamp(spot.y, 1.8, 5.6); }
    }
    const late = found >= 4; line.push({ t: now, x: want.x, y: want.y }); while (line.length > 2 && line[1].t < now - (late ? DELAY : 0)) line.shift();
    const heard = late ? line[0] : want; arm.reach(lab.localToWorld(goal.set(heard.x, heard.y, Z)));
    wish.position.set(want.x, want.y, Z + 0.7); wish.visible = game.phase === 'on';
    const target = PLACES[Math.min(found, PLACES.length - 1)]; const after = PLACES[found + 1];
    ring.position.set(target[0], target[1], Z); fill.position.copy(ring.position); ring.scale.setScalar(1 + Math.sin(now * 5) * 0.05); ring.rotation.z = now; next.visible = Boolean(after); if (after) next.position.set(after[0], after[1], Z);
    (next.material as THREE.MeshBasicMaterial).opacity = 0.35; ringMaterial.color.set(late ? '#ffb04a' : '#46e0b0'); (fill.material as THREE.MeshBasicMaterial).color.copy(ringMaterial.color);
    sparks.update(dt);
    if (!arm.tip(tool)) return;
    lab.worldToLocal(tool);
    if (game.phase !== 'on') { (fill.material as THREE.MeshBasicMaterial).opacity = 0; return; }
    time += dt; const near = Math.hypot(tool.x - target[0], tool.y - target[1]) < 0.42;
    held = near ? held + dt : Math.max(0, held - dt * 2.5); fill.scale.setScalar(clamp(held / 0.55)); (fill.material as THREE.MeshBasicMaterial).opacity = 0.55;
    if (held >= 0.55) { sparks.throw(target[0], target[1], Z + 0.2, 40, 2.6, late ? '#ffb04a' : '#46e0b0'); sound.play('grab'); found += 1; held = 0; if (found === 4) sound.play('radio'); }
    game.status(clockText(time), late ? `${found} of ${PLACES.length}, ${DELAY} s late` : `${found} of ${PLACES.length}`, late);
    if (found === PLACES.length) { const won = time < 18 ? 3 : time < 28 ? 2 : 1; game.finish(time, won, won === 3 ? 'Surgeon steady, even down a slow line.' : 'With a delay, move, then wait to see it land. Chasing it makes it wobble.'); }
    else if (time > LIMIT) game.finish(time, 0, 'Time ran out. Aim a little, wait for the arm, then hold.');
  };
  return { update, busy: () => game.current === def };
}

// ---------- BlackBox: find where the chain was broken ----------
// Every block's fingerprint is made from its own entry and the fingerprint before it, so one
// changed entry changes that block and every one after. The first mismatch is the tampering.
const hash = (text: string) => { let h = 2166136261; for (let i = 0; i < text.length; i += 1) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ (h >>> 13)) >>> 0; };
export function tamperGame(cart: THREE.Group): { update: Update; busy: () => boolean } {
  const shot: Shot = { stop: 'blackbox', wide: 9.6, eye: at(cart, 0.6, 3.3, 9.6), look: at(cart, 0.2, 3.0, 0), fov: 38, hint: '' };
  let playing = () => false; let pick: (x: number, y: number) => void = () => undefined;
  const board = holoBoard(cart, 'blackbox', 7.6, 3.1, () => playing(), (x, y) => pick(x, y), 1280);
  board.group.position.set(0.2, 3.5, 0.6);
  const LENGTH = 40; let left = LENGTH; let caught = 0; let wrong = 0; let blocks = 5; let broken = 0; let sealed: number[] = []; let found: number[] = []; let flash = 0; let good = true; let chosen = -1;
  const deal = () => {
    blocks = Math.min(9, 5 + Math.floor(caught / 3)); broken = Math.floor(Math.random() * blocks);
    const entry = Array.from({ length: blocks }, () => String(Math.random())); sealed = []; found = [];
    entry.forEach((text, i) => { sealed.push(hash(`${text}|${sealed[i - 1] ?? 'start'}`)); found.push(hash(`${i === broken ? `${text}*` : text}|${found[i - 1] ?? 'start'}`)); });
  };
  const def: Game = {
    id: 'tamper', title: 'Break in the chain', rule: 'Top is the sealed copy, bottom is the log. Click the first block that doesn’t match.', shot, show: (score) => `${score} caught`,
    pads: [], ready: () => { left = LENGTH; caught = wrong = 0; flash = 0; chosen = -1; deal(); board.group.visible = true; }, leave: () => { board.group.visible = false; }, peek: () => ({ at: at(board.group, ((broken + 0.5) / blocks - 0.5) * 7.6, -0.5, 0.01).toArray(), flash })
  };
  launchers.tamper = () => game.open(def);
  playing = () => game.on('tamper');
  const cellAt = (i: number) => { const gap = board.W / blocks; return { x: gap * (i + 0.5), size: Math.min(132, gap * 0.78) }; };
  pick = (x) => {
    if (flash > 0) return;
    chosen = clamp(Math.floor((x / board.W) * blocks), 0, blocks - 1); good = chosen === broken; flash = good ? 0.34 : 0.75;
    if (good) { caught += 1; left = Math.min(LENGTH, left + 0.6); sound.play('grab'); } else { wrong += 1; left -= 3; sound.play('over'); }
  };
  const icon = (code: number, cx: number, cy: number, size: number, glow: string | null) => {
    const { c } = board; const hue = code % 360; const n = 5; const cell = size / n; const x0 = cx - size / 2; const y0 = cy - size / 2;
    c.fillStyle = 'rgba(20,28,48,0.95)'; c.beginPath(); c.roundRect(x0 - 10, y0 - 10, size + 20, size + 20, 14); c.fill(); if (glow) { c.strokeStyle = glow; c.lineWidth = 7; c.stroke(); }
    c.fillStyle = `hsl(${hue} 85% 66%)`; for (let y = 0; y < n; y += 1) for (let x = 0; x < 3; x += 1) if ((code >>> (y * 3 + x + 5)) & 1) { c.fillRect(x0 + x * cell, y0 + y * cell, cell + 0.6, cell + 0.6); if (x < 2) c.fillRect(x0 + (n - 1 - x) * cell, y0 + y * cell, cell + 0.6, cell + 0.6); }
  };
  const draw = () => {
    const { c, W, H } = board; c.clearRect(0, 0, W, H); c.fillStyle = 'rgba(8,12,24,0.88)'; c.beginPath(); c.roundRect(0, 0, W, H, 30); c.fill();
    const top = H * 0.3; const low = H * 0.74; c.textAlign = 'left'; c.textBaseline = 'middle'; c.font = `800 34px ${display()}`; c.fillStyle = '#46e0b0'; c.fillText('Sealed copy', 26, 34); c.fillStyle = '#ffcf85'; c.fillText('The log', 26, H * 0.515);
    c.strokeStyle = 'rgba(140,170,220,0.5)'; c.lineWidth = 6; [top, low].forEach((y) => { c.beginPath(); c.moveTo(cellAt(0).x, y); c.lineTo(cellAt(blocks - 1).x, y); c.stroke(); });
    for (let i = 0; i < blocks; i += 1) { const { x, size } = cellAt(i); icon(sealed[i], x, top, size, null); icon(found[i], x, low, size, flash > 0 && i === chosen ? (good ? '#46e0b0' : '#ff4a3c') : flash > 0 && !good && i === broken ? '#46e0b0' : null); }
    board.flush();
  };
  let drawn = 0;
  const update: Update = (now, dt) => {
    if (game.current !== def) return;
    if (game.phase === 'on') {
      left -= dt; if (flash > 0) { flash -= dt; if (flash <= 0) { chosen = -1; deal(); } }
      game.status(clockText(left), `${caught} caught`, left < 6);
      if (left <= 0) { const won = starsFor(caught, [7, 12, 18]); game.finish(caught, won, wrong === 0 && caught > 5 ? 'Not one false alarm.' : won ? 'One changed entry breaks every block after it. That is the whole trick.' : 'Scan from the left. Everything after the break is wrong too.'); }
    }
    if (now - drawn > 0.05) { drawn = now; draw(); }
  };
  return { update, busy: () => game.current === def };
}

// ---------- Rover arm: whoever has the lowest ID talks first ----------
export function busGame(garage: THREE.Group): Update {
  const shot: Shot = { stop: 'garage', wide: 9.4, eye: at(garage, 0, 2.9, 10.5), look: at(garage, 0, 2.7, 0), fov: 40, hint: '' };
  let playing = () => false; let pick: (x: number, y: number) => void = () => undefined;
  const board = holoBoard(garage, 'garage', 7.4, 3.5, () => playing(), (x, y) => pick(x, y), 1280); board.group.position.set(0, 2.9, 1.4);
  const WHO = ['base yaw', 'shoulder', 'elbow', 'wrist pitch', 'wrist roll', 'gripper', 'encoder', 'e-stop'];
  interface Frame { id: number; who: string; x: number; y: number; sent: number; tone: string }
  const LENGTH = 40; let left = LENGTH; let sent = 0; let clean = 0; let wait = 0; let shake = 0; let frames: Frame[] = [];
  const deal = () => {
    const many = Math.min(7, 3 + Math.floor(clean / 2)); const ids = new Set<number>(); while (ids.size < many) ids.add(clean > 3 && ids.size ? clamp([...ids][0] + Math.floor(Math.random() * 40) - 20, 1, 0x7ff) : 1 + Math.floor(Math.random() * 0x7fe));
    const columns = many > 4 ? 4 : many; const slots = Array.from({ length: many }, (_, i) => i).sort(() => Math.random() - 0.5);
    frames = [...ids].map((id, i) => { const slot = slots[i]; const row = Math.floor(slot / columns); const inRow = row ? many - columns : columns; return { id, who: id < 0x20 ? 'e-stop' : WHO[id % 7], x: board.W * (((slot % columns) + 0.5) / inRow), y: board.H * (many > 4 ? (row ? 0.76 : 0.4) : 0.55), sent: 0, tone: ['#46e0b0', '#7fb8ff', '#ffb04a', '#c79bff', '#ff7f9f'][(id * 3) % 5] }; });
  };
  const def: Game = {
    id: 'bus', title: 'Right of way', rule: 'On a CAN bus the lowest ID wins. Send the messages in that order.', shot, show: (score) => `${score} sent`, pads: [],
    ready: () => { left = LENGTH; sent = clean = 0; wait = shake = 0; deal(); board.group.visible = true; }, leave: () => { board.group.visible = false; }, peek: () => { const next = frames.filter((frame) => !frame.sent).sort((a, b) => a.id - b.id)[0]; return { at: next && wait <= 0 ? at(board.group, (next.x / board.W - 0.5) * 7.4, (0.5 - next.y / board.H) * 3.5, 0.01).toArray() : null }; }
  };
  launchers.bus = () => game.open(def); playing = () => game.on('bus');
  pick = (x, y) => {
    if (wait > 0) return;
    const waiting = frames.filter((frame) => !frame.sent); const hit = waiting.find((frame) => Math.abs(frame.x - x) < 145 && Math.abs(frame.y - y) < 95); if (!hit) return;
    if (waiting.every((frame) => frame.id >= hit.id)) { hit.sent = 0.001; sent += 1; sound.play('tick'); if (waiting.length === 1) { clean += 1; wait = 0.35; left = Math.min(LENGTH, left + 1); sound.play('servo'); } }
    else { shake = 0.4; left -= 2; sound.play('over'); }
  };
  const draw = (now: number) => {
    const { c, W, H } = board; c.clearRect(0, 0, W, H); c.fillStyle = shake > 0 ? 'rgba(46,10,14,0.9)' : 'rgba(8,12,24,0.88)'; c.beginPath(); c.roundRect(0, 0, W, H, 30); c.fill();
    c.strokeStyle = '#5b6b8f'; c.lineWidth = 5; [34, 58].forEach((y, k) => { c.beginPath(); for (let x = 30; x <= W - 30; x += 10) { const pulse = Math.sin(x * 0.045 - now * 9 + k * Math.PI) > 0.2 && wait > 0 ? 7 : 0; if (x === 30) c.moveTo(x, y); else c.lineTo(x, y + (k ? pulse : -pulse)); } c.stroke(); });
    frames.forEach((frame) => {
      const fly = smoothstep(0, 1, frame.sent); if (fly >= 1) return; const x = lerp(frame.x, W + 200, fly * fly) + (shake > 0 ? Math.sin(now * 70) * 6 : 0); const y = lerp(frame.y, 46, fly) + Math.sin(now * 2 + frame.id) * 4;
      c.globalAlpha = 1 - fly * 0.5; c.fillStyle = '#121b32'; c.beginPath(); c.roundRect(x - 140, y - 82, 280, 164, 18); c.fill(); c.strokeStyle = frame.tone; c.lineWidth = 6; c.stroke();
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffffff'; c.font = `800 84px ${display()}`; c.fillText(`0x${frame.id.toString(16).toUpperCase().padStart(3, '0')}`, x, y - 16); c.fillStyle = frame.tone; c.font = `800 36px ${display()}`; c.fillText(frame.who, x, y + 50); c.globalAlpha = 1;
    });
    board.flush();
  };
  let drawn = 0;
  return (now, dt) => {
    if (game.current !== def) return;
    if (game.phase === 'on') {
      left -= dt; shake = Math.max(0, shake - dt); frames.forEach((frame) => { if (frame.sent) frame.sent += dt * 3; });
      if (wait > 0) { wait -= dt; if (wait <= 0) deal(); }
      game.status(clockText(left), `${sent} sent`, left < 6);
      if (left <= 0) { const won = starsFor(sent, [14, 26, 36]); game.finish(sent, won, won === 3 ? 'No collisions, no retries. The arm never missed a beat.' : 'Compare the first digit, then the next. The bus does the same, bit by bit.'); }
    }
    if (now - drawn > 0.033) { drawn = now; draw(now); }
  };
}

// ---------- The Mars yard: slice the rocks as they're thrown ----------
export interface BladeRig { saber: THREE.Group; stand: THREE.Vector3; taken: boolean }
export function sliceGame(yard: THREE.Group, blade: BladeRig): Update {
  const [X, Z] = [blade.stand.x, blade.stand.z + 2.4]; const shot: Shot = { stop: 'mars', wide: 8.2, eye: at(yard, X, 3.0, Z + 8.4), look: at(yard, X, 2.75, Z), fov: 46, hint: '' };
  const G = 6.2; const LENGTH = 45; const stage = new THREE.Group(); stage.visible = false; yard.add(stage); const sparks = burster(stage, 420, 0.17, 7);
  // One stone, cut in two once; every rock thrown is a copy, turned so the cut follows the swing.
  const whole = new THREE.IcosahedronGeometry(1, 5); { const p = whole.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i += 1) { const [a, b, c] = [p.getX(i), p.getY(i), p.getZ(i)]; const s = 0.72 + fbm(a * 1.3 + 9, b * 1.3 + c * 1.8 + 9, 4) * 0.56; p.setXYZ(i, a * s, b * s, c * s); } }
  const grainOf = (g: THREE.BufferGeometry) => { const p = g.attributes.position; const tone = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i += 1) tone.fill(0.62 + fbm(p.getX(i) * 4 + 30, p.getY(i) * 4 + p.getZ(i) * 3 + 30, 3) * 0.75, i * 3, i * 3 + 3); g.setAttribute('color', new THREE.BufferAttribute(tone, 3)); };
  const half = (sign: number) => { const g = whole.clone(); const p = g.attributes.position as THREE.BufferAttribute; const cut = new Float32Array(p.count); grainOf(g); for (let i = 0; i < p.count; i += 1) if (p.getY(i) * sign < 0) { p.setY(i, 0); cut[i] = 1; } g.setAttribute('aCut', new THREE.BufferAttribute(cut, 1)); g.computeVertexNormals(); return g; };
  const halves = [half(1), half(-1)]; grainOf(whole); whole.setAttribute('aCut', new THREE.BufferAttribute(new Float32Array(whole.attributes.position.count), 1)); whole.computeVertexNormals();
  const cone = new THREE.ConeGeometry(0.42, 1.05, 24); const orange = paint('#ff6a1f', { roughness: 0.5 }); const white = paint('#ffffff', { roughness: 0.4 });
  type Kind = 'rock' | 'geode' | 'cone';
  const pool = Array.from({ length: 14 }, () => {
    const hot = { value: 0 }; const skin = new THREE.MeshStandardMaterial({ color: '#b5683f', vertexColors: true, roughness: 0.85 }); const inner = { value: new THREE.Color() };
    skin.onBeforeCompile = (shader) => { shader.uniforms.uHot = hot; shader.uniforms.uInner = inner; shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float aCut; varying float vCut;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCut = aCut;'); shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uHot; uniform vec3 uInner; varying float vCut;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uInner * (0.25 + uHot * 2.4) * smoothstep(0.55, 1.0, vCut) + vec3(0.9, 0.75, 0.62) * pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0) * 0.35;'); };
    const group = new THREE.Group(); group.visible = false; const body = new THREE.Mesh(whole, skin); const pieces = halves.map((g) => new THREE.Mesh(g, skin)); const marker = new THREE.Group(); marker.add(new THREE.Mesh(cone, orange)); const band = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.26, 0.2, 24), white); band.position.y = 0.05; marker.add(band); const foot = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.07, 0.9), orange); foot.position.y = -0.55; marker.add(foot);
    group.add(body, ...pieces, marker); group.traverse((part) => { part.castShadow = true; }); stage.add(group);
    return { group, body, pieces, marker, skin, hot, inner, kind: 'rock' as Kind, size: 0.5, p: new THREE.Vector2(), v: new THREE.Vector2(), spin: new THREE.Vector3(), cut: -1, side: new THREE.Vector2(), live: false };
  });
  // The blade's track through the air.
  const TRAIL = 18; const ribbon = new THREE.BufferGeometry(); const strip = new Float32Array(TRAIL * 2 * 3); const fade = new Float32Array(TRAIL * 2 * 3); ribbon.setAttribute('position', new THREE.BufferAttribute(strip, 3)); ribbon.setAttribute('color', new THREE.BufferAttribute(fade, 3));
  ribbon.setIndex(Array.from({ length: TRAIL - 1 }, (_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2]).flat()); const streak = new THREE.Mesh(ribbon, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false })); streak.frustumCulled = false; stage.add(streak);
  const trail = Array.from({ length: TRAIL }, () => new THREE.Vector2(X, 2)); const tip = new THREE.Vector2(X, 2.4); const was = new THREE.Vector2(X, 2.4);
  let left = LENGTH; let score = 0; let cuts = 0; let combo = 0; let comboAt = -9; let clock = 0; let throwAt = 0; let stamp = -1; let hurt = 0; let bestCombo = 0;
  const def: Game = {
    id: 'slice', title: 'Rock cutter', rule: 'Sweep the blade through the rocks. Geodes are worth five. Leave the cones alone.', shot, show: (points) => `${points} points`,
    ready: () => { left = LENGTH; score = cuts = combo = bestCombo = 0; clock = 0; throwAt = 0.2; hurt = 0; pool.forEach((rock) => { rock.live = false; rock.group.visible = false; }); stage.visible = true; blade.taken = true; stamp = cursor.stamp; tip.set(X, 2.4); was.copy(tip); trail.forEach((t) => t.copy(tip)); },
    leave: () => { stage.visible = false; blade.taken = false; }, peek: () => ({ score, rocks: pool.filter((rock) => rock.live && rock.cut < 0).map((rock) => ({ kind: rock.kind, size: rock.size, at: at(yard, rock.p.x, rock.p.y, Z).toArray() })) })
  };
  launchers.slice = () => game.open(def);
  const catcher = hitbox(26, 14, 0.1, X, 3, Z); yard.add(catcher); hotspots.push({ target: catcher, stop: 'mars', label: () => 'Swing', bare: true, ready: () => game.current === def, drag: { move: () => undefined } });
  const plane = new THREE.Plane(); const outward = new THREE.Vector3(); const spot = new THREE.Vector3(); const turn = new THREE.Quaternion(); const UP = new THREE.Vector3(0, 1, 0); const lean = new THREE.Vector3();
  const toss = () => {
    const rock = pool.find((entry) => !entry.live); if (!rock) return;
    const r = Math.random(); rock.kind = r < 0.1 ? 'geode' : r < 0.1 + Math.min(0.2, clock * 0.006) ? 'cone' : 'rock'; rock.size = rock.kind === 'cone' ? 1 : 0.42 + Math.random() * 0.3; rock.live = true; rock.cut = -1; rock.hot.value = 0;
    const x = (Math.random() - 0.5) * 6.4; const peak = 3.1 + Math.random() * 1.9; rock.p.set(X + x, -0.9); rock.v.set(-x * (0.15 + Math.random() * 0.35), Math.sqrt(2 * G * (peak + 0.9))); rock.spin.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(6);
    rock.body.visible = rock.kind !== 'cone'; rock.marker.visible = rock.kind === 'cone'; rock.pieces.forEach((piece) => { piece.visible = false; piece.position.set(0, 0, 0); piece.rotation.set(0, 0, 0); });
    rock.skin.color.set(rock.kind === 'geode' ? '#e8b36a' : ['#d9bd95', '#9dabc0', '#dd9468'][Math.floor(Math.random() * 3)]); rock.inner.value.set(rock.kind === 'geode' ? '#9b5cff' : '#ff5a1a'); rock.group.visible = true; rock.group.scale.setScalar(rock.size); rock.group.rotation.set(Math.random() * 6, Math.random() * 6, 0);
  };
  const strike = (rock: (typeof pool)[number], along: THREE.Vector2, now: number) => {
    rock.cut = 0; rock.hot.value = 1; const angle = Math.atan2(along.y, along.x); rock.group.rotation.set(0, 0, angle); rock.side.set(-Math.sin(angle), Math.cos(angle));
    if (rock.kind === 'cone') { score = Math.max(0, score - 4); hurt = 0.5; combo = 0; rock.v.x += along.x * 0.02; sound.play('smash'); sparks.throw(rock.p.x, rock.p.y, Z, 30, 4, '#ff6a1f'); rock.marker.visible = true; return; }
    rock.body.visible = false; rock.pieces.forEach((piece) => { piece.visible = true; });
    combo = now - comboAt < 0.4 ? combo + 1 : 1; comboAt = now; bestCombo = Math.max(bestCombo, combo); cuts += 1; score += (rock.kind === 'geode' ? 5 : 1) + (combo > 1 ? combo - 1 : 0);
    sound.play('slice'); sparks.throw(rock.p.x, rock.p.y, Z + 0.1, rock.kind === 'geode' ? 70 : 34, 4.4, rock.kind === 'geode' ? '#b98aff' : '#ff9a3c', 0.3, 0.7);
  };
  return (now, dt) => {
    if (game.current !== def) return;
    if (stamp !== cursor.stamp) { stamp = cursor.stamp; yard.updateWorldMatrix(true, false); outward.set(0, 0, 1).transformDirection(yard.matrixWorld); spot.set(X, 0, Z).applyMatrix4(yard.matrixWorld); plane.setFromNormalAndCoplanarPoint(outward, spot); if (cursor.ray.intersectPlane(plane, spot)) { yard.worldToLocal(spot); tip.set(clamp(spot.x, X - 7, X + 7), clamp(spot.y, 0.1, 6.4)); } }
    const along = new THREE.Vector2().subVectors(tip, was); const pace = along.length() / Math.max(dt, 0.004);
    // The blade reaches from the visitor's hand, low in front, to wherever they point.
    lean.set(tip.x - (X + (tip.x - X) * 0.25), tip.y + 0.7, -1.5).normalize(); turn.setFromUnitVectors(UP, lean); blade.saber.quaternion.slerp(turn, 0.6); blade.saber.position.set(tip.x - blade.stand.x, tip.y, Z - blade.stand.z).addScaledVector(lean, -2.35);
    trail.pop(); trail.unshift(tip.clone());
    trail.forEach((t, i) => { const ahead = trail[Math.max(0, i - 1)]; const behind = trail[Math.min(TRAIL - 1, i + 1)]; const dx = ahead.x - behind.x; const dy = ahead.y - behind.y; const l = Math.hypot(dx, dy) || 1; const k = 1 - i / (TRAIL - 1); const w = 0.13 * k * Math.min(1, l * 5); strip.set([t.x - (dy / l) * w, t.y + (dx / l) * w, Z, t.x + (dy / l) * w, t.y - (dx / l) * w, Z], i * 6); const g = k * k; fade.set([0.75 * g, 0.4 * g, 1.6 * g, 0.75 * g, 0.4 * g, 1.6 * g], i * 6); });
    ribbon.attributes.position.needsUpdate = ribbon.attributes.color.needsUpdate = true;
    sparks.update(dt); hurt = Math.max(0, hurt - dt);
    if (game.phase === 'on') {
      clock += dt; left -= dt; throwAt -= dt;
      if (throwAt <= 0 && left > 1.2) { const many = clock > 12 && Math.random() < 0.35 ? (clock > 28 ? 3 : 2) : 1; for (let i = 0; i < many; i += 1) toss(); throwAt = 1.0 - Math.min(0.5, clock * 0.012) + Math.random() * 0.25; }
      if (pace > 3) pool.forEach((rock) => { if (!rock.live || rock.cut >= 0) return; const d2 = along.lengthSq() || 1; const t = clamp(((rock.p.x - was.x) * along.x + (rock.p.y - was.y) * along.y) / d2); if (Math.hypot(was.x + along.x * t - rock.p.x, was.y + along.y * t - rock.p.y) < (rock.kind === 'cone' ? 0.42 : rock.size * 1.05)) strike(rock, along, now); });
      game.status(clockText(left), combo > 1 && now - comboAt < 0.9 ? `${score}, combo ×${combo}` : String(score), left < 6 || hurt > 0);
      if (left <= 0) { const won = starsFor(score, [22, 45, 70]); game.finish(score, won, `${cuts} rocks cut, best combo ×${bestCombo}. The blade is an illustration; nobody has built one.`); }
    }
    was.copy(tip);
    pool.forEach((rock) => {
      if (!rock.live) return;
      rock.v.y -= G * dt; rock.p.addScaledVector(rock.v, dt); rock.group.position.set(rock.p.x, rock.p.y, Z); rock.hot.value *= Math.exp(-dt * 1.6);
      if (rock.cut < 0) { rock.group.rotation.x += rock.spin.x * dt; rock.group.rotation.y += rock.spin.y * dt; rock.group.rotation.z += rock.spin.z * dt; }
      else { rock.cut += dt; if (rock.kind !== 'cone') rock.pieces.forEach((piece, i) => { const s = i ? -1 : 1; piece.position.y += s * dt * 3.2; piece.rotation.x += s * dt * 2.4; piece.rotation.z += s * dt * 1.3; }); else rock.group.rotation.z += dt * 14; }
      if (rock.p.y < -1.6 && rock.v.y < 0) { rock.live = false; rock.group.visible = false; }
    });
  };
}
