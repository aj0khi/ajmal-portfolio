// The small things that make a place look lived in: fences, flower boxes, parked cars, bins, a
// crowd, sponsor boards, shipping containers. Each place's things are baked into one painted mesh
// (`Kit`), so a street full of them costs the graphics card a couple of draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { display, seeded } from '../util';
import { wind } from './wind';

/** Collects shapes with a colour each; `mesh()` bakes them into one. */
export class Kit {
  private parts: THREE.BufferGeometry[] = [];
  private matrix = new THREE.Matrix4(); private turn = new THREE.Quaternion(); private euler = new THREE.Euler();
  base = new THREE.Matrix4();
  add(shape: THREE.BufferGeometry, colour: string, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
    const part = shape.index ? shape.toNonIndexed() : shape; ['uv', 'uv1'].forEach((name) => part.deleteAttribute(name));
    this.matrix.compose(new THREE.Vector3(x, y, z), this.turn.setFromEuler(this.euler.set(rx, ry, rz)), new THREE.Vector3(1, 1, 1)); part.applyMatrix4(this.matrix).applyMatrix4(this.base);
    const c = new THREE.Color(colour); const count = part.attributes.position.count; const tone = new Float32Array(count * 3); for (let i = 0; i < count; i += 1) tone.set([c.r, c.g, c.b], i * 3);
    part.setAttribute('color', new THREE.BufferAttribute(tone, 3)); part.clearGroups(); this.parts.push(part);
    return this;
  }
  box(w: number, h: number, d: number, colour: string, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) { return this.add(new THREE.BoxGeometry(w, h, d), colour, x, y, z, ry, rx, rz); }
  rod(r: number, h: number, colour: string, x = 0, y = 0, z = 0, sides = 10, rx = 0, rz = 0, top = r) { return this.add(new THREE.CylinderGeometry(top, r, h, sides), colour, x, y, z, 0, rx, rz); }
  ball(r: number, colour: string, x = 0, y = 0, z = 0, detail = 8) { return this.add(new THREE.SphereGeometry(r, detail, Math.max(5, detail - 2)), colour, x, y, z); }
  mesh(roughness: number, metalness = 0) {
    const mesh = new THREE.Mesh(mergeGeometries(this.parts)!, matt(roughness, metalness)); this.parts.forEach((part) => part.dispose()); this.parts = [];
    mesh.castShadow = mesh.receiveShadow = true; return mesh;
  }
  get empty() { return !this.parts.length; }
}
const matts = new Map<string, THREE.MeshStandardMaterial>();
const matt = (roughness: number, metalness: number) => { const key = `${roughness}/${metalness}`; let made = matts.get(key); if (!made) { made = new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness }); matts.set(key, made); } return made; };
const RED = '#b3392b'; const YELLOW = '#d6a437'; const BLUE = '#35639b'; const GREEN = '#46795a'; const WHITE = '#fbf8f0'; const INK = '#14161b'; const STEEL = '#8d949b'; const ORANGE = '#c56a34'; const PINK = '#b4657c'; const TEAL = '#43878a';
const TEAMS = [RED, YELLOW, BLUE, WHITE, ORANGE, PINK, TEAL, GREEN];

export interface Style { door: string; accent: string; car?: string }

