// Downtown Calgary: a skyline shaped after the city's own (the crescent and steel diagrid of The
// Bow, Telus Sky's twist, Bankers Hall's two hats, the red granite of Suncor Energy Centre,
// Eighth Avenue Place's sliced tops, Brookfield Place's rounded corners), at about 0.4 scale and
// without any names or logos. The walls themselves are in facade.ts.
import * as THREE from 'three';
import { seeded, softDot } from '../util';
import { Builder, crescent, facade, grown, lights, MAX, outward, place, rect, rounded, skins, type Point, type Skin } from './facade';
import { castConcrete, metricBox, surfaceMaterial } from './surfaces';

export interface CityTower { name: string; x: number; z: number; height: number; radius: number; id: number }

/** The campus library: a box of coloured glass on slim white frames, over a recessed ground floor. */
export function campusLibrary() {
  const build = new Builder(); const group = new THREE.Group();
  build.use(skins.campus, MAX - 1);
  lights.uLit.value[MAX - 1] = 0.5;
  build.stack(outward(rect(24, 20)), 0, 4.4, { roof: '#d9d8d2' });
  build.stack(outward(rect(27, 23)), 4.5, 20, { roof: '#d9d8d2' });
  build.cap(outward(rect(27, 23)), () => 4.5, '#cfcdc6');
  group.add(build.mesh(facade()));
  const white = new THREE.MeshStandardMaterial({ color: '#e9e6df', roughness: 0.6 });
  const slab = (w: number, h: number, d: number, y: number) => { const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), white); mesh.position.y = y; mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); };
  slab(28.4, 0.7, 24.4, 20.3); slab(27.6, 0.45, 23.6, 4.45); slab(10, 2.4, 8, 21.8);
  for (let i = 0; i < 6; i += 1) for (const z of [-10.9, 10.9]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 4.4, 12), white); post.position.set(-12 + i * 4.8, 2.2, z); post.castShadow = true; group.add(post); }
  return group;
}

