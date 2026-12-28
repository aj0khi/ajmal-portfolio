// The launch pad: a scorched concrete deck with a flame trench under the engine, a red lattice
// service tower with floors, stairs and an access arm, lightning masts, floodlights, a water
// tank, and lines running everywhere. Local origin is the middle of the deck; the deck's top is
// at y = 1.2. The rover's side is kept clear by the caller's choice of `turn`.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { fbm, materialMaker, mergeStatic, softDot } from '../util';
import { surfaceMaterial } from './surfaces';

const paint = materialMaker(0.5);
export function launchPad() {
  const group = new THREE.Group(); const still = new THREE.Group(); group.add(still);
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => { const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; still.add(mesh); return mesh; };
  const concrete = surfaceMaterial('concrete', { color: '#b3ada2' });
  // The deck's top carries its own picture: painted rings, tyre marks, and soot blown outward.
  const N = 1024; const canvas = document.createElement('canvas'); canvas.width = canvas.height = N; const c = canvas.getContext('2d')!;
  c.fillStyle = '#a8a39a'; c.fillRect(0, 0, N, N);
  for (let i = 0; i < 24000; i += 1) { const v = Math.random() < 0.5 ? 60 : 210; c.fillStyle = `rgba(${v},${v},${v - 6},${Math.random() * 0.1})`; c.fillRect(Math.random() * N, Math.random() * N, 1 + Math.random() * 3, 1 + Math.random() * 3); }
  c.strokeStyle = 'rgba(60,58,54,0.5)'; c.lineWidth = 3; for (let i = 0; i <= 8; i += 1) { const p = (i / 8) * N; c.beginPath(); c.moveTo(p, 0); c.lineTo(p, N); c.moveTo(0, p); c.lineTo(N, p); c.stroke(); }
  c.translate(N / 2, N / 2);
  c.strokeStyle = '#d8b02a'; c.lineWidth = 16; c.beginPath(); c.arc(0, 0, N * 0.44, 0, 7); c.stroke(); c.strokeStyle = '#e8e4da'; c.lineWidth = 9; c.beginPath(); c.arc(0, 0, N * 0.3, 0, 7); c.stroke();
  for (let i = 0; i < 48; i += 1) { c.save(); c.rotate((i / 48) * Math.PI * 2); c.fillStyle = i % 2 ? '#1c1c1e' : '#d8b02a'; c.fillRect(N * 0.462, -N * 0.03, N * 0.03, N * 0.06); c.restore(); }
  for (let i = 0; i < 260; i += 1) { c.save(); c.rotate(Math.random() * 7); const l = N * (0.12 + Math.random() ** 2 * 0.36); const g = c.createLinearGradient(0, 0, l, 0); g.addColorStop(0, `rgba(18,16,15,${0.16 + Math.random() * 0.2})`); g.addColorStop(1, 'rgba(18,16,15,0)'); c.fillStyle = g; c.beginPath(); c.moveTo(0, -4); c.lineTo(l, -(6 + Math.random() * 20)); c.lineTo(l, 6 + Math.random() * 20); c.lineTo(0, 4); c.fill(); c.restore(); }
  const top = new THREE.CanvasTexture(canvas); top.colorSpace = THREE.SRGBColorSpace; top.anisotropy = 8;
  const RADIUS = 14; const HOLE = 2.7; const face = new THREE.Shape(); face.absarc(0, 0, RADIUS, 0, Math.PI * 2, false); const hole = new THREE.Path(); hole.absarc(0, 0, HOLE, 0, Math.PI * 2, true); face.holes.push(hole);
  const cover = new THREE.ShapeGeometry(face, 48); const uv = cover.attributes.uv as THREE.BufferAttribute; const flat = cover.attributes.position; for (let i = 0; i < uv.count; i += 1) uv.setXY(i, flat.getX(i) / RADIUS / 2 + 0.5, flat.getY(i) / RADIUS / 2 + 0.5); cover.rotateX(-Math.PI / 2);
  add(cover, new THREE.MeshStandardMaterial({ map: top, normalMap: concrete.normalMap, roughness: 0.92 }), 0, 1.2, 0);
  const side = new THREE.CylinderGeometry(RADIUS, RADIUS + 1.2, 1.2, 72, 1, true); const su = side.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < su.count; i += 1) su.setXY(i, su.getX(i) * 30, su.getY(i) * 0.4); add(side, concrete, 0, 0.6, 0);
  // The flame hole: a scorched well with a deflector in the bottom.
  const soot = paint('#1b1917', { roughness: 0.95, side: THREE.BackSide }); add(new THREE.CylinderGeometry(HOLE, HOLE, 3, 40, 1, true), soot, 0, -0.3, 0); add(new THREE.ConeGeometry(HOLE, 1.7, 40), paint('#33302c', { roughness: 0.7, metalness: 0.4 }), 0, -0.9, 0);
  const steel = paint('#6a6f76', { metalness: 0.7, roughness: 0.4 }); add(new THREE.TorusGeometry(HOLE + 0.12, 0.14, 10, 56).rotateX(Math.PI / 2), steel, 0, 1.22, 0);
  for (let i = 0; i < 4; i += 1) { const a = (i / 4) * Math.PI * 2; const clamp = add(new THREE.BoxGeometry(0.5, 1.0, 0.9), paint('#c9a227', { roughness: 0.5 }), Math.cos(a) * 3.15, 1.7, Math.sin(a) * 3.15); clamp.rotation.y = -a; }

  // The service tower.
  const red = paint('#a8382b', { roughness: 0.5, metalness: 0.35 }); const bars: THREE.BufferGeometry[] = []; const X = -8.4; const Z = -2; const HALF = 1.9; const TALL = 43; const FLOOR = 3.58;
  const bar = (a: [number, number, number], b: [number, number, number], r: number) => { const from = new THREE.Vector3(...a); const to = new THREE.Vector3(...b); const l = from.distanceTo(to); const g = new THREE.CylinderGeometry(r, r, l, 7, 1, true); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize())); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); bars.push(g); };
  const corners: [number, number][] = [[-HALF, -HALF], [HALF, -HALF], [HALF, HALF], [-HALF, HALF]];
  corners.forEach(([x, z]) => bar([X + x, 1.2, Z + z], [X + x, 1.2 + TALL, Z + z], 0.16));
  const grate = paint('#4b5057', { metalness: 0.6, roughness: 0.55 });
  for (let k = 0; k < 12; k += 1) {
    const y = 1.2 + k * FLOOR; const up = y + FLOOR;
    corners.forEach(([x, z], i) => { const [x2, z2] = corners[(i + 1) % 4]; bar([X + x, up, Z + z], [X + x2, up, Z + z2], 0.09); bar([X + x, y, Z + z], [X + (x + x2) / 2, up, Z + (z + z2) / 2], 0.06); bar([X + x2, y, Z + z2], [X + (x + x2) / 2, up, Z + (z + z2) / 2], 0.06); });
    if (k % 2) { add(new THREE.BoxGeometry(HALF * 2 + 1.5, 0.09, HALF * 2 + 1.5), grate, X, up, Z); const r = HALF + 0.72; ([[-r, -r], [r, -r], [r, r], [-r, r]] as [number, number][]).forEach(([x, z], i, all) => { const [x2, z2] = all[(i + 1) % 4]; [0.5, 1.0].forEach((h) => bar([X + x, up + h, Z + z], [X + x2, up + h, Z + z2], 0.028)); bar([X + x, up, Z + z], [X + x, up + 1, Z + z], 0.03); }); }
    // Stairs, zig-zagging up inside.
    const s = k % 2 ? 1 : -1; const flight = add(new THREE.BoxGeometry(HALF * 1.9, 0.08, 0.8), grate, X, y + FLOOR / 2, Z - 0.75 * s); flight.rotation.z = s * Math.atan2(FLOOR, HALF * 1.9); flight.scale.x = 1.35;
  }
  // The access arm out to the rocket, a boxed walkway with a white room on the end.
  const reach = -X - 3.6; ([[-0.75, 0], [0.75, 0], [-0.75, 1.9], [0.75, 1.9]] as const).forEach(([z, y]) => bar([X + HALF, 29 + y, Z + 2 * 0.5 + z], [X + HALF + reach - 1.4, 29 + y, 0.2 + z], 0.07));
  for (let i = 0; i <= 5; i += 1) { const t = i / 5; const x = X + HALF + (reach - 1.4) * t; const z = (Z + 1) * (1 - t) + 0.2 * t; [-0.75, 0.75].forEach((d) => { bar([x, 29, z + d], [x, 30.9, z + d], 0.045); if (i < 5) bar([x, 29, z + d], [x + (reach - 1.4) / 5, 30.9, z + d], 0.035); }); }
  add(new THREE.BoxGeometry(reach - 1.4, 0.08, 1.5), grate, X + HALF + (reach - 1.4) / 2, 29, -0.4); add(new THREE.BoxGeometry(1.7, 2.3, 2), paint('#e4e2dc'), X + HALF + reach - 1.2, 30, 0.1);
  // Two umbilicals drooping across, and a crane on top.
  const hose = paint('#1d1e22', { roughness: 0.8 }); [12, 21].forEach((y) => { const line = new THREE.CatmullRomCurve3([[X + HALF, y + 1.2, Z + 0.6], [-5, y - 0.8, -0.8], [-2.6, y, 0]].map(([a, b, d]) => new THREE.Vector3(a, b, d))); add(new THREE.TubeGeometry(line, 24, 0.13, 8), hose); bar([X + HALF, y + 1.6, Z + 0.6], [-3.4, y + 0.5, -0.4], 0.07); });
  const crown = 1.2 + TALL; bar([X, crown, Z], [X, crown + 3.4, Z], 0.2); bar([X - 3, crown + 3.1, Z], [X + 9, crown + 3.1, Z + 1.6], 0.15); bar([X, crown + 5, Z], [X + 8.6, crown + 3.1, Z + 1.55], 0.045); bar([X, crown + 5, Z], [X - 3, crown + 3.1, Z], 0.045); bar([X, crown + 3, Z], [X, crown + 5, Z], 0.12); add(new THREE.BoxGeometry(1.2, 1, 1), grate, X - 2.8, crown + 2.7, Z);
  add(mergeGeometries(bars)!, red);
  // Lightning masts, floodlight masts, the deluge tank, and pipe runs.
  ([[-19, 9], [-9, -19]] as const).forEach(([x, z]) => { const mast = add(new THREE.CylinderGeometry(0.12, 0.45, 58, 10), steel, x, 29, z); mast.castShadow = true; });
  const lens = new THREE.MeshStandardMaterial({ color: '#fffaf0', emissive: '#fff0d0', emissiveIntensity: 0 }); const flares: THREE.Sprite[] = []; const glow = new THREE.SpriteMaterial({ map: softDot(), color: '#fff0d0', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  ([[-25, 6], [9, -21]] as const).forEach(([x, z]) => {
    add(new THREE.CylinderGeometry(0.16, 0.3, 20, 10), steel, x, 10, z); const rack = new THREE.Group(); rack.position.set(x, 20, z); rack.lookAt(0, 14, 0); const frame = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.7, 0.16), grate); rack.add(frame);
    for (let i = 0; i < 8; i += 1) { const can = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.26, 0.34, 18).rotateX(Math.PI / 2), grate); can.position.set((i % 4) * 0.82 - 1.23, i < 4 ? 0.42 : -0.42, 0.24); const disc = new THREE.Mesh(new THREE.CircleGeometry(0.29, 20), lens); disc.position.copy(can.position).setZ(0.42); rack.add(can, disc); }
    still.add(rack); const flare = new THREE.Sprite(glow); flare.position.set(x, 20, z).multiplyScalar(0.985); flare.scale.setScalar(9); group.add(flare); flares.push(flare);
  });
  const white = paint('#dcdad3', { roughness: 0.4 }); add(new THREE.SphereGeometry(3.1, 32, 24), white, 13, 13, -19); [0, 1, 2, 3, 4].forEach((i) => { const a = (i / 5) * Math.PI * 2; const leg = add(new THREE.CylinderGeometry(0.17, 0.2, 12.6, 10), white, 13 + Math.cos(a) * 2.6, 6.2, -19 + Math.sin(a) * 2.6); leg.castShadow = true; }); add(new THREE.CylinderGeometry(0.42, 0.42, 10, 16), white, 13, 5, -19); add(new THREE.TorusGeometry(3.12, 0.12, 8, 48).rotateX(Math.PI / 2), steel, 13, 13, -19);
  [0, 0.42, 0.84].forEach((d, i) => { const run = new THREE.CatmullRomCurve3([[13 + d, 0.35, -19], [11 + d, 0.35, -14], [9.4 + d, 1.36, -10.4], [5 + d * 0.6, 1.38, -4.5], [2.4 + d * 0.4, 1.38, -2.6]].map(([x, y, z]) => new THREE.Vector3(x, y, z))); add(new THREE.TubeGeometry(run, 40, 0.13, 8), i === 1 ? paint('#c9a227') : steel); });
  mergeStatic(still);
  return { group, light(amount: number) { lens.emissiveIntensity = amount * 3; glow.opacity = amount * 0.5; flares.forEach((flare) => { flare.visible = amount > 0.01; }); } };
}

