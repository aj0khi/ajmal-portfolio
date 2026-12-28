// Things to do at the stops, beyond the cards: take a penalty, play Snake on the arcade cabinet,
// smash the flight recorder and replay it, slice rocks with the preprint's plasma blade.
// Each builder adds its objects to the site it's given and returns what has to run every frame.
import * as THREE from 'three';
import { createKeeper, type Save } from '../actors/keeper';
import { closeup, say, type Shot } from '../closeup';
import { game, launchers, type Game } from '../game';
import { keep } from '../keep';
import { log } from '../log';
import { hitbox, hotspots } from '../play';
import { sound } from '../sound';
import { clamp, display, easeOut, fbm, lerp, materialMaker, seeded, smoothstep } from '../util';
import type { BladeRig } from './games';
import type { Interaction } from './sites';

const paint = materialMaker(0.6);
type Update = Interaction['update'];
const shade = <T extends THREE.Object3D>(object: T) => { object.traverse((part) => { part.castShadow = part.receiveShadow = true; }); return object; };
/** A camera position and target given in a group's own space. */
const inside = (group: THREE.Object3D, x: number, y: number, z: number) => { group.updateWorldMatrix(true, false); return group.localToWorld(new THREE.Vector3(x, y, z)); };

// ---------- Soccer: penalties ----------
// `pitch` is the pitch's group; the goal stands at x = -21.5, its mouth facing +x.
export function penalties(pitch: THREE.Group, score: (goals: number, shots: number) => void): Update {
  const GOAL = -21.5; const SPOT = -11.5; const HALF = 3.5; const HIGH = 2.35;
  // Nets: a fine grid of cord behind each goal; the one shot at bulges when it's hit.
  const net = (x: number, back: number) => {
    const lines: number[] = []; const deep = back * 1.9;
    const point = (z: number, y: number) => [x + deep * smoothstep(HIGH + 0.05, 0, y), y, z];
    for (let z = -HALF; z <= HALF + 0.01; z += 0.35) for (let y = 0; y < HIGH; y += 0.235) lines.push(...point(z, y), ...point(z, Math.min(HIGH, y + 0.235)));
    for (let y = 0; y <= HIGH + 0.01; y += 0.235) for (let z = -HALF; z < HALF - 0.01; z += 0.35) lines.push(...point(z, y), ...point(z + 0.35, y));
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
    const mesh = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: '#ff3b3f', transparent: true, opacity: 0.62 }));
    pitch.add(mesh);
    return { geometry, rest: Float32Array.from(lines) };
  };
  const mesh = net(GOAL, -1); net(-GOAL, 1);
  // A ball: white with the dark patches of a classic one, painted by direction.
  const ballGeometry = new THREE.IcosahedronGeometry(0.17, 4);
  const tones: number[] = []; const patches = new THREE.IcosahedronGeometry(1, 0).attributes.position as THREE.BufferAttribute; const v = new THREE.Vector3(); const w = new THREE.Vector3();
  for (let i = 0; i < ballGeometry.attributes.position.count; i += 1) { v.fromBufferAttribute(ballGeometry.attributes.position, i).normalize(); let near = 0; for (let k = 0; k < patches.count; k += 1) near = Math.max(near, v.dot(w.fromBufferAttribute(patches, k).normalize())); const t = near > 0.93 ? 0.03 : 0.92; tones.push(t, t, t); }
  ballGeometry.setAttribute('color', new THREE.Float32BufferAttribute(tones, 3));
  const ball = shade(new THREE.Mesh(ballGeometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 })));
  pitch.add(ball);
  // The keeper. A plain figure stands in until the real one has loaded.
  const keeper = new THREE.Group(); const kit = paint('#e8b81c'); const shorts = paint('#1d1f26'); const skin = paint('#b98a68');
  const limb = (r: number, l: number, m: THREE.Material, x: number, y: number, z: number, tilt = 0) => { const part = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 6, 14), m); part.position.set(x, y, z); part.rotation.x = tilt; keeper.add(part); return part; };
  limb(0.2, 0.42, kit, 0, 1.18, 0).scale.set(0.75, 1, 1.15); limb(0.17, 0.12, shorts, 0, 0.84, 0).scale.set(0.8, 1, 1.25);
  [-1, 1].forEach((s) => { limb(0.075, 0.6, skin, 0, 0.42, s * 0.14, s * -0.1); limb(0.085, 0.1, shorts, 0.03, 0.09, s * 0.19); limb(0.06, 0.52, kit, 0.06, 1.42, s * 0.42, s * 1.05); limb(0.09, 0.06, paint('#f3f1ea'), 0.09, 1.58, s * 0.74); });
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 20, 16), skin); head.position.y = 1.7; keeper.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.143, 20, 12, 0, 6.3, 0, 1.5), shorts); hair.position.set(-0.015, 1.715, 0); keeper.add(hair);
  shade(keeper); pitch.add(keeper);
  const LINE = GOAL + 0.35; const player = createKeeper(() => { keeper.visible = false; }); player.object.position.set(LINE, 0, 0); player.object.rotation.y = Math.PI / 2; pitch.add(player.object);
  const seenBall = new THREE.Vector3(); const save: Save = { t: 0, reach: new THREE.Vector3(), ball: seenBall }; let stand = 0;

  const shot: Shot = { stop: 'soccer', wide: 9.4, eye: inside(pitch, SPOT + 4.9, 1.5, 0.9), look: inside(pitch, GOAL, 1.15, 0), fov: 34, hint: '' };
  // As the ball goes in, the camera leans in on the save, then settles for the next kick.
  const settled = shot.look.clone(); const action = new THREE.Vector3(); let lean = 0;
  // The keeper keeps notes: where every shot went, and where a shot tends to follow the last one.
  // Before each kick he turns them into odds for six parts of the goal, shown on the goal mouth.
  const ZONES = 6; const seen = (keep.get('shots') ?? '').split('').map(Number).filter((n) => n >= 0 && n < ZONES).slice(-40);
  const zoneOf = (z: number, y: number) => (z < -1.15 ? 0 : z > 1.15 ? 2 : 1) + (y > 1.15 ? 3 : 0);
  const odds = () => { const p = new Array<number>(ZONES).fill(1); seen.forEach((zone, i) => { p[zone] += 1.1 * 0.93 ** (seen.length - 1 - i); if (i && seen[i - 1] === seen[seen.length - 1]) p[zone] += 1.3; }); const sum = p.reduce((a, b) => a + b, 0); return p.map((n) => n / sum); };
  const guess = document.createElement('canvas'); guess.width = 768; guess.height = 260; const g = guess.getContext('2d')!; const read = new THREE.CanvasTexture(guess); read.colorSpace = THREE.SRGBColorSpace;
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HIGH), new THREE.MeshBasicMaterial({ map: read, transparent: true, depthWrite: false, toneMapped: false })); sheet.position.set(GOAL + 0.05, HIGH / 2, 0); sheet.rotation.y = Math.PI / 2; sheet.visible = false; pitch.add(sheet);
  const study = () => {
    const p = odds(); const top = Math.max(...p); g.clearRect(0, 0, 768, 260); g.textAlign = 'center'; g.textBaseline = 'middle';
    p.forEach((chance, zone) => { const column = 2 - (zone % 3); const x = column * 256; const y = zone > 2 ? 0 : 130; const heat = (chance - 1 / ZONES) * 3; g.fillStyle = heat > 0 ? `rgba(255,${Math.round(150 - heat * 150)},60,${Math.min(0.6, 0.16 + heat * 0.6)})` : 'rgba(70,224,176,0.14)'; g.fillRect(x + 3, y + 3, 250, 124); g.fillStyle = chance === top ? '#ffffff' : 'rgba(255,255,255,0.8)'; g.font = `800 ${chance === top ? 62 : 46}px ${display()}`; g.fillText(`${Math.round(chance * 100)}%`, x + 128, y + 66); });
    read.needsUpdate = true;
  };
  const SHOTS = 7; let scored = 0; let taken = 0;
  const def: Game = {
    id: 'keeper', title: 'He’s reading you', rule: 'Click the goal to shoot. The numbers are where the keeper expects you, learned from every shot you’ve taken.', shot, show: (n) => `${n} of ${SHOTS}`, pads: [],
    ready: () => { scored = taken = 0; flight = -1; study(); sheet.visible = true; }, leave: () => { sheet.visible = false; }
  };
  launchers.keeper = () => game.open(def);
  const from = new THREE.Vector3(SPOT, 0.17, 0); const to = new THREE.Vector3(); const dive = { z: 0, y: 0 };
  let flight = -1; let saved = false; let goals = 0; let shots = 0; let told = false; let hit = -9; let clock = 0;
  const shoot = (world?: THREE.Vector3) => {
    if (!game.on('keeper') || flight >= 0 || !world) return;
    to.copy(pitch.worldToLocal(world.clone())); to.x = GOAL;
    to.z = clamp(to.z, -4.4, 4.4); to.y = clamp(to.y, 0.17, 3.2);
    // He picks by those odds, leaning toward the likeliest, and covers what he can reach.
    const p = odds().map((chance) => chance ** 2.2); let draw = Math.random() * p.reduce((a, b) => a + b, 0); let zone = 0; while (zone < ZONES - 1 && (draw -= p[zone]) > 0) zone += 1;
    dive.z = ((zone % 3) - 1) * 2.25 + (Math.random() - 0.5) * 0.4; dive.y = zone > 2 ? 0.95 : 0.1;
    const wide = Math.abs(to.z) > HALF - 0.12 || to.y > HIGH - 0.1;
    saved = !wide && Math.abs(to.z - dive.z) < 1.2 && Math.abs(to.y - (zone > 2 ? 1.75 : 0.6)) < 0.85;
    // Saved: his gloves go to the ball. Beaten: they go where he guessed.
    save.reach.set(-(saved ? to.z : dive.z), saved ? to.y : zone > 2 ? 1.75 : 0.5, 0.35);
    if (!wide) { seen.push(zoneOf(to.z, to.y)); if (seen.length > 40) seen.shift(); keep.set('shots', seen.join('')); }
    taken += 1;
    flight = 0; told = false; shots += 1;
    sound.play('kick');
  };
  const spot = hitbox(1, 1, 1, SPOT, 0.4, 0); pitch.add(spot);
  hotspots.push({ target: spot, stop: 'soccer', label: () => 'Take on the keeper', lift: 0.6, ready: () => closeup.current !== shot, act: () => game.open(def) });
  const mouth = hitbox(0.2, 3.6, 9, GOAL, 1.8, 0); pitch.add(mouth);
  hotspots.push({ target: mouth, stop: 'soccer', label: () => 'Shoot', bare: true, ready: () => closeup.current === shot, act: shoot });

  return (time, dt) => {
    clock = time;
    if (flight < 0) stand = -Math.sin(time * 1.5) * 0.4;
    seenBall.set(-ball.position.z, ball.position.y, ball.position.x - LINE); save.t = flight; player.update(time, dt, stand, seenBall, flight < 0 ? undefined : save);
    lean += ((game.on('keeper') && flight > 0.22 && flight < 1.45 ? 1 : 0) - lean) * (1 - Math.exp(-dt * (flight > 0 && flight < 1.45 ? 7 : 4))); const k = lean * lean * (3 - 2 * lean);
    if (k > 0.0005 || shot.fov !== 34) { action.copy(inside(pitch, GOAL, 1.0, (saved ? to.z : (to.z + dive.z) / 2) * 0.62)); shot.look.lerpVectors(settled, action, k); shot.fov = k > 0.0005 ? lerp(34, 23, k) : 34; shot.wide = lerp(9.4, 6.4, k); }
    if (flight < 0) {
      if (game.on('keeper') && taken === 0) game.status(`Shot 1 of ${SHOTS}`, seen.length ? `${seen.length} shots studied` : 'He knows nothing yet');
      ball.position.copy(from);
      keeper.position.set(GOAL + 0.35, Math.abs(Math.sin(time * 3)) * 0.03, Math.sin(time * 1.5) * 0.5); keeper.rotation.x = 0;
    } else {
      flight += dt;
      const t = clamp(flight / 0.62); const stop = saved ? 0.93 : 1;
      const k = Math.min(t, stop);
      ball.position.lerpVectors(from, to, k); ball.position.y += Math.sin(k * Math.PI) * 0.35 * (1 - to.y / 4);
      ball.rotation.x += dt * 17; ball.rotation.z += dt * 13;
      const late = Math.max(0, flight - 0.62);
      const wide = Math.abs(to.z) > HALF - 0.12 || to.y > HIGH - 0.1;
      if (late > 0) {
        if (saved) ball.position.add(v.set(1.6 * late, Math.max(-ball.position.y + 0.17, -4 * late * late), Math.sign(dive.z || 1) * 2.4 * late));
        else if (wide) ball.position.x -= late * 13;
        else { ball.position.x -= Math.min(1.1, late * 7); ball.position.y = Math.max(0.17, ball.position.y - 4.9 * late * late); }
      }
      const leap = easeOut(clamp((flight - 0.16) / 0.5), 2);
      keeper.position.set(GOAL + 0.35, dive.y * leap * (1 - clamp((flight - 0.8) * 2)) , dive.z * leap * 0.75); keeper.rotation.x = Math.sign(dive.z) * leap * Math.min(1.25, Math.abs(dive.z) * 0.62);
      if (t >= 1 && !told) {
        told = true;
        if (!saved && !wide) { goals += 1; scored += 1; hit = time; sound.play('cheer'); } else sound.play(saved ? 'save' : 'groan');
        score(goals, shots);
        if (game.on('keeper')) { study(); game.status(`Shot ${Math.min(SHOTS, taken + 1)} of ${SHOTS}`, saved ? `Saved, ${scored} in` : wide ? `Wide, ${scored} in` : `Goal, ${scored} in`); }
      }
      if (flight > 1.7 && taken >= SHOTS && game.on('keeper')) game.finish(scored, scored >= 6 ? 3 : scored >= 4 ? 2 : scored >= 2 ? 1 : 0, seen.length > 12 ? `He has studied ${seen.length} of your shots. Break your habits.` : 'He remembers all of these. Next time will be harder.');
      if (flight > 1.9) flight = -1;
    }
    // The net bulges where the ball went in, and settles.
    const since = clock - hit;
    if (since < 1.6) {
      const position = mesh.geometry.attributes.position as THREE.BufferAttribute; const push = Math.exp(-since * 3) * Math.cos(since * 9) * 0.75;
      for (let i = 0; i < position.count; i += 1) { const y = mesh.rest[i * 3 + 1]; const z = mesh.rest[i * 3 + 2]; const d = (y - to.y) ** 2 + (z - to.z) ** 2; position.setX(i, mesh.rest[i * 3] - push * Math.exp(-d * 0.9)); }
      position.needsUpdate = true;
    }
  };
}

