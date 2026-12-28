// Land it yourself. Three marked sites near the south pole, each measured on this terrain the way
// SouthPoint compares real ones: how steep it is, how much of the sun's circuit reaches it, and
// how clearly it sees Earth. Pick one, then bring the rocket down on its engine in lunar gravity.
import * as THREE from 'three';
import { game, launchers, type Game } from './game';
import { sound } from './sound';
import { clamp, display, lerp, smoothstep } from './util';
import { burster } from './world/games';
import type { createMoon } from './world/space';

type Moon = ReturnType<typeof createMoon>;
const G = 1.62; const PUSH = 4.1; const BURN = 30; // seconds of full thrust in the tanks
interface Site { name: string; x: number; z: number; y: number; slope: number; sun: number; earth: number; worth: number; tint: string }

export function createLander(moon: Moon, still: boolean, open: () => void) {
  const EARTH = new THREE.Vector3(-150, 92, -430);
  // Walks out across the ground from a spot and says whether a ray at this angle clears it.
  const clears = (x: number, y: number, z: number, dx: number, dz: number, rise: number) => { for (let s = 4; s < 150; s += 4) if (moon.surface(clamp(x + dx * s, -240, 240), clamp(z + dz * s, -240, 240)) > y + 2 + rise * s) return false; return true; };
  const survey = (name: string, x: number, z: number, tint: string): Site => {
    const y = moon.surface(x, z); let steep = 0;
    for (let i = 0; i < 8; i += 1) { const a = (i / 8) * Math.PI * 2; steep += Math.abs(moon.surface(x + Math.cos(a) * 5, z + Math.sin(a) * 5) - y) / 5; }
    const slope = THREE.MathUtils.radToDeg(Math.atan(steep / 8)); let lit = 0; for (let i = 0; i < 36; i += 1) { const a = (i / 36) * Math.PI * 2; if (clears(x, y, z, Math.cos(a), Math.sin(a), 0.03)) lit += 1; }
    const way = Math.atan2(EARTH.z - z, EARTH.x - x); let seen = 0; for (let i = 0; i < 7; i += 1) if (clears(x, y, z, Math.cos(way + (i - 3) * 0.03), Math.sin(way + (i - 3) * 0.03), 0.02 + i * 0.012)) seen += 1;
    const sun = lit / 36; const earth = seen / 7; return { name, x, z, y, slope, sun, earth, worth: clamp(1 - slope / 14) * 0.4 + sun * 0.35 + earth * 0.25, tint };
  };
  // Of many spots on the ground, a good one, a middling one and a poor one, well apart.
  let sites: Site[] = [];
  const find = () => {
    const spots: Site[] = []; for (let i = 0; i < 70; i += 1) { const a = (i * 2.399) % 6.283; const r = 48 + (i % 10) * 7; const x = Math.cos(a) * r; const z = Math.sin(a) * r; if (moon.road.nearest(x, z).distance > 14) spots.push(survey('', x, z, '')); }
    spots.sort((p, q) => q.worth - p.worth); const pick: Site[] = [];
    [0, 0.38, 0.72].forEach((share) => { for (let i = Math.floor(share * spots.length); i < spots.length; i += 1) { const s = spots[i]; if (s.slope < 12 && pick.every((p) => { const d = Math.hypot(p.x - s.x, p.z - s.z); return d > 30 && d < 95; })) { pick.push(s); return; } } });
    // Named left to right as flown in on, so the letters give nothing away.
    sites = pick.sort((p, q) => Math.atan2(p.z, p.x) - Math.atan2(q.z, q.x)).map((s, i) => ({ ...s, name: 'ABC'[i], tint: ['#7fd0ff', '#ffb04a', '#c79bff'][i] }));
  };

  const stage = new THREE.Group(); stage.visible = false; moon.scene.add(stage); const debris = burster(moon.scene, 420, 1.5, 1.6, false);
  const marks: { sign: THREE.Sprite; beam: THREE.Mesh; ring: THREE.Mesh }[] = [];
  const build = () => {
    find();
    sites.forEach((site) => {
      const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 300; const c = canvas.getContext('2d')!; const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
      const letter = () => {
        c.clearRect(0, 0, 512, 300); c.fillStyle = 'rgba(8,12,24,0.88)'; c.beginPath(); c.roundRect(4, 4, 504, 292, 26); c.fill(); c.strokeStyle = site.tint; c.lineWidth = 6; c.stroke(); c.textBaseline = 'middle'; c.textAlign = 'center'; c.fillStyle = site.tint; c.font = `800 190px ${display()}`; c.fillText(site.name, 104, 158);
        c.textAlign = 'left'; c.font = `800 52px ${display()}`; c.fillStyle = '#ffffff'; [`Slope ${site.slope.toFixed(1)}°`, `Sun ${Math.round(site.sun * 100)}%`, `Earth ${Math.round(site.earth * 100)}%`].forEach((text, i) => c.fillText(text, 208, 76 + i * 74)); map.needsUpdate = true;
      };
      letter(); document.fonts?.ready.then(letter, () => undefined);
      const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, toneMapped: false })); sign.scale.set(17, 10, 1); sign.position.set(site.x, site.y + 26, site.z);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 20, 16, 1, true).translate(0, 10, 0), new THREE.MeshBasicMaterial({ color: site.tint, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false })); beam.position.set(site.x, site.y, site.z);
      // The ring lies on the ground, dips and all.
      const hoop = new THREE.RingGeometry(7.4, 8.2, 72, 1).rotateX(-Math.PI / 2); const p = hoop.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i += 1) p.setY(i, moon.surface(p.getX(i) + site.x, p.getZ(i) + site.z) - site.y + 0.18);
      const ring = new THREE.Mesh(hoop, new THREE.MeshBasicMaterial({ color: site.tint, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false })); ring.position.set(site.x, site.y, site.z);
      stage.add(sign, beam, ring); marks.push({ sign, beam, ring });
    });
  };
  // Where the rocket would come down if it stopped drifting now.
  const drop = new THREE.Mesh(new THREE.RingGeometry(1.6, 2.1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, depthTest: false, depthWrite: false, toneMapped: false })); drop.renderOrder = 5; stage.add(drop);

  const at = new THREE.Vector3(); const v = new THREE.Vector3(); const forward = new THREE.Vector3(); const right = new THREE.Vector3(); const lean = new THREE.Vector2(); const up = new THREE.Vector3(); const eye = new THREE.Vector3(); const look = new THREE.Vector3(); const want = new THREE.Vector3(); const turn = new THREE.Quaternion(); const yaw = new THREE.Quaternion(); const UP = new THREE.Vector3(0, 1, 0);
  const keys = new Set<string>(); let fuel = 1; let thrust = 0; let landed = 0; let crashed = false; let shake = 0; let active = false; let settled = 0;
  const state = { get active() { return active; }, at, turn, eye, look, fov: 50, thrust: 0, dust: 0, height: 0, site: null as Site | null };
  const def: Game = {
    id: 'land', title: 'Land it yourself', rule: 'Compare the sites, pick one, set down gently. Arrows lean, Space burns.', show: (score) => `${Math.round(score)} of 100`,
    pads: [{ label: 'Left', key: 'a', side: 'left' }, { label: 'Right', key: 'd', side: 'left' }, { label: 'Fwd', key: 'w', side: 'left' }, { label: 'Back', key: 's', side: 'left' }, { label: 'Burn', key: ' ', side: 'right' }],
    ready: () => {
      if (!sites.length) build(); const cx = sites.reduce((s, p) => s + p.x, 0) / sites.length; const cz = sites.reduce((s, p) => s + p.z, 0) / sites.length;
      // Come in from the far side, with all three laid out ahead and Earth beyond them.
      forward.set(EARTH.x - cx, 0, EARTH.z - cz).normalize(); right.set(-forward.z, 0, forward.x);
      at.set(cx, 0, cz).addScaledVector(forward, -46); at.y = 104; v.copy(forward).multiplyScalar(4).setY(-3); lean.set(0, 0); keys.clear(); fuel = 1; thrust = landed = shake = settled = 0; crashed = false; state.site = null; active = true; stage.visible = true; open();
      eye.copy(at).addScaledVector(forward, -58).setY(at.y + 26); look.copy(at).addScaledVector(forward, 30).setY(at.y - 34);
    },
    key: (name, down) => { const key = ({ arrowleft: 'a', arrowright: 'd', arrowup: 'w', arrowdown: 's' } as Record<string, string>)[name] ?? name; if (down) keys.add(key); else keys.delete(key); },
    leave: () => { active = false; stage.visible = false; keys.clear(); moon.focus(0, 0); dispatchEvent(new CustomEvent('journey:landed')); },
    peek: () => ({ at: at.toArray(), v: v.toArray(), forward: forward.toArray(), right: right.toArray(), height: state.height, fuel, sites })
  };
  launchers.land = () => game.open(def);
  const touch = () => {
    const speed = -v.y; const drift = Math.hypot(v.x, v.z); const tilt = lean.length(); const near = sites.map((site) => ({ site, d: Math.hypot(at.x - site.x, at.z - site.z) })).sort((p, q) => p.d - q.d)[0];
    const here = survey('', at.x, at.z, ''); crashed = speed > 5.2 || drift > 4 || tilt > 0.3 || here.slope > 16; landed = 0.001; settled = 0;
    if (crashed) { shake = 1; sound.play('smash'); debris.throw(at.x, at.y + 2, at.z, 260, 17, '#c9c3b8', 0.9, 4.5); debris.throw(at.x, at.y + 4, at.z, 90, 13, '#ff9a4a', 0.8, 1.6); game.finish(0, 0, here.slope > 16 && speed <= 5.2 ? `Too steep. A ${Math.round(here.slope)}° slope tipped it over.` : speed > 5.2 ? `Down at ${speed.toFixed(1)} m/s. Under 3 is gentle.` : 'Still sliding sideways. Kill the drift first.'); return; }
    shake = speed * 0.06; sound.play('thud'); const on = near.d < 9 ? near.site : null; state.site = on;
    const soft = clamp(1.15 - speed / 4.6) * 36; const spot = on ? clamp(1.1 - near.d / 10) * 18 : 0; const worth = (on?.worth ?? here.worth * 0.5) * 36; const spare = fuel * 10; const score = Math.min(100, soft + spot + worth + spare);
    const top = [...sites].sort((p, q) => q.worth - p.worth)[0];
    game.finish(score, score >= 80 ? 3 : score >= 62 ? 2 : 1, on ? (on === top ? `Site ${on.name} at ${speed.toFixed(1)} m/s. The best of the three, too.` : `Site ${on.name} at ${speed.toFixed(1)} m/s. Site ${top.name} had better sun, slope and view.`) : `Down safely at ${speed.toFixed(1)} m/s, but off the marked sites.`);
  };
  return Object.assign(state, {
    game: def,
    step(dt: number, time: number) {
      debris.update(dt);
      const flying = game.phase === 'on' && !landed; const floor = moon.surface(at.x, at.z); state.height = Math.max(0, at.y - floor);
      if (flying) {
        const burn = keys.has(' ') && fuel > 0 ? 1 : 0; thrust += (burn - thrust) * (1 - Math.exp(-dt * 7)); fuel = Math.max(0, fuel - (thrust * dt) / BURN);
        lean.x += (((keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0)) * 0.36 - lean.x) * (1 - Math.exp(-dt * 2.6)); lean.y += (((keys.has('w') ? 1 : 0) - (keys.has('s') ? 1 : 0)) * 0.36 - lean.y) * (1 - Math.exp(-dt * 2.6));
        up.copy(UP).addScaledVector(right, Math.tan(lean.x)).addScaledVector(forward, Math.tan(lean.y)).normalize();
        v.addScaledVector(up, thrust * PUSH * dt); v.y -= G * dt;
        // Small thrusters steer too: a lean pushes sideways a little even with the engine off, and hands-off it steadies.
        v.addScaledVector(right, lean.x * 3.4 * dt).addScaledVector(forward, lean.y * 3.4 * dt); const steady = Math.exp(-dt * (keys.has('a') || keys.has('d') || keys.has('w') || keys.has('s') ? 0.05 : 0.42)); v.x *= steady; v.z *= steady;
        at.addScaledVector(v, dt); const out = Math.hypot(at.x, at.z); if (out > 150) { at.x *= 150 / out; at.z *= 150 / out; v.x *= 0.9; v.z *= 0.9; } if (at.y > 135) { at.y = 135; v.y = Math.min(0, v.y); }
        const near = [...sites].sort((p, q) => Math.hypot(at.x - p.x, at.z - p.z) - Math.hypot(at.x - q.x, at.z - q.z))[0]; const fast = -v.y > Math.max(3, state.height * 0.16 + 2.4);
        game.status(`${Math.round(state.height)} m up, ${v.y > 0 ? 'rising' : 'falling'} ${Math.abs(v.y).toFixed(1)} m/s`, `Fuel ${Math.round(fuel * 100)}%  Site ${near.name} ${Math.round(Math.hypot(at.x - near.x, at.z - near.z))} m`, fast || fuel < 0.15);
        if (at.y <= moon.surface(at.x, at.z) + 0.05) { at.y = moon.surface(at.x, at.z); touch(); v.set(0, 0, 0); }
      } else { thrust *= Math.exp(-dt * 6); if (landed) { settled = Math.min(1, settled + dt * 0.8); if (!crashed) lean.multiplyScalar(Math.exp(-dt * 5)); } }
      up.copy(UP).addScaledVector(right, Math.tan(lean.x)).addScaledVector(forward, Math.tan(lean.y)); if (crashed) up.copy(UP).applyAxisAngle(forward, smoothstep(0, 1, settled) * 1.32); up.normalize();
      yaw.setFromAxisAngle(UP, Math.atan2(-forward.x, -forward.z)); turn.setFromUnitVectors(UP, up).multiply(yaw);
      state.thrust = thrust; state.dust = thrust * clamp(1 - (at.y - floor) / 42) * 330;
      drop.position.set(at.x, floor + 0.3, at.z); drop.visible = !landed && state.height > 4;
      marks.forEach(({ sign, beam, ring }, i) => { const d = Math.hypot(at.x - sites[i].x, at.z - sites[i].z); (beam.material as THREE.MeshBasicMaterial).opacity = 0.2 + 0.12 * Math.sin(time * 3 + i); ring.scale.setScalar(1); const big = clamp(0.62 + eye.distanceTo(sign.position) / 190, 0.62, 1.15); sign.scale.set(17 * big, 10 * big, 1); (sign.material as THREE.SpriteMaterial).opacity = d < 12 && state.height < 34 ? 0.25 : 1; });
      const low = smoothstep(90, 12, state.height); want.copy(at).addScaledVector(forward, -lerp(58, 38, low)).addScaledVector(right, lerp(0, 9, low)); want.y = at.y + lerp(26, 13, low);
      eye.lerp(want, 1 - Math.exp(-dt * 3)); eye.y = Math.max(eye.y, moon.surface(eye.x, eye.z) + 3); want.copy(at).addScaledVector(forward, lerp(30, 7, low)).setY(at.y + lerp(-34, 6, low)); look.lerp(want, 1 - Math.exp(-dt * 4));
      shake *= Math.exp(-dt * 2.6); if (!still) { eye.x += Math.sin(time * 41) * (shake + thrust * 0.05); eye.y += Math.sin(time * 37) * (shake + thrust * 0.05); }
      moon.focus(at.x, at.z);
    }
  });
}
export type Lander = ReturnType<typeof createLander>;
