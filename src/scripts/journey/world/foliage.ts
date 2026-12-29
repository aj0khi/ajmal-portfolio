// Trees, shrubs and grass. A tree is a barked trunk hung with photographs of real branches
// (EZ-Tree's, see CREDITS.md): thousands near the road are full meshes in stretches that are
// drawn only while in view; the ones further off are single pictures that turn to the camera.
import { season, seasonGlsl } from './weather';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { seeded } from '../util';
import { cloudShade, cloudShadeGlsl, noiseMap, picture } from './surfaces';
import { gust, WAY, wind, windGlsl } from './wind';


// Looking toward a low sun, leaves and blades light up from behind. `directLight` still holds the sun
// here, shadow included, so what stands in shade doesn't glow.
const glow = (where: string, much: number) => `#if defined(STANDARD) && NUM_DIR_LIGHTS > 0
  outgoingLight += diffuseColor.rgb * vec3(1.0, 1.05, 0.7) * directLight.color * pow(max(0.0, dot(-normalize(vViewPosition), directLight.direction)), 4.0) * ${where} * ${much.toFixed(2)};
#endif
#include <opaque_fragment>`;

const UP = new THREE.Vector3(0, 1, 0);

// Collects quads: each a branch photograph growing from `root` along `along`.
function cards() {
  const position: number[] = []; const normal: number[] = []; const uv: number[] = []; const color: number[] = []; const index: number[] = [];
  const side = new THREE.Vector3(); const face = new THREE.Vector3(); const p = new THREE.Vector3(); const n = new THREE.Vector3();
  return {
    add(root: THREE.Vector3, along: THREE.Vector3, length: number, width: number, roll: number, sag: number, light: (p: THREE.Vector3, n: THREE.Vector3) => number) {
      side.crossVectors(along, UP);
      if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
      side.normalize().applyAxisAngle(along, roll);
      face.crossVectors(side, along).normalize();
      const base = position.length / 3;
      for (let s = 0; s <= 2; s += 1) for (const e of [-0.5, 0.5]) {
        const t = s / 2;
        p.copy(root).addScaledVector(along, t * length).addScaledVector(side, e * width);
        p.y -= sag * t * t * length;
        const shade = light(p, n);
        position.push(p.x, p.y, p.z); normal.push(n.x, n.y, n.z); uv.push(e + 0.5, t); color.push(shade, shade, shade);
      }
      index.push(base, base + 1, base + 2, base + 1, base + 3, base + 2, base + 2, base + 3, base + 4, base + 3, base + 5, base + 4);
    },
    build() {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
      geometry.setIndex(index);
      return geometry;
    }
  };
}

// Hardly any light reaches the trunk once the boughs close round it.
const shadeTrunk = (g: THREE.BufferGeometry, from: number, to: number, least: number) => { const p = g.attributes.position; const c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i += 1) { const t = Math.min(1, Math.max(0, (p.getY(i) - from) / (to - from))); c.fill(1 - (1 - least) * t * t * (3 - 2 * t), i * 3, i * 3 + 3); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); };