/** WayBionic's lab, front at z = 0: a glazed workshop under a cast-concrete upper floor that oversails it. */
export function roboticsLab(sign: THREE.Texture) {
  const group = new THREE.Group(); const build = new Builder();
  build.use(skins.lab, MAX - 2);
  lights.uLit.value[MAX - 2] = 1.2; // someone is always in the workshop
  const at = (w: number, d: number, x: number, z: number) => outward(rect(w, d)).map(([a, b]): Point => [a + x, b + z]);
  build.stack(at(22.4, 12.6, 0, -7), 0, 4.3, { roof: '#5a5d61' });
  // The clerestory: a strip of glass between the upper floor and its roof.
  build.stack(at(23.2, 13.2, 0, -7), 8.7, 9.6, { roof: '#5a5d61' });
  group.add(build.mesh(facade()));
  const cast = castConcrete(0.5);
  const steel = new THREE.MeshStandardMaterial({ color: '#2b2e33', roughness: 0.42, metalness: 0.7 });
  const zinc = new THREE.MeshStandardMaterial({ color: '#9aa0a5', roughness: 0.5, metalness: 0.6 });
  const oak = new THREE.MeshStandardMaterial({ color: '#8d6540', roughness: 0.7 });
  const slab = (w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material, tile = 0) => { const mesh = new THREE.Mesh(tile ? metricBox(w, h, d, tile) : new THREE.BoxGeometry(w, h, d), material); mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); return mesh; };
  // Upper floor in cast panels, with real joints between them and tie holes in rows.
  const panels = 6; const wide = 25 / panels; const hole = new THREE.MeshStandardMaterial({ color: '#6c6a66', roughness: 1 });
  slab(24.8, 4.3, 14.3, 0, 6.5, -6.6, new THREE.MeshStandardMaterial({ color: '#4e4d4a', roughness: 1 }));
  for (let i = 0; i < panels; i += 1) [5.42, 7.6].forEach((y) => slab(wide - 0.05, 2.13, 0.16, -12.5 + wide * (i + 0.5), y, 0.6, cast, 4));
  for (const side of [-1, 1]) for (let i = 0; i < 4; i += 1) [5.42, 7.6].forEach((y) => slab(0.16, 2.13, 3.52, side * 12.45, y, 0.48 - 3.57 * (i + 0.5), cast, 4));
  const holes = new THREE.InstancedMesh(new THREE.CircleGeometry(0.035, 10), hole, panels * 8); const spot = new THREE.Matrix4(); let n = 0;
  for (let i = 0; i < panels; i += 1) [-1, 1].forEach((sx) => [4.8, 6.05, 6.98, 8.23].forEach((y) => holes.setMatrixAt(n++, spot.makeTranslation(-12.5 + wide * (i + 0.5) + sx * 1.35, y, 0.685))));
  group.add(holes);
  // Roof, edge trim, fins at the glass, the door, and the soffit lights.
  slab(26, 0.32, 15.4, 0, 9.8, -6.6, zinc); slab(26.1, 0.1, 15.5, 0, 9.98, -6.6, steel); slab(24.9, 0.1, 14.5, 0, 4.36, -6.55, oak);
  for (let i = 0; i < 13; i += 1) slab(0.07, 4.25, 0.26, -10.5 + i * 1.75, 2.15, -0.62, steel);
  slab(22.4, 0.24, 0.3, 0, 0.12, -0.62, steel);
  [-7.05, -8.05].forEach((x) => { slab(0.96, 2.5, 0.06, x, 1.35, -0.5, new THREE.MeshStandardMaterial({ color: '#7f979d', roughness: 0.08, metalness: 0.7 })); slab(0.04, 1.1, 0.06, x + (x > -7.5 ? -0.36 : 0.36), 1.4, -0.42, zinc); });
  const lamp = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffe2b0', emissiveIntensity: 2.4 });
  const cans = new THREE.InstancedMesh(new THREE.CircleGeometry(0.11, 16).rotateX(Math.PI / 2), lamp, 12);
  for (let i = 0; i < 12; i += 1) cans.setMatrixAt(i, spot.makeTranslation(-11 + i * 2, 4.3, 0.1)); group.add(cans);
  const strip = slab(24.6, 0.035, 0.05, 0, 4.36, 0.7, lamp); strip.castShadow = false;
  // Plant on the roof.
  slab(5, 1.5, 3.2, -5.5, 10.7, -8, zinc); slab(2.4, 1, 2.4, 3, 10.5, -9, zinc);
  for (let i = 0; i < 9; i += 1) slab(4.9, 0.05, 0.05, -5.5, 10.15 + i * 0.14, -6.38, steel);
  [[1.6, -5], [7, -9], [8.2, -9]].forEach(([x, z]) => { const flue = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1.6, 14), zinc); flue.position.set(x, 10.7, z); flue.castShadow = true; group.add(flue); });
  // Paving, two planters, and the name in the joint between the panels.
  slab(26, 0.14, 11, 0, 0.0, 4.6, castConcrete(0.3), 3);
  const leaf = new THREE.MeshStandardMaterial({ color: '#4f6d3d', roughness: 0.95 }); const random = seeded(88);
  [-11, 11].forEach((x) => { slab(2.6, 0.62, 1.1, x, 0.35, 2.4, cast, 3); for (let i = 0; i < 26; i += 1) { const blade = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.7 + random() * 0.7, 4), leaf); blade.position.set(x + (random() - 0.5) * 2.2, 0.95, 2.4 + (random() - 0.5) * 0.7); blade.rotation.set((random() - 0.5) * 0.7, random() * 6, (random() - 0.5) * 0.7); group.add(blade); } });
  const board = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.22), new THREE.MeshStandardMaterial({ map: sign, roughness: 0.5, emissive: '#ffffff', emissiveMap: sign, emissiveIntensity: 0.18 })); board.position.set(-3.6, 6.5, 0.8); group.add(board);
  slab(10.16, 1.36, 0.1, -3.6, 6.5, 0.73, steel);
  return group;
}

// The towers that would stand beside the campus road. They're left out from there on (sites.ts).
const isCore = (x: number, z: number) => x > 40 && x < 110 && z < -320 && z > -385 && !(x > 100 && z > -340);