// A small hatchback: nose at +z, wheels on the ground, 4.1 m long.
function car(gloss: Kit, dull: Kit, colour: string) {
  const extrude = (points: [number, number][], width: number, bevel: number, arches = false) => {
    const shape = new THREE.Shape(); points.forEach(([z, y], i) => (i ? shape.lineTo(z, y) : shape.moveTo(z, y)));
    if (arches) { shape.lineTo(1.68, 0.3); shape.absarc(1.27, 0.32, 0.4, 0, Math.PI, false); shape.lineTo(-0.88, 0.3); shape.absarc(-1.27, 0.32, 0.4, 0, Math.PI, false); }
    shape.closePath();
    return new THREE.ExtrudeGeometry(shape, { depth: width - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 7, steps: 1 }).translate(0, 0, -(width - bevel * 2) / 2).rotateY(-Math.PI / 2);
  };
  gloss.add(extrude([[-1.92, 0.3], [-1.98, 0.62], [-1.9, 0.92], [-1.5, 1.0], [0.72, 0.98], [1.5, 0.86], [1.92, 0.68], [1.98, 0.45], [1.94, 0.3]], 1.76, 0.07, true), colour);
  gloss.add(extrude([[-1.72, 0.98], [-1.42, 1.4], [-0.9, 1.5], [0.05, 1.49], [0.86, 0.99]], 1.5, 0.05), '#0b1420');
  gloss.add(extrude([[-1.4, 1.42], [-0.88, 1.53], [0.04, 1.52], [0.14, 1.46], [-0.9, 1.46]], 1.46, 0.05), colour);
  [-1, 1].forEach((s) => { // pillars, sills, mirrors, handles
    gloss.box(0.05, 0.5, 0.09, colour, s * 0.765, 1.22, -0.55); gloss.box(0.14, 0.12, 0.2, colour, s * 0.98, 1.05, 0.55);
    dull.box(0.04, 0.12, 1.6, INK, s * 0.89, 0.33, 0); gloss.box(0.02, 0.03, 0.18, '#d8dcdf', s * 0.9, 0.86, -0.35);
    gloss.box(0.44, 0.15, 0.06, '#fff8e4', s * 0.6, 0.7, 1.965, s * 0.12); gloss.box(0.16, 0.34, 0.06, '#c8100c', s * 0.72, 0.82, -1.975);
    [-1.27, 1.27].forEach((z) => { dull.rod(0.33, 0.22, '#111214', s * 0.79, 0.33, z, 20, 0, Math.PI / 2); gloss.rod(0.2, 0.24, '#c3c8cd', s * 0.79, 0.33, z, 12, 0, Math.PI / 2); gloss.rod(0.06, 0.26, INK, s * 0.79, 0.33, z, 8, 0, Math.PI / 2); });
  });
  dull.box(1.1, 0.16, 0.05, INK, 0, 0.45, 2.02); dull.box(0.5, 0.12, 0.02, WHITE, 0, 0.6, -2.06); dull.box(1.6, 0.14, 0.08, INK, 0, 0.36, -2.0);
}

const BLOOMS = ['#a83c33', '#cf9a3e', '#7f72a8', '#bd8390', '#ece7da', '#bb6a3c'];
/** A bedding plant, not a ball: a tuft of dark leaves and a loose head of small flowers, mostly one colour. */
function plant(kit: Kit, random: () => number, x: number, y: number, z: number, size: number, lead: number) {
  for (let i = 0; i < 4; i += 1) { const a = random() * 6.3; kit.add(new THREE.SphereGeometry(size * 0.55, 5, 4).scale(1, 0.34, 0.55), ['#3f5630', '#4d6539', '#5c7343'][i % 3], x + Math.cos(a) * size * 0.75, y - size * 0.35 + random() * size * 0.5, z + Math.sin(a) * size * 0.75, a, 0.5); }
  const main = BLOOMS[(lead + 6) % 6]; for (let i = 0; i < 5; i += 1) { const a = random() * 6.3; const out = Math.sqrt(random()) * size * 0.95; const tone = new THREE.Color(random() < 0.16 ? '#ece7da' : main).multiplyScalar(0.8 + random() * 0.45); kit.add(new THREE.SphereGeometry(size * (0.24 + random() * 0.14), 6, 4).scale(1, 0.62, 1), `#${tone.getHexString()}`, x + Math.cos(a) * out, y + size * (0.25 + random() * 0.5), z + Math.sin(a) * out); }
}

