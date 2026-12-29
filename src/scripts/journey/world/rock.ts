// Rock. One material for everything made of it: a photographed cliff face projected from three
// sides in world space (so no two stones share a pattern), its normal map, sandstone beds drawn by
// height where asked, and dust lying on whatever faces up.
import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { fbm, seeded, smoothstep } from '../util';
import { noiseGlsl, noiseMap, picture } from './surfaces';
import { strata } from './textures';

export function rockMaterial({ tint = '#a4623c', beds = false, dust = '#d59a6a', dusty = 0.7, tile = 3.2 }: { tint?: string; beds?: boolean; dust?: string; dusty?: number; tile?: number } = {}) {
  const material = new THREE.MeshStandardMaterial({ color: tint, roughness: 0.96 });
  const uniforms = { noiseMap, uRock: { value: picture('surfaces/rock', true) }, uRockN: { value: picture('surfaces/rock-n', false) }, uStrata: { value: strata() }, uDust: { value: new THREE.Color(dust) }, uDusty: { value: dusty }, uTile: { value: tile } };
  material.customProgramCacheKey = () => `rock${beds}`;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying vec3 vFacing;')
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        { mat4 place = modelMatrix;
        #ifdef USE_INSTANCING
          place = modelMatrix * instanceMatrix;
        #endif
        vAt = (place * vec4(position, 1.0)).xyz; vFacing = mat3(place) * normal; }`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', /* glsl */ `#include <common>
        uniform sampler2D uRock, uRockN, uStrata; uniform vec3 uDust; uniform float uDusty, uTile; varying vec3 vAt; varying vec3 vFacing;
        ${noiseGlsl}
        vec3 facing, share;`)
      .replace('#include <map_fragment>', /* glsl */ `
        facing = normalize(vFacing); share = pow(abs(facing), vec3(4.0)); share /= share.x + share.y + share.z;
        float grain = (texture2D(uRock, vAt.zy / uTile).r * share.x + texture2D(uRock, vAt.xz / uTile).r * share.y + texture2D(uRock, vAt.xy / uTile).r * share.z) / 0.42;
        ${beds ? `float bed = vAt.y + (fbm3(vAt.xz * 0.35 + 5.0) - 0.5) * 0.7;
        vec3 layers = texture2D(uStrata, vec2(0.5, bed / 13.0)).rgb; diffuseColor.rgb = mix(diffuseColor.rgb, layers * 0.86, 0.72);` : ''}
        diffuseColor.rgb *= mix(1.0, grain, 0.85) * (0.85 + 0.3 * fbm3(vAt.xz * 0.6 + vAt.y));
        float settled = smoothstep(0.62, 0.92, facing.y + (grain - 1.0) * 0.25) * uDusty;
        diffuseColor.rgb = mix(diffuseColor.rgb, uDust * (0.8 + 0.25 * grain), settled);`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        { vec2 a = texture2D(uRockN, vAt.zy / uTile).xy * 2.0 - 1.0; vec2 b = texture2D(uRockN, vAt.xz / uTile).xy * 2.0 - 1.0; vec2 c = texture2D(uRockN, vAt.xy / uTile).xy * 2.0 - 1.0;
          vec3 slope = vec3(0.0, a.y, a.x) * share.x + vec3(b.x, 0.0, b.y) * share.y + vec3(c.x, c.y, 0.0) * share.z;
          normal = normalize((viewMatrix * vec4(normalize(facing + slope * 1.25), 0.0)).xyz); }`);
  };
  return material;
}

/** Stone that can be picked up, thrown and cut. The same photograph, fixed to the stone instead of the world,
 *  and a cut face (`aCut` marks it) that shows fresh rock and glows with `hot` in the colour of `inner`. */
export function cutStone(tint: string, hot: { value: number }, inner: { value: THREE.Color }, rest = 0, rim = 0) {
  const material = new THREE.MeshStandardMaterial({ color: tint, roughness: 0.93, vertexColors: true }); const uniforms = { uRock: { value: picture('surfaces/rock', true) }, uRockN: { value: picture('surfaces/rock-n', false) }, uHot: hot, uInner: inner, uRest: { value: rest }, uRim: { value: rim } };
  material.customProgramCacheKey = () => 'cut-stone';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float aCut; varying float vCut; varying vec3 vAt; varying vec3 vFacing; varying mat3 vTurn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCut = aCut; vAt = position; vFacing = normal; vTurn = mat3(modelViewMatrix);');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uRock, uRockN; uniform float uHot, uRest, uRim; uniform vec3 uInner; varying float vCut; varying vec3 vAt; varying vec3 vFacing; varying mat3 vTurn; vec3 facing, share;')
      .replace('#include <map_fragment>', `facing = normalize(vFacing); share = pow(abs(facing), vec3(4.0)); share /= share.x + share.y + share.z; float grain = (texture2D(uRock, vAt.zy / 1.7).r * share.x + texture2D(uRock, vAt.xz / 1.7).r * share.y + texture2D(uRock, vAt.xy / 1.7).r * share.z) / 0.42;
        diffuseColor.rgb *= mix(mix(1.0, grain, 0.9), 1.25 + 0.2 * grain, smoothstep(0.55, 1.0, vCut));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec2 a = texture2D(uRockN, vAt.zy / 1.7).xy * 2.0 - 1.0; vec2 b = texture2D(uRockN, vAt.xz / 1.7).xy * 2.0 - 1.0; vec2 c = texture2D(uRockN, vAt.xy / 1.7).xy * 2.0 - 1.0; vec3 slope = vec3(0.0, a.y, a.x) * share.x + vec3(b.x, 0.0, b.y) * share.y + vec3(c.x, c.y, 0.0) * share.z; normal = normalize(vTurn * normalize(facing + slope * mix(1.1, 0.35, vCut))); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += uInner * (uRest + uHot * 2.4) * smoothstep(0.55, 1.0, vCut) + vec3(0.9, 0.75, 0.62) * pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0) * uRim;`);
  };
  return material;
}
/** Smooth where the stone is worn, sharp where it broke. */
export const weather = (g: THREE.BufferGeometry, crease = 0.7) => { g.deleteAttribute('uv'); return toCreasedNormals(g, crease); };