// A white spruce, 9 m: whorls of drooping boughs, wide at the skirt, lifting toward the tip.
export const SPRUCE_HEIGHT = 9;
export function spruceGeometry(seed: number) {
  const random = seeded(seed);
  const leaves = cards();
  const reach = (y: number) => 2.05 * Math.max(0, 1 - y / SPRUCE_HEIGHT) ** 0.82 + 0.12;
  const light = (p: THREE.Vector3, n: THREE.Vector3) => {
    const out = Math.hypot(p.x, p.z);
    n.set(p.x, 0.35 + out * 0.45, p.z).normalize();
    return 0.3 + 0.7 * Math.min(1, out / reach(Math.max(0, p.y))) ** 1.3;
  };
  const along = new THREE.Vector3(); const root = new THREE.Vector3(); const spur = new THREE.Vector3();
  for (let y = 0.55, whorl = 0; y < SPRUCE_HEIGHT - 0.35; whorl += 1) {
    const t = y / SPRUCE_HEIGHT; const r = reach(y);
    const count = t > 0.85 ? 4 : t > 0.5 ? 6 : 8;
    const turn = random() * 6.3;
    for (let k = 0; k < count; k += 1) {
      const a = turn + ((k + (random() - 0.5) * 0.7) / count) * Math.PI * 2;
      const length = r * (0.78 + random() * 0.4);
      const lift = -0.32 + t * 0.95 + (random() - 0.5) * 0.22;
      along.set(Math.cos(a) * Math.cos(lift), Math.sin(lift), Math.sin(a) * Math.cos(lift));
      const size = Math.min(1.15, 0.5 + length * 0.5);
      // The bough's end, then shorter sprays along it to either side.
      root.set(0, y + (random() - 0.5) * 0.14, 0).addScaledVector(along, Math.max(0, length - size));
      leaves.add(root, along, size, size * 0.86, (random() - 0.5) * 0.7, 0.12, light);
      leaves.add(root, along, size * 0.92, size * 0.7, 1.15 + (random() - 0.5) * 0.6, 0.12, light);
      for (let d = length - size * 1.05; d > 0.12; d -= 0.42) {
        for (const s of [-1, 1]) {
          spur.copy(along).applyAxisAngle(UP, s * (0.6 + random() * 0.35));
          root.set(0, y, 0).addScaledVector(along, d);
          leaves.add(root, spur, 0.72 * size + 0.12, 0.62 * size, s * 0.35 + (random() - 0.5) * 0.5, 0.18, light);
        }
      }
    }
    y += 0.44 - t * 0.2;
  }
  // The leader.
  for (let k = 0; k < 3; k += 1) leaves.add(root.set(0, SPRUCE_HEIGHT - 0.75, 0), along.set(0.02, 1, 0.01).normalize(), 0.9, 0.5, k * 1.05, 0, light);
  const trunk = new THREE.CylinderGeometry(0.03, 0.19, SPRUCE_HEIGHT - 0.4, 8, 4, true).translate(0, SPRUCE_HEIGHT / 2 - 0.25, 0);
  scaleUv(trunk, 1, 7); shadeTrunk(trunk, 0.3, 1.5, 0.16);
  return { leaves: leaves.build(), trunk };
}

// A broad, round-headed street tree, 7 m: forked limbs inside a shell of leafy sprays.
export const BROAD_HEIGHT = 7;
export function broadGeometry(seed: number) {
  const random = seeded(seed);
  const leaves = cards();
  const centre = new THREE.Vector3(0, 4.5, 0);
  const lumps = Array.from({ length: 9 }, (_, i) => {
    const a = i * 2.4; const y = (i / 8) * 2 - 1; const r = Math.sqrt(1 - y * y * 0.85);
    return { at: new THREE.Vector3(Math.cos(a) * r * 1.35, y * 1.3, Math.sin(a) * r * 1.35).add(centre), r: 0.95 + random() * 0.45 };
  });
  const light = (p: THREE.Vector3, n: THREE.Vector3) => {
    n.copy(p).sub(centre); const out = n.length();
    n.normalize(); n.y += 0.25; n.normalize();
    return (0.28 + 0.72 * Math.min(1, out / 2.5) ** 1.5) * (0.78 + 0.22 * Math.min(1, Math.max(0, (p.y - 2.6) / 3)));
  };
  const along = new THREE.Vector3(); const root = new THREE.Vector3();
  lumps.forEach((lump) => {
    for (let k = 0; k < 46; k += 1) {
      const y = 1 - (2 * (k + 0.5)) / 46; const r = Math.sqrt(1 - y * y); const a = k * 2.39996 + random() * 0.6;
      along.set(Math.cos(a) * r, y + 0.25, Math.sin(a) * r).normalize();
      root.copy(lump.at).addScaledVector(along, lump.r * (0.35 + random() * 0.4));
      const size = 0.72 + random() * 0.34;
      leaves.add(root, along, size, size * 0.72, random() * 3.1, 0.2, light);
    }
  });
  const limbs: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(0.13, 0.22, 2.9, 9, 3, true).translate(0, 1.45, 0)];
  lumps.slice(1, 8).forEach((lump) => {
    const from = new THREE.Vector3(0, 2.4 + random() * 0.8, 0); const to = lump.at; const span = to.clone().sub(from);
    limbs.push(new THREE.CylinderGeometry(0.03, 0.09, span.length(), 6, 1, true).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, span.clone().normalize())).translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2));
  });
  const trunk = mergeGeometries(limbs)!;
  scaleUv(trunk, 1, 3); shadeTrunk(trunk, 2.2, 3.6, 0.34);
  return { leaves: leaves.build(), trunk };
}

