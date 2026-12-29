// Building skins. Every wall in the city is one material: a shader draws the panes, frames and floor bands
// from metres along and up the wall, sets the glass back in its frame, hangs a blind here and there, traces a
// small room behind each lit window, and shows in the glass the buildings that would stand across the street.
// What sticks out of a wall (piers, ledges, balconies, rooftops) is real geometry in a second mesh, and the
// wall's shader works out the shadow each pier and ledge throws on it, because the sun's shadow map stops
// long before downtown.
import * as THREE from 'three';

export type Point = [number, number];
/** `pier`: how far apart, half as wide, how far out, colour. `ledge`: every how many floors, how far out, colour. `reveal`: how deep the glass sits. */
export interface Skin { bay: number; floor: number; mullion: number; spandrel: number; solid: string; glass: string; grid?: number; reveal?: number; pier?: [number, number, number, string]; ledge?: [number, number, string] }
export const skins = {
  bow: { bay: 1.7, floor: 1.7, mullion: 0.05, spandrel: 0.2, solid: '#a9b8c2', glass: '#6f9fbe', grid: 1, reveal: 0.04 },
  blue: { bay: 1.5, floor: 1.7, mullion: 0.05, spandrel: 0.2, solid: '#8399ae', glass: '#4f87bb', reveal: 0.05, pier: [3, 0.07, 0.34, '#cfd9e2'], ledge: [8, 0.32, '#c3cfd9'] },
  sky: { bay: 1.9, floor: 1.7, mullion: 0.06, spandrel: 0.12, solid: '#d8e0e2', glass: '#8abaca', reveal: 0.05 },
  granite: { bay: 1.6, floor: 1.7, mullion: 0.14, spandrel: 0.44, solid: '#8d5b4d', glass: '#62798a', reveal: 0.2, pier: [4.8, 0.48, 0.42, '#996556'], ledge: [4, 0.26, '#7e5044'] },
  pink: { bay: 1.3, floor: 1.7, mullion: 0.22, spandrel: 0.3, solid: '#cfb19c', glass: '#739b94', reveal: 0.18, pier: [3.9, 0.36, 0.4, '#dbc0ad'], ledge: [8, 0.4, '#bd9f8b'] },
  steel: { bay: 1.4, floor: 1.7, mullion: 0.08, spandrel: 0.28, solid: '#adb9c2', glass: '#6890ae', reveal: 0.05, pier: [2.8, 0.07, 0.38, '#dde4e8'], ledge: [10, 0.28, '#cbd4da'] },
  sand: { bay: 1.8, floor: 1.8, mullion: 0.2, spandrel: 0.42, solid: '#d8c6a4', glass: '#688595', reveal: 0.2, pier: [5.4, 0.36, 0.34, '#e3d3b3'], ledge: [5, 0.3, '#c9b692'] },
  campus: { bay: 1.9, floor: 2.25, mullion: 0.05, spandrel: 0.05, solid: '#e9e9e4', glass: '#a6c8c2', grid: 2, reveal: 0.06 },
  lab: { bay: 1.75, floor: 4.3, mullion: 0.045, spandrel: 0.04, solid: '#2a2f35', glass: '#7ba6b0', grid: 3 },
  dark: { bay: 1.5, floor: 1.7, mullion: 0.06, spandrel: 0.3, solid: '#42505f', glass: '#5d87a8', reveal: 0.05, pier: [3, 0.1, 0.32, '#2c3540'], ledge: [12, 0.26, '#353f4b'] }
} satisfies Record<string, Skin>;

export const MAX = 32;
export const lights = {
  uNight: { value: 0 }, uClock: { value: 0 },
  uLit: { value: new Array<number>(MAX).fill(0.3) }, // share of rooms with their lights on
  uRise: { value: new Array<number>(MAX).fill(-1) } // metres up to which every room is lit
};

