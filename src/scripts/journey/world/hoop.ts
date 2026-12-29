// A shoot-around on the driveway: five spots, two balls at each, the second worth double. Real
// ball flight, a real rim and a real backboard; the only control is how long you hold.
import * as THREE from 'three';
import { closeup, type Shot } from '../closeup';
import { game, launchers, type Game } from '../game';
import { hitbox, hotspots } from '../play';
import { sound } from '../sound';
import { clamp, lerp, seeded } from '../util';
import { burster } from './games';
import type { Interaction } from './sites';

const RIM = new THREE.Vector3(2.2, 3.26, 4.6); const HOLE = 0.23; const BALL = 0.119; const BOARD = 4.347; // as dress.ts hangs them
const SPOTS: [number, number][] = [[-0.4, 6.9], [0.7, 8.3], [2.2, 8.9], [3.4, 8.3], [4.3, 7.1]];
const RISE = (56 * Math.PI) / 180; const SOFT = 5.5; const HARD = 8.9; const G = 9.81;

function leather(money: boolean) {
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 256; const c = canvas.getContext('2d')!; const random = seeded(9);
  if (money) ['#0b4fd6', '#ffc800', '#0b4fd6', '#ffc800'].forEach((tone, i) => { c.fillStyle = tone; c.fillRect(i * 128, 0, 128, 256); }); else { c.fillStyle = '#e2661a'; c.fillRect(0, 0, 512, 256); }
  for (let i = 0; i < 5200; i += 1) { c.fillStyle = random() < 0.5 ? 'rgba(0,0,0,0.1)' : 'rgba(255,255,255,0.08)'; c.fillRect(random() * 512, random() * 256, 2, 2); }
  c.strokeStyle = '#1a0f0a'; c.lineWidth = 5; [0, 128, 256, 384, 512].forEach((x) => { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 256); c.stroke(); }); c.beginPath(); c.moveTo(0, 128); c.lineTo(512, 128); c.stroke();
  [64, 320].forEach((x) => { c.beginPath(); c.ellipse(x, 128, 92, 74, 0, 0, 7); c.stroke(); });
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshStandardMaterial({ map, roughness: 0.62 });
}

