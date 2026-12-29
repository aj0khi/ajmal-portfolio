// Things seen between the stops: a light-rail train that races the rover through downtown, hot-air
// balloons over the Bow, a tyrannosaur coming out of the badlands, and a space station on the way
// to the Moon. None of them has to be clicked; they're there for people who scroll.
import * as THREE from 'three';
import { closeup, type Shot } from '../closeup';
import { log } from '../log';
import { hitbox, hotspots } from '../play';
import { sound } from '../sound';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { fbm, materialMaker, mergeStatic, seeded, softDot } from '../util';
import { earthRoad, type Flat } from './route';
import { surfaceMaterial } from './surfaces';

const paint = materialMaker(0.55);
const shade = <T extends THREE.Object3D>(object: T) => { object.traverse((part) => { part.castShadow = part.receiveShadow = true; }); return object; };

// ---------- The train ----------
export function createTrain(scene: THREE.Scene, flats: Flat[]) {
  const FROM = 167; const TO = 260; const SIDE = -9.6; const LONG = 13; const CARS = 2;
  for (let m = FROM - 4; m <= TO + 4; m += 4) flats.push({ at: earthRoad.beside(m, SIDE), radius: 5 });
  // Ballast, sleepers and rails, laid along the road's own curve.
  const ribbon = (inner: number, outer: number, y: number, from = FROM - 5, to = TO + 5) => {
    const p: number[] = []; const uv: number[] = []; const index: number[] = []; const steps = 130;
    for (let i = 0; i <= steps; i += 1) { const m = from + ((to - from) * i) / steps; [inner, outer].forEach((s, k) => { const at = earthRoad.beside(m, SIDE + s); p.push(at.x, y, at.z); uv.push(k * (outer - inner) / 2, m / 2); }); if (i < steps) { const a = i * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals(); return g;
  };
  const ballast = new THREE.Mesh(ribbon(-1.7, 1.7, 0.1), surfaceMaterial('gravel', { color: '#8d8a86', side: THREE.DoubleSide })); ballast.receiveShadow = true;
  const rails = new THREE.Mesh(mergeGeometries([-0.76, 0.7].map((x) => ribbon(x, x + 0.07, 0.24)))!, new THREE.MeshStandardMaterial({ color: '#9aa0a6', metalness: 0.9, roughness: 0.25, side: THREE.DoubleSide }));
  const sleepers = new THREE.InstancedMesh(new THREE.BoxGeometry(2.3, 0.1, 0.24), paint('#77716a', { roughness: 0.95 }), Math.floor((TO - FROM + 8) / 0.75)); sleepers.receiveShadow = true;
  const at = new THREE.Object3D(); const ahead = new THREE.Vector3();
  const stand = (object: THREE.Object3D, metres: number, side: number, y = 0) => { object.position.copy(earthRoad.beside(metres, side)).setY(y); ahead.copy(earthRoad.beside(metres + 0.5, side)).setY(y); object.lookAt(ahead); };
  for (let i = 0; i < sleepers.count; i += 1) { stand(at, FROM - 4 + i * 0.75, SIDE, 0.16); at.updateMatrix(); sleepers.setMatrixAt(i, at.matrix); }
  scene.add(ballast, rails, sleepers);
  // Masts and contact wire.
  const steel = paint('#5b6066', { metalness: 0.6, roughness: 0.45 }); const line = new THREE.Group();
  const wire: THREE.Vector3[] = [];
  for (let m = FROM; m <= TO; m += 16) {
    const mast = new THREE.Group(); stand(mast, m, SIDE); // local +x is the road's left
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 6.2, 10), steel); pole.position.set(2.2, 3.1, 0); const arm = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 0.08), steel); arm.position.set(1.05, 5.5, 0); mast.add(pole, arm); line.add(shade(mast));
    wire.push(earthRoad.beside(m, SIDE).setY(5.36));
  }
  scene.add(mergeStatic(line), new THREE.Line(new THREE.BufferGeometry().setFromPoints(new THREE.CatmullRomCurve3(wire).getPoints(120)), new THREE.LineBasicMaterial({ color: '#2a2c31' })));
  // A tunnel mouth at each end, where it comes from and goes to.
  [[FROM - 4, 1], [TO + 4, -1]].forEach(([m, face]) => {
    const portal = new THREE.Group(); stand(portal, m, SIDE); const wall = surfaceMaterial('concrete', { color: '#cfc9bd' });
    ([[4.9, 1.1, 5, 0, 5.05], [0.75, 4.6, 5, -2.1, 2.3], [0.75, 4.6, 5, 2.1, 2.3]] as const).forEach(([w, h, d, x, y]) => { const block = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wall); block.position.set(x, y, -face * 1.2); portal.add(block); });
    const dark = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 4.6), new THREE.MeshBasicMaterial({ color: '#050608', side: THREE.DoubleSide })); dark.position.set(0, 2.3, -face * 0.2); portal.add(dark);
    scene.add(mergeStatic(shade(portal)));
  });
  // The cars: white over grey with a red band, one long run of glass, a cab at each end.
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 64; const c = canvas.getContext('2d')!; const random = seeded(12);
  c.fillStyle = '#10141a'; c.fillRect(0, 0, 1024, 64);
  for (let i = 0; i < 16; i += 1) { c.fillStyle = '#ffe6b8'; c.globalAlpha = 0.85; c.fillRect(i * 64 + 5, 5, 54, 54); c.globalAlpha = 1; c.fillStyle = '#2a2320'; if (random() < 0.6) { c.beginPath(); c.arc(i * 64 + 18 + random() * 26, 34, 8, 0, 7); c.fill(); c.fillRect(i * 64 + 12 + random() * 20, 40, 22, 20); } }
  const lit = new THREE.CanvasTexture(canvas); lit.colorSpace = THREE.SRGBColorSpace;
  const glass = new THREE.MeshStandardMaterial({ map: lit, emissive: '#ffffff', emissiveMap: lit, emissiveIntensity: 0.6, roughness: 0.1, metalness: 0.3 });
  const lamp = new THREE.MeshBasicMaterial({ color: '#fff3d6' }); const tail = new THREE.MeshBasicMaterial({ color: '#ff2f1e' });
  const cars = Array.from({ length: CARS }, (_, k) => {
    const car = new THREE.Group(); const body = new THREE.Group();
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => { const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); body.add(mesh); };
    add(new RoundedBoxGeometry(2.5, 2.75, LONG - 0.4, 4, 0.28), paint('#eceae4', { roughness: 0.3 }), 0, 2.02, 0);
    add(new THREE.BoxGeometry(2.54, 0.3, LONG - 1), paint('#a93325', { roughness: 0.35 }), 0, 1.12, 0); add(new THREE.BoxGeometry(2.2, 0.5, LONG - 2), paint('#24262b'), 0, 0.55, 0); add(new THREE.BoxGeometry(1.5, 0.35, 5), paint('#8b9095'), 0, 3.5, 0);
    [-1, 1].forEach((s) => { const g = new THREE.PlaneGeometry(LONG - 1.6, 0.95); const mesh = new THREE.Mesh(g, glass); mesh.position.set(s * 1.262, 2.32, 0); mesh.rotation.y = s * Math.PI / 2; body.add(mesh); });
    const nose = k === 0 ? 1 : -1; const front = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.2), paint('#0d1116', { roughness: 0.08, metalness: 0.4 })); front.position.set(0, 2.45, nose * (LONG / 2 - 0.19)); if (nose < 0) front.rotation.y = Math.PI; body.add(front);
    [-0.8, 0.8].forEach((x) => add(new THREE.BoxGeometry(0.28, 0.16, 0.05), nose > 0 ? lamp : tail, x, 1.35, nose * (LONG / 2 - 0.18)));
    if (k === 0) [[0.5, 0.55], [-0.5, 0.55]].forEach(([z, t]) => { const rod = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.85, 0.06), steel); rod.position.set(0, 4.4, z * 0.85); rod.rotation.x = z > 0 ? -t : t; body.add(rod); });
    car.add(mergeStatic(shade(body))); car.visible = false; scene.add(car); return car;
  });
  let run = -1; let rest = 0; const eye = new THREE.Vector3();
  return {
    /** `metres` is the rover's place on the road and `pace` its speed. Returns how loud the train is, 0..1. */
    update(dt: number, metres: number, pace: number) {
      if (run < 0) { rest -= dt; if (metres > 160 && metres < 262 && rest < 0) run = 0; else return 0; }
      run += dt * (11 + Math.min(26, pace) * 0.75);
      const total = TO - FROM + LONG * CARS + 8;
      if (run > total) { run = -1; rest = 7; cars.forEach((car) => { car.visible = false; }); return 0; }
      let loud = 0;
      cars.forEach((car, k) => {
        const middle = FROM - 4 - LONG / 2 + run - k * LONG;
        car.visible = middle > FROM - 7 && middle < TO + 7;
        if (!car.visible) return;
        car.position.copy(earthRoad.beside(middle, SIDE)).setY(0.24);
        eye.copy(earthRoad.beside(middle + 4, SIDE)).sub(earthRoad.beside(middle - 4, SIDE)).add(car.position); car.lookAt(eye);
        loud = Math.max(loud, 1 - Math.min(1, Math.abs(middle - metres) / 60));
      });
      return loud;
    }
  };
}