/** A front yard, in the house's own space: its front wall is at z = 4, its drive runs to z = 11. */
export function yard({ door, accent, car: colour }: Style) {
  const random = seeded(door.charCodeAt(2) * 31 + accent.charCodeAt(3)); const group = new THREE.Group(); const dull = new Kit(); const gloss = new Kit();
  // A picket fence round the lawn, with a gap for the path.
  const run = (x0: number, z0: number, x1: number, z1: number) => {
    const long = Math.hypot(x1 - x0, z1 - z0); const count = Math.max(1, Math.round(long / 0.21)); const turn = Math.atan2(-(z1 - z0), x1 - x0); const X = (x0 + x1) / 2; const Z = (z0 + z1) / 2;
    [0.3, 0.68].forEach((y) => dull.box(long, 0.07, 0.035, WHITE, X, y, Z, turn));
    for (let i = 0; i <= count; i += 1) { const t = i / count; const post = i % 10 === 0 || i === count; const h = post ? 1.06 : 0.86; const x = x0 + (x1 - x0) * t; const z = z0 + (z1 - z0) * t; dull.box(post ? 0.12 : 0.085, h, post ? 0.12 : 0.028, WHITE, x, h / 2 + 0.03, z, turn); dull.add(new THREE.ConeGeometry(post ? 0.09 : 0.06, post ? 0.12 : 0.09, 4), WHITE, x, h + (post ? 0.08 : 0.065), z, turn + Math.PI / 4); }
  };
  run(-7.4, 8.5, -1.5, 8.5); run(-7.4, 8.5, -7.4, -3.8);
  // Boxes of flowers under the front windows, and a bed along the fence.
  const bloom = (x: number, y: number, z: number, size: number, lead: number) => plant(dull, random, x, y, z, size, lead);
  [[-2.95, 1.0, 1.7], [-2.6, 3.12, 1.25], [-0.2, 3.12, 1.25]].forEach(([x, y, w], k) => { dull.box(w + 0.1, 0.2, 0.24, accent, x, y - 0.1, 4.2); for (let i = 0; i < w / 0.17; i += 1) bloom(x - w / 2 + 0.08 + i * 0.17, y + 0.08 + random() * 0.06, 4.2 + (random() - 0.5) * 0.1, 0.075 + random() * 0.03, k); });
  for (let i = 0; i < 34; i += 1) bloom(-7.1 + i * 0.163, 0.16 + random() * 0.12, 8.12 + (random() - 0.5) * 0.35, 0.09 + random() * 0.05, Math.floor(i / 6));
  // Shutters, a mat and a wreath of colour by the door.
  [[-2.6, 3.72, 1.25, 1.0], [-0.2, 3.72, 1.25, 1.0]].forEach(([x, y, w, h]) => [-1, 1].forEach((s) => { const X = x + s * (w / 2 + 0.3); dull.box(0.34, h + 0.2, 0.05, accent, X, y, 4.04); for (let i = 0; i < 7; i += 1) dull.box(0.26, 0.035, 0.03, accent, X, y - h / 2 + 0.06 + (i * h) / 6.6, 4.075, 0, 0.5); }));
  dull.box(0.9, 0.03, 0.5, door, -0.55, 0.375, 4.75); [-1.5, 0.42].forEach((x) => { dull.rod(0.15, 0.36, '#a8623f', x, 0.54, 4.9, 12, 0, 0, 0.21); for (let i = 0; i < 6; i += 1) bloom(x + (random() - 0.5) * 0.24, 0.84 + random() * 0.12, 4.9 + (random() - 0.5) * 0.24, 0.09, 1); });
  // The city's three carts, a hydrant at the kerb, a tap's coiled hose.
  [['#2d5788', 0], ['#1c1e22', 1], ['#3c6a48', 2]].forEach(([tone, i]) => { const z = 2.9 - (i as number) * 0.72; dull.box(0.56, 0.92, 0.56, tone as string, 5.15, 0.56, z); dull.box(0.62, 0.08, 0.64, tone as string, 5.15, 1.05, z, 0, 0, -0.06); [-0.2, 0.2].forEach((o) => dull.rod(0.1, 0.06, INK, 4.88, 0.1, z + o, 10, Math.PI / 2)); });
  dull.add(new THREE.TorusGeometry(0.22, 0.045, 6, 18), '#45704c', 4.62, 0.9, 1.0, Math.PI / 2);
  gloss.rod(0.15, 0.6, RED, 5.9, 0.33, 8.9, 14); gloss.ball(0.155, RED, 5.9, 0.63, 8.9, 12); gloss.rod(0.05, 0.14, YELLOW, 5.9, 0.8, 8.9); gloss.rod(0.07, 0.46, YELLOW, 5.9, 0.46, 8.9, 10, 0, Math.PI / 2); gloss.rod(0.2, 0.05, RED, 5.9, 0.05, 8.9, 14);
  // A hoop over the garage.
  dull.box(1.15, 0.8, 0.05, '#c9ccd2', 2.2, 3.55, 4.32); dull.box(0.5, 0.36, 0.02, RED, 2.2, 3.46, 4.352); dull.box(0.42, 0.28, 0.024, '#c9ccd2', 2.2, 3.46, 4.353); dull.box(0.08, 0.5, 0.3, INK, 2.2, 3.4, 4.16);
  dull.add(new THREE.TorusGeometry(0.23, 0.02, 6, 20), ORANGE, 2.2, 3.26, 4.6, 0, Math.PI / 2); for (let i = 0; i < 10; i += 1) { const a = (i / 10) * 6.283; dull.box(0.012, 0.34, 0.012, WHITE, 2.2 + Math.cos(a) * 0.19, 3.08, 4.6 + Math.sin(a) * 0.19, 0, Math.sin(a) * 0.2, -Math.cos(a) * 0.2); }
  dull.ball(0.13, ORANGE, 0.3, 0.22, 6.3, 12);
  if (colour) { const lot = new THREE.Matrix4().makeRotationY(0.03).setPosition(2.25, 0.09, 6.9); gloss.base.copy(lot); dull.base.copy(lot); car(gloss, dull, colour); }
  group.add(dull.mesh(0.75), gloss.mesh(0.28, 0.12));
  return group;
}