function shrubGeometry(seed: number) {
  const random = seeded(seed);
  const leaves = cards();
  const light = (p: THREE.Vector3, n: THREE.Vector3) => { n.set(p.x, Math.max(0.1, p.y - 0.1), p.z).normalize(); return 0.3 + 0.7 * Math.min(1, Math.hypot(p.x, p.y, p.z) / 0.8); };
  const along = new THREE.Vector3(); const root = new THREE.Vector3();
  for (let k = 0; k < 70; k += 1) {
    const y = random(); const a = random() * 6.3; const r = Math.sqrt(1 - y * y);
    along.set(Math.cos(a) * r, y + 0.15, Math.sin(a) * r).normalize();
    leaves.add(root.copy(along).multiplyScalar(0.12 + random() * 0.3), along, 0.42 + random() * 0.16, 0.36, random() * 3, 0.1, light);
  }
  return leaves.build();
}

function scaleUv(geometry: THREE.BufferGeometry, u: number, v: number) {
  const uv = geometry.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v);
}

// Leaves are lit by the normal of the whole crown, not of each card, on both of its faces, so a
// tree shades as one soft mass. A breath of wind moves the tips.
export function leafMaterial(kind: 'spruce' | 'oak' | 'ash') {
  return blowing(new THREE.MeshStandardMaterial({ map: picture(`foliage/${kind}`, true), vertexColors: true, alphaTest: 0.4, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.78, envMapIntensity: 0.9 }));
}
/** The same leaves, writing depth and nothing else. A crown is a dozen leaves deep; drawn first, this
 *  lets the graphics card light only the ones that show. Set back a hair so they pass its test. */
const leafDepth = (leaf: THREE.MeshStandardMaterial) => blowing(new THREE.MeshBasicMaterial({ map: leaf.map, alphaTest: 0.4, alphaToCoverage: true, side: THREE.DoubleSide, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 4 }));
function blowing<T extends THREE.Material>(material: T): T {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uWind: wind, uGust: gust, noiseMap });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D noiseMap;\n${windGlsl}`)
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float phase = instanceMatrix[3].x * 0.31 + instanceMatrix[3].z * 0.23;
          // The whole tree rocks about once in three seconds, as real spruces do, and leans with a gust;
          // on top of that each bough nods and its twigs shiver.
          float blow = gustAt(instanceMatrix[3].xz); float bend = position.y * position.y * 0.0016; float rock_ = sin(uWind * 2.1 / max(0.5, length(instanceMatrix[1].xyz)) + phase);
          vec2 push = vec2(${WAY[0]}, ${WAY[1]}) * bend * (blow * 1.5 + rock_ * (0.35 + blow * 0.75));
          float reach = length(position.xz); float nod = sin(uWind * 2.9 + phase + position.y * 1.7 + atan(position.x, position.z) * 2.0) * reach * (0.006 + blow * 0.026);
          transformed.y += nod; transformed.xz += (vec4(push.x, 0.0, push.y, 0.0) * instanceMatrix).xz / dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz) + vec2(sin(uWind * 7.3 + phase + position.y * 9.0), cos(uWind * 6.1 + position.x * 8.0)) * reach * (0.002 + blow * 0.007);
        #endif`);
    shader.fragmentShader = shader.fragmentShader
      // Small mips average thin needles away; put their coverage back so far trees stay full.
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= 1.0 + max(0.0, log2(max(length(dFdx(vMapUv)), length(dFdy(vMapUv))) * 1024.0)) * 0.28;')
      .replace('#include <opaque_fragment>', glow('1.0', 0.13))
      .replace('#include <normal_fragment_begin>', 'float faceDirection = gl_FrontFacing ? 1.0 : -1.0;\nvec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;');
  };
  return material;
}
const barkMaterial = (kind: 'pine' | 'oak') => new THREE.MeshStandardMaterial({ map: picture(`foliage/bark-${kind}`, true), normalMap: picture(`foliage/bark-${kind}-n`, false), roughness: 0.95, vertexColors: true, color: '#a89a8c' });