// ---------- Balloons ----------
export function createBalloons(scene: THREE.Scene) {
  const profile = [[0.9, 0], [1.5, 0.9], [3.1, 2.8], [5.0, 5.2], [6.5, 7.8], [7.2, 10.2], [7.0, 12.4], [5.8, 14.5], [3.6, 16], [1.4, 16.7], [0, 16.85]].map(([r, y]) => new THREE.Vector2(r, y));
  const smooth = new THREE.SplineCurve(profile).getPoints(38).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y));
  const schemes = [['#b3392b', '#f3eee4', '#d99c3c'], ['#3d6ca3', '#5fa391', '#f3eee4'], ['#d99c3c', '#96392c', '#f3eee4'], ['#5e5290', '#f3eee4', '#b3392b'], ['#35797e', '#d6a437', '#f3eee4']];
  const places = [[-58, 47, -268, 1.05], [16, 58, -318, 0.9], [-36, 40, -138, 0.8], [84, 46, -128, 1], [-22, 74, -372, 0.95]];
  const flame = new THREE.SpriteMaterial({ map: softDot(), color: '#ffa53a', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const balloons = places.map(([x, y, z, size], k) => {
    const GORES = 24; const envelope = new THREE.LatheGeometry(smooth, GORES * 4); const p = envelope.attributes.position as THREE.BufferAttribute; const tones = new Float32Array(p.count * 3); const [a, b, c] = schemes[k].map((s) => new THREE.Color(s));
    for (let i = 0; i < p.count; i += 1) {
      const px = p.getX(i); const py = p.getY(i); const pz = p.getZ(i); const angle = (Math.atan2(pz, px) / (Math.PI * 2) + 1) * GORES; const gore = Math.floor(angle + 1e-4);
      const puff = 1 + Math.abs(Math.sin(angle * Math.PI)) * 0.035; p.setXYZ(i, px * puff, py, pz * puff); // each gore billows between its tapes
      const tone = k % 2 ? ((gore + Math.floor(py / 2.1)) % 3 === 0 ? a : (gore + Math.floor(py / 2.1)) % 3 === 1 ? b : c) : py > 13.4 ? c : gore % 2 ? a : b; tones.set([tone.r, tone.g, tone.b], i * 3);
    }
    envelope.setAttribute('color', new THREE.BufferAttribute(tones, 3)); envelope.computeVertexNormals();
    const group = new THREE.Group();
    const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide, emissive: '#ff9a3c', emissiveIntensity: 0 });
    group.add(new THREE.Mesh(envelope, skin));
    const basket = new THREE.Mesh(new RoundedBoxGeometry(1.35, 1.05, 1.35, 3, 0.12), paint('#7a5232', { roughness: 0.95 })); basket.position.y = -2.7; group.add(basket);
    const ropes: THREE.Vector3[] = []; [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([sx, sz]) => ropes.push(new THREE.Vector3(sx * 0.6, -2.2, sz * 0.6), new THREE.Vector3(sx * 0.68, 0.05, sz * 0.68)));
    group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(ropes), new THREE.LineBasicMaterial({ color: '#2b2521' })));
    const burner = new THREE.Sprite(flame); burner.position.y = -0.6; group.add(burner);
    group.position.set(x, y, z); group.scale.setScalar(size); scene.add(group);
    return { group, skin, burner, home: new THREE.Vector3(x, y, z), k };
  });
  // Climb in: the nearest three can be ridden from the road-sign stop. The balloon rises over
  // downtown with the camera in its basket, turning slowly; moving the pointer looks about.
  const rides = balloons.map(() => 0); let aboard = -1; let turn = 0; let begun = 0; const lookAt = { x: 0, y: 0 };
  addEventListener('pointermove', (event) => { lookAt.x = (event.clientX / innerWidth) * 2 - 1; lookAt.y = (event.clientY / innerHeight) * 2 - 1; }, { passive: true });
  const shots = [0, 1, 2].map((): Shot => ({ stop: 'thread', eye: new THREE.Vector3(), look: new THREE.Vector3(), fov: 58, hint: 'Look about with the pointer. The arrow keys turn you round.', leave: () => { aboard = -1; }, key: (name) => { if (name === 'arrowleft' || name === 'a') turn -= 0.35; else if (name === 'arrowright' || name === 'd') turn += 0.35; else return false; return true; } }));
  shots.forEach((shot, n) => {
    const grip = hitbox(9, 19, 9, 0, 7, 0); balloons[n].group.add(grip);
    hotspots.push({ target: grip, stop: 'thread', label: () => 'Ride this balloon', lift: 0, ready: () => aboard < 0, act: () => { aboard = n; turn = 0; begun = 0; seat(n); closeup.enter(shot); log.did('balloon'); sound.play('cloth'); } });
  });
  const seat = (n: number) => {
    const { group } = balloons[n]; const size = group.scale.x; const shot = shots[n]; const way = Math.atan2(38 - group.position.x, -205 - group.position.z) + turn + lookAt.x * 0.9 + begun * 0.045;
    shot.eye.copy(group.position); shot.eye.y -= 1.35 * size; shot.eye.x -= Math.sin(way) * 0.5; shot.eye.z -= Math.cos(way) * 0.5;
    shot.look.set(shot.eye.x + Math.sin(way) * 40, shot.eye.y - 9 - lookAt.y * 16, shot.eye.z + Math.cos(way) * 40);
  };
  let before = 0;
  return (time: number, lamps: number) => { const dt = Math.min(0.1, Math.max(0, time - before)); before = time; if (aboard >= 0) begun += dt; balloons.forEach(({ group, skin, burner, home, k }) => {
    group.position.set(home.x + Math.sin(time * 0.021 + k * 2) * 16, home.y + Math.sin(time * 0.13 + k * 1.7) * 3.2 + rides[k], home.z + Math.cos(time * 0.017 + k) * 12);
    rides[k] += ((aboard === k ? 34 : 0) - rides[k]) * (1 - Math.exp(-dt * 0.22)); group.rotation.y = time * 0.03 + k;
    // The pilots burn in turns, and in the half dark each burn lights the whole envelope.
    const burn = Math.max(0, Math.sin(time * 0.62 + k * 2.3) - 0.72) / 0.28; const flicker = burn * (0.85 + Math.sin(time * 31) * 0.15);
    burner.scale.setScalar(0.01 + flicker * 3); skin.emissiveIntensity = 0.03 + flicker * (0.12 + lamps * 0.6);
    if (aboard === k) seat(k);
  }); };
}