const poster = (text: string, board: string, ink: string, w: number, h: number) => {
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h; const c = canvas.getContext('2d')!; const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  return { map, c, draw(paint: () => void) { const all = () => { c.clearRect(0, 0, w, h); paint(); map.needsUpdate = true; }; all(); document.fonts?.load(`800 64px ${display()}`).then(all, () => undefined); }, text, board, ink };
};

/** Round the pitch (44 by 29 m, the road at +z): sponsor boards, corner flags, dugouts, floodlights. */
export function pitchside() {
  const group = new THREE.Group(); const kit = new Kit();
  // One long picture holds every board; each board shows its own slice.
  const names: [string, string, string][] = [['SOCCER LAB', RED, '#ffffff'], ['CHINOOK CLEAN', '#0a7fe0', '#ffffff'], ['HVAC EXPRESS', '#0d2350', '#ff7a1a'], ['WAYBIONIC', '#5b1fd8', '#ffffff'], ['PROOFLY', YELLOW, '#14161b'], ['AIRCADE', PINK, '#ffffff'], ['SOUTHPOINT', '#46795a', '#ffffff'], ['DRIVEWAY TO THE MOON', '#14161b', '#d6a437']];
  const W = 1024; const ROW = 128; const p = poster('', '', '', W, ROW * names.length);
  p.draw(() => names.forEach(([name, board, ink], i) => { p.c.fillStyle = board; p.c.fillRect(0, i * ROW, W, ROW); p.c.fillStyle = ink; p.c.font = `800 92px ${display()}`; p.c.textAlign = 'center'; p.c.textBaseline = 'middle'; p.c.fillText(name, W / 2, i * ROW + 70, W - 60); }));
  const faces: THREE.BufferGeometry[] = [];
  const board = (i: number, x: number, z: number, ry: number) => { [ry, ry + Math.PI].forEach((turn) => { const face = new THREE.PlaneGeometry(7.2, 0.9); const uv = face.attributes.uv as THREE.BufferAttribute; for (let k = 0; k < 4; k += 1) uv.setY(k, 1 - (i + 1 - uv.getY(k)) / names.length); faces.push(face.rotateY(turn).translate(x + Math.sin(turn) * 0.05, 0.52, z + Math.cos(turn) * 0.05)); }); kit.box(7.25, 0.95, 0.08, INK, x, 0.5, z, ry); };
  for (let i = 0; i < 6; i += 1) board([0, 1, 7, 3, 4, 2][i], -18.4 + i * 7.36, -15.7, 0);
  [-1, 1].forEach((s) => [-9.2, 9.2].forEach((z, i) => board([5, 6, 4, 1][i + (s > 0 ? 2 : 0)], s * 24.2, z, -s * Math.PI / 2)));
  group.add(new THREE.Mesh(mergeGeometries(faces)!, new THREE.MeshStandardMaterial({ map: p.map, roughness: 0.5, emissive: '#ffffff', emissiveMap: p.map, emissiveIntensity: 0.22 })));
  [-1, 1].forEach((x) => [-1, 1].forEach((z) => { kit.rod(0.025, 1.5, WHITE, x * 21.0, 0.75, z * 13.6, 6); kit.box(0.42, 0.28, 0.02, x > 0 ? RED : YELLOW, x * 21.0 + 0.22, 1.34, z * 13.6); }));
  // Two dugouts on the far touchline.
  [-6.4, 6.4].forEach((x, i) => { const tone = i ? BLUE : RED; kit.box(5, 0.08, 1.3, tone, x, 2.05, -17.6, 0, 0.12); kit.box(5, 2.0, 0.08, tone, x, 1.02, -18.2); [-2.46, 2.46].forEach((o) => kit.box(0.08, 2, 1.2, tone, x + o, 1, -17.65)); for (let k = 0; k < 7; k += 1) { kit.box(0.52, 0.1, 0.5, WHITE, x - 2 + k * 0.67, 0.5, -17.75); kit.box(0.52, 0.6, 0.08, WHITE, x - 2 + k * 0.67, 0.82, -18.0); } });
  // Four masts of floodlights.
  const lamps: THREE.BufferGeometry[] = [];
  [[-25.5, -18], [25.5, -18]].forEach(([x, z]) => { const turn = Math.atan2(-x, -z); kit.rod(0.24, 15, STEEL, x, 7.5, z, 10, 0, 0, 0.13); kit.box(3.6, 2.0, 0.16, '#3a3f46', x, 15.2, z, turn, 0.32); for (let i = 0; i < 12; i += 1) { const dish = new THREE.CylinderGeometry(0.24, 0.2, 0.14, 12).rotateX(Math.PI / 2).translate(-1.35 + (i % 4) * 0.9, 0.6 - Math.floor(i / 4) * 0.6, 0.14).rotateX(0.32).rotateY(turn).translate(x, 15.2, z); lamps.push(dish); } });
  group.add(kit.mesh(0.55), new THREE.Mesh(mergeGeometries(lamps)!, new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff4dc', emissiveIntensity: 1.6 })));
  return group;
}

/** A stand of coloured seats with a crowd in it: `width` along x, climbing away from +z. */
export function crowdStand(width: number, rows = 6) {
  const kit = new Kit(); const people = new Kit(); const random = seeded(61); const RISE = 0.46; const DEEP = 0.86;
  for (let row = 0; row < rows; row += 1) {
    const y = 0.55 + row * RISE; const z = -row * DEEP; kit.box(width, y, DEEP, '#c9cdd2', 0, y / 2, z);
    const seats = Math.floor(width / 0.62);
    for (let i = 0; i < seats; i += 1) {
      const x = -width / 2 + 0.31 + i * 0.62; const aisle = Math.floor((i / seats) * 5); const tone = [RED, YELLOW, BLUE, YELLOW, RED][aisle];
      if ((i / seats) * 5 - aisle < 0.09) continue;
      kit.box(0.48, 0.06, 0.42, tone, x, y + 0.36, z); kit.box(0.48, 0.42, 0.05, tone, x, y + 0.58, z - 0.22);
      if (random() < 0.62) { // someone's here
        const shirt = TEAMS[Math.floor(random() * TEAMS.length)]; const skin = ['#f1c7a3', '#c98d62', '#8a5636', '#5d3722'][Math.floor(random() * 4)]; const up = random() < 0.22; const base = y + (up ? 0.86 : 0.4);
        people.box(0.34, 0.52, 0.22, shirt, x, base + 0.27, z - 0.02); people.ball(0.125, skin, x, base + 0.68, z, 7); people.ball(0.132, random() < 0.35 ? shirt : '#1d130d', x, base + 0.715, z - 0.018, 6);
        if (up) [-1, 1].forEach((s) => people.box(0.08, 0.5, 0.09, shirt, x + s * 0.19, base + 0.72, z, 0, 0, s * -0.2)); else people.box(0.32, 0.15, 0.4, '#24304f', x, y + 0.45, z + 0.2);
      }
    }
  }
  const top = 0.55 + rows * RISE; [-width / 2, width / 2].forEach((x) => { kit.box(0.08, top + 0.8, rows * DEEP, STEEL, x, (top + 0.8) / 2, -((rows - 1) * DEEP) / 2); }); kit.box(width, 0.1, 0.1, STEEL, 0, top + 0.75, -(rows - 0.5) * DEEP);
  for (let i = 0; i < 6; i += 1) { const x = -width / 2 + (i * width) / 5; const z = -(rows - 0.5) * DEEP; kit.rod(0.04, 2.6, WHITE, x, top + 1.9, z, 6); kit.box(1.15, 0.68, 0.03, TEAMS[i % 5], x + 0.6, top + 2.8, z); }
  // Everyone shifts in their seat, and now and then a wave goes along the stand.
  const crowd = people.mesh(0.7); const fans = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }); crowd.material = fans;
  fans.onBeforeCompile = (shader) => { shader.uniforms.uWind = wind; shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWind;').replace('#include <begin_vertex>', `#include <begin_vertex>
    { float seat = floor((position.x + ${(width / 2).toFixed(2)}) / 0.62); float own = fract(sin(seat * 12.99 + floor(position.z / ${DEEP}) * 78.2) * 43758.5); float along = (modelMatrix * vec4(position, 1.0)).z * 0.62; float wave = pow(max(0.0, sin(along * 0.16 + uWind * 0.62)), 14.0);
      transformed.y += wave * 0.44 + sin(uWind * (1.1 + own * 1.7) + own * 40.0) * 0.022; transformed.x += sin(uWind * (0.7 + own) + own * 20.0) * 0.018; }`); };
  const stand = new THREE.Group(); stand.add(kit.mesh(0.7), crowd); return stand;
}

/** Colour for the Saddledome: long banners between its ribs and a painted line round its rim. */
export function domeDress(A: number, B: number, roof: (angle: number) => number, ribs: number) {
  const kit = new Kit(); const tones = [RED, YELLOW, BLUE, '#fbf8f0'];
  for (let n = 0; n < ribs; n += 1) {
    if (n % 2) continue; const mid = ((n + 1) / ribs) * Math.PI * 2; const half = (0.3 / ribs) * Math.PI * 2; const tone = tones[(n / 2) % tones.length];
    const at = (a: number, y: number, out: number) => [Math.cos(a) * A * out, y, Math.sin(a) * B * out]; const high = roof(mid) - 2.4; const corner = [at(mid - half, 9.6, 1.004), at(mid + half, 9.6, 1.004), at(mid + half, high, 1.012), at(mid - half, high, 1.012)];
    const face = (order: number[], colour: string, from = 0, to = 1) => { const g = new THREE.BufferGeometry(); const v = order.flatMap((i) => { const [x, , z] = corner[i]; const lift = from ? 1.002 : 1; return [x * lift, 9.6 + (high - 9.6) * (i > 1 ? to : from), z * lift]; }); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); kit.add(g, colour); };
    face([0, 2, 1, 0, 3, 2], tone); face([0, 2, 1, 0, 3, 2], tone === '#fbf8f0' ? RED : WHITE, 0.1, 0.16); face([0, 2, 1, 0, 3, 2], tone === '#fbf8f0' ? RED : WHITE, 0.84, 0.9);
  }
  // Canopies over the doors facing the road.
  for (let i = -2; i <= 2; i += 1) { const a = Math.PI / 2 + i * 0.26; kit.box(6.4, 0.3, 2.6, RED, Math.cos(a) * A * 1.05, 3.5, Math.sin(a) * B * 1.05, Math.PI / 2 - a); kit.box(6.5, 0.5, 0.12, YELLOW, Math.cos(a) * A * 1.09, 3.5, Math.sin(a) * B * 1.09, Math.PI / 2 - a); }
  const line = new THREE.CatmullRomCurve3(Array.from({ length: 96 }, (_, s) => { const a = (s / 96) * Math.PI * 2; return new THREE.Vector3(Math.cos(a) * A * 1.066, roof(a), Math.sin(a) * B * 1.066); }), true);
  kit.add(new THREE.TubeGeometry(line, 160, 0.3, 6, true), RED);
  return kit.mesh(0.55);
}

/** Shipping containers, 6.1 by 2.44 by 2.6 m each, ribbed, with doors at +z: [colour, x, y level, z, turn]. */
export function containers(stack: [string, number, number, number, number][]) {
  const kit = new Kit(); const random = seeded(19);
  stack.forEach(([colour, x, level, z, turn]) => {
    kit.base.makeRotationY(turn).setPosition(x, level * 2.62, z); const W = 2.44; const H = 2.6; const L = 6.1; const dark = `#${new THREE.Color(colour).multiplyScalar(0.62).getHexString()}`;
    kit.box(W - 0.1, H - 0.16, L - 0.1, colour, 0, H / 2, 0); [-1, 1].forEach((s) => { for (let i = 0; i < 20; i += 1) kit.box(0.05, H - 0.34, 0.15, colour, s * (W / 2 - 0.03), H / 2, -L / 2 + 0.3 + i * 0.29); [0.08, H - 0.08].forEach((y) => { kit.box(0.1, 0.16, L, dark, s * (W / 2 - 0.05), y, 0); kit.box(W, 0.16, 0.1, dark, 0, y, s * (L / 2 - 0.05)); }); [-1, 1].forEach((e) => { kit.box(0.14, H, 0.14, dark, s * (W / 2 - 0.07), H / 2, e * (L / 2 - 0.07)); [0.08, H - 0.08].forEach((y) => kit.box(0.18, 0.18, 0.18, '#1b1d21', s * (W / 2 - 0.08), y, e * (L / 2 - 0.08))); }); });
    kit.box(0.04, H - 0.3, 0.03, dark, 0, H / 2, L / 2); [-0.85, -0.35, 0.35, 0.85].forEach((o) => { kit.rod(0.026, H - 0.3, '#cfd3d6', o, H / 2, L / 2 + 0.05, 6); kit.box(0.2, 0.05, 0.05, '#cfd3d6', o + 0.08, 1.05, L / 2 + 0.07); });
    for (let i = 0; i < 4; i += 1) kit.box(0.34 + random() * 0.4, 0.06, 0.012, WHITE, 0.62, H - 0.5 - i * 0.14, L / 2 + 0.012); [-1, 1].forEach((s) => kit.box(0.012, 0.5, 1.9, WHITE, s * (W / 2 + 0.002), H - 0.62, 1.5));
  });
  kit.base.identity(); return kit.mesh(0.5, 0.15);
}