export function facade() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, lights);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aFacade, aTower, aTrim; attribute vec3 aGlass;\nvarying vec4 vFacade, vTower, vTrim; varying vec3 vGlass; varying vec2 vWall; varying vec3 vSpot; varying vec3 vOut;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFacade = aFacade; vTower = aTower; vTrim = aTrim; vGlass = aGlass; vWall = uv; vSpot = (modelMatrix * vec4(position, 1.0)).xyz; vOut = mat3(modelMatrix) * normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        uniform float uNight, uClock; uniform float uLit[${MAX}]; uniform float uRise[${MAX}];
        varying vec4 vFacade, vTower, vTrim; varying vec3 vGlass; varying vec2 vWall; varying vec3 vSpot; varying vec3 vOut;
        float rnd(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
        // 1 inside [a, b], with edges a pixel wide however far away.
        float band(float x, float a, float b, float w) { return smoothstep(a - w, a + w, x) * (1.0 - smoothstep(b - w, b + w, x)); }
        float glassy, blind, sunlit, tucked; vec3 roomLight; vec2 paneId;`)
      .replace('#include <map_fragment>', /* glsl */ `
        glassy = 0.0; blind = 0.0; sunlit = 1.0; tucked = 1.0; roomLight = vec3(0.0); paneId = vec2(0.0);
        vec3 wallOut = normalize(vOut);
        if (vFacade.x > 0.0) {
          int tower = int(vTower.x + 0.5);
          vec3 along = normalize(vec3(wallOut.z, 0.0, -wallOut.x));
          vec2 metre = fwidth(vWall) + 1e-4;
          // Metres of shadow for each metre something stands out from the wall.
          vec2 cast_ = vec2(0.0);
          #if NUM_DIR_LIGHTS > 0
            vec3 sunWay = normalize((vec4(directionalLights[0].direction, 0.0) * viewMatrix).xyz);
            cast_ = clamp(vec2(dot(sunWay, along), sunWay.y) / max(dot(sunWay, wallOut), 0.05), vec2(-9.0), vec2(9.0));
          #endif
          if (vTrim.x > 0.0) {
            float at = mod(vWall.x, vTrim.x); float before = at - vTrim.y; float after = vTrim.x - vTrim.y - at;
            sunlit *= 1.0 - smoothstep(-metre.x, metre.x, abs(cast_.x) * vTrim.z - (cast_.x > 0.0 ? after : before));
            tucked *= 1.0 - 0.42 * exp(-max(0.0, min(before, after)) * 2.4);
          }
          if (vTrim.w > 0.0) {
            float under = vTrim.w - 0.17 - mod(vWall.y, vTrim.w);
            sunlit *= 1.0 - smoothstep(-metre.y, metre.y, cast_.y * vTower.z - under); tucked *= 1.0 - 0.45 * exp(-max(0.0, under) * 1.8);
          }
          vec2 cell = vWall / vFacade.xy;
          vec2 w = max(fwidth(cell), vec2(1e-4));
          vec2 id = floor(cell); vec2 f = cell - id;
          float far = smoothstep(0.35, 1.1, max(w.x, w.y)); // panes smaller than a pixel: use their average
          float pane = band(f.x, vFacade.z * 0.5, 1.0 - vFacade.z * 0.5, w.x) * band(f.y, vFacade.w, 0.985, w.y);
          glassy = mix(pane, (1.0 - vFacade.z) * (1.0 - vFacade.w), far);
          paneId = id;
          float weather = 0.92 + 0.08 * rnd(vec3(id.yy, float(tower)));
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
          vec3 pane3 = vGlass * (0.82 + 0.25 * rnd(seed + 4.0));
          // The campus library's coloured glass: pale, green and blue panes, shuffled.
          if (vTower.y > 1.5 && vTower.y < 2.5) { float pick = rnd(seed + 5.0); pane3 = pick < 0.52 ? vec3(0.70, 0.81, 0.81) : pick < 0.72 ? vec3(0.34, 0.60, 0.58) : pick < 0.86 ? vec3(0.17, 0.38, 0.56) : pick < 0.95 ? vec3(0.48, 0.66, 0.44) : pick < 0.975 ? vec3(0.86, 0.60, 0.18) : vec3(0.10, 0.20, 0.32); }
          vec2 hole = vec2(1.0 - vFacade.z, 0.985 - vFacade.w); vec2 inside = f - vec2(vFacade.z * 0.5, vFacade.w); float close_ = (1.0 - far) * glassy;
          // Blinds, drawn to wherever someone left them.
          if (vTower.y < 1.5) { blind = step(rnd(seed + 21.0), 0.36) * step(1.0 - (0.12 + 0.7 * rnd(seed + 22.0)), inside.y / hole.y) * close_; pane3 = mix(pane3, vec3(0.60, 0.58, 0.53), blind * 0.62); roomLight *= 1.0 - 0.45 * blind; }
          // The glass sits back in the wall, so the frame's head and one side throw a shadow across it.
          if (vTower.w > 0.0) {
            vec2 gap = vec2(cast_.x > 0.0 ? hole.x - inside.x : inside.x, hole.y - inside.y) * vFacade.xy; vec2 shade = vec2(abs(cast_.x), cast_.y) * vTower.w;
            float framed = max(smoothstep(-metre.x, metre.x, shade.x - gap.x), smoothstep(-metre.y, metre.y, shade.y - gap.y)) * close_;
            sunlit *= 1.0 - framed; pane3 *= 1.0 - framed * min(0.5, vTower.w * 2.6);
          }
          // Cladding comes in panels: a hairline joint at every bay and floor, and rain streaks under the sills.
          vec3 stone = diffuseColor.rgb * weather; float joint = (1.0 - band(f.x, 0.012, 0.988, w.x)) * 0.6 + (1.0 - band(f.y, 0.016, 0.99, w.y)) * 0.5;
          stone *= 1.0 - 0.3 * joint * (1.0 - far); stone *= 1.0 - 0.1 * rnd(vec3(floor(vWall.x * 3.0), id.y, 3.0)) * step(f.y, vFacade.w) * (1.0 - far);
          diffuseColor.rgb = mix(stone, pane3, glassy);
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.06, glassy);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.78 - 0.4 * blind, glassy);')
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        if (glassy > 0.5) normal = normalize(normal + (vec3(rnd(vec3(paneId, 1.0)), rnd(vec3(paneId, 2.0)), rnd(vec3(paneId, 3.0))) - 0.5) * 0.035);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += roomLight;')
      .replace('#include <lights_fragment_begin>', '#include <lights_fragment_begin>\nreflectedLight.directDiffuse *= sunlit; reflectedLight.directSpecular *= sunlit;')
      .replace('#include <lights_fragment_maps>', /* glsl */ `#include <lights_fragment_maps>
        #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
          if (glassy > 0.02) {
            // Below the rooflines opposite, glass shows those buildings and not the sky. On campus it shows trees.
            vec3 bounce = (vec4(reflect(-geometryViewDir, geometryNormal), 0.0) * viewMatrix).xyz; float rise = bounce.y / max(length(bounce.xz), 1e-3);
            bool leafy = vTower.y > 1.5; float turn = atan(bounce.z, bounce.x) * (leafy ? 14.0 : 5.0) + vTower.x * 1.7; float lot = floor(turn);
            float roof = leafy ? (mix(5.0, 11.0, rnd(vec3(lot, 2.0, 5.0))) - vSpot.y) / 24.0 : (mix(18.0, 78.0, rnd(vec3(lot, vTower.x, 5.0))) - vSpot.y) / 48.0;
            float mass = 1.0 - smoothstep(roof - 0.02, roof + 0.02, rise);
            vec3 across = leafy ? vec3(0.20, 0.27, 0.15) : mix(vec3(0.30, 0.35, 0.42), vec3(0.62, 0.52, 0.42), rnd(vec3(lot, vTower.x, 9.0)));
            if (!leafy) across *= 1.0 - 0.4 * step(0.34, fract(turn * 9.0)) * step(0.38, fract(rise * 24.0));
            radiance = mix(radiance, across * iblIrradiance * RECIPROCAL_PI * 1.3, mass * 0.84);
          }
        #endif`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= tucked; reflectedLight.indirectSpecular *= 0.5 + 0.5 * tucked;');
  };
  return material;
}