// ---------- BlackBox: smash the recorder, then replay it ----------
// The orange case is built from blocks. A crash is a function of one clock, so running the clock
// backward is the replay.
export function recorder(cart: THREE.Group, chain: THREE.Object3D): Interaction {
  const NX = 6; const NY = 5; const NZ = 4; const SIZE = new THREE.Vector3(1.2, 0.9, 0.9);
  const count = NX * NY * NZ; const random = seeded(9);
  const cube = new THREE.BoxGeometry(SIZE.x / NX, SIZE.y / NY, SIZE.z / NZ);
  const shell = new THREE.InstancedMesh(cube, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5, metalness: 0.15 }), count);
  shell.frustumCulled = false; shell.castShadow = shell.receiveShadow = true;
  const home: THREE.Vector3[] = []; const speed: THREE.Vector3[] = []; const spin: THREE.Vector3[] = [];
  const orange = new THREE.Color('#ee6413'); const black = new THREE.Color('#1b1b1f');
  for (let x = 0; x < NX; x += 1) for (let y = 0; y < NY; y += 1) for (let z = 0; z < NZ; z += 1) {
    const i = home.length; const at = new THREE.Vector3(((x + 0.5) / NX - 0.5) * SIZE.x, ((y + 0.5) / NY - 0.5) * SIZE.y + 1.27, ((z + 0.5) / NZ - 0.5) * SIZE.z);
    home.push(at); shell.setColorAt(i, y === 2 ? black : orange);
    speed.push(new THREE.Vector3(at.x * 3.4 + (random() - 0.5) * 2.4, 1.6 + random() * 3.4, at.z * 3.6 + (random() - 0.5) * 2.4));
    spin.push(new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(17));
  }
  cart.add(shell);
  // What survives: the steel memory unit in the middle.
  const core = new THREE.Group();
  const steel = paint('#b9bec3', { metalness: 0.9, roughness: 0.25 });
  core.add(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.5, 32), steel));
  [-0.25, 0.25].forEach((y) => { const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 32), steel); ring.position.y = y; core.add(ring); });
  const light = new THREE.Mesh(new THREE.CylinderGeometry(0.206, 0.206, 0.07, 32), new THREE.MeshBasicMaterial({ color: '#46e0b0' })); core.add(light);
  core.position.y = 1.2; shade(core); core.visible = false; cart.add(core);

  const LONG = 1.9; let clock = 0; let run = 0; let drawn = -1;
  const place = new THREE.Object3D(); const chainRest = chain.position.y;
  const settle = () => {
    for (let i = 0; i < count; i += 1) {
      const h = home[i]; const s = speed[i]; const floor = 0.1; // the tarmac under the cart
      let t = clock; const fall = (s.y + Math.sqrt(s.y * s.y + 2 * 9.8 * Math.max(0, h.y - floor))) / 9.8; // when it lands
      const landed = Math.max(0, t - fall); t = Math.min(t, fall); const slide = (1 - Math.exp(-landed * 5)) * 0.12;
      place.position.set(h.x + s.x * (t + slide), h.y + s.y * t - 4.9 * t * t, h.z + s.z * (t + slide));
      const twist = t; place.rotation.set(spin[i].x * twist, spin[i].y * twist, spin[i].z * twist); place.scale.setScalar(clock > 0 ? 0.97 : 1);
      place.updateMatrix(); shell.setMatrixAt(i, place.matrix);
    }
    shell.instanceMatrix.needsUpdate = true;
  };
  settle();
  const shot: Shot = { stop: 'blackbox', eye: inside(cart, 2.4, 2.3, 4.6), look: inside(cart, 0, 1.35, 0), fov: 36, hint: 'The case is replaceable. The record is not.' };
  const act = () => {
    closeup.enter(shot);
    if (run !== 0) return;
    if (clock === 0) { run = 1; sound.play('smash'); log.did('smash'); say('Impact. The memory unit survived.'); } else { run = -0.75; sound.play('rewind'); say('Replaying its last seconds.'); }
  };
  const grip = hitbox(1.5, 1.2, 1.2, 0, 1.27, 0); cart.add(grip);
  hotspots.push({ target: grip, stop: 'blackbox', label: () => (clock > 0 ? 'Replay its last seconds' : 'Smash the recorder'), lift: 0.1, act });
  return {
    control: (key) => { if (key === 'smash') act(); },
    update: (time, dt, active) => {
      if (active < 0.03 && clock > 0) { clock = 0; run = 0; } // put back together once the rover has gone
      if (run !== 0) { clock = clamp(clock + dt * run, 0, LONG); if (clock === 0 || clock === LONG) { if (clock === 0) sound.play('beep'); run = 0; } }
      if (clock !== drawn) { drawn = clock; settle(); core.visible = clock > 0; }
      light.material.color.set(Math.sin(time * 6) > 0 ? '#46e0b0' : '#1c5c49');
      chain.position.y = chainRest + smoothstep(0, 0.4, clock) * 0.25;
    }
  };
}