/** Coloured fins between the lab's windows, running teal to violet, and tubs of flowers by the bench. */
export function labFins() {
  const kit = new Kit(); const random = seeded(12); const from = new THREE.Color('#4f8f8c'); const to = new THREE.Color('#3f4c78');
  for (let i = 0; i < 13; i += 1) { const x = -10.5 + i * 1.75; if (Math.abs(x + 7.4) < 0.9) continue; kit.box(0.13, 4.1, 0.5, `#${from.clone().lerp(to, i / 12).getHexString()}`, x, 2.1, -0.4); }
  [-3.6, 9.4].forEach((x) => { kit.box(1.5, 0.6, 0.7, WHITE, x, 0.36, 3.4); kit.box(1.38, 0.04, 0.58, '#3a2c20', x, 0.67, 3.4); for (let i = 0; i < 26; i += 1) plant(kit, random, x - 0.6 + random() * 1.2, 0.74 + random() * 0.08, 3.4 + (random() - 0.5) * 0.48, 0.1 + random() * 0.05, x < 0 ? 2 : 3); });
  return kit.mesh(0.45);
}

/** A beanbag that has been sat in: a slumped teardrop with a dent in its lap. */
function beanbag() {
  const g = new THREE.LatheGeometry([[0, 0], [0.44, 0], [0.58, 0.08], [0.63, 0.22], [0.58, 0.38], [0.46, 0.52], [0.31, 0.66], [0.18, 0.79], [0.09, 0.86], [0, 0.88]].map(([r, y]) => new THREE.Vector2(r, y)), 22); const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i += 1) { const x = p.getX(i); const y = p.getY(i); const z = p.getZ(i); const lap = Math.max(0, 1 - Math.hypot(x / 0.42, (z - 0.2) / 0.46)) * Math.min(1, y * 3); const a = Math.atan2(z, x); p.setXYZ(i, x * (1 + 0.035 * Math.sin(a * 7 + y * 9)), Math.max(0, y - lap * 0.3), z * (1 + 0.03 * Math.cos(a * 6 + y * 7)) - y * y * 0.34); }
  g.computeVertexNormals(); return g;
}