// A picture of a tree that turns to face the camera, shaded as if it were round.
function farMaterial(kind: 'spruce' | 'broad') {
  const material = new THREE.MeshStandardMaterial({ map: picture(`foliage/${kind}-far`, true), alphaTest: 0.4, alphaToCoverage: true, roughness: 0.9 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uWind: wind, uGust: gust, noiseMap });
    shader.vertexShader = shader.vertexShader
      .replace('#include <beginnormal_vertex>', /* glsl */ `
        vec3 stand = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        vec3 toEye = normalize(vec3(cameraPosition.x - stand.x, 0.0, cameraPosition.z - stand.z));
        vec3 rightward = vec3(toEye.z, 0.0, -toEye.x);
        vec3 objectNormal = vec3(0.0, 1.0, 0.0);`)
      .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = (viewMatrix * vec4(normalize(rightward * position.x * 0.45 + toEye * 0.5 + vec3(0.0, 0.45, 0.0)), 0.0)).xyz;')
      .replace('#include <project_vertex>', /* glsl */ `
        float tall = length(instanceMatrix[1].xyz); float wide = length(instanceMatrix[0].xyz);
        stand.xz += vec2(${WAY[0]}, ${WAY[1]}) * position.y * position.y * tall * 0.0016 * (gustAt(stand.xz) * 1.6 + sin(uWind * 2.0 + stand.x * 0.4 + stand.z * 0.3) * 0.35);
        vec4 mvPosition = viewMatrix * vec4(stand + rightward * position.x * wide + vec3(0.0, position.y * tall, 0.0), 1.0);
        gl_Position = projectionMatrix * mvPosition;`)
      .replace('#include <common>', `#include <common>\nuniform sampler2D noiseMap;\n${windGlsl}`)
      .replace('#include <worldpos_vertex>', '#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || NUM_SPOT_LIGHT_COORDS > 0\nvec4 worldPosition = vec4(stand + rightward * position.x * wide + vec3(0.0, position.y * tall, 0.0), 1.0);\n#endif');
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;');
  };
  return material;
}
/** What the far pictures show, in metres: the frame scripts/bake-trees.mjs photographs. */
export const FAR = { spruce: { width: 5.2, height: 9.4 }, broad: { width: 6, height: 7.2 } };

export interface Planting { x: number; y: number; z: number; size: number; tall: number; turn: number; metres: number; near: boolean; tone: THREE.Color }

/** Trees beside the road are full models while the camera is near and pictures of themselves beyond that. Returns what
 *  swaps them, to be called with the camera's position. */