export function buildCity(still: boolean) {
  const group = new THREE.Group(); const core = new THREE.Group(); group.add(core);
  const parts = { west: new Builder(), river: new Builder(), east: new Builder(), core: new Builder() }; let build = parts.east; // drawn apart, so a view pays only for the ones in it
  const towers: CityTower[] = [];
  const random = seeded(88);
  const beacons: THREE.Vector3[] = [];
  const grounds: { x: number; z: number; w: number; d: number; turn: number }[] = [];
  type Put = (plan: Point[], turn?: number) => Point[];
  const tower = (name: string, skin: Skin, x: number, z: number, height: number, radius: number, make: (put: Put, turn: number) => void, turn = 0) => {
    build = isCore(x, z) ? parts.core : x < 0 ? parts.west : z > -200 ? parts.river : parts.east; build.use(skin, towers.length);
    towers.push({ name, x, z, height, radius, id: towers.length });
    make((plan, more = 0) => outward(place(plan, x, z, turn + more)), turn);
    grounds.push({ x, z, w: radius * 2.1, d: radius * 2.1, turn });
    if (height > 60) beacons.push(new THREE.Vector3(x, height + 2.5, z));
  };

  // ---------- What goes on every kind of tower ----------
  const LOUVRE = '#9aa3a8'; const PLANT = '#c3c8ca'; const DARK = '#5b6369';
  /** Plant behind a louvred screen, cooling towers, a window-cleaners' crane reaching over the edge, a mast. */
  const rooftop = (x: number, z: number, y: number, w: number, d: number, turn: number, kit: { crane?: boolean; mast?: number; pad?: boolean } = {}) => {
    const t = build.trim; const at = (u: number, v: number): Point => place([[u, v]], x, z, turn)[0]; const front = place([[0, 1]], 0, 0, turn)[0];
    const screen = outward(place(rect(w * 0.56, d * 0.56), x, z, turn)); t.prism(screen, y, y + 3.1, LOUVRE, DARK); for (let k = 0; k < 5; k += 1) t.ring(screen, y + 0.5 + k * 0.58, 0.09, 0.16, '#b3bbbf');
    [[-0.16, -0.12], [0.06, -0.12], [0.06, 0.12]].forEach(([u, v]) => { const [px, pz] = at(u * w, v * d); t.box(px, y + 3.1, pz, 2.1, 1.15, 1.8, PLANT, front); t.drum(px, y + 4.25, pz, 0.72, 0.42, DARK, 10); });
    [[0.38, -0.36], [-0.38, 0.35], [-0.36, -0.38]].forEach(([u, v], i) => { const [px, pz] = at(u * w, v * d); t.box(px, y, pz, 1.2 + random(), 0.9 + random() * 0.9, 1.1 + random(), i ? PLANT : LOUVRE, front); });
    const [lx, lz] = at(-w * 0.17, d * 0.13); t.box(lx, y + 3.1, lz, 3, 2.2, 2.6, '#aeb5b8', front);
    if (kit.crane) { const [cx, cz] = at(w * 0.36, d * 0.3); const [ex, ez] = at(w * 0.5 + 2.4, d * 0.42); const [bx, bz] = at(w * 0.24, d * 0.2); t.drum(cx, y, cz, 0.55, 1.5, '#d9a63a', 10); t.bar([bx, y + 2.3, bz], [ex, y + 4.6, ez], 0.3, '#e2b04a'); t.bar([ex, y + 4.6, ez], [ex, y - 7, ez], 0.06, '#3a3f43', [1, 0, 0]); t.box(ex, y - 8.1, ez, 2.6, 1.1, 0.8, '#d7dadc', front, true); }
    if (kit.mast) { const [mx, mz] = at(-w * 0.17, d * 0.13); t.drum(mx, y + 5.3, mz, 0.16, kit.mast, '#e4e6e7', 6, 0.35); [0.45, 0.7].forEach((k) => t.drum(mx, y + 5.3 + kit.mast! * k, mz, 0.3, 0.5, '#c4482f', 6)); }
    if (kit.pad) { t.drum(x, y + 5.4, z, 5, 0.3, '#59626a', 24); t.drum(x, y + 5.72, z, 3.3, 0.03, '#e9e6da', 24); t.drum(x, y + 5.76, z, 2.8, 0.03, '#59626a', 24); }
  };
  /** The street: glass lobbies behind a row of columns, a canopy at the door, and a floor or two over them. */
  const podium = (put: Put, turn: number, w: number, d: number, top: number, coping: string) => {
    const t = build.trim; const foot = put(rect(w, d)); build.stack(put(rect(w - 2.6, d - 2.6)), 0, 3.4, { plain: true });
    foot.forEach((a, i) => { const b = foot[(i + 1) % 4]; const long = Math.hypot(b[0] - a[0], b[1] - a[1]); const n = Math.max(2, Math.round(long / 4)); for (let k = 0; k < n; k += 1) { const f = k / n; const cx = a[0] + (b[0] - a[0]) * f; const cz = a[1] + (b[1] - a[1]) * f; t.box(cx + (towersAt().x - cx) * 0.035, 0, cz + (towersAt().z - cz) * 0.035, 0.62, 3.4, 0.62, coping, place([[0, 1]], 0, 0, turn)[0]); } });
    t.ring(foot, 3.62, 0.24, 0.5, coping); t.prism(foot, 3.38, 3.9, coping); build.stack(foot, 3.9, top, { roof: '#5b6064' });
    const { x, z } = towersAt(); const [dx, dz] = place([[0, d / 2 + 1.2]], x, z, turn)[0]; t.box(dx, 2.7, dz, 6, 0.22, 2.8, '#e6e2d8', place([[0, 1]], 0, 0, turn)[0], true);
  };
  const towersAt = () => towers[towers.length - 1];
  /** Balconies up the middle bays of two walls. */
  const balconies = (plan: Point[], low: number, high: number, sides: number[]) => {
    const skin = build.current; const every = skin.pier![0]; sides.forEach((i) => { const a = plan[i]; const b = plan[(i + 1) % plan.length]; const long = Math.hypot(b[0] - a[0], b[1] - a[1]); const bays = Math.max(1, Math.round(long / every)); const wide = long / bays; const n: Point = [-(b[1] - a[1]) / long, (b[0] - a[0]) / long];
      for (let k = bays > 2 ? 1 : 0; k < (bays > 2 ? bays - 1 : bays); k += 1) { const f = (k + 0.5) / bays; const x = a[0] + (b[0] - a[0]) * f; const z = a[1] + (b[1] - a[1]) * f; for (let y = low + skin.floor * 2; y < high - skin.floor; y += skin.floor) { build.trim.box(x + n[0] * 0.62, y - 0.07, z + n[1] * 0.62, wide - 0.95, 0.14, 1.24, '#eee3cd', n, true); build.trim.box(x + n[0] * 1.2, y + 0.07, z + n[1] * 1.2, wide - 0.95, 0.66, 0.05, '#a9c3cf', n, false, false); } } });
  };
  /** Capping stones along a sloping top. */
  const coping = (plan: Point[], top: (p: Point) => number, colour: string) => plan.forEach((a, i) => { const b = plan[(i + 1) % plan.length]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]); build.trim.bar([a[0], top(a) + 0.2, a[1]], [b[0], top(b) + 0.2, b[1]], 0.62, colour, [-(b[1] - a[1]) / l, 0, (b[0] - a[0]) / l]); });
  /** Steel triangles, six floors tall, wrapped round a plan. */
  const diagrid = (plan: Point[], high: number, across: number, up: number, colour: string) => {
    const n = plan.length; const long = plan.map((a, i) => Math.hypot(plan[(i + 1) % n][0] - a[0], plan[(i + 1) % n][1] - a[1])); const around = long.reduce((sum, l) => sum + l, 0); const modules = Math.round(around / across);
    const out = (i: number): Point => { const a = plan[(i - 1 + n) % n]; const b = plan[(i + 1) % n]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; };
    const at = (s: number) => { let left = (((s / modules) % 1) + 1) % 1 * around; let i = 0; while (left > long[i] && i < n - 1) { left -= long[i]; i += 1; } const j = (i + 1) % n; const t = left / long[i]; const [p, q] = [out(i), out(j)]; const nx = p[0] + (q[0] - p[0]) * t; const nz = p[1] + (q[1] - p[1]) * t; const l = Math.hypot(nx, nz) || 1; return { x: plan[i][0] + (plan[j][0] - plan[i][0]) * t, z: plan[i][1] + (plan[j][1] - plan[i][1]) * t, nx: nx / l, nz: nz / l }; };
    for (let k = 0; k < modules; k += 1) for (let j = 0; j * up < high; j += 1) [1, -1].forEach((way) => { let last: [number, number, number] | null = null; for (let q = 0; q <= 5; q += 1) { const f = Math.min(q / 5, (high - j * up) / up); const p = at(k + (way > 0 ? f : 1 - f)); const here: [number, number, number] = [p.x + p.nx * 0.14, (j + f) * up, p.z + p.nz * 0.14]; if (last && here[1] > last[1] + 0.01) build.trim.bar(last, here, 0.4, colour, [p.nx, 0, p.nz]); last = here; } });
    for (let y = up / 2; y < high; y += up / 2) build.trim.ring(plan, y, 0.2, 0.3, colour);
  };

  // ---------- The ones Calgary would recognise ----------
  // The crescent: glass on a steel diagrid, its hollow side to the south-west sun.
  tower('The crescent tower', skins.bow, 124, -304, 95, 17, (put) => {
    const plan = put(crescent(19, 2.0, 11)); build.stack(plan, 0, 95.2, { round: true, roof: '#6a7278' }); diagrid(plan, 95.2, 10.2, 20.4, '#e4eaed');
    const screen = grown(plan, -1.8); build.trim.prism(screen, 95, 98.4, '#a4adb2', DARK); for (let k = 0; k < 4; k += 1) build.trim.ring(screen, 95.9 + k * 0.7, 0.08, 0.16, '#c2cace');
  }, 0.75);
  // Rounded corners, very slightly tapered, the tallest, with an open crown.
  tower('The rounded tower', skins.blue, 142, -338, 102, 14, (put) => {
    build.stack(put(rounded(24, 22, 6)), 0, 74.8, { round: true }); const upper = put(rounded(22.4, 20.4, 5.6)); build.stack(upper, 74.8, 102, { round: true });
    const crown = grown(upper, -0.9); build.trim.ring(crown, 107.4, 0.1, 0.5, '#dfe6eb'); build.trim.ring(crown, 104.9, 0.05, 0.24, '#dfe6eb'); crown.forEach(([x, z], i) => { if (i % 2 === 0) build.trim.box(x, 102, z, 0.3, 5.5, 0.3, '#dfe6eb'); });
    for (let i = 0; i < 4; i += 1) { const a = crown[(i * 8 + 7) % crown.length]; const b = crown[(i * 8 + 8) % crown.length]; for (let k = 1; k < 6; k += 1) build.trim.box(a[0] + ((b[0] - a[0]) * k) / 6, 102, a[1] + ((b[1] - a[1]) * k) / 6, 0.22, 5.5, 0.22, '#dfe6eb'); }
    rooftop(142, -338, 102.1, 16, 15, 0.3, {});
  }, 0.3);
  // The twist: each few floors turned and shaved a little from the last, with a pale slab edge at every turn.
  tower('The twisting tower', skins.sky, 107, -326, 90, 12, (put) => {
    const steps = 26;
    for (let i = 0; i < steps; i += 1) {
      const t = i / steps; const size = 19 - t * t * 7; const plan = put(rect(size, size * (0.98 - t * 0.12)), t * 0.62);
      build.stack(plan, i * 3.4, (i + 1) * 3.4, { roof: '#9aa3a8', plain: true }); build.trim.ring(plan, (i + 1) * 3.4, 0.2, 0.26, '#eef2f3');
    }
    const cap = put(rect(8, 7), 0.62); build.trim.prism(cap, 88.4, 91.4, '#c7ced1', DARK); build.trim.drum(107, 91.4, -326, 0.15, 6, '#e4e6e7', 6, 0.35);
  }, 0.2);
  // Red granite, two blocks of different heights with sliced tops.
  tower('The granite tower', skins.granite, 53, -324, 82, 13, (put) => {
    const plan = put([[-9, 9], [9, 9], [9, -5], [5, -9], [-9, -9]]); const top = ([x]: Point) => 82 - Math.max(0, (x - 49) * 0.55); build.stack(plan, 0, top, { roof: '#6f5148' }); coping(plan, top, '#a06c5c');
    const foot = grown(plan, 1.4); build.trim.ring(foot, 5.1, 0.2, 0.7, '#a06c5c'); build.stack(foot, 0, 5.1, { roof: '#7d574b' });
  }, 0.1);
  tower('The small granite tower', skins.granite, 62, -341, 46, 11, (put) => { const plan = put(rect(14, 14)); const top = ([x]: Point) => 46 - Math.max(0, (64 - x) * 0.5); build.stack(plan, 0, top, { roof: '#6f5148' }); coping(plan, top, '#a06c5c'); }, 0.1);
  // The twins, one gold hat and one silver.
  const hats: { x: number; z: number; y: number; gold: boolean }[] = [];
  [[60, -356, true], [79, -372, false]].forEach(([x, z, gold]) => tower(gold ? 'The gold-hatted twin' : 'The silver-hatted twin', skins.pink, x as number, z as number, 77, 12, (put) => {
    build.stack(put([[-8, 10], [8, 10], [10, 8], [10, -8], [8, -10], [-8, -10], [-10, -8], [-10, 8]]), 0, 66.3);
    build.stack(put([[-6, 8], [6, 8], [8, 6], [8, -6], [6, -8], [-6, -8], [-8, -6], [-8, 6]]), 66.3, 76.5);
    hats.push({ x: x as number, z: z as number, y: 77, gold: gold as boolean });
    build.trim.drum(x as number, 85.2, z as number, 0.13, 6.5, '#e8e3d6', 6, 0.4);
  }, 0.5));
  // Two glass prisms cut on a slant, their fins running on past the roof.
  tower('The sliced tower', skins.steel, 152, -312, 86, 13, (put) => { const plan = put(rect(20, 18)); const top = ([x, z]: Point) => 80 + (x - 152) * 0.55 + (z + 312) * 0.25; build.stack(plan, 0, top); coping(plan, top, '#dde4e8'); }, 0.35);
  tower('The lower sliced tower', skins.steel, 126, -362, 68, 12, (put) => { const plan = put(rect(18, 17)); const top = ([x, z]: Point) => 63 - (x - 126) * 0.55 + (z + 362) * 0.25; build.stack(plan, 0, top); coping(plan, top, '#dde4e8'); }, 0.35);
  // ---------- Everyone else: office slabs and apartment blocks, some of them stepped ----------
  const plain: [number, number, number, number, number, keyof typeof skins, number][] = [
    [-74, -206, 58, 18, 16, 'dark', 0.1], [-98, -186, 44, 20, 15, 'sand', 0.25], [-92, -244, 74, 17, 17, 'blue', 0.1], [-122, -216, 88, 19, 18, 'steel', 0.3],
    [-126, -262, 60, 22, 15, 'granite', 0.15], [-72, -282, 40, 16, 15, 'sand', 0.2], [-150, -240, 66, 18, 18, 'dark', 0.4], [44, -166, 36, 16, 14, 'sand', 0.12],
    [66, -160, 52, 16, 16, 'dark', 0.12], [92, -156, 42, 20, 14, 'steel', 0.2], [176, -304, 58, 18, 16, 'dark', 0.2], [166, -334, 74, 17, 18, 'blue', 0.3],
    [104, -378, 56, 20, 16, 'sand', 0.2], [148, -384, 48, 18, 15, 'dark', 0.35], [164, -360, 62, 16, 17, 'steel', 0.1]
  ];
  plain.forEach(([x, z, height, w, d, skin, turn], i) => tower(skin === 'sand' ? 'An apartment block' : 'An office tower', skins[skin], x, z, height, Math.max(w, d) * 0.62, (put) => {
    const { floor, ledge } = skins[skin] as Skin; const stepped = random() < 0.5; const base = 7.3; const floors = Math.round((height - base) / floor); const waist = base + Math.round(floors * (0.55 + random() * 0.25)) * floor; const top = base + floors * floor;
    podium(put, turn, w + 4, d + 4, base, ledge![2]);
    const shaft = put(rect(w, d)); const upper = put(rect(w * 0.76, d * 0.82)); build.stack(shaft, base, stepped ? waist : top); if (stepped) build.stack(upper, waist, top);
    if (skin === 'sand') { balconies(shaft, base, stepped ? waist : top, [0, 2]); if (stepped) balconies(upper, waist, top, [0]); }
    rooftop(x, z, top + 0.1, stepped ? w * 0.76 : w, stepped ? d * 0.82 : d, turn, { crane: i % 3 === 0 && skin !== 'sand', mast: height > 58 && i % 2 === 1 ? 8 + random() * 5 : undefined, pad: i === 10 });
  }, turn));

  const skinned = facade(); Object.values(parts).forEach((part) => (part === parts.core ? core : group).add(part.mesh(skinned), part.trim.mesh()));
  hats.forEach(({ x, z, y, gold }) => {
    const hat = new THREE.Mesh(new THREE.LatheGeometry([[9.2, 0], [9.2, 0.7], [7.4, 1], [7, 3.4], [5.6, 6], [3.2, 7.8], [0, 8.4]].map(([r, h]) => new THREE.Vector2(r, h)), 8, Math.PI / 8 + 0.5), new THREE.MeshStandardMaterial({ color: gold ? '#d6a243' : '#c4ccd3', metalness: 0.8, roughness: 0.34, flatShading: true }));
    hat.position.set(x, y, z);
    hat.castShadow = true;
    core.add(hat);
  });
  // Paved plazas.
  const paving = surfaceMaterial('concrete', { color: '#a8a59d' });
  grounds.forEach(({ x, z, w, d, turn }, i) => {
    const slab = new THREE.Mesh(new THREE.PlaneGeometry(w + 5, d + 5).rotateX(-Math.PI / 2).rotateY(turn), paving);
    const uv = slab.geometry.attributes.uv as THREE.BufferAttribute;
    for (let k = 0; k < uv.count; k += 1) uv.setXY(k, uv.getX(k) * (w / 3), uv.getY(k) * (d / 3));
    slab.position.set(x, 0.06 + i * 0.002, z);
    slab.receiveShadow = true;
    group.add(slab);
  });
  // Red aircraft lights on the tall ones, breathing slowly.
  const red = new THREE.SpriteMaterial({ map: softDot(), color: '#ff3524', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  beacons.forEach((at) => { const light = new THREE.Sprite(red); light.position.copy(at); light.scale.setScalar(4.5); group.add(light); });

  const on = towers.map(() => false);
  const rise = towers.map(() => -1);
  const base = towers.map((_, i) => 0.14 + ((i * 7) % 5) * 0.05);
  base.forEach((share, i) => { lights.uLit.value[i] = share; });
  return {
    group,
    core,
    towers,
    /** Send a tower's lights up floor by floor, or back down. Returns whether it's now on. */
    toggle(id: number) { on[id] = !on[id]; if (on[id]) rise[id] = Math.max(0, rise[id]); return on[id]; },
    get allOn() { return on.every(Boolean); },
    /** All of them, rippling out from the middle. */
    everything(state: boolean) { towers.forEach((_, i) => { on[i] = state; if (state) rise[i] = Math.max(0, rise[i]); }); },
    update(time: number, dt: number, lamps: number) {
      lights.uNight.value = lamps; if (!still) lights.uClock.value = time % 7200;
      red.opacity = still ? 0.6 : (0.25 + 0.75 * Math.max(0, Math.sin(time * 2)) ** 3) * (0.3 + 0.7 * lamps);
      towers.forEach(({ height }, i) => {
        rise[i] = on[i] ? Math.min(height + 4, rise[i] + dt * height * 0.55) : Math.max(-1, rise[i] - dt * height * 1.1);
        lights.uRise.value[i] = rise[i];
      });
    }
  };
}

// ---------- Fireworks ----------
// Up to eight shells at once. Each spark's flight is worked out on the graphics card from its
// shell's launch time, so a whole show costs one draw call and nothing per frame here.
export function createFireworks() {
  const SHELLS = 8; const SPARKS = 220; const count = SHELLS * SPARKS;
  const way = new Float32Array(count * 3); const info = new Float32Array(count * 2);
  for (let i = 0; i < count; i += 1) {
    const y = Math.random() * 2 - 1; const a = Math.random() * 6.283; const r = Math.sqrt(1 - y * y); const speed = 0.86 + Math.random() * 0.2;
    way.set([Math.cos(a) * r * speed, y * speed, Math.sin(a) * r * speed], i * 3);
    info.set([Math.floor(i / SPARKS), Math.random()], i * 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(way, 3));
  geometry.setAttribute('aInfo', new THREE.BufferAttribute(info, 2));
  const shells = Array.from({ length: SHELLS }, () => new THREE.Vector4(0, 0, 0, -99));
  const colours = Array.from({ length: SHELLS }, () => new THREE.Color());
  const spec = { uShell: { value: shells }, uColour: { value: colours }, uNow: { value: 0 }, uSize: { value: 900 } };
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms: spec,
    vertexShader: /* glsl */ `
      attribute vec2 aInfo; uniform vec4 uShell[${SHELLS}]; uniform vec3 uColour[${SHELLS}]; uniform float uNow, uSize;
      varying vec3 vColour; varying float vFade;
      void main() {
        int k = int(aInfo.x + 0.5); vec4 shell = uShell[k];
        float t = uNow - shell.w; vec3 at; float size; vFade = 0.0; vColour = uColour[k];
        if (t < 0.0) { // climbing: a handful of sparks trail the shell up
          float climb = clamp(1.0 + t / 1.05, 0.0, 1.0) - aInfo.y * 0.07;
          at = shell.xyz - vec3(0.0, 62.0 * pow(1.0 - climb, 2.0), 0.0);
          vFade = step(-1.05, t) * step(aInfo.y, 0.1) * step(0.0, climb); size = 0.9; vColour = vec3(1.0, 0.75, 0.45);
        } else {
          float out_ = 17.0 * (1.0 - exp(-t * 2.1));
          at = shell.xyz + position * out_ - vec3(0.0, 2.1 * t * t, 0.0);
          float life = 1.5 + aInfo.y * 1.1;
          vFade = (1.0 - smoothstep(life * 0.45, life, t)) * (0.65 + 0.35 * sin(t * 40.0 * (0.6 + aInfo.y) + aInfo.y * 60.0));
          size = 0.5 + 1.5 * smoothstep(0.0, 0.3, t); vColour = mix(vec3(1.0, 0.95, 0.85) * 2.0, vColour * vColour * 3.4, smoothstep(0.0, 0.22, t));
        }
        vec4 mv = modelViewMatrix * vec4(at, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = vFade > 0.01 ? clamp(size * uSize / -mv.z, 2.0, 18.0) : 0.0;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vColour; varying float vFade;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - d), 1.6) * vFade;
        if (a < 0.01) discard;
        gl_FragColor = vec4(vColour, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  }));
  points.frustumCulled = false;
  points.visible = false;
  let now = 0; let next = 0; let ends = 0;
  const queue: { at: number; run: () => void }[] = [];
  return {
    object: points,
    /** A show over `centre`, `length` seconds long. `heard` is told of each launch and burst. */
    show(centre: THREE.Vector3, length: number, heard: (what: 'launch' | 'burst') => void) {
      const start = now + 0.05;
      for (let t = 0; t < length; t += 0.42 + Math.random() * 0.5) queue.push({ at: start + t, run: () => {
        const k = next; next = (next + 1) % SHELLS;
        shells[k].set(centre.x + (Math.random() - 0.5) * 84, centre.y + (Math.random() - 0.5) * 26, centre.z + (Math.random() - 0.5) * 46, now + 1.05);
        colours[k].setHSL([0.02, 0.09, 0.13, 0.36, 0.55, 0.78, 0.92][Math.floor(Math.random() * 7)], 1, 0.56);
        heard('launch');
        queue.push({ at: now + 1.05, run: () => heard('burst') });
      } });
      ends = Math.max(ends, start + length + 5);
    },
    update(time: number) {
      now = time; spec.uNow.value = now;
      points.visible = now < ends;
      for (let i = queue.length - 1; i >= 0; i -= 1) if (queue[i].at <= now) queue.splice(i, 1)[0].run();
    }
  };
}