/** The arcade's roof sign, in neon, and a floor to match. */
export function arcadeSign() {
  const group = new THREE.Group(); const p = poster('ARCADE', '', '', 1024, 256);
  p.draw(() => { const { c } = p; c.fillStyle = '#12061f'; c.fillRect(0, 0, 1024, 256); c.lineJoin = 'round'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `800 188px ${display()}`; c.letterSpacing = '18px';
    ['#ff1f8f', '#ff1f8f', '#ffd6ec'].forEach((tone, i) => { c.shadowColor = tone; c.shadowBlur = i < 2 ? 34 : 6; c.strokeStyle = tone; c.lineWidth = [16, 12, 5][i]; c.strokeText('ARCADE', 520, 138); }); c.shadowColor = '#19e0ff'; c.shadowBlur = 24; c.strokeStyle = '#8ff3ff'; c.lineWidth = 7; c.beginPath(); c.roundRect(20, 20, 984, 216, 40); c.stroke(); c.shadowBlur = 0; });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 2.4), new THREE.MeshStandardMaterial({ color: '#000000', emissive: '#ffffff', emissiveMap: p.map, emissiveIntensity: 1.7 })); face.position.set(0, 8.95, 0.14);
  const floor = document.createElement('canvas'); floor.width = floor.height = 256; const f = floor.getContext('2d')!; const tones = ['#5a18d6', '#ff1f8f', '#35639b', '#12c8e6']; for (let y = 0; y < 8; y += 1) for (let x = 0; x < 8; x += 1) { f.fillStyle = (x + y) % 2 ? '#1a1030' : tones[(x * 3 + y * 5) % 4]; f.fillRect(x * 32, y * 32, 32, 32); }
  const map = new THREE.CanvasTexture(floor); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(2.2, 1.5); map.anisotropy = 4;
  const tiles = new THREE.Mesh(new THREE.PlaneGeometry(17.6, 11.6).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map, roughness: 0.18, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.2 })); tiles.position.set(0, 0.215, -6); tiles.receiveShadow = true;
  const kit = new Kit(); kit.box(9.8, 2.6, 0.2, '#1a1030', 0, 8.95, 0); [-3.6, 3.6].forEach((x) => { kit.box(0.14, 1.4, 0.14, INK, x, 8.2, -0.5, 0, 0.5); });
  // A mural of big soft squares on the back wall, and beanbags to fall into.
  const random = seeded(23); for (let i = 0; i < 44; i += 1) { const s = 0.5 + random() * 1.3; kit.box(s, s, 0.02, ['#5a18d6', '#ff1f8f', '#35639b', '#12c8e6', YELLOW, ORANGE][i % 6], -7.2 + random() * 14.4, 1.1 + random() * 3.6, -7.485 + i * 0.0006); }
  [[-7.6, -1.6, '#8c4a5a'], [-4, -1.3, '#b98a35'], [0.2, -1.5, '#3f7476'], [4.2, -1.3, '#a65b32'], [7.6, -1.7, '#5a4a86']].forEach(([x, z, tone]) => { kit.add(beanbag(), tone as string, x as number, 0.21, z as number, 0.3 * Math.sin((x as number) * 3)); });
  group.add(face, tiles, kit.mesh(0.6)); return group;
}

