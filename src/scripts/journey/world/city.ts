// Downtown Calgary: a skyline shaped after the city's own (the crescent and steel diagrid of The
// Bow, Telus Sky's twist, Bankers Hall's two hats, the red granite of Suncor Energy Centre,
// Eighth Avenue Place's sliced tops, Brookfield Place's rounded corners), at about 0.4 scale and
// without any names or logos. Every wall is one material: a shader draws the mullions, floor
// bands and glass from metres along and up the wall, tilts each pane a hair so reflections break
// up the way real glazing does, and traces a small room behind each lit window.
import * as THREE from 'three';
import { seeded, softDot } from '../util';
import { castConcrete, metricBox, surfaceMaterial } from './surfaces';

type Point = [number, number];
interface Skin { bay: number; floor: number; mullion: number; spandrel: number; solid: string; glass: string; grid?: number }
const skins = {
  bow: { bay: 1.5, floor: 1.7, mullion: 0.05, spandrel: 0.24, solid: '#a3b3bd', glass: '#5f8aa3', grid: 1 },
  blue: { bay: 1.5, floor: 1.7, mullion: 0.05, spandrel: 0.2, solid: '#71869a', glass: '#3f6d96' },
  sky: { bay: 1.9, floor: 1.7, mullion: 0.06, spandrel: 0.12, solid: '#c8d0d2', glass: '#7aa6b0' },
  granite: { bay: 1.6, floor: 1.7, mullion: 0.03, spandrel: 0.52, solid: '#8b5444', glass: '#5a6d78' },
  pink: { bay: 1.3, floor: 1.7, mullion: 0.24, spandrel: 0.3, solid: '#bc9e8a', glass: '#6a8e86' },
  steel: { bay: 1.4, floor: 1.7, mullion: 0.09, spandrel: 0.3, solid: '#98a4ad', glass: '#5c7e99' },
  sand: { bay: 1.8, floor: 1.8, mullion: 0.2, spandrel: 0.46, solid: '#c3b08c', glass: '#5d7684' },
  campus: { bay: 1.9, floor: 2.25, mullion: 0.05, spandrel: 0.05, solid: '#e9e9e4', glass: '#a6c8c2', grid: 2 },
  lab: { bay: 1.75, floor: 4.3, mullion: 0.045, spandrel: 0.04, solid: '#2a2f35', glass: '#7ba6b0' },
  dark: { bay: 1.5, floor: 1.7, mullion: 0.06, spandrel: 0.34, solid: '#37424f', glass: '#537691' }
} satisfies Record<string, Skin>;

const MAX = 32;
const uniforms = {
  uNight: { value: 0 }, uClock: { value: 0 },
  uLit: { value: new Array<number>(MAX).fill(0.3) }, // share of rooms with their lights on
  uRise: { value: new Array<number>(MAX).fill(-1) } // metres up to which every room is lit
};