/** The rocket's skin: welded panels, a stringer pattern, stencilling, scuffs, and soot at the foot. */
export function hullSkin() {
  const W = 2048; const H = 2048; const make = () => { const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H; return canvas; };
  const colour = make(); const c = colour.getContext('2d')!; const rough = make(); const r = rough.getContext('2d')!; const relief = make(); const h = relief.getContext('2d')!;
  c.fillStyle = '#eceae4'; c.fillRect(0, 0, W, H); r.fillStyle = '#6a6a6a'; r.fillRect(0, 0, W, H); h.fillStyle = '#808080'; h.fillRect(0, 0, W, H);
  const rows = 13; const row = H / rows;
  for (let y = 0; y < rows; y += 1) for (let x = 0; x < 12; x += 1) { const v = 232 + (fbm(x * 3.1 + 5, y * 2.7 + 5, 2) - 0.45) * 26; c.fillStyle = `rgb(${v},${v - 1},${v - 5})`; c.fillRect((x * W) / 12, y * row, W / 12, row); const q = 92 + Math.random() * 34; r.fillStyle = `rgb(${q},${q},${q})`; r.fillRect((x * W) / 12, y * row, W / 12, row); }
  for (let y = 0; y <= rows; y += 1) { c.fillStyle = 'rgba(70,72,76,0.5)'; c.fillRect(0, y * row - 1.5, W, 3); h.fillStyle = '#4c4c4c'; h.fillRect(0, y * row - 3, W, 6); h.fillStyle = '#b8b8b8'; h.fillRect(0, y * row + 3, W, 3); for (let x = 0; x < 180; x += 1) { h.fillStyle = '#c8c8c8'; h.beginPath(); h.arc((x * W) / 180, y * row + 13, 2.6, 0, 7); h.arc((x * W) / 180, y * row - 13, 2.6, 0, 7); h.fill(); } }
  for (let x = 0; x < 12; x += 1) { c.fillStyle = 'rgba(70,72,76,0.32)'; c.fillRect((x * W) / 12 - 1, 0, 2, H); h.fillStyle = '#5c5c5c'; h.fillRect((x * W) / 12 - 2, 0, 4, H); }
  // The intertank: close-set stringers.
  for (let x = 0; x < 200; x += 1) { h.fillStyle = x % 2 ? '#a4a4a4' : '#606060'; h.fillRect((x * W) / 200, row * 6, W / 200, row); } c.fillStyle = 'rgba(40,42,46,0.1)'; c.fillRect(0, row * 6, W, row);
  // Black roll-pattern blocks and a red band.
  c.fillStyle = '#202227'; [0, 0.5].forEach((o) => { c.fillRect(W * o, row * 0.4, W * 0.25, row * 1.4); c.fillRect(W * (o + 0.25) % W, row * 1.8, W * 0.25, row * 1.4); }); c.fillStyle = '#b8281f'; c.fillRect(0, row * 5.62, W, row * 0.3);
  // Its name, up the side, twice round.
  c.fillStyle = '#23252a'; c.textAlign = 'center'; c.textBaseline = 'middle'; [0.25, 0.75].forEach((o) => { c.save(); c.translate(W * o, row * 9.4); c.rotate(-Math.PI / 2); c.scale(1, 0.62); c.font = '800 190px "Arial Narrow", sans-serif'; c.fillText('DRIVEWAY', 0, 0); c.restore(); });
  for (let i = 0; i < 420; i += 1) { const x = Math.random() * W; const y = Math.random() * H; const l = 40 + Math.random() * 340; const g = c.createLinearGradient(0, y, 0, y + l); g.addColorStop(0, `rgba(80,76,70,${Math.random() * 0.1})`); g.addColorStop(1, 'rgba(80,76,70,0)'); c.fillStyle = g; c.fillRect(x, y, 1 + Math.random() * 7, l); }
  { const g = c.createLinearGradient(0, H * 0.76, 0, H); g.addColorStop(0, 'rgba(26,22,20,0)'); g.addColorStop(1, 'rgba(26,22,20,0.62)'); c.fillStyle = g; c.fillRect(0, H * 0.76, W, H * 0.24); for (let i = 0; i < 150; i += 1) { const x = Math.random() * W; const top = H * (0.68 + Math.random() * 0.26); const s = c.createLinearGradient(0, H, 0, top); s.addColorStop(0, 'rgba(22,18,16,0.4)'); s.addColorStop(1, 'rgba(22,18,16,0)'); c.fillStyle = s; c.fillRect(x, top, 6 + Math.random() * 34, H - top); } }
  const wrap = (canvas: HTMLCanvasElement, srgb = false) => { const t = new THREE.CanvasTexture(canvas); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
  return new THREE.MeshStandardMaterial({ map: wrap(colour, true), roughnessMap: wrap(rough), roughness: 1, bumpMap: wrap(relief), bumpScale: 1.6, metalness: 0.12 });
}
