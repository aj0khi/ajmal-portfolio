// Out on the Moon with the rover: a timed run round the crater rims against the ghost of your own
// best lap, and a soccer ball that takes its time coming down.
import * as THREE from 'three';
import type { createRover } from './actors/rover';
import type { Explore } from './explore';
import { clockText, game, launchers, type Game } from './game';
import { keep } from './keep';
import { sound } from './sound';
import { say } from './closeup';
import { clamp, lerp, smoothstep } from './util';
import { burster } from './world/games';
import type { createMoon } from './world/space';

type Moon = ReturnType<typeof createMoon>; type Rover = ReturnType<typeof createRover>;

export function createCraters(moon: Moon, rover: Rover, explore: Explore, setOut: () => void) {
  // ---------- The course: gates on open, level ground, once round the lander ----------
  const COUNT = 10; const gates: { x: number; z: number; y: number; turn: number; group: THREE.Group; glow: THREE.MeshBasicMaterial }[] = [];
  const course = new THREE.Group(); course.visible = false; moon.scene.add(course); const sparks = burster(moon.scene, 260, 0.32, 1.62);
  {
    const spots: { x: number; z: number }[] = [];
    for (let i = 0; i < COUNT; i += 1) {
      const a = (i / COUNT) * Math.PI * 2 + 0.5; let best = { x: 0, z: 0, cost: Infinity };
      for (let k = 0; k < 60; k += 1) { const r = 42 + ((i % 2) * 22) + (k % 8) * 5; const turn = a + (Math.floor(k / 8) - 3.5) * 0.045; const x = Math.cos(turn) * r; const z = Math.sin(turn) * r; const y = moon.surface(x, z); let rough = 0; for (let n = 0; n < 8; n += 1) rough = Math.max(rough, Math.abs(moon.surface(x + Math.cos(n * 0.785) * 5, z + Math.sin(n * 0.785) * 5) - y)); if (moon.solids.some((s) => Math.hypot(s.x - x, s.z - z) < s.r + 6)) rough += 9; if (rough < best.cost) best = { x, z, cost: rough }; }
      spots.push(best);
    }
    const post = new THREE.CylinderGeometry(0.09, 0.12, 5.4, 12).translate(0, 2.7, 0); const pole = new THREE.MeshStandardMaterial({ color: '#c9ccd0', metalness: 0.7, roughness: 0.35 });
    spots.forEach(({ x, z }, i) => {
      const next = spots[(i + 1) % COUNT]; const was = spots[(i + COUNT - 1) % COUNT]; const turn = Math.atan2(next.x - was.x, next.z - was.z); const y = moon.surface(x, z); const group = new THREE.Group(); group.position.set(x, y, z); group.rotation.y = turn;
      const glow = new THREE.MeshBasicMaterial({ color: '#ffb04a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
      [-3.6, 3.6].forEach((side) => { const p = new THREE.Mesh(post, pole); p.position.x = side; p.castShadow = true; group.add(p); const strip = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 4.6, 12).translate(0, 2.9, 0), glow); strip.position.x = side; group.add(strip); });
      const bar = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.13, 10, 48, Math.PI), glow); bar.position.y = 5.2; bar.scale.y = 0.34; group.add(bar); const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 60, 12, 1, true).translate(0, 36, 0), glow); beam.name = 'beam'; group.add(beam);
      course.add(group); gates.push({ x, z, y, turn, group, glow });
    });
  }
  // ---------- The ghost ----------
  type Step = [number, number, number, number, number]; // seconds, x, y, z, heading
  const spectre = new THREE.MeshBasicMaterial({ color: '#7fe0ff', transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending }); let ghost: THREE.Object3D | null = null; let best: Step[] = [];
  try { const saved = JSON.parse(keep.get('lap') ?? '[]') as Step[]; if (Array.isArray(saved) && saved.every((s) => Array.isArray(s) && s.length === 5 && s.every(Number.isFinite))) best = saved; } catch { best = []; }
  const summon = () => { if (ghost || best.length < 4) return; ghost = rover.object.clone(true); const drop: THREE.Object3D[] = []; ghost.traverse((part) => { const mesh = part as THREE.Mesh; if (mesh.isMesh && !mesh.userData.ghost) { mesh.material = spectre; mesh.castShadow = false; } else if ((part as THREE.Light).isLight || mesh.userData.ghost) drop.push(part); }); drop.forEach((part) => part.removeFromParent()); moon.scene.add(ghost); };
  let time = 0; let at = 0; let lap: Step[] = []; let since = 0; let k = 0;
  const heading = new THREE.Vector3();
  const def: Game = {
    id: 'craters', title: 'Crater run', rule: 'Ten gates, once round. Arrows drive, Shift is faster, Space hops the rims.', low: true, show: clockText,
    ready: () => {
      setOut(); const first = gates[0]; explore.put(first.x - Math.sin(first.turn) * 13, first.z - Math.cos(first.turn) * 13, first.turn); explore.locked = true;
      time = at = since = k = 0; lap = []; course.visible = true; summon(); if (ghost) ghost.visible = best.length > 3;
    },
    go: () => { explore.locked = false; },
    key: (name, down) => { if (name === ' ') { if (down) explore.hop(); } else explore.key(name, down); },
    leave: () => { course.visible = false; explore.locked = false; explore.release(); if (ghost) ghost.visible = false; },
    peek: () => ({ gate: gates[Math.min(at, COUNT - 1)] && [gates[Math.min(at, COUNT - 1)].x, gates[Math.min(at, COUNT - 1)].z], at, p: explore.position.toArray(), h: heading.toArray() })
  };
  launchers.craters = () => game.open(def);

  // ---------- The ball, and somewhere to put it ----------
  const R = 1.5; const ball = new THREE.Group(); const p = new THREE.Vector3(); const v = new THREE.Vector3(); const spin = new THREE.Vector3(); let goals = 0; let scoredAt = -9;
  {
    const skin = new THREE.IcosahedronGeometry(R, 14); const tones: number[] = []; const patches = new THREE.IcosahedronGeometry(1, 0).attributes.position as THREE.BufferAttribute; const a = new THREE.Vector3(); const b = new THREE.Vector3();
    for (let i = 0; i < skin.attributes.position.count; i += 1) { a.fromBufferAttribute(skin.attributes.position, i).normalize(); let near = 0; for (let n = 0; n < patches.count; n += 1) near = Math.max(near, a.dot(b.fromBufferAttribute(patches, n).normalize())); const t = near > 0.93 ? 0.03 : near > 0.918 ? 0.35 : 0.95; tones.push(t, t, t); }
    skin.setAttribute('color', new THREE.Float32BufferAttribute(tones, 3)); skin.computeVertexNormals(); const mesh = new THREE.Mesh(skin, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 })); mesh.castShadow = mesh.receiveShadow = true; ball.add(mesh); moon.scene.add(ball);
  }
  const net = new THREE.Vector3(24, 0, -14); net.y = moon.surface(net.x, net.z); const face = Math.atan2(-(net.x - 12), 14); // the goal, facing back toward the paving
  { const frame = new THREE.Group(); const white = new THREE.MeshStandardMaterial({ color: '#f3f1ea', roughness: 0.4 }); const tube = (l: number, x: number, y: number, z: number, flat: boolean) => { const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, l, 14), white); bar.position.set(x, y, z); if (flat) bar.rotation.z = Math.PI / 2; bar.castShadow = true; frame.add(bar); }; tube(5, -5, 2.5, 0, false); tube(5, 5, 2.5, 0, false); tube(10.2, 0, 5, 0, true); const lines: number[] = []; for (let x = -5; x <= 5; x += 0.5) lines.push(x, 5, 0, x, 0, -2.6); for (let y = 0; y <= 5; y += 0.5) lines.push(-5, y, -2.6 * (1 - y / 5), 5, y, -2.6 * (1 - y / 5)); const cord = new THREE.BufferGeometry(); cord.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3)); frame.add(new THREE.LineSegments(cord, new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.4 }))); frame.position.copy(net); frame.rotation.y = face; moon.scene.add(frame); }
  const place = () => { p.set(net.x + Math.sin(face) * 15, 0, net.z + Math.cos(face) * 15); p.y = moon.surface(p.x, p.z) + R; v.set(0, 0, 0); };
  place();
  const local = new THREE.Vector3(); const side = new THREE.Vector3(); const UP = new THREE.Vector3(0, 1, 0);
  const roll = (dt: number, now: number) => {
    const dx = p.x - explore.position.x; const dy = p.y - (explore.position.y + 0.9); const dz = p.z - explore.position.z; const d = Math.hypot(dx, dy, dz) || 1;
    if (d < R + 1.35) { const [nx, ny, nz] = [dx / d, dy / d, dz / d]; p.addScaledVector(local.set(nx, ny, nz), R + 1.35 - d); const into = (explore.velocity.x - v.x) * nx + (explore.velocity.y - v.y) * ny + (explore.velocity.z - v.z) * nz; if (into > 0) { v.x += nx * into * 1.55; v.z += nz * into * 1.55; v.y += Math.max(0, ny) * into * 1.2 + into * 0.34; if (into > 1.2) sound.play('kick'); } }
    v.y -= 1.62 * dt; p.addScaledVector(v, dt); const floor = moon.surface(p.x, p.z) + R;
    if (p.y < floor) { p.y = floor; const e = 0.7; const s = 1.2; side.set(moon.surface(p.x - s, p.z) - moon.surface(p.x + s, p.z), 2 * s, moon.surface(p.x, p.z - s) - moon.surface(p.x, p.z + s)).normalize(); const vn = v.dot(side); if (vn < 0) v.addScaledVector(side, -vn * (1 + (vn < -0.6 ? e : 0))); const drag = Math.exp(-dt * 0.42); v.x *= drag; v.z *= drag; }
    spin.set(v.z, 0, -v.x); const turning = spin.length(); if (turning > 0.02) ball.rotateOnWorldAxis(spin.divideScalar(turning), (turning * dt) / R); ball.position.copy(p);
    local.copy(p).sub(net).applyAxisAngle(UP, -face);
    if (now - scoredAt > 4 && local.z < -0.3 && local.z > -3 && Math.abs(local.x) < 4.6 && local.y < 4.8) { goals += 1; scoredAt = now; sound.play('cheer'); sparks.throw(p.x, p.y, p.z, 120, 6, '#ffcf85', 0.8, 2.2); say(goals === 1 ? 'Goal. A sixth of the gravity, six times the hang time.' : `Goal number ${goals} on the Moon.`); setTimeout(place, 2600); }
    if (Math.hypot(p.x, p.z) > 170) place();
  };
  return {
    /** The next gate, for the marker on screen. */
    get next() { return game.current === def ? gates[Math.min(at, COUNT - 1)] : null; },
    update(dt: number, now: number) {
      sparks.update(dt); roll(dt, now); if (game.current !== def) return;
      gates.forEach((gate, i) => { const live = i === at; gate.glow.color.set(i < at ? '#2f6f5c' : live ? '#ffb04a' : '#5f6f9a'); gate.glow.opacity = live ? 0.75 + 0.25 * Math.sin(now * 6) : i < at ? 0.25 : 0.4; gate.group.getObjectByName('beam')!.visible = live; });
      if (ghost && best.length > 3) {
        while (k < best.length - 2 && best[k + 1][0] < time) k += 1; const [a, b] = [best[k], best[k + 1]]; const t = clamp((time - a[0]) / Math.max(0.01, b[0] - a[0]));
        ghost.position.set(lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3], b[3], t)); let swing = b[4] - a[4]; swing -= Math.round(swing / (Math.PI * 2)) * Math.PI * 2; ghost.rotation.set(0, a[4] + swing * t, 0); spectre.opacity = 0.2 * smoothstep(2, 9, ghost.position.distanceTo(explore.position)) + 0.05;
      }
      if (game.phase !== 'on') return;
      time += dt; since += dt; if (since > 0.12) { since = 0; heading.set(0, 0, 1).applyQuaternion(rover.object.quaternion); lap.push([+time.toFixed(2), +explore.position.x.toFixed(1), +explore.position.y.toFixed(1), +explore.position.z.toFixed(1), +Math.atan2(heading.x, heading.z).toFixed(2)]); }
      const gate = gates[at]; if (Math.hypot(explore.position.x - gate.x, explore.position.z - gate.z) < 4.4) { at += 1; sound.play(at === COUNT ? 'win' : 'grab'); sparks.throw(gate.x, gate.y + 2.6, gate.z, 60, 5, '#ffcf85', 0.5, 1.4); }
      game.status(clockText(time), `Gate ${Math.min(at + 1, COUNT)} of ${COUNT}`);
      if (at >= COUNT) { const was = best.length ? best[best.length - 1][0] : Infinity; if (time < was) { best = lap; keep.set('lap', JSON.stringify(lap)); } game.finish(time, time < 42 ? 3 : time < 58 ? 2 : 1, Number.isFinite(was) ? (time < was ? `${(was - time).toFixed(1)} s faster than your ghost.` : `${(time - was).toFixed(1)} s behind your ghost.`) : 'That lap is your ghost now. Come back and beat it.'); }
      else if (time > 240) game.finish(time, 0, 'The ghost got bored. Follow the tall amber beam.');
    }
  };
}