export function plantTrees(scene: THREE.Scene, kind: 'spruce' | 'broad', plantings: Planting[]) {
  const shapes = kind === 'spruce' ? [spruceGeometry(5), spruceGeometry(12)] : [broadGeometry(3), broadGeometry(8)];
  const leaf = leafMaterial(kind === 'spruce' ? 'spruce' : 'oak'); const bark = barkMaterial(kind === 'spruce' ? 'pine' : 'oak');
  const depth = leafDepth(leaf); leaf.depthWrite = false;
  const place = new THREE.Object3D();
  const pose = (p: Planting) => { place.position.set(p.x, p.y - 0.12, p.z); place.rotation.set(0, p.turn, 0); place.scale.set(p.size, p.size * p.tall, p.size); place.updateMatrix(); return place.matrix; };
  const STRETCH = 42; // metres of road to a batch
  const batches = new Map<string, Planting[]>();
  plantings.forEach((p, i) => {
    const key = p.near ? `${Math.floor(p.metres / STRETCH)}/${i % 2}` : `far/${Math.floor(p.metres / (STRETCH * 3))}`;
    const list = batches.get(key) ?? []; list.push(p); batches.set(key, list);
  });
  const picture2d = new THREE.PlaneGeometry(FAR[kind].width, FAR[kind].height).translate(0, FAR[kind].height / 2, 0);
  const far = farMaterial(kind); const swaps: { ball: THREE.Sphere; models: THREE.Object3D[]; pictures: THREE.Object3D }[] = [];
  batches.forEach((list, key) => {
    const pictures = new THREE.InstancedMesh(picture2d, far, list.length);
    list.forEach((p, i) => { pictures.setMatrixAt(i, pose(p)); pictures.setColorAt(i, p.tone); });
    pictures.computeBoundingSphere(); scene.add(pictures);
    if (key.startsWith('far')) return;
    const shape = shapes[Number(key.split('/')[1])];
    const crowns = new THREE.InstancedMesh(shape.leaves, leaf, list.length);
    const trunks = new THREE.InstancedMesh(shape.trunk, bark, list.length);
    list.forEach((p, i) => { crowns.setMatrixAt(i, pose(p)); crowns.setColorAt(i, p.tone); trunks.setMatrixAt(i, place.matrix); });
    crowns.castShadow = trunks.castShadow = crowns.receiveShadow = trunks.receiveShadow = true;
    crowns.computeBoundingSphere(); trunks.computeBoundingSphere();
    const first = new THREE.InstancedMesh(shape.leaves, depth, 0); first.instanceMatrix = crowns.instanceMatrix; first.count = list.length; first.boundingSphere = crowns.boundingSphere; first.renderOrder = -2;
    scene.add(first, crowns, trunks); swaps.push({ ball: crowns.boundingSphere!, models: [first, crowns, trunks], pictures });
  });
  return (eye: THREE.Vector3) => swaps.forEach(({ ball, models, pictures }) => { const close = ball.center.distanceTo(eye) - ball.radius < 66; models.forEach((model) => { model.visible = close; }); pictures.visible = !close; });
}

export function plantShrubs(scene: THREE.Scene, spots: THREE.Vector3[]) {
  const random = seeded(77);
  const mesh = new THREE.InstancedMesh(shrubGeometry(9), leafMaterial('ash'), spots.length);
  const place = new THREE.Object3D(); const tone = new THREE.Color();
  spots.forEach((spot, i) => {
    place.position.copy(spot); place.rotation.y = random() * 6; place.scale.setScalar(0.75 + random() * 0.45); place.updateMatrix();
    mesh.setMatrixAt(i, place.matrix); mesh.setColorAt(i, tone.setRGB(0.54, 0.7, 0.38).multiplyScalar(0.8 + random() * 0.3));
  });
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  scene.add(mesh);
}