function facade() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aFacade; attribute vec2 aTower; attribute vec3 aGlass;\nvarying vec4 vFacade; varying vec2 vTower; varying vec3 vGlass; varying vec2 vWall; varying vec3 vSpot; varying vec3 vOut;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFacade = aFacade; vTower = aTower; vGlass = aGlass; vWall = uv; vSpot = (modelMatrix * vec4(position, 1.0)).xyz; vOut = mat3(modelMatrix) * normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        uniform float uNight, uClock; uniform float uLit[${MAX}]; uniform float uRise[${MAX}];
        varying vec4 vFacade; varying vec2 vTower; varying vec3 vGlass; varying vec2 vWall; varying vec3 vSpot; varying vec3 vOut;
        float rnd(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
        // 1 inside [a, b], with edges a pixel wide however far away.
        float band(float x, float a, float b, float w) { return smoothstep(a - w, a + w, x) * (1.0 - smoothstep(b - w, b + w, x)); }
        float glassy; vec3 roomLight; vec2 paneId;`)
      .replace('#include <map_fragment>', /* glsl */ `
        glassy = 0.0; roomLight = vec3(0.0); paneId = vec2(0.0);
        vec3 wallOut = normalize(vOut);
        if (vFacade.x > 0.0) {
          int tower = int(vTower.x + 0.5);
          vec2 cell = vWall / vFacade.xy;
          vec2 w = max(fwidth(cell), vec2(1e-4));
          vec2 id = floor(cell); vec2 f = cell - id;
          float far = smoothstep(0.35, 1.1, max(w.x, w.y)); // panes smaller than a pixel: use their average
          float pane = band(f.x, vFacade.z * 0.5, 1.0 - vFacade.z * 0.5, w.x) * band(f.y, vFacade.w, 0.985, w.y);
          glassy = mix(pane, (1.0 - vFacade.z) * (1.0 - vFacade.w), far);
          paneId = id;
          // The diagrid: big steel triangles, six floors tall, over the glass.
          if (vTower.y > 0.5 && vTower.y < 1.5) {
            vec2 g = vec2(vWall.x / 10.2, vWall.y / 20.4); vec2 gw = fwidth(g) + 1e-4;
            float a = abs(fract(g.x + g.y) - 0.5); float b = abs(fract(g.x - g.y) - 0.5); float c = abs(fract(g.y * 2.0) - 0.5);
            float e = max(gw.x, gw.y);
            float steel = max(max(1.0 - smoothstep(0.035, 0.035 + e, a), 1.0 - smoothstep(0.035, 0.035 + e, b)), 1.0 - smoothstep(0.012, 0.012 + e, c));
            glassy *= 1.0 - steel; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.65, 0.67), steel);
          }
          float weather = 0.9 + 0.1 * rnd(vec3(id.yy, float(tower)));
          vec3 seed = vec3(id, float(tower) * 17.0 + 7.0);
          // Offices light up by the half-floor more than by the pane.
          float block = rnd(vec3(floor(id.x / 3.0), id.y, seed.z + 3.0)) * 0.65 + rnd(seed) * 0.35;
          // One office in fourteen: someone comes in, or goes home, every half minute or so.
          if (rnd(seed + 11.0) < 0.07) block = rnd(vec3(id, floor(uClock / (24.0 + 30.0 * rnd(seed + 3.0)) + rnd(seed + 5.0))));
          float lit = step(block, uLit[tower] * 0.62 + 0.12) * step(0.02, uLit[tower]);
          lit = max(lit, step(vWall.y, uRise[tower]));
          vec3 warm = mix(vec3(1.0, 0.74, 0.44), vec3(0.92, 0.95, 1.0), step(0.72, rnd(seed + 9.0)));
          float average = lit * 0.42;
          if (glassy > 0.02 && far < 0.99) {
            // A room behind the pane: follow the view ray to whichever wall it meets first.
            vec3 along = normalize(cross(vec3(0.0, 1.0, 0.0), wallOut));
            vec3 ray = normalize(vSpot - cameraPosition);
            vec3 r = vec3(dot(ray, along), ray.y, max(0.05, -dot(ray, wallOut)));
            vec3 room = vec3(vFacade.x * 2.0, vFacade.y, 3.2);
            vec3 p = vec3(mod(vWall.x, room.x), f.y * room.y, 0.0);
            vec3 t = vec3(((r.x > 0.0 ? room.x : 0.0) - p.x) / (abs(r.x) < 1e-4 ? 1e-4 : r.x), ((r.y > 0.0 ? room.y : 0.0) - p.y) / (abs(r.y) < 1e-4 ? 1e-4 : r.y), room.z / r.z);
            float hit = min(t.x, min(t.y, t.z));
            vec3 q = p + r * hit;
            float shade = hit == t.z ? 0.55 : hit == t.x ? 0.42 : r.y > 0.0 ? 0.5 + 1.6 * band(q.x / room.x, 0.36, 0.64, 0.04) * band(fract(q.z / 1.6), 0.25, 0.75, 0.08) : 0.2;
            // Furniture and people, near enough: darker shapes along the floor of the back wall.
            if (hit == t.z) shade *= 1.0 - 0.6 * step(q.y / room.y, 0.2 + 0.34 * rnd(vec3(floor(q.x * 2.2), id.y, seed.z)));
            average = mix(shade * (lit * 0.95 + 0.025), average, far);
          }
          roomLight = warm * average * glassy * (0.25 + 1.15 * uNight);
          vec3 pane3 = vGlass * (0.8 + 0.25 * rnd(seed + 4.0));
          // The campus library's coloured glass: pale, green and blue panes, shuffled.
          if (vTower.y > 1.5) { float pick = rnd(seed + 5.0); pane3 = pick < 0.52 ? vec3(0.70, 0.81, 0.81) : pick < 0.72 ? vec3(0.34, 0.60, 0.58) : pick < 0.86 ? vec3(0.17, 0.38, 0.56) : pick < 0.95 ? vec3(0.48, 0.66, 0.44) : pick < 0.975 ? vec3(0.86, 0.60, 0.18) : vec3(0.10, 0.20, 0.32); }
          diffuseColor.rgb = mix(diffuseColor.rgb * weather, pane3, glassy);
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.06, glassy);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.78, glassy);')
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        if (glassy > 0.5) normal = normalize(normal + (vec3(rnd(vec3(paneId, 1.0)), rnd(vec3(paneId, 2.0)), rnd(vec3(paneId, 3.0))) - 0.5) * 0.035);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += roomLight;');
  };
  return material;
}