type V3 = [number, number, number];
const lerp2 = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
/** The way a wall from a to b faces: plans run so that this points away from the building. */
const facing = (a: Point, b: Point): Point => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; };
/** The plan, grown (or shrunk) by `out` metres, corners kept sharp. */
export const grown = (plan: Point[], out: number): Point[] => plan.map((p, i) => { const n = plan.length; const a = facing(plan[(i - 1 + n) % n], p); const b = facing(p, plan[(i + 1) % n]); const k = out / Math.max(0.35, 1 + a[0] * b[0] + a[1] * b[1]); return [p[0] + (a[0] + b[0]) * k, p[1] + (a[1] + b[1]) * k]; });

/** Everything that stands out from a wall or up from a roof, in one mesh coloured by its vertices. */
export class Trim {
  position: number[] = []; normal: number[] = []; color: number[] = []; index: number[] = [];
  private c = new THREE.Color();
  quad(a: V3, b: V3, c: V3, d: V3, n: V3, colour: string, shade = 1) {
    const i = this.position.length / 3; this.c.set(colour).multiplyScalar(shade); [a, b, c, d].forEach((p) => { this.position.push(...p); this.normal.push(...n); this.color.push(this.c.r, this.c.g, this.c.b); });
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const way = (u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2];
    if (way > 0) this.index.push(i, i + 1, i + 2, i, i + 2, i + 3); else this.index.push(i, i + 2, i + 1, i, i + 3, i + 2);
  }
  /** A box standing at (x, low, z) with its front facing `out`. `wide` runs along the wall and `deep` away from it. */
  box(x: number, low: number, z: number, wide: number, high: number, deep: number, colour: string, out: Point = [0, 1], under = false, back = true) {
    const [nx, nz] = out; const ax = nz; const az = -nx; const w = wide / 2; const d = deep / 2; const top = low + high;
    const at = (s: number, y: number, t: number): V3 => [x + ax * s * w + nx * t * d, y, z + az * s * w + nz * t * d];
    this.quad(at(-1, low, 1), at(1, low, 1), at(1, top, 1), at(-1, top, 1), [nx, 0, nz], colour); if (back) this.quad(at(-1, low, -1), at(1, low, -1), at(1, top, -1), at(-1, top, -1), [-nx, 0, -nz], colour);
    this.quad(at(1, low, 1), at(1, low, -1), at(1, top, -1), at(1, top, 1), [ax, 0, az], colour); this.quad(at(-1, low, 1), at(-1, low, -1), at(-1, top, -1), at(-1, top, 1), [-ax, 0, -az], colour);
    this.quad(at(-1, top, 1), at(1, top, 1), at(1, top, -1), at(-1, top, -1), [0, 1, 0], colour); if (under) this.quad(at(-1, low, 1), at(1, low, 1), at(1, low, -1), at(-1, low, -1), [0, -1, 0], colour, 0.8);
  }
  /** A band round a plan, standing `out` metres proud of it. */
  ring(plan: Point[], y: number, out: number, thick: number, colour: string) {
    const rim = grown(plan, out); const n = plan.length; const low = y - thick / 2; const top = y + thick / 2;
    plan.forEach((a, i) => { const j = (i + 1) % n; const b = plan[j]; const p = rim[i]; const q = rim[j]; const f = facing(a, b);
      this.quad([p[0], low, p[1]], [q[0], low, q[1]], [q[0], top, q[1]], [p[0], top, p[1]], [f[0], 0, f[1]], colour); this.quad([a[0], top, a[1]], [b[0], top, b[1]], [q[0], top, q[1]], [p[0], top, p[1]], [0, 1, 0], colour); this.quad([a[0], low, a[1]], [b[0], low, b[1]], [q[0], low, q[1]], [p[0], low, p[1]], [0, -1, 0], colour, 0.8); });
  }
  /** A solid storey: walls round a plan, and a lid. */
  prism(plan: Point[], low: number, high: number, colour: string, lid = colour) {
    const n = plan.length; plan.forEach((a, i) => { const b = plan[(i + 1) % n]; const f = facing(a, b); this.quad([a[0], low, a[1]], [b[0], low, b[1]], [b[0], high, b[1]], [a[0], high, a[1]], [f[0], 0, f[1]], colour); });
    const shape = plan.map(([x, z]) => new THREE.Vector2(x, z)); THREE.ShapeUtils.triangulateShape(shape, []).forEach(([i, j, k]) => this.quad([plan[i][0], high, plan[i][1]], [plan[j][0], high, plan[j][1]], [plan[k][0], high, plan[k][1]], [plan[k][0], high, plan[k][1]], [0, 1, 0], lid));
  }
  drum(x: number, low: number, z: number, radius: number, high: number, colour: string, sides = 12, taper = 1) {
    for (let i = 0; i < sides; i += 1) { const a = (i / sides) * Math.PI * 2; const b = ((i + 1) / sides) * Math.PI * 2; const m = (a + b) / 2; const p = (t: number, r: number, y: number): V3 => [x + Math.cos(t) * r, y, z + Math.sin(t) * r];
      this.quad(p(a, radius, low), p(b, radius, low), p(b, radius * taper, low + high), p(a, radius * taper, low + high), [Math.cos(m), 0, Math.sin(m)], colour); if (radius > 0.3) this.quad([x, low + high, z], p(a, radius * taper, low + high), p(b, radius * taper, low + high), p(b, radius * taper, low + high), [0, 1, 0], colour, 0.85); }
  }
  /** A bar between two points, square in section. */
  bar(a: V3, b: V3, thick: number, colour: string, out: V3 = [0, 1, 0]) {
    const way = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); const face = new THREE.Vector3(...out); const side = new THREE.Vector3().crossVectors(way, face).normalize(); face.crossVectors(side, way).normalize(); const t = thick / 2;
    const at = (p: V3, s: number, f: number): V3 => [p[0] + (side.x * s + face.x * f) * t, p[1] + (side.y * s + face.y * f) * t, p[2] + (side.z * s + face.z * f) * t];
    ([[side, 1, 1, 1, -1], [side, -1, -1, 1, -1], [face, 1, 1, 1, 0], [face, -1, 1, -1, 0]] as [THREE.Vector3, number, number, number, number][]).forEach(([n, sign], k) => { const v: V3 = [n.x * sign, n.y * sign, n.z * sign]; if (k < 2) this.quad(at(a, sign, 1), at(a, sign, -1), at(b, sign, -1), at(b, sign, 1), v, colour); else this.quad(at(a, 1, sign), at(a, -1, sign), at(b, -1, sign), at(b, 1, sign), v, colour); });
  }
  mesh() {
    const geometry = new THREE.BufferGeometry(); ([['position', this.position], ['normal', this.normal], ['color', this.color]] as [string, number[]][]).forEach(([name, list]) => geometry.setAttribute(name, new THREE.Float32BufferAttribute(list, 3))); geometry.setIndex(this.index);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.08 })); return mesh; // no shadow of its own: downtown is beyond the shadow map, and the walls cast theirs
  }
}