// ---------- The fossil ----------
/** A tyrannosaur (Alberta has plenty) lying on its side, half dug out. Local +x is its nose. */
export function fossil() {
  const group = new THREE.Group(); const bone = paint('#d9c7a2', { roughness: 0.9 }); const old = paint('#c4ad83', { roughness: 0.95 });
  const parts: THREE.BufferGeometry[] = []; const darker: THREE.BufferGeometry[] = [];
  const lump = (g: THREE.BufferGeometry, rough = 0.06) => { const p = g.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i += 1) { const s = 1 + (fbm(p.getX(i) * 3 + 20, p.getY(i) * 3 + p.getZ(i) * 2.3 + 20, 2) - 0.45) * rough * 2; p.setXYZ(i, p.getX(i) * s, p.getY(i) * s, p.getZ(i) * s); } g.computeVertexNormals(); return g; };
  const tube = (points: [number, number, number][], thick: number, taper = 0.4, list = parts) => {
    const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z))); const g = new THREE.TubeGeometry(curve, 18, thick, 9); const p = g.attributes.position as THREE.BufferAttribute; const m = new THREE.Vector3();
    for (let i = 0; i < p.count; i += 1) { const t = Math.floor(i / 10) / 18; curve.getPoint(t, m); const s = 1 - t * (1 - taper); p.setXYZ(i, m.x + (p.getX(i) - m.x) * s, m.y + (p.getY(i) - m.y) * s, m.z + (p.getZ(i) - m.z) * s); }
    g.computeVertexNormals(); list.push(g);
  };
  // The spine, nose to tail, thrown back the way they're always found.
  const spine = new THREE.CatmullRomCurve3(([[4.6, 0.5, -1.9], [3.6, 0.55, -1.5], [2.4, 0.5, -0.7], [0.8, 0.5, 0], [-1.2, 0.5, 0.2], [-3.2, 0.42, -0.2], [-5.2, 0.32, -1.2], [-6.9, 0.22, -2.8], [-7.8, 0.14, -4.6]] as const).map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const N = 54; const at = new THREE.Vector3(); const way = new THREE.Vector3(); const q = new THREE.Quaternion(); const m4 = new THREE.Matrix4(); const X = new THREE.Vector3(1, 0, 0);
  for (let i = 0; i < N; i += 1) {
    const t = i / (N - 1); spine.getPointAt(t, at); spine.getTangentAt(t, way); const size = 0.25 * (t < 0.12 ? 0.65 + t * 2.9 : t < 0.5 ? 1 : 1 - (t - 0.5) * 1.72);
    q.setFromUnitVectors(X, way); m4.compose(at, q, new THREE.Vector3(1, 1, 1));
    parts.push(lump(new THREE.CylinderGeometry(size * 0.8, size * 0.8, 0.13, 12).rotateZ(Math.PI / 2)).applyMatrix4(m4));
    if (t > 0.07 && t < 0.86) parts.push(new THREE.BoxGeometry(0.07, 0.06, size * 2.7).translate(0, size * 0.25, -size * 1.5).applyMatrix4(m4)); // neural spines point away from the belly
  }
  // Ribs, sweeping from the spine round to where the belly was.
  for (let i = 0; i < 13; i += 1) {
    const t = 0.2 + i * 0.024; spine.getPointAt(t, at); const long = 1.5 + Math.sin((i / 12) * Math.PI) * 1.15; const lean = (i - 6) * -0.03;
    tube([[at.x, at.y + 0.1, at.z + 0.1], [at.x + lean, at.y + 0.85, at.z + long * 0.4], [at.x + lean * 3 - 0.1, at.y + 0.7, at.z + long * 0.85], [at.x + lean * 5 - 0.25, at.y - 0.1, at.z + long * 1.12]], 0.065, 0.45);
    if (i % 2) tube([[at.x, at.y - 0.1, at.z + 0.1], [at.x + lean, at.y - 0.25, at.z + long * 0.5], [at.x + lean * 4 - 0.2, at.y - 0.45, at.z + long * 1.02]], 0.06, 0.4, darker);
  }
  // Hips, legs and the famous small arm.
  parts.push(lump(new THREE.SphereGeometry(0.75, 18, 12).scale(1.35, 0.42, 0.62), 0.16).translate(-1.35, 0.72, 0.35));
  tube([[-1.3, 0.75, 0.5], [-0.7, 0.72, 1.7], [-0.5, 0.6, 2.6]], 0.19, 0.85); tube([[-0.5, 0.6, 2.6], [-1.4, 0.5, 3.4], [-2.2, 0.36, 4.0]], 0.15, 0.7); tube([[-2.2, 0.36, 4.0], [-1.7, 0.28, 4.7], [-1.5, 0.22, 5.2]], 0.11, 0.8);
  [-0.5, 0, 0.5].forEach((s) => tube([[-1.5, 0.22, 5.2], [-1.15 + s * 0.5, 0.26, 5.75 - Math.abs(s) * 0.3], [-0.8 + s * 1.0, 0.1, 6.1 - Math.abs(s) * 0.4]], 0.07, 0.35));
  tube([[-1.6, 0.4, 0.4], [-2.3, 0.3, 1.5], [-2.9, 0.18, 2.2]], 0.18, 0.85, darker); tube([[-2.9, 0.18, 2.2], [-3.9, 0.1, 2.5], [-4.7, 0.02, 2.5]], 0.14, 0.7, darker);
  tube([[2.5, 0.75, 0.7], [2.7, 0.72, 1.25], [3.05, 0.62, 1.5]], 0.06, 0.7); [-0.06, 0.07].forEach((s) => tube([[3.05, 0.62, 1.5], [3.25 + s, 0.55, 1.62], [3.34 + s * 2, 0.42, 1.6]], 0.03, 0.3));
  // The skull: two deep jaws from one side profile, with its windows, and teeth like bananas.
  const skull = new THREE.Group(); skull.position.set(5.0, 0.3, -2.05); skull.rotation.set(-Math.PI / 2 + 0.16, 0, -0.32); skull.scale.setScalar(1.22);
  const profile = new THREE.Shape(); ([[-0.35, 0.05], [-0.3, 0.72], [0, 0.98], [0.5, 0.95], [1.05, 0.78], [1.6, 0.62], [1.82, 0.4], [1.78, 0.12], [1.1, 0.02], [0.4, 0.06], [0.1, -0.05]] as const).forEach(([x, y], i) => (i ? profile.lineTo(x, y) : profile.moveTo(x, y)));
  ([[0.28, 0.62, 0.15, 0.19], [0.74, 0.5, 0.2, 0.17], [1.52, 0.44, 0.09, 0.06], [-0.1, 0.42, 0.08, 0.17]] as const).forEach(([x, y, rx, ry]) => { const hole = new THREE.Path(); hole.absellipse(x, y, rx, ry, 0, Math.PI * 2, true, 0); profile.holes.push(hole); });
  const upper = new THREE.ExtrudeGeometry(profile, { depth: 0.42, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.08, bevelSegments: 4, curveSegments: 20 });
  const jawShape = new THREE.Shape(); ([[-0.3, -0.12], [0.2, -0.1], [1.0, -0.42], [1.66, -0.6], [1.7, -0.78], [1.3, -0.84], [0.5, -0.66], [-0.1, -0.5], [-0.42, -0.3]] as const).forEach(([x, y], i) => (i ? jawShape.lineTo(x, y) : jawShape.moveTo(x, y)));
  const jaw = new THREE.ExtrudeGeometry(jawShape, { depth: 0.36, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.06, bevelSegments: 3 });
  skull.add(new THREE.Mesh(upper, bone), new THREE.Mesh(jaw, bone));
  const inside = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(profile.getPoints())), paint('#3a2a1c')); inside.position.z = 0.16; skull.add(inside);
  const tooth = paint('#efe3c4', { roughness: 0.35 });
  for (let i = 0; i < 10; i += 1) for (const z of [0.02, 0.4]) { const x = 0.55 + i * 0.125; const h = 0.13 + Math.sin(i * 0.9) * 0.05; const top = new THREE.Mesh(new THREE.ConeGeometry(0.042, h * 1.5, 8).rotateX(Math.PI), tooth); top.position.set(x, 0.0 + (x > 1.1 ? (x - 1.1) * 0.16 : 0) - h * 0.6, z); const low = new THREE.Mesh(new THREE.ConeGeometry(0.036, h * 1.2, 8), tooth); low.position.set(x - 0.02, -0.24 - (x - 0.55) * 0.36 + h * 0.4, z); skull.add(top, low); }
  const strip = (list: THREE.BufferGeometry[]) => mergeGeometries(list.map((g) => { const flat = g.index ? g.toNonIndexed() : g; Object.keys(flat.attributes).forEach((name) => { if (name !== 'position' && name !== 'normal') flat.deleteAttribute(name); }); return flat; }))!;
  group.add(new THREE.Mesh(strip(parts), bone), new THREE.Mesh(strip(darker), old), skull);
  // The dig: stakes and string round it, a crate, and brushes left out.
  const string: THREE.Vector3[] = []; const corners: [number, number][] = [[-9, -6], [7.6, -4.4], [7.6, 7], [-9, 7]]; const wood = paint('#8a6a45', { roughness: 0.95 });
  corners.forEach(([x, z], i) => { const [x2, z2] = corners[(i + 1) % 4]; const stake = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.8, 0.07), wood); stake.position.set(x, 0.35, z); group.add(stake); string.push(new THREE.Vector3(x, 0.62, z), new THREE.Vector3(x2, 0.62, z2)); });
  const crate = new THREE.Mesh(new RoundedBoxGeometry(1.1, 0.6, 0.7, 2, 0.04), wood); crate.position.set(5.6, 0.3, 5.2); crate.rotation.y = 0.4; group.add(crate);
  mergeStatic(shade(group));
  group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(string), new THREE.LineBasicMaterial({ color: '#f3eee4' })));
  return group;
}