export interface Tuft { x: number; y: number; z: number; size: number; tone: THREE.Color; metres: number }
/** Real blades in the strip beside the road, in stretches that are drawn only while in view. */
export function growGrass(scene: THREE.Scene, tufts: Tuft[]) {
  const random = seeded(41);
  const position: number[] = []; const normal: number[] = []; const color: number[] = []; const index: number[] = [];
  for (let b = 0; b < 9; b += 1) {
    const a = random() * 6.3; const r = Math.sqrt(random()) * 0.2; const h = 0.12 + random() * 0.17; const w = 0.009 + random() * 0.007;
    const face = random() * 6.3; const lean = 0.03 + random() * 0.12; const x = Math.cos(a) * r; const z = Math.sin(a) * r;
    const cx = Math.cos(face); const cz = Math.sin(face); const base = position.length / 3;
    ([[0, 1, 0.34], [0.55, 0.8, 0.8], [1, 0, 1.25]] as const).forEach(([t, wide, tone]) => {
      const bend = lean * t * t;
      (t === 1 ? [0] : [-1, 1]).forEach((s) => { position.push(x + cx * w * wide * s - cz * bend, h * t, z + cz * w * wide * s + cx * bend); normal.push(-cz * 0.35, 1, cx * 0.35); color.push(tone, tone, tone); });
    });
    index.push(base, base + 1, base + 2, base + 1, base + 3, base + 2, base + 2, base + 3, base + 4);
  }
  const blades = new THREE.BufferGeometry();
  blades.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  blades.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  blades.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  blades.setIndex(index);
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.96 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWind = wind; shader.uniforms.uGust = gust; shader.uniforms.uSeason = season; shader.uniforms.uCloudShade = cloudShade; shader.uniforms.noiseMap = noiseMap;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nuniform sampler2D noiseMap; varying float vTip;\n${windGlsl}\n${seasonGlsl}\n${cloudShadeGlsl}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat here = seasonNear(instanceMatrix[3].xz);\nvColor.rgb = mix(vColor.rgb, vec3(0.72, 0.77, 0.85), here * max(uSeason.z, 0.0) * smoothstep(0.02, 0.14, position.y));\nvColor.rgb = mix(vColor.rgb, vec3(0.46, 0.34, 0.13), here * max(-uSeason.z, 0.0) * 0.9);\n// Gusts roll across the field: a slow wave of noise bends the blades and shows their pale backs.\nvec2 stand = instanceMatrix[3].xz; float blow = gustAt(stand); float tip = smoothstep(0.02, 0.26, position.y); vTip = tip;\nfloat push = (sin(uWind * 7.0 + stand.x * 1.3 + stand.y * 0.9) * (0.12 + blow * 0.5) + blow * 3.4) * position.y * position.y; transformed.xz += (vec4(0.85 * push, 0.0, 0.52 * push, 0.0) * instanceMatrix).xz / dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz); transformed.y -= push * 0.22;\n// No two tufts are one green: each its own shade, clumps a little apart, and whole patches gone to straw.\nfloat each_ = textureLod(noiseMap, stand * 0.37, 0.0).r; float clump = textureLod(noiseMap, stand * 0.0043, 0.0).r; float patch_ = textureLod(noiseMap, stand * 0.00036 + 0.31, 0.0).r;\nvColor.rgb *= 0.78 + each_ * 0.44; vColor.rgb = mix(vColor.rgb, vColor.g * vec3(1.18, 0.96, 0.46), smoothstep(0.45, 0.95, clump * 0.6 + patch_ * 0.5) * (0.25 + 0.5 * tip));\nvColor.rgb *= underCloud(stand) * mix(0.72, 1.12, tip) * (1.0 + blow * 0.42 * tip);');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTip;').replace('#include <opaque_fragment>', glow('vTip', 0.3)).replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;');
  };
  const group = new THREE.Group();
  const batches = new Map<number, Tuft[]>();
  tufts.forEach((tuft) => { const key = Math.floor(tuft.metres / 16); const list = batches.get(key) ?? []; list.push(tuft); batches.set(key, list); });
  const place = new THREE.Object3D();
  batches.forEach((list) => {
    const mesh = new THREE.InstancedMesh(blades, material, list.length);
    list.forEach((t, i) => { place.position.set(t.x, t.y - 0.01, t.z); place.rotation.y = i * 2.4; place.scale.setScalar(t.size); place.updateMatrix(); mesh.setMatrixAt(i, place.matrix); mesh.setColorAt(i, t.tone); });
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  });
  scene.add(group);
  return group;
}