// Collects every tower's walls and roofs into one mesh.
class Builder {
  position: number[] = []; normal: number[] = []; uv: number[] = []; color: number[] = []; skin: number[] = []; tower: number[] = []; glass: number[] = []; index: number[] = [];
  private solid = new THREE.Color(); private tint = new THREE.Color();
  use(skin: Skin, id: number) { this.current = skin; this.id = id; this.solid.set(skin.solid); this.tint.set(skin.glass); }
  current: Skin = skins.blue; id = 0;
  private vertex(p: number[], n: number[], u: number, v: number, walled: boolean, colour = this.solid) {
    this.position.push(...p); this.normal.push(...n); this.uv.push(u, v); this.color.push(colour.r, colour.g, colour.b);
    const s = this.current;
    this.skin.push(walled ? s.bay : 0, s.floor, s.mullion, s.spandrel); this.tower.push(this.id, s.grid ?? 0); this.glass.push(this.tint.r, this.tint.g, this.tint.b);
    return this.position.length / 3 - 1;
  }
  /** One wall panel between two points on the ground plan; heights may differ at each end. */
  wall(a: Point, b: Point, a2: Point, b2: Point, low: number, highA: number, highB: number, from = 0, na?: Point, nb?: Point, glazed = true) {
    const dx = b[0] - a[0]; const dz = b[1] - a[1]; const length = Math.hypot(dx, dz) || 1;
    // `outward` below lists every plan so that (−dz, dx) points away from the building.
    const n: Point = [-dz / length, dx / length];
    const [p, q] = [na ?? n, nb ?? n];
    const i = this.vertex([a[0], low, a[1]], [p[0], 0, p[1]], from, low, glazed);
    this.vertex([b[0], low, b[1]], [q[0], 0, q[1]], from + length, low, glazed);
    this.vertex([a2[0], highA, a2[1]], [p[0], 0, p[1]], from, highA, glazed);
    this.vertex([b2[0], highB, b2[1]], [q[0], 0, q[1]], from + length, highB, glazed);
    this.index.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
    return from + length;
  }
  cap(plan: Point[], height: (p: Point) => number, colour = '#4a4d52') {
    const shape = plan.map(([x, z]) => new THREE.Vector2(x, z)); const roof = new THREE.Color(colour);
    const a = plan[0]; const b = plan[Math.floor(plan.length / 3)]; const c = plan[Math.floor((plan.length * 2) / 3)];
    const n = new THREE.Vector3(b[0] - a[0], height(b) - height(a), b[1] - a[1]).cross(new THREE.Vector3(c[0] - a[0], height(c) - height(a), c[1] - a[1])).normalize();
    if (n.y < 0) n.negate();
    const base = this.position.length / 3;
    plan.forEach((p) => this.vertex([p[0], height(p), p[1]], [n.x, n.y, n.z], p[0], p[1], false, roof));
    THREE.ShapeUtils.triangulateShape(shape, []).forEach(([i, j, k]) => {
      const flip = (shape[j].x - shape[i].x) * (shape[k].y - shape[i].y) - (shape[k].x - shape[i].x) * (shape[j].y - shape[i].y) > 0;
      this.index.push(base + i, base + (flip ? k : j), base + (flip ? j : k));
    });
  }
  /** A whole storey stack: walls round a plan, and a roof. `round` smooths curved plans. */
  stack(plan: Point[], low: number, high: number | ((p: Point) => number), options: { round?: boolean; roof?: string; glazed?: boolean } = {}) {
    const top = typeof high === 'number' ? () => high : high;
    const n = plan.length; let from = 0;
    const out = (i: number): Point => { const a = plan[(i - 1 + n) % n]; const b = plan[(i + 1) % n]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; };
    plan.forEach((a, i) => { const j = (i + 1) % n; const b = plan[j]; from = this.wall(a, b, a, b, low, top(a), top(b), from, options.round ? out(i) : undefined, options.round ? out(j) : undefined, options.glazed ?? true); });
    this.cap(plan, top, options.roof);
  }
  mesh(material: THREE.Material) {
    const geometry = new THREE.BufferGeometry();
    ([['position', this.position, 3], ['normal', this.normal, 3], ['uv', this.uv, 2], ['color', this.color, 3], ['aFacade', this.skin, 4], ['aTower', this.tower, 2], ['aGlass', this.glass, 3]] as [string, number[], number][])
      .forEach(([name, list, size]) => geometry.setAttribute(name, new THREE.Float32BufferAttribute(list, size)));
    geometry.setIndex(this.index);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
}

// Ground plans, anticlockwise from above, turned and moved into place.
const place = (plan: Point[], x: number, z: number, turn: number): Point[] => plan.map(([a, b]) => [x + a * Math.cos(turn) + b * Math.sin(turn), z - a * Math.sin(turn) + b * Math.cos(turn)]);
const rect = (w: number, d: number): Point[] => [[-w / 2, d / 2], [-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2]].reverse() as Point[];
const rounded = (w: number, d: number, r: number, steps = 7): Point[] => ([[w / 2 - r, d / 2 - r, 0], [-w / 2 + r, d / 2 - r, 1], [-w / 2 + r, -d / 2 + r, 2], [w / 2 - r, -d / 2 + r, 3]] as const)
  .flatMap(([x, z, q]) => Array.from({ length: steps + 1 }, (_, i): Point => { const a = (q + i / steps) * Math.PI / 2; return [x + Math.cos(a) * r, z + Math.sin(a) * r]; })).reverse();
const crescent = (radius: number, arc: number, thick: number, steps = 26): Point[] => {
  const at = (r: number, i: number): Point => { const a = -arc / 2 + (i / steps) * arc; return [Math.sin(a) * r, -Math.cos(a) * r + radius - thick / 2]; };
  return [...Array.from({ length: steps + 1 }, (_, i) => at(radius, i)), ...Array.from({ length: steps + 1 }, (_, i) => at(radius - thick, steps - i))].reverse();
};
// Whichever way a plan was listed, make it run so its walls face outward.
const outward = (plan: Point[]) => { let area = 0; plan.forEach(([x, z], i) => { const [x2, z2] = plan[(i + 1) % plan.length]; area += x * z2 - x2 * z; }); return area > 0 ? [...plan].reverse() : plan; };

export interface CityTower { name: string; x: number; z: number; height: number; radius: number; id: number }

/** The campus library: a box of coloured glass on slim white frames, over a recessed ground floor. */
export function campusLibrary() {
  const build = new Builder(); const group = new THREE.Group();
  build.use(skins.campus, MAX - 1);
  uniforms.uLit.value[MAX - 1] = 0.5;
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
  uniforms.uLit.value[MAX - 2] = 1.2; // someone is always in the workshop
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

export function buildCity(still: boolean) {
  const group = new THREE.Group();
  const build = new Builder();
  const towers: CityTower[] = [];
  const random = seeded(88);
  const plant: THREE.BufferGeometry[] = [];
  const beacons: THREE.Vector3[] = [];
  const grounds: { x: number; z: number; w: number; d: number; turn: number }[] = [];
  const tower = (name: string, skin: Skin, x: number, z: number, height: number, radius: number, make: (put: (plan: Point[], turn?: number) => Point[]) => void, turn = 0) => {
    build.use(skin, towers.length);
    towers.push({ name, x, z, height, radius, id: towers.length });
    make((plan, more = 0) => outward(place(plan, x, z, turn + more)));
    grounds.push({ x, z, w: radius * 2.1, d: radius * 2.1, turn });
    if (height > 60) beacons.push(new THREE.Vector3(x, height + 2.5, z));
  };
  const crate = (x: number, y: number, z: number, w: number, h: number, d: number, turn = 0) => plant.push(new THREE.BoxGeometry(w, h, d).rotateY(turn).translate(x, y + h / 2, z));

  // The crescent: glass on a steel diagrid, its hollow side to the south-west sun.
  tower('The crescent tower', skins.bow, 124, -304, 95, 17, (put) => { build.stack(put(crescent(19, 2.0, 11)), 0, 95, { round: true, roof: '#5d6368' }); }, 0.75);
  // Rounded corners, very slightly tapered, the tallest.
  tower('The rounded tower', skins.blue, 142, -338, 102, 14, (put) => { build.stack(put(rounded(24, 22, 6)), 0, 74, { round: true }); build.stack(put(rounded(22.6, 20.6, 5.6)), 74, 102, { round: true }); }, 0.3);
  // The twist: each few floors turned and shaved a little from the last.
  tower('The twisting tower', skins.sky, 107, -326, 90, 12, (put) => {
    const steps = 26;
    for (let i = 0; i < steps; i += 1) {
      const t = i / steps; const size = 19 - t * t * 7;
      build.stack(put(rect(size, size * (0.98 - t * 0.12)), t * 0.62), (i * 90) / steps, ((i + 1) * 90) / steps, { roof: '#8d959a' });
    }
  }, 0.2);
  // Red granite, two blocks of different heights with sliced tops.
  tower('The granite tower', skins.granite, 53, -324, 82, 13, (put) => {
    build.stack(put([[-9, 9], [9, 9], [9, -5], [5, -9], [-9, -9]]), 0, ([x]) => 82 - Math.max(0, (x - 49) * 0.55));
  }, 0.1);
  tower('The small granite tower', skins.granite, 62, -341, 46, 11, (put) => { build.stack(put([[-7, 7], [7, 7], [7, -7], [-7, -7]]), 0, ([x]) => 46 - Math.max(0, (64 - x) * 0.5)); }, 0.1);
  // The twins, one gold hat and one silver.
  const hats: { x: number; z: number; y: number; gold: boolean }[] = [];
  [[60, -356, true], [79, -372, false]].forEach(([x, z, gold]) => tower(gold ? 'The gold-hatted twin' : 'The silver-hatted twin', skins.pink, x as number, z as number, 77, 12, (put) => {
    build.stack(put([[-8, 10], [8, 10], [10, 8], [10, -8], [8, -10], [-8, -10], [-10, -8], [-10, 8]]), 0, 66);
    build.stack(put([[-6, 8], [6, 8], [8, 6], [8, -6], [6, -8], [-6, -8], [-8, -6], [-8, 6]]), 66, 77);
    hats.push({ x: x as number, z: z as number, y: 77, gold: gold as boolean });
  }, 0.5));
  // Two glass prisms cut on a slant.
  tower('The sliced tower', skins.steel, 152, -312, 86, 13, (put) => { build.stack(put(rect(20, 18)), 0, ([x, z]) => 80 + (x - 152) * 0.55 + (z + 312) * 0.25); }, 0.35);
  tower('The lower sliced tower', skins.steel, 126, -362, 68, 12, (put) => { build.stack(put(rect(18, 17)), 0, ([x, z]) => 63 - (x - 126) * 0.55 + (z + 362) * 0.25); }, 0.35);
  // Everyone else: plain office slabs and apartment blocks, some on podiums, some stepped.
  const plain: [number, number, number, number, number, keyof typeof skins, number][] = [
    [-74, -206, 58, 18, 16, 'dark', 0.1], [-98, -186, 44, 20, 15, 'sand', 0.25], [-92, -244, 74, 17, 17, 'blue', 0.1], [-122, -216, 88, 19, 18, 'steel', 0.3],
    [-126, -262, 60, 22, 15, 'granite', 0.15], [-72, -282, 40, 16, 15, 'sand', 0.2], [-150, -240, 66, 18, 18, 'dark', 0.4], [44, -166, 36, 16, 14, 'sand', 0.12],
    [66, -160, 52, 16, 16, 'dark', 0.12], [92, -156, 42, 20, 14, 'steel', 0.2], [176, -304, 58, 18, 16, 'dark', 0.2], [166, -334, 74, 17, 18, 'blue', 0.3],
    [104, -378, 56, 20, 16, 'sand', 0.2], [148, -384, 48, 18, 15, 'dark', 0.35], [164, -360, 62, 16, 17, 'steel', 0.1]
  ];
  plain.forEach(([x, z, height, w, d, skin, turn]) => tower(height > 50 ? 'An office tower' : 'An apartment block', skins[skin], x, z, height, Math.max(w, d) * 0.62, (put) => {
    const stepped = random() < 0.5; const waist = height * (0.55 + random() * 0.25);
    build.stack(put(rect(w + 4, d + 4)), 0, 6.8, { roof: '#55585c' });
    build.stack(put(rect(w, d)), 6.8, stepped ? waist : height);
    if (stepped) build.stack(put(rect(w * 0.76, d * 0.82)), waist, height);
    const s = stepped ? 0.72 : 1;
    crate(x, height, z, w * 0.42 * s, 2.6, d * 0.36 * s, turn);
    for (let k = 0; k < 4; k += 1) crate(x + (random() - 0.5) * w * 0.62 * s, height, z + (random() - 0.5) * d * 0.6 * s, 1.1 + random(), 0.8 + random() * 0.6, 1.1 + random(), turn);
  }, turn));

  const walls = build.mesh(facade());
  group.add(walls);

  // Rooftop plant, parapet lines and the twins' hats.
  const metal = new THREE.MeshStandardMaterial({ color: '#868b90', metalness: 0.4, roughness: 0.55 });
  const crates = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), metal, plant.length);
  const box = new THREE.Box3(); const size = new THREE.Vector3(); const centre = new THREE.Vector3(); const matrix = new THREE.Matrix4();
  plant.forEach((geometry, i) => { geometry.computeBoundingBox(); box.copy(geometry.boundingBox!); box.getSize(size); box.getCenter(centre); crates.setMatrixAt(i, matrix.makeScale(size.x, size.y, size.z).setPosition(centre)); geometry.dispose(); });
  crates.castShadow = true;
  group.add(crates);
  hats.forEach(({ x, z, y, gold }) => {
    const hat = new THREE.Mesh(new THREE.LatheGeometry([[9.2, 0], [9.2, 0.7], [7.4, 1], [7, 3.4], [5.6, 6], [3.2, 7.8], [0, 8.4]].map(([r, h]) => new THREE.Vector2(r, h)), 8, Math.PI / 8 + 0.5), new THREE.MeshStandardMaterial({ color: gold ? '#c08f3c' : '#b9c0c6', metalness: 0.85, roughness: 0.34, flatShading: true }));
    hat.position.set(x, y, z);
    hat.castShadow = true;
    group.add(hat);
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
  base.forEach((share, i) => { uniforms.uLit.value[i] = share; });
  return {
    group,
    towers,
    /** Send a tower's lights up floor by floor, or back down. Returns whether it's now on. */
    toggle(id: number) { on[id] = !on[id]; if (on[id]) rise[id] = Math.max(0, rise[id]); return on[id]; },
    get allOn() { return on.every(Boolean); },
    /** All of them, rippling out from the middle. */
    everything(state: boolean) { towers.forEach((_, i) => { on[i] = state; if (state) rise[i] = Math.max(0, rise[i]); }); },
    update(time: number, dt: number, lamps: number) {
      uniforms.uNight.value = lamps; if (!still) uniforms.uClock.value = time % 7200;
      red.opacity = still ? 0.6 : (0.25 + 0.75 * Math.max(0, Math.sin(time * 2)) ** 3) * (0.3 + 0.7 * lamps);
      towers.forEach(({ height }, i) => {
        rise[i] = on[i] ? Math.min(height + 4, rise[i] + dt * height * 0.55) : Math.max(-1, rise[i] - dt * height * 1.1);
        uniforms.uRise.value[i] = rise[i];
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