/** A hoodoo: a pillar worn away under a slab too hard to wear. Soft beds bite in, hard ones stand
 *  out, and the cap overhangs. Returned as two parts, stem and cap, standing on y = 0. */
export function hoodooGeometry(seed: number, height = 1) {
  const random = seeded(seed * 97 + 13); const AROUND = 44; const UP = 60;
  const beds = Array.from({ length: 40 }, () => random()); const lean = [(random() - 0.5) * 0.1, (random() - 0.5) * 0.1]; const squash = 0.78 + random() * 0.3;
  const wear = (t: number) => { const b = t * (9 + (seed % 3) * 2); const i = Math.floor(b); const f = smoothstep(0.25, 0.75, b - i); return (beds[i % 40] * (1 - f) + beds[(i + 1) % 40] * f); };
  const ringed = (rows: number, at: (t: number, a: number) => [number, number]) => {
    const p: number[] = []; const index: number[] = [];
    for (let j = 0; j <= rows; j += 1) for (let i = 0; i <= AROUND; i += 1) { const a = (i / AROUND) * Math.PI * 2; const [r, y] = at(j / rows, a); p.push(Math.cos(a) * r + lean[0] * y, y, Math.sin(a) * r * squash + lean[1] * y); }
    for (let j = 0; j < rows; j += 1) for (let i = 0; i < AROUND; i += 1) { const a = j * (AROUND + 1) + i; index.push(a, a + AROUND + 1, a + 1, a + 1, a + AROUND + 1, a + AROUND + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(index); g.computeVertexNormals();
    // Close the seam's shading.
    const n = g.attributes.normal as THREE.BufferAttribute; for (let j = 0; j <= rows; j += 1) { const a = j * (AROUND + 1); const b = a + AROUND; const x = n.getX(a) + n.getX(b); const y = n.getY(a) + n.getY(b); const z = n.getZ(a) + n.getZ(b); const l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); }
    return g;
  };
  const loop = (a: number, y: number, f: number) => fbm(Math.cos(a) * f + 20 + seed, Math.sin(a) * f + y * 1.2 + 20, 4) - 0.47;
  const stem = ringed(UP, (t, a) => {
    const foot = 0.27 * (1 - t) ** 2.4 + 0.125; const flute = loop(a, 0, 2.6) * 0.09 * (1 - t * 0.5);
    return [Math.max(0.03, foot * (0.88 + wear(t) * 0.26) + flute + loop(a, t * 7, 1.6) * 0.085), t * height];
  });
  const wide = 0.175 + random() * 0.05; const thick = 0.17 + random() * 0.11;
  const cap = ringed(18, (t, a) => {
    const s = Math.PI * t; const r = Math.sin(s) ** 0.62 * wide * (1 + loop(a, 3, 1.4) * 0.95); // a flattened, broken boulder
    return [Math.max(0.0005, r), height * 0.985 + (1 - Math.cos(s)) * 0.5 * thick + loop(a, t * 3, 2) * 0.07 * Math.sin(s)];
  });
  return { stem, cap };
}

/** A weathered boulder about one unit in radius. */
export function boulderGeometry(seed: number, detail = 4) {
  const g = new THREE.IcosahedronGeometry(1, detail); const p = g.attributes.position as THREE.BufferAttribute; const random = seeded(seed * 31 + 5);
  const cuts = Array.from({ length: 7 }, () => ({ n: new THREE.Vector3(random() - 0.5, random() - 0.4, random() - 0.5).normalize(), d: 0.62 + random() * 0.26 })); const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 1) {
    v.fromBufferAttribute(p, i); cuts.forEach(({ n, d }) => { const over = v.dot(n) - d; if (over > 0) v.addScaledVector(n, -over * 0.9); }); // broken faces
    v.multiplyScalar(0.9 + (fbm(v.x * 1.7 + 9 + seed, v.y * 1.7 + v.z * 2.1 + 9, 4) - 0.46) * 0.5); p.setXYZ(i, v.x, v.y * 0.82, v.z);
  }
  return weather(g, 0.55);
}

/** Hoodoos standing about in the badlands wherever the ground is open. */
export function plantHoodoos(scene: THREE.Scene, spots: { x: number; y: number; z: number; tall: number; turn: number }[]) {
  const stone = rockMaterial({ tint: '#b0704a', beds: true }); const hard = rockMaterial({ tint: '#6f4a38', dusty: 0.5 });
  const place = new THREE.Object3D();
  for (let k = 0; k < 4; k += 1) {
    const mine = spots.filter((_, i) => i % 4 === k); if (!mine.length) continue;
    const { stem, cap } = hoodooGeometry(k + 1);
    [[stem, stone], [cap, hard]].forEach(([g, m]) => {
      const mesh = new THREE.InstancedMesh(g as THREE.BufferGeometry, m as THREE.Material, mine.length); mesh.castShadow = mesh.receiveShadow = true;
      mine.forEach((s, i) => { place.position.set(s.x, s.y - 0.15, s.z); place.rotation.set(0, s.turn, 0); place.scale.set(s.tall * 0.92, s.tall, s.tall * 0.92); place.updateMatrix(); mesh.setMatrixAt(i, place.matrix); });
      mesh.computeBoundingSphere(); scene.add(mesh);
    });
  }
}