export interface Bloom { x: number; y: number; z: number; size: number; tone: THREE.Color; metres: number }
/** Wildflowers in the meadow, in sprigs of three: a stem, a leaf and a ring of petals round a yellow eye. */
export function growFlowers(field: THREE.Group, blooms: Bloom[]) {
  const position: number[] = []; const normal: number[] = []; const color: number[] = [];
  const triangle = (a: number[], b: number[], c: number[], tone: number[]) => { [a, b, c].forEach((v) => { position.push(...v); normal.push(0, 1, 0); color.push(...tone); }); };
  const green = [0.1, 0.2, 0.05]; const p = new THREE.Vector3(); const face = new THREE.Quaternion();
  // A sprig: three stems from one root, each with its own height and lean.
  [[0, 0, 0.36, 0.046, 0.25, 0.3], [0.07, 0.05, 0.27, 0.04, 0.55, 2.2], [-0.05, 0.075, 0.31, 0.036, 0.5, 4.4]].forEach(([x, z, H, r, lean, turn]) => {
    face.setFromEuler(new THREE.Euler(Math.cos(turn) * lean, 0, Math.sin(turn) * lean)); const at = (away: number, angle: number, up: number) => { p.set(Math.cos(angle) * away, up, Math.sin(angle) * away).applyQuaternion(face); return [x + p.x, H + p.y, z + p.z]; };
    triangle([-0.005, 0, 0], [0.005, 0, 0], [x, H, z], green); triangle([x * 0.3, 0.05, z * 0.3], [x * 0.3 + Math.cos(turn) * 0.06, 0.12, z * 0.3 + Math.sin(turn) * 0.06], [x * 0.5, 0.11, z * 0.5 + 0.012], green);
    for (let i = 0; i < 7; i += 1) { const a = (i / 7) * Math.PI * 2; const pale = 0.82 + (i % 3) * 0.09; triangle(at(0.006, a, 0), at(r * 0.72, a - 0.3, 0.006), at(r, a, 0.002), [pale, pale, pale]); triangle(at(0.006, a, 0), at(r, a, 0.002), at(r * 0.72, a + 0.3, 0.006), [pale, pale, pale]); }
    for (let i = 0; i < 4; i += 1) triangle(at(0, 0, 0.014), at(0.013, (i / 4) * 6.283, 0.008), at(0.013, ((i + 1) / 4) * 6.283, 0.008), [1.5, 1.0, 0.12]);
  });
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); shape.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); shape.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.7 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWind = wind; shader.uniforms.uGust = gust; shader.uniforms.uCloudShade = cloudShade; shader.uniforms.noiseMap = noiseMap;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nuniform sampler2D noiseMap;\n${windGlsl}\n${cloudShadeGlsl}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvec2 stand = instanceMatrix[3].xz; float roll = 0.5 + 0.5 * sin(stand.x * 0.21 + stand.y * 0.09 - uWind * 1.05) * sin(stand.y * 0.17 - stand.x * 0.05 + uWind * 0.31);\ntransformed.x += (sin(uWind * 1.9 + stand.x + stand.y * 0.7) * 0.5 + smoothstep(0.5, 0.85, roll) * 1.8) * position.y * position.y * 0.6;\nvColor.rgb *= underCloud(stand);');
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;');
  };
  const batches = new Map<number, Bloom[]>();
  blooms.forEach((bloom) => { const key = Math.floor(bloom.metres / 24); const list = batches.get(key) ?? []; list.push(bloom); batches.set(key, list); });
  const place = new THREE.Object3D();
  batches.forEach((list) => {
    const mesh = new THREE.InstancedMesh(shape, material, list.length);
    list.forEach((bloom, i) => { place.position.set(bloom.x, bloom.y - 0.01, bloom.z); place.rotation.set((i % 5) * 0.07 - 0.14, i * 2.4, (i % 7) * 0.05 - 0.15); place.scale.setScalar(bloom.size); place.updateMatrix(); mesh.setMatrixAt(i, place.matrix); mesh.setColorAt(i, bloom.tone); });
    mesh.computeBoundingSphere(); field.add(mesh);
  });
}