/** Collects every tower's walls and roofs into one mesh, and what stands out from them into another (`trim`). */
export class Builder {
  trim = new Trim();
  position: number[] = []; normal: number[] = []; uv: number[] = []; color: number[] = []; skin: number[] = []; tower: number[] = []; relief: number[] = []; glass: number[] = []; index: number[] = [];
  private solid = new THREE.Color(); private tint = new THREE.Color();
  current: Skin = skins.blue; id = 0; private relieved = true;
  use(skin: Skin, id: number) { this.current = skin; this.id = id; this.solid.set(skin.solid); this.tint.set(skin.glass); }
  private vertex(p: number[], n: number[], u: number, v: number, walled: boolean, colour = this.solid) {
    this.position.push(...p); this.normal.push(...n); this.uv.push(u, v); this.color.push(colour.r, colour.g, colour.b);
    const s = this.current; const pier = this.relieved ? s.pier : undefined; const ledge = this.relieved ? s.ledge : undefined;
    this.skin.push(walled ? s.bay : 0, s.floor, s.mullion, s.spandrel); this.tower.push(this.id, s.grid ?? 0, ledge?.[1] ?? 0, s.reveal ?? 0); this.relief.push(pier?.[0] ?? 0, pier?.[1] ?? 0, pier?.[2] ?? 0, (ledge?.[0] ?? 0) * s.floor); this.glass.push(this.tint.r, this.tint.g, this.tint.b);
    return this.position.length / 3 - 1;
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
  /** A whole storey stack: walls round a plan, its piers and ledges, and a roof. Every wall holds a whole number of bays and floors,
   *  so no pane is cut off at a corner. `round` smooths curved plans; `plain` leaves off the piers and ledges. */
  stack(plan: Point[], low: number, high: number | ((p: Point) => number), options: { round?: boolean; plain?: boolean; roof?: string; coping?: string } = {}) {
    const skin = this.current; const top = typeof high === 'number' ? () => high : high; const flat = typeof high === 'number'; const n = plan.length; this.relieved = !options.plain;
    const pier = options.plain ? undefined : skin.pier; const ledge = options.plain ? undefined : skin.ledge; const unit = pier?.[0] ?? skin.bay;
    const floors = flat ? Math.max(1, Math.round(((high as number) - low) / skin.floor)) : 0; const perMetre = flat ? (floors * skin.floor) / ((high as number) - low) : 1; const v0 = Math.round(low / skin.floor) * skin.floor;
    const long = plan.map((a, i) => Math.hypot(plan[(i + 1) % n][0] - a[0], plan[(i + 1) % n][1] - a[1])); const around = long.reduce((sum, l) => sum + l, 0); const squeeze = (Math.max(1, Math.round(around / unit)) * unit) / around;
    const soft = (i: number): Point => facing(plan[(i - 1 + n) % n], plan[(i + 1) % n]); let from = 0;
    plan.forEach((a, i) => {
      const j = (i + 1) % n; const b = plan[j]; const f = facing(a, b); const wide = options.round ? long[i] * squeeze : Math.max(1, Math.round(long[i] / unit)) * unit; const u = options.round ? from : 0; const [p, q] = options.round ? [soft(i), soft(j)] : [f, f];
      const v = (point: Point) => v0 + (top(point) - low) * perMetre; const k = this.vertex([a[0], low, a[1]], [p[0], 0, p[1]], u, v0, true);
      this.vertex([b[0], low, b[1]], [q[0], 0, q[1]], u + wide, v0, true); this.vertex([a[0], top(a), a[1]], [p[0], 0, p[1]], u, v(a), true); this.vertex([b[0], top(b), b[1]], [q[0], 0, q[1]], u + wide, v(b), true);
      this.index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); from += wide;
      if (pier) { const [every, half, out, colour] = pier; const first = options.round ? Math.ceil(u / every - 1e-6) * every : 0; const corners = !options.round;
        for (let m = first; m <= u + wide + 1e-6; m += every) { if (options.round && m > u + wide - 1e-6) break; const t = (m - u) / wide; const at = lerp2(a, b, t); const inset = corners && t < 1e-3 ? half : corners && t > 1 - 1e-3 ? -half : 0; const y = top(at);
          const out_: Point = options.round ? (() => { const l = Math.hypot(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t) || 1; return [(p[0] + (q[0] - p[0]) * t) / l, (p[1] + (q[1] - p[1]) * t) / l]; })() : f;
          this.trim.box(at[0] + f[1] * inset + (out_[0] * out) / 2, low, at[1] - f[0] * inset + (out_[1] * out) / 2, half * 2, y - low + (skin === skins.steel || skin === skins.blue ? 1.5 : 0.5), out, colour, out_, false, false); } }
    });
    if (ledge) { const [every, out, colour] = ledge; const step = every * skin.floor; const lowest = flat ? (high as number) : Math.min(...plan.map(top)); for (let v = Math.ceil(v0 / step + 1e-6) * step; ; v += step) { const y = low + (v - v0) / perMetre; if (y > lowest - 1) break; if (y > low + 0.6) this.trim.ring(plan, y, out, 0.34, colour); } }
    if (flat && !options.plain) { this.trim.ring(plan, (high as number) + 0.35, 0.16, 0.9, options.coping ?? ledge?.[2] ?? skin.solid); this.cap(plan, () => (high as number) + 0.1, options.roof); } else this.cap(plan, top, options.roof);
    this.relieved = true;
  }
  mesh(material: THREE.Material) {
    const geometry = new THREE.BufferGeometry();
    ([['position', this.position, 3], ['normal', this.normal, 3], ['uv', this.uv, 2], ['color', this.color, 3], ['aFacade', this.skin, 4], ['aTower', this.tower, 4], ['aTrim', this.relief, 4], ['aGlass', this.glass, 3]] as [string, number[], number][])
      .forEach(([name, list, size]) => geometry.setAttribute(name, new THREE.Float32BufferAttribute(list, size)));
    geometry.setIndex(this.index);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
}

// Ground plans, anticlockwise from above, turned and moved into place.
export const place = (plan: Point[], x: number, z: number, turn: number): Point[] => plan.map(([a, b]) => [x + a * Math.cos(turn) + b * Math.sin(turn), z - a * Math.sin(turn) + b * Math.cos(turn)]);
export const rect = (w: number, d: number): Point[] => [[-w / 2, d / 2], [-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2]].reverse() as Point[];
export const rounded = (w: number, d: number, r: number, steps = 7): Point[] => ([[w / 2 - r, d / 2 - r, 0], [-w / 2 + r, d / 2 - r, 1], [-w / 2 + r, -d / 2 + r, 2], [w / 2 - r, -d / 2 + r, 3]] as const)
  .flatMap(([x, z, q]) => Array.from({ length: steps + 1 }, (_, i): Point => { const a = (q + i / steps) * Math.PI / 2; return [x + Math.cos(a) * r, z + Math.sin(a) * r]; })).reverse();
export const crescent = (radius: number, arc: number, thick: number, steps = 26): Point[] => {
  const at = (r: number, i: number): Point => { const a = -arc / 2 + (i / steps) * arc; return [Math.sin(a) * r, -Math.cos(a) * r + radius - thick / 2]; };
  return [...Array.from({ length: steps + 1 }, (_, i) => at(radius, i)), ...Array.from({ length: steps + 1 }, (_, i) => at(radius - thick, steps - i))].reverse();
};
// Whichever way a plan was listed, make it run so its walls face outward.
export const outward = (plan: Point[]) => { let area = 0; plan.forEach(([x, z], i) => { const [x2, z2] = plan[(i + 1) % plan.length]; area += x * z2 - x2 * z; }); return area > 0 ? [...plan].reverse() : plan; };