/** Drums, cones, pallets and a string of pennants for the rover garage's yard (its door faces +z). */
export function shedYard() {
  const kit = new Kit(); const random = seeded(4);
  [[-9.6, 1.4, YELLOW], [-10.3, 2.0, RED], [-9.5, 2.2, BLUE], [8.0, 1.6, RED], [8.7, 1.1, YELLOW]].forEach(([x, z, tone]) => { kit.rod(0.32, 0.92, tone as string, x as number, 0.48, z as number, 22); [0.22, 0.48, 0.74].forEach((y) => kit.add(new THREE.TorusGeometry(0.325, 0.02, 5, 22), tone as string, x as number, y, z as number, 0, Math.PI / 2)); });
  [[-4.3, 5.2], [-2.2, 6.2], [2.6, 6.2], [4.6, 5.2]].forEach(([x, z]) => { kit.box(0.42, 0.04, 0.42, ORANGE, x, 0.05, z); kit.rod(0.15, 0.56, ORANGE, x, 0.34, z, 14, 0, 0, 0.03); kit.rod(0.116, 0.12, WHITE, x, 0.4, z, 14, 0, 0, 0.09); });
  for (let p = 0; p < 2; p += 1) for (let s = 0; s < 5; s += 1) kit.box(1.2, 0.03, 0.18, '#b98448', 10.6, 0.12 + p * 0.16, -0.4 + s * 0.24); [[10.35, 0.5, -0.1, TEAL], [10.85, 0.5, 0.3, ORANGE], [10.5, 1.0, 0.1, YELLOW]].forEach(([x, y, z, tone]) => kit.box(0.5, 0.45, 0.45, tone as string, x as number, (y as number) + 0.05, z as number, random()));
  // Pennants from two poles, dipping in the middle.
  [-8.6, 8.6].forEach((x) => { kit.rod(0.07, 6.4, WHITE, x, 3.2, 4.6, 8); kit.ball(0.14, YELLOW, x, 6.45, 4.6); });
  for (let i = 0; i < 38; i += 1) { const t = (i + 0.5) / 38; const x = -8.6 + t * 17.2; const y = 6.25 - 1.5 * 4 * t * (1 - t); const flag = new THREE.BufferGeometry(); const v = [-0.22, 0, 0, 0, -0.5, 0.02, 0.22, 0, 0, 0.22, 0, 0, 0, -0.5, 0.02, -0.22, 0, 0]; flag.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); flag.computeVertexNormals(); kit.add(flag, [RED, YELLOW, BLUE, WHITE, GREEN][i % 5], x, y, 4.6); kit.box(0.48, 0.015, 0.015, INK, x, y, 4.6, 0, 0, -Math.atan(1.5 * 4 * (1 - 2 * t) / 17.2)); }
  return kit.mesh(0.5);
}