export function driveway(house: THREE.Group): Interaction['update'] {
  const at = (x: number, y: number, z: number) => { house.updateWorldMatrix(true, false); return house.localToWorld(new THREE.Vector3(x, y, z)); };
  const skins = [leather(false), leather(true)]; const ball = new THREE.Mesh(new THREE.SphereGeometry(BALL, 28, 18), skins[0]); ball.castShadow = true; ball.visible = false; house.add(ball);
  // The way the ball would go if it left now: a line of dots, stopping short of the rim.
  const DOTS = 15; const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.032, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, toneMapped: false, fog: false }), DOTS); dots.visible = false; dots.frustumCulled = false; house.add(dots); const place = new THREE.Matrix4();
  const sparks = burster(house, 160, 0.1, 5);
  const eye = (k: number) => { const [x, z] = SPOTS[k]; const dx = x - RIM.x; const dz = z - RIM.z; const d = Math.hypot(dx, dz); return at(x + (dx / d) * 1.75 + 0.18, 1.98, z + (dz / d) * 1.75); };
  const shot: Shot = { stop: 'home', wide: 3.4, eye: eye(2), look: at(RIM.x, 2.72, RIM.z), fov: 44, hint: '' }; const stand = eye(0);
  let shotNo = 0; let score = 0; let made = 0; let hold = 0; let holding = false; let flying = -1; let touched = false; let counted = false; let rest = 0; const v = new THREE.Vector3(); const p = ball.position; const was = new THREE.Vector3(); const start = new THREE.Vector3(); const way = new THREE.Vector3();
  const BALLS = SPOTS.length * 2;
  const rack = () => { const k = Math.min(SPOTS.length - 1, shotNo >> 1); const [x, z] = SPOTS[k]; start.set(x, 2.02, z); p.copy(start); way.set(RIM.x - x, 0, RIM.z - z).normalize(); ball.material = skins[shotNo % 2]; ball.rotation.set(0, 0, 0); stand.copy(eye(k)); flying = -1; hold = 0; holding = false; touched = counted = false; rest = 0; };
  const speed = () => { const t = hold % 2; return lerp(SOFT, HARD, t < 1 ? t : 2 - t); };
  /** The speed that drops the ball through the middle from here. */
  const perfect = () => { const d = Math.hypot(RIM.x - start.x, RIM.z - start.z); return Math.sqrt((G * d * d) / (2 * Math.cos(RISE) ** 2 * (d * Math.tan(RISE) - (RIM.y - start.y)))) + 0.045; };
  // A good release is helped the rest of the way, or only a machine could make ten in a row.
  const release = () => { if (!holding || !game.on('hoop')) return; holding = false; p.copy(start); const best = perfect(); const off = speed() - best; const s = best + (Math.abs(off) < 0.1 ? off * 0.15 : Math.abs(off) < 0.24 ? off * 0.6 : off); v.copy(way).multiplyScalar(Math.cos(RISE) * s).setY(Math.sin(RISE) * s); flying = 0; sound.play('hop'); };
  const grip = () => { if (game.on('hoop') && flying < 0) { holding = true; hold = 0; } };
  const def: Game = {
    id: 'hoop', title: 'Driveway shootaround', rule: 'Hold to load the shot, let go to shoot. Every second ball counts double, and nothing but net is a bonus.', shot, show: (n) => `${n} points`, pads: [{ label: 'Hold to shoot', key: ' ', side: 'right' }],
    ready: () => { shotNo = score = made = 0; rack(); shot.eye.copy(stand); ball.visible = true; }, key: (name, down) => { if (name === ' ') { if (down) grip(); else release(); } }, leave: () => { ball.visible = dots.visible = false; holding = false; },
    peek: () => ({ flying, holding, speed: speed(), need: perfect(), shotNo, score, made })
  };
  launchers.hoop = () => game.open(def);
  const target = hitbox(1.5, 1.4, 0.9, RIM.x, 3.4, 4.5); house.add(target); hotspots.push({ target, stop: 'home', label: () => 'Shoot around', lift: 0.75, ready: () => !closeup.current, act: () => game.open(def) });
  const sheet = hitbox(30, 16, 0.1, RIM.x, 3, 4.2); house.add(sheet); hotspots.push({ target: sheet, stop: 'home', label: () => 'Shoot', bare: true, ready: () => game.current === def, drag: { start: grip, move: () => undefined, end: release } });

  const h = new THREE.Vector3(); const n = new THREE.Vector3();
  const fly = (dt: number) => {
    was.copy(p); v.y -= G * dt; p.addScaledVector(v, dt); ball.rotation.x -= dt * 9;
    // The rim is a thin ring: find its nearest point, and bounce off that.
    h.set(p.x - RIM.x, 0, p.z - RIM.z); const out = h.length(); if (out > 1e-4) { h.multiplyScalar(HOLE / out); n.set(p.x - RIM.x - h.x, p.y - RIM.y, p.z - RIM.z - h.z); const gap = n.length(); if (gap < BALL + 0.018) { n.divideScalar(gap); const into = v.dot(n); if (into < 0) { v.addScaledVector(n, -1.36 * into); if (into < -0.6) sound.play('tick'); touched = true; } p.addScaledVector(n, BALL + 0.018 - gap); } }
    if (p.z - BALL < BOARD && was.z - BALL >= BOARD - 0.12 && Math.abs(p.x - RIM.x) < 0.6 && p.y > 3.1 && p.y < 4.0 && v.z < 0) { p.z = BOARD + BALL; v.z *= -0.62; v.x *= 0.9; touched = true; sound.play('thud'); }
    if (p.z - BALL < 4.06 && v.z < 0) { p.z = 4.06 + BALL; v.z *= -0.45; }
    if (p.y < BALL + 0.09 && v.y < 0) { p.y = BALL + 0.09; v.y *= -0.66; v.x *= 0.8; v.z *= 0.8; if (v.y > 1) sound.play('thud'); }
    if (!counted && was.y >= RIM.y && p.y < RIM.y && Math.hypot(p.x - RIM.x, p.z - RIM.z) < HOLE - 0.03) {
      counted = true; made += 1; const worth = (touched ? 1 : 2) * (shotNo % 2 ? 2 : 1); score += worth; v.x *= 0.25; v.z *= 0.25; v.y *= 0.6; sound.play('cloth'); sound.play(touched ? 'eat' : 'rock'); sparks.throw(RIM.x, RIM.y - 0.15, RIM.z, touched ? 12 : 34, 1.7, shotNo % 2 ? '#ffc800' : '#ff8a3c', 0.8, 0.8);
    }
  };
  return (_time, dt) => {
    sparks.update(dt); if (game.current !== def) return;
    shot.eye.lerp(stand, 1 - Math.exp(-dt * 4.5)); const on = game.on('hoop');
    if (holding && on) hold += dt / 1.35;
    dots.visible = holding && on;
    if (dots.visible) { const s = speed(); const vy = Math.sin(RISE) * s; const vh = Math.cos(RISE) * s; for (let i = 0; i < DOTS; i += 1) { const t = 0.05 + i * 0.052; const size = 1 - i / (DOTS + 4); place.makeScale(size, size, size).setPosition(start.x + way.x * vh * t, start.y + vy * t - (G / 2) * t * t, start.z + way.z * vh * t); dots.setMatrixAt(i, place); } dots.instanceMatrix.needsUpdate = true; p.y = start.y - Math.min(0.1, (hold % 2) * 0.1); }
    if (flying >= 0) {
      flying += dt; for (let k = 0; k < 6; k += 1) fly(dt / 6);
      if (counted || p.y < 0.6 || flying > 3) rest += dt;
      if (rest > 0.55 || flying > 3.4) { shotNo += 1; if (shotNo >= BALLS) { flying = -1; if (on) game.finish(score, score >= 20 ? 3 : score >= 12 ? 2 : score >= 5 ? 1 : 0, made >= 8 ? 'Consistent beats boom-or-bust. I draft for that.' : made >= 4 ? 'Boom or bust. I’d take the steady one in fantasy.' : 'The ball’s still in the driveway if you want another go.'); shotNo = BALLS - 1; } else rack(); }
    }
    if (on) game.status(`Ball ${Math.min(BALLS, shotNo + 1)} of ${BALLS}`, `${score} points`, false);
  };
}