// ---------- The station ----------
export function spaceStation() {
  const group = new THREE.Group(); const white = paint('#e4e3de', { roughness: 0.45, metalness: 0.2 }); const metal = paint('#9da3aa', { metalness: 0.75, roughness: 0.35 });
  const can = (r: number, l: number, x: number, y: number, z: number, axis: 'x' | 'y' | 'z' = 'z') => { const g = new THREE.CylinderGeometry(r, r, l, 28); if (axis === 'z') g.rotateX(Math.PI / 2); if (axis === 'x') g.rotateZ(Math.PI / 2); const mesh = new THREE.Mesh(g, white); mesh.position.set(x, y, z); group.add(mesh); [-1, 1].forEach((s) => { const lip = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.05, r * 0.8, 0.5, 28), metal); if (axis === 'z') lip.rotation.x = Math.PI / 2; if (axis === 'x') lip.rotation.z = Math.PI / 2; lip.position.set(x + (axis === 'x' ? s * l / 2 : 0), y + (axis === 'y' ? s * l / 2 : 0), z + (axis === 'z' ? s * l / 2 : 0)); group.add(lip); }); };
  can(2.1, 9, 0, -3, 0); can(2.1, 8, 0, -3, 9.2); can(1.9, 11, 0, -3, -10.5); can(2.2, 9, 6.6, -3, 9.5, 'x'); can(2.1, 7, -5.6, -3, 9.5, 'x'); can(1.6, 5, 0, -7.4, 1.5, 'y');
  // The truss, and four pairs of wings on it.
  const LONG = 78; const bars: THREE.BufferGeometry[] = []; [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([y, z]) => bars.push(new THREE.BoxGeometry(LONG, 0.22, 0.22).translate(0, y * 1.2, z * 1.2)));
  for (let x = -LONG / 2; x < LONG / 2; x += 3) { bars.push(new THREE.BoxGeometry(0.16, 2.4, 0.16).translate(x, 0, 1.2), new THREE.BoxGeometry(0.16, 2.4, 0.16).translate(x, 0, -1.2), new THREE.BoxGeometry(3.8, 0.14, 0.14).rotateZ(0.67).translate(x + 1.5, 0, 1.2), new THREE.BoxGeometry(0.16, 0.16, 2.4).translate(x, 1.2, 0)); }
  group.add(new THREE.Mesh(mergeGeometries(bars)!, metal));
  const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 512; const c = canvas.getContext('2d')!; c.fillStyle = '#7d5a24'; c.fillRect(0, 0, 128, 512); for (let y = 0; y < 32; y += 1) for (let x = 0; x < 8; x += 1) { c.fillStyle = `hsl(${226 + ((x * y) % 5) * 3} 52% ${15 + ((x * 7 + y * 3) % 6) * 1.6}%)`; c.fillRect(x * 16 + 1, y * 16 + 1, 14, 14); }
  const cells = new THREE.CanvasTexture(canvas); cells.colorSpace = THREE.SRGBColorSpace; cells.anisotropy = 8; const panel = new THREE.MeshStandardMaterial({ map: cells, metalness: 0.7, roughness: 0.28, side: THREE.DoubleSide, emissive: '#1b2a55', emissiveIntensity: 0.35 });
  [-36, -26, 26, 36].forEach((x) => [-1, 1].forEach((s) => [-1.35, 1.35].forEach((dx) => { const wing = new THREE.Mesh(new THREE.PlaneGeometry(2.45, 17), panel); wing.position.set(x + dx * 1.5, s * 10.4, 0); wing.rotation.y = 0.5; group.add(wing); })));
  const foil = paint('#dfe3e6', { metalness: 0.3, roughness: 0.6, side: THREE.DoubleSide }); [-9, 9].forEach((x) => { const cooler = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 12), foil); cooler.position.set(x, 0, -8); cooler.rotation.x = Math.PI / 2; group.add(cooler); });
  return mergeStatic(group);
}
