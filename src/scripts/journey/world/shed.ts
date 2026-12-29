// The rover team's garage: a steel-framed shed with corrugated walls, a standing-seam roof, the
// roller door up and the lights on, and inside it the mess that building a rover makes.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { materialMaker, mergeStatic, seeded } from '../util';
import { metricBox, surfaceMaterial } from './surfaces';

const paint = materialMaker(0.55);

// Corrugated sheet as a normal map plus rust and streaks: `rust` 0..1.
function sheet(colour: string, rust: number, seam = false) {
  const N = 512; const colourMap = document.createElement('canvas'); colourMap.width = colourMap.height = N; const c = colourMap.getContext('2d')!; const random = seeded(seam ? 71 : 43);
  c.fillStyle = colour; c.fillRect(0, 0, N, N);
  for (let i = 0; i < 260; i += 1) { const x = random() * N; const y = random() * N; const l = 40 + random() * 260; const g = c.createLinearGradient(0, y, 0, y + l); const dark = random() < 0.6; g.addColorStop(0, dark ? 'rgba(60,50,40,0.16)' : 'rgba(255,255,255,0.1)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x, y, 1 + random() * 5, l); }
  for (let i = 0; i < 90 * rust; i += 1) { const x = random() * N; const y = N - random() ** 2.4 * N; const r = 4 + random() * 26; const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(122,62,26,${0.25 + random() * 0.4})`); g.addColorStop(1, 'rgba(122,62,26,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 3); }
  const map = new THREE.CanvasTexture(colourMap); map.colorSpace = THREE.SRGBColorSpace;
  const bumps = document.createElement('canvas'); bumps.width = N; bumps.height = 4; const b = bumps.getContext('2d')!; const image = b.createImageData(N, 4);
  for (let x = 0; x < N; x += 1) { const t = (x / N) * (seam ? 4 : 14); const f = t % 1; const slope = seam ? (f < 0.04 ? 0.9 : f < 0.08 ? -0.9 : 0) : Math.cos(f * Math.PI * 2) * 0.62; const l = Math.hypot(slope, 1); for (let y = 0; y < 4; y += 1) { const k = (y * N + x) * 4; image.data.set([(slope / l) * 127 + 128, 128, (1 / l) * 127 + 128, 255], k); } }
  b.putImageData(image, 0, 0); const normalMap = new THREE.CanvasTexture(bumps);
  [map, normalMap].forEach((t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; });
  return new THREE.MeshStandardMaterial({ map, normalMap, normalScale: new THREE.Vector2(1.1, 1), metalness: 0.55, roughness: 0.46 });
}

/** Local +z is the front. The door opening is 5 m wide, centred. */
export function roverGarage(sign: THREE.Texture) {
  const group = new THREE.Group(); const W = 16; const D = 12; const H = 5.6; const RISE = 2.1;
  const wall = sheet('#c3c9cc', 0.7); const roofing = sheet('#5c6870', 0.25, true); const trim = paint('#8d2a22', { roughness: 0.45, metalness: 0.3 }); const steel = paint('#5a6067', { metalness: 0.7, roughness: 0.4 });
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, turn = 0) => { const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); mesh.rotation.y = turn; mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); return mesh; };
  const TILE = 1.6;
  add(metricBox(0.12, H, D, TILE), wall, -W / 2, H / 2, -D / 2); add(metricBox(0.12, H, D, TILE), wall, W / 2, H / 2, -D / 2); add(metricBox(W, H, 0.12, TILE), wall, 0, H / 2, -D);
  [-1, 1].forEach((s) => add(metricBox(5.5, H, 0.12, TILE), wall, s * 5.25, H / 2, 0)); add(metricBox(5, 1.35, 0.12, TILE), wall, 0, H - 0.675, 0);
  // Gable ends and the pitched roof, with eaves and a ridge cap.
  [0, -D].forEach((z) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-W / 2, H, z, W / 2, H, z, 0, H + RISE, z], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, W / TILE, 0, W / 2 / TILE, RISE / TILE], 2)); if (z) g.setIndex([0, 2, 1]); else g.setIndex([0, 1, 2]); g.computeVertexNormals(); add(g, wall); });
  const slope = Math.hypot(W / 2 + 0.5, RISE * (1 + 0.5 / (W / 2))); const pitch = Math.atan2(RISE, W / 2);
  [-1, 1].forEach((s) => { const g = metricBox(D + 1.1, 0.09, slope, TILE * 1.25); const mesh = add(g, roofing, s * (W / 4 + 0.22), H + RISE / 2 - 0.02, -D / 2); mesh.rotation.set(0, Math.PI / 2, 0); mesh.rotateX(s * pitch); });
  add(new THREE.BoxGeometry(0.5, 0.14, D + 1.2), roofing, 0, H + RISE + 0.08, -D / 2);
  [-1, 1].forEach((s) => { add(new THREE.BoxGeometry(0.16, 0.18, D + 1.1), steel, s * (W / 2 + 0.42), H - 0.13, -D / 2); add(new THREE.CylinderGeometry(0.06, 0.06, H - 0.2, 10), steel, s * (W / 2 + 0.16), H / 2, 0.12); });
  [[-W / 2, 0.06], [W / 2, 0.06], [-W / 2, -D], [W / 2, -D]].forEach(([x, z]) => add(new THREE.BoxGeometry(0.2, H, 0.2), trim, x, H / 2, z));
  // The door: frame, drum housing, and the last few slats hanging down.
  [-1, 1].forEach((s) => add(new THREE.BoxGeometry(0.22, 4.3, 0.24), trim, s * 2.6, 2.15, 0.05)); add(new THREE.BoxGeometry(5.6, 0.5, 0.5), trim, 0, 4.45, 0.16);
  for (let i = 0; i < 4; i += 1) add(new RoundedBoxGeometry(4.95, 0.17, 0.05, 2, 0.02), steel, 0, 4.12 - i * 0.18, 0.02);
  // Side door, window, sign and the lamps over it.
  add(new RoundedBoxGeometry(1.05, 2.15, 0.08, 2, 0.02), trim, -5.6, 1.1, 0.1); add(new THREE.SphereGeometry(0.05, 12, 8), steel, -5.2, 1.05, 0.18);
  const glow = new THREE.MeshStandardMaterial({ color: '#20262c', emissive: '#ffdca6', emissiveIntensity: 0.55, roughness: 0.1 });
  [-3.9, 4.6].forEach((x) => { add(new THREE.BoxGeometry(1.7, 1.15, 0.1), steel, x, 2.2, 0.06); [-0.4, 0.4].forEach((d) => add(new THREE.PlaneGeometry(0.72, 0.95), glow, x + d, 2.2, 0.115)); });
  add(new THREE.BoxGeometry(6.3, 1.15, 0.1), trim, 0, H + 0.62, 0.12); add(new THREE.PlaneGeometry(6, 0.95), new THREE.MeshStandardMaterial({ map: sign, roughness: 0.5 }), 0, H + 0.62, 0.18);
  const lampLit = new THREE.MeshStandardMaterial({ color: '#fff4dc', emissive: '#ffd9a0', emissiveIntensity: 1.6 });
  [-2, 2].forEach((x) => { const neck = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0, 0], [0, 0.35, 0.18], [0, 0.42, 0.55], [0, 0.25, 0.72]].map(([a, b, c]) => new THREE.Vector3(a, b, c))), 16, 0.028, 8), steel); neck.position.set(x, H + 1.15, 0.15); group.add(neck); const hood = add(new THREE.ConeGeometry(0.24, 0.22, 20, 1, true), trim, x, H + 1.36, 0.88); (hood.material as THREE.Material).side = THREE.DoubleSide; add(new THREE.SphereGeometry(0.08, 12, 8), lampLit, x, H + 1.3, 0.88); });
  // Slab and apron, stained where things have dripped.
  const slab = surfaceMaterial('concrete', { color: '#a9a49a' }); add(metricBox(W + 0.6, 0.14, D + 0.6, 3), slab, 0, 0.03, -D / 2); add(metricBox(7, 0.1, 5, 3), slab, 0, 0.02, 2.6);
  // ---------- Inside ----------
  for (let z = -2; z > -D; z -= 3.2) { [-1, 1].forEach((s) => { const beam = add(new THREE.BoxGeometry(0.14, 0.22, W / 2 / Math.cos(pitch)), steel, s * W / 4, H + RISE / 2 - 0.22, z); beam.rotation.set(0, Math.PI / 2, 0); beam.rotateX(s * pitch); add(new THREE.BoxGeometry(0.18, H, 0.22), steel, s * (W / 2 - 0.16), H / 2, z); }); add(new THREE.BoxGeometry(W, 0.12, 0.1), steel, 0, H - 0.1, z); }
  const tube = new THREE.MeshBasicMaterial({ color: '#fffbe9' }); [-3.4, 0, 3.4].forEach((x) => { add(new THREE.BoxGeometry(0.26, 0.09, 2.6), paint('#e9e9e4'), x, H - 0.32, -5.6); const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.4, 8).rotateX(Math.PI / 2), tube); lamp.position.set(x, H - 0.4, -5.6); group.add(lamp); });
  const wood = paint('#8d6a45', { roughness: 0.9 }); const dark = paint('#24272c', { roughness: 0.7 }); const red = paint('#a5301f', { roughness: 0.35, metalness: 0.2 }); const random = seeded(5);
  // The bench the motors stand on, a pegboard of tools over the back one, and shelves of bins.
  add(new RoundedBoxGeometry(5, 0.1, 1.6, 2, 0.02), wood, 0, 0.85, -5); [[-2.3, -4.35], [2.3, -4.35], [-2.3, -5.65], [2.3, -5.65]].forEach(([x, z]) => add(new THREE.BoxGeometry(0.1, 0.8, 0.1), steel, x, 0.4, z)); add(new THREE.BoxGeometry(4.6, 0.05, 1.3), steel, 0, 0.25, -5);
  add(new RoundedBoxGeometry(7, 0.1, 1.1, 2, 0.02), wood, -3.6, 0.95, -D + 0.75); add(new THREE.BoxGeometry(6.8, 0.85, 0.9), dark, -3.6, 0.45, -D + 0.75); add(new THREE.BoxGeometry(6.6, 1.7, 0.05), paint('#b99a6c', { roughness: 0.95 }), -3.6, 2.1, -D + 0.12);
  for (let i = 0; i < 22; i += 1) { const x = -6.6 + random() * 6; const y = 1.55 + random() * 1.1; const l = 0.22 + random() * 0.35; const tool = add(new THREE.CapsuleGeometry(0.022, l, 4, 8), i % 3 ? steel : red, x, y, -D + 0.2); tool.rotation.z = (random() - 0.5) * 0.5; if (i % 4 === 0) add(new THREE.TorusGeometry(0.06, 0.02, 8, 16), steel, x, y + l / 2 + 0.05, -D + 0.2); }
  [0.5, 1.25, 2, 2.75].forEach((y) => { add(new THREE.BoxGeometry(5, 0.05, 0.75), steel, 5, y, -D + 0.6); for (let i = 0; i < 8; i += 1) if (random() < 0.85) { const tall = 0.26 + random() * 0.26; add(new RoundedBoxGeometry(0.48, tall, 0.55, 2, 0.03), paint(['#2f6fa8', '#c4271f', '#d9a21c', '#3a3f46', '#6b7a4a'][Math.floor(random() * 5)]), 2.85 + i * 0.6, y + tall / 2 + 0.03, -D + 0.6); } }); [2.55, 7.45].forEach((x) => add(new THREE.BoxGeometry(0.07, 3.2, 0.7), steel, x, 1.6, -D + 0.6));
  // A rolling tool chest, wheels waiting for a rover, a drum, crates.
  add(new RoundedBoxGeometry(1.15, 1.15, 0.65, 3, 0.03), red, -6.6, 0.75, -4.2, 0.5); for (let i = 0; i < 5; i += 1) { const drawer = add(new THREE.BoxGeometry(1.0, 0.02, 0.02), steel, -6.6 + Math.sin(0.5) * 0.34, 0.36 + i * 0.2, -4.2 + Math.cos(0.5) * 0.34, 0.5); drawer.castShadow = false; }
  const wheel = (x: number, y: number, z: number, flat: boolean, turn = 0) => { const holder = new THREE.Group(); const tyre = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.3, 28), dark); const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.32, 20), steel); holder.add(tyre, hub); for (let i = 0; i < 18; i += 1) { const cleat = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.05), dark); const a = (i / 18) * Math.PI * 2; cleat.position.set(Math.cos(a) * 0.41, 0, Math.sin(a) * 0.41); cleat.rotation.y = -a; holder.add(cleat); } if (!flat) holder.rotation.set(Math.PI / 2, 0, turn); holder.position.set(x, y, z); holder.traverse((o) => { o.castShadow = o.receiveShadow = true; }); group.add(holder); };
  [0.17, 0.48, 0.79].forEach((y) => wheel(5.9, y, -2.2, true)); wheel(5.0, 0.4, 0.75, false, 0.2);
  const drum = paint('#35639b', { metalness: 0.4, roughness: 0.4 }); add(new THREE.CylinderGeometry(0.33, 0.33, 0.95, 28), drum, 7.1, 0.52, 0.8); [0.22, 0.52, 0.82].forEach((y) => add(new THREE.CylinderGeometry(0.345, 0.345, 0.03, 28), drum, 7.1, y + 0.02, 0.8));
  add(new RoundedBoxGeometry(1, 0.7, 0.8, 2, 0.02), wood, -7, 0.4, 1.0, 0.2); add(new RoundedBoxGeometry(0.75, 0.5, 0.6, 2, 0.02), wood, -6.95, 1.0, 1.0, -0.15);
  return mergeStatic(group);
}