// ---------- The Mars yard: the plasma blade ----------
// An illustration of the idea in the preprint (a hand-held confined-plasma cutting blade). The
// paper is a feasibility study: no such blade has been built, and the page says so.
export function plasmaBlade(yard: THREE.Group, at: THREE.Vector3, spots: [number, number, number][], rig: BladeRig): Update {
  const stand = new THREE.Group(); stand.position.copy(at); yard.add(stand);
  const metal = paint('#b4b8bd', { metalness: 0.9, roughness: 0.28 }); const grip = paint('#1a1b20', { roughness: 0.7 });
  const saber = rig.saber; stand.add(saber);
  const tube = (r: number, l: number, m: THREE.Material, y: number) => { const part = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 28), m); part.position.y = y; part.castShadow = true; saber.add(part); };
  tube(0.075, 0.62, metal, 0); tube(0.082, 0.3, grip, -0.12); [-0.22, -0.16, -0.1, -0.04].forEach((y) => tube(0.088, 0.022, metal, y)); tube(0.1, 0.09, metal, 0.3); tube(0.09, 0.05, paint('#c2703d', { metalness: 0.9, roughness: 0.35 }), 0.21);
  const spec = { uTime: { value: 0 }, uOn: { value: 0 } }; const LONG = 2.3;
  const beam = (r: number, core: boolean) => {
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(r, LONG, 8, 20).translate(0, 0.36 + LONG / 2, 0), new THREE.ShaderMaterial({
      uniforms: spec, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec3 vN; varying vec3 vE; varying float vY; uniform float uOn; void main(){ vec3 p = position; p.y = 0.34 + (p.y - 0.34) * uOn; vY = p.y; vec4 mv = modelViewMatrix * vec4(p, 1.0); vN = normalMatrix * normal; vE = -mv.xyz; gl_Position = projectionMatrix * mv; }',
      fragmentShader: `varying vec3 vN; varying vec3 vE; varying float vY; uniform float uTime, uOn; void main(){ float f = abs(dot(normalize(vN), normalize(vE))); float ripple = 0.85 + 0.15 * sin(vY * 26.0 - uTime * 40.0) + 0.08 * sin(vY * 61.0 + uTime * 73.0); ${core ? 'gl_FragColor = vec4(vec3(1.3, 1.15, 1.5) * ripple, uOn);' : 'gl_FragColor = vec4(vec3(0.42, 0.16, 1.25) * ripple, pow(f, 2.2) * 0.75 * uOn);'}
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
    }));
    saber.add(mesh);
  };
  beam(0.17, false); beam(0.045, true);

  // Rocks, each already cut in two: a half is the whole stone with everything past the cut
  // pressed flat onto it, which leaves a clean face for the glow.
  const rocks = spots.map(([x, z, size], k) => {
    const whole = new THREE.IcosahedronGeometry(size, 5); const points = whole.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < points.count; i += 1) { const [a, b, c] = [points.getX(i), points.getY(i), points.getZ(i)]; const s = 0.7 + fbm(a / size * 1.2 + 9 + k * 3, b / size * 1.2 + c / size * 1.7 + 9, 4) * 0.62; points.setXYZ(i, a * s * 1.15, b * s, c * s); }
    const tilt = new THREE.Vector3(0.55, 0.83, (k % 2 ? 0.2 : -0.2)).normalize();
    const heat = new THREE.MeshStandardMaterial({ color: '#a55f3a', vertexColors: true, roughness: 0.85 }); const hot = { value: 0 };
    heat.onBeforeCompile = (shader) => { shader.uniforms.uHot = hot; shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float aCut; varying float vCut;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCut = aCut;'); shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uHot; varying float vCut;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += mix(vec3(1.4, 0.18, 0.02), vec3(2.4, 1.3, 0.5), uHot * uHot) * uHot * smoothstep(0.55, 1.0, vCut);'); };
    const group = new THREE.Group(); group.position.set(x, size * 0.55, z); group.rotation.y = k * 1.9; yard.add(group);
    const halves = [1, -1].map((sign) => {
      const g = whole.clone(); const pos = g.attributes.position as THREE.BufferAttribute; const cut = new Float32Array(pos.count); const tone = new Float32Array(pos.count * 3); const p = new THREE.Vector3();
      for (let i = 0; i < pos.count; i += 1) { p.fromBufferAttribute(pos, i); const d = p.dot(tilt) * sign; const grain = 0.7 + fbm(p.x * 5 + 30, p.y * 5 + p.z * 4 + 30, 3) * 0.6; if (d < 0) { p.addScaledVector(tilt, -d * sign); pos.setXYZ(i, p.x, p.y, p.z); cut[i] = 1; } tone.fill(grain, i * 3, i * 3 + 3); }
      g.setAttribute('aCut', new THREE.BufferAttribute(cut, 1)); g.setAttribute('color', new THREE.BufferAttribute(tone, 3)); g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, heat); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); return mesh;
    });
    // Until it's cut, one unbroken stone stands in for the halves.
    { const pos = whole.attributes.position; const tone = new Float32Array(pos.count * 3); for (let i = 0; i < pos.count; i += 1) tone.fill(0.7 + fbm(pos.getX(i) * 5 + 30, pos.getY(i) * 5 + pos.getZ(i) * 4 + 30, 3) * 0.6, i * 3, i * 3 + 3); whole.setAttribute('color', new THREE.BufferAttribute(tone, 3)); whole.computeVertexNormals(); }
    const uncut = new THREE.Mesh(whole, heat); uncut.castShadow = uncut.receiveShadow = true; group.add(uncut);
    const target = hitbox(size * 2, size * 1.8, size * 2); group.add(target);
    const rock = { group, uncut, halves, tilt, hot, size, cutAt: -1, target };
    hotspots.push({ target, stop: 'mars', label: () => 'Slice it', lift: size * 0.4, ready: () => rock.cutAt < 0 && Boolean(closeup.current), act: () => swing(k) });
    return rock;
  });
  const rest = { position: new THREE.Vector3(0, 1.75, 0), turn: new THREE.Euler(0, 0, -0.35) };
  let victim = -1; let since = 0; let cuts = 0; let now = 0; const from = new THREE.Quaternion(); const aim = new THREE.Vector3(); const a = new THREE.Quaternion(); const b = new THREE.Quaternion();
  const shot: Shot = { stop: 'mars', eye: inside(yard, at.x - 0.6, 3.1, at.z + 9.4), look: inside(yard, at.x + 0.2, 0.9, at.z + 1.6), fov: 38, hint: 'Pick a rock. This blade is an illustration; nobody has built one.' };
  const holder = hitbox(0.9, 3.4, 0.9, 0, 2.4, 0); stand.add(holder);
  hotspots.push({ target: holder, stop: 'mars', label: () => 'Try the plasma blade', lift: 0.4, ready: () => closeup.current !== shot, act: () => { closeup.enter(shot); sound.play('ignite'); } });
  const swing = (k: number) => { if (victim >= 0) return; victim = k; since = 0; sound.play('hop'); };
  return (time, dt, active) => {
    now = time; spec.uTime.value = time % 100;
    spec.uOn.value += ((active > 0.5 ? 1 : 0) - spec.uOn.value) * (1 - Math.exp(-dt * 7));
    if (active > 0.02) sound.level('plasma', active * (0.02 + (victim >= 0 ? 0.05 : 0))); else sound.level('plasma', 0);
    if (rig.taken) victim = -1;
    else if (victim < 0) {
      saber.position.copy(rest.position); saber.position.y += Math.sin(time * 1.6) * 0.06; from.setFromEuler(rest.turn); saber.quaternion.slerp(from, 0.2); saber.rotateY(dt * 0.6);
    } else {
      since += dt; const rock = rocks[victim];
      // Fly over, cut across on the slant, come home.
      aim.copy(rock.group.position).sub(stand.position); const out = smoothstep(0, 0.42, since) * (1 - smoothstep(1.0, 1.6, since));
      saber.position.lerpVectors(rest.position, aim.add(new THREE.Vector3(-1.05, 0.95 + rock.size * 0.5, 1.0)), out);
      a.setFromEuler(new THREE.Euler(-0.5, 0, 0.5)); b.setFromEuler(new THREE.Euler(-1.25, 0, -1.95)); const sweep = smoothstep(0.44, 0.7, since);
      from.setFromEuler(rest.turn); saber.quaternion.copy(from).slerp(a.slerp(b, sweep), out);
      if (rock.cutAt < 0 && since > 0.55) { rock.cutAt = time; cuts += 1; sound.play('slice'); if (cuts === 1) say('An illustration. The preprint asks what it would take to build one.'); }
      if (since > 1.6) victim = -1;
    }
    rocks.forEach((rock) => {
      rock.uncut.visible = rock.cutAt < 0; rock.halves.forEach((half) => { half.visible = rock.cutAt >= 0; });
      if (rock.cutAt < 0) return;
      const t = now - rock.cutAt; const [top, low] = rock.halves; const part = 1 - Math.exp(-t * 2.4);
      rock.hot.value = Math.exp(-t * 0.42);
      // The upper half slides down the cut and tips off.
      const down = v3.set(rock.tilt.x * rock.tilt.y, rock.tilt.y * rock.tilt.y - 1, rock.tilt.z * rock.tilt.y).normalize();
      top.position.copy(down).multiplyScalar(rock.size * 1.15 * part); top.rotation.z = -0.5 * part; top.position.y = Math.max(top.position.y, -rock.size * 0.35); low.position.set(0, 0, 0);
      if (active < 0.03) { rock.cutAt = -1; rock.hot.value = 0; rock.halves.forEach((half) => { half.position.set(0, 0, 0); half.rotation.set(0, 0, 0); }); }
    });
  };
}
const v3 = new THREE.Vector3();
