// What goes on whether anyone is watching or not: geese going over, hawks holding on the warm air
// above the badlands, steam off the rooftops on a cold morning, specks in the sunlight, dust along
// the desert floor, wind turbines, a pumpjack, and flags. Every piece is one draw
// call moved by a clock on the graphics card. None of it can be clicked and none of it waits for
// the visitor; with motion paused or reduced it simply holds its pose.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { seeded, smokePuff } from '../util';
import { earthRoad } from './route';
import { noiseMap } from './surfaces';
import { dustDevil, magpies, shootingStar } from './moments';
import { gust, lampLevel, WAY, wind, windGlsl } from './wind';

const film = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n'; // three.js only expands an include on a line of its own
export interface Sky { hour: number; lamps: number; stars: number; horizon: THREE.Color; sunlight: THREE.Color; sunAt: THREE.Vector3; eye: THREE.Vector3 }

/** Birds on a long oval: a V that beats and glides, or (`soar`) a few that only bank. */
function flock(scene: THREE.Scene, at: THREE.Vector3, { rx, rz, lap, count, size, soar = false }: { rx: number; rz: number; lap: number; count: number; size: number; soar?: boolean }) {
  // Two swept wings with a wrist each, a body and a tail; x is the span.
  const half = [[0, 0, 0.28], [0.52, 0, 0.2], [0.46, 0, -0.16], [0, 0, 0.28], [0.46, 0, -0.16], [0, 0, -0.16], [0.52, 0, 0.2], [1.12, 0, -0.12], [0.46, 0, -0.16]];
  const body = [[0, 0, 0.62], [0.07, 0, 0.1], [-0.07, 0, 0.1], [0.07, 0, 0.1], [0, 0, -0.5], [-0.07, 0, 0.1], [0, 0, -0.3], [0.11, 0, -0.56], [-0.11, 0, -0.56]];
  const points = [...half, ...half.map(([x, y, z]) => [-x, y, z]), ...body].flat();
  const shape = new THREE.InstancedBufferGeometry(); shape.setAttribute('position', new THREE.Float32BufferAttribute(points, 3)); shape.instanceCount = count;
  shape.setAttribute('aRank', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: count }, (_, i) => i)), 1));
  const uniforms = { uWind: wind, uAt: { value: at }, uHaze: { value: new THREE.Color() } };
  const mesh = new THREE.Mesh(shape, new THREE.ShaderMaterial({ uniforms, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `attribute float aRank; uniform float uWind; uniform vec3 uAt; varying float vFar;
      vec3 way(float a) { return uAt + vec3(cos(a) * ${rx.toFixed(1)}, sin(a * 3.0) * 4.0, sin(a) * ${rz.toFixed(1)}); }
      void main() {
        float own = ${soar ? 'aRank * 2.1' : '0.0'}; float a = uWind * ${lap.toFixed(4)} * ${soar ? '(1.0 + aRank * 0.13)' : '1.0'} + own; vec3 here = way(a); vec3 ahead = normalize(way(a + 0.01) - here); vec3 right = normalize(cross(ahead, vec3(0.0, 1.0, 0.0)));
        float rank = ceil(aRank * 0.5); float side = aRank < 0.5 ? 0.0 : mod(aRank, 2.0) * 2.0 - 1.0;
        ${soar ? 'here += vec3(sin(aRank * 4.0) * 14.0, aRank * 5.0, cos(aRank * 4.0) * 14.0);' : 'here += right * side * rank * 2.3 - ahead * rank * 2.9 + vec3(0.0, sin(uWind * 0.6 + aRank) * 0.35 - rank * 0.25, 0.0);'}
        // About four beats a second, a hair behind the bird in front, and a rest on the glide.
        float beat = ${soar ? 'sin(uWind * 0.7 + aRank * 3.0) * 0.06 + 0.16' : 'sin(uWind * 22.0 + aRank * 0.9) * 0.62 * smoothstep(-0.55, -0.2, sin(uWind * 0.42 + aRank * 0.35)) + 0.1'};
        vec3 p = position; float span = abs(p.x); p.y += beat * span + max(0.0, span - 0.5) * beat * 0.55; p.x *= 1.0 - abs(beat) * 0.12;
        float bank = ${soar ? '0.42' : '0.1'}; vec3 up = normalize(vec3(0.0, 1.0, 0.0) + right * bank); vec3 wing = normalize(cross(up, ahead));
        vec3 world = here + (wing * p.x + up * p.y + ahead * p.z) * ${size.toFixed(2)};
        vec4 mv = viewMatrix * vec4(world, 1.0); vFar = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uHaze; varying float vFar; void main() { gl_FragColor = vec4(mix(vec3(0.02, 0.021, 0.026), uHaze, 1.0 - exp(-vFar * 0.0024)), 1.0); ${film} }` }));
  mesh.frustumCulled = false; scene.add(mesh);
  return { mesh, tint: (c: THREE.Color) => uniforms.uHaze.value.copy(c) };
}

/** Steam or dust: puffs that leave each spot, spread, lean with the wind and thin out. */
function plumes(scene: THREE.Scene, spots: { at: THREE.Vector3; size: number; rise: number }[], each: number, kind: 'steam' | 'dust') {
  const card = new THREE.InstancedBufferGeometry(); const quad = new THREE.PlaneGeometry(1, 1); card.index = quad.index; card.setAttribute('position', quad.attributes.position); card.setAttribute('uv', quad.attributes.uv);
  const at: number[] = []; const info: number[] = []; const random = seeded(spots.length * 7 + 3); spots.forEach((spot) => { for (let i = 0; i < each; i += 1) { at.push(spot.at.x, spot.at.y, spot.at.z); info.push((i + random() * 0.6) / each, spot.size, spot.rise, random()); } });
  card.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(at), 3)); card.setAttribute('aInfo', new THREE.InstancedBufferAttribute(new Float32Array(info), 4)); card.instanceCount = info.length / 4;
  const uniforms = { uMap: { value: smokePuff() }, uWind: wind, uGust: gust, noiseMap, uTone: { value: new THREE.Color() }, uAmount: { value: 0 } }; const dust = kind === 'dust';
  const mesh = new THREE.Mesh(card, new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `attribute vec3 aAt; attribute vec4 aInfo; uniform sampler2D noiseMap; varying vec2 vUv; varying float vShow; varying float vLift; ${windGlsl}
      void main() {
        float age = fract(uWind * ${dust ? '0.055' : '0.085'} + aInfo.x); float blow = 0.5 + uGust; vec3 p = aAt; float size = aInfo.y * (0.35 + age * ${dust ? '1.5' : '1.9'});
        p.y += aInfo.z * (1.0 - exp(-age * 1.9)) * 1.15; p.xz += vec2(${WAY[0]}, ${WAY[1]}) * age * age * aInfo.z * ${dust ? '14.0' : '0.95'} * blow + vec2(sin(age * 7.0 + aInfo.w * 30.0), cos(age * 6.0 + aInfo.w * 20.0)) * age * size * 0.22;
        vec4 mv = viewMatrix * vec4(p, 1.0); float turn = aInfo.w * 6.3 + age * (aInfo.w - 0.5) * 2.4; vec2 q = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * position.xy; mv.xy += q * size * vec2(${dust ? '2.6, 0.7' : '1.0, 1.0'});
        vUv = uv; vLift = q.y; vShow = smoothstep(0.0, 0.1, age) * pow(1.0 - age, 1.5) * smoothstep(4.0, 14.0, -mv.z) * exp(mv.z * 0.0022)${dust ? ' * smoothstep(0.1, 0.8, gustAt(aAt.xz) + uGust * 0.5)' : ''}; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D uMap; uniform vec3 uTone; uniform float uAmount; varying vec2 vUv; varying float vShow; varying float vLift; void main() { float a = texture2D(uMap, vUv).a * vShow * uAmount; if (a < 0.004) discard; gl_FragColor = vec4(uTone * (0.82 + vLift * 0.5), a); ${film} }` }));
  mesh.frustumCulled = false; mesh.renderOrder = 4; scene.add(mesh);
  return { mesh, set(amount: number, tone?: THREE.Color) { uniforms.uAmount.value = amount; mesh.visible = amount > 0.004; if (tone) uniforms.uTone.value.copy(tone); } };
}

/** Pollen, seed-down and dust in the air by the camera, bright against the sun. */
function motes(scene: THREE.Scene) {
  const COUNT = 260; const BOX = 26; const random = seeded(515); const p = new Float32Array(COUNT * 3); const s = new Float32Array(COUNT); for (let i = 0; i < COUNT; i += 1) { p.set([random() * BOX, random() * BOX, random() * BOX], i * 3); s[i] = random(); }
  const shape = new THREE.BufferGeometry(); shape.setAttribute('position', new THREE.BufferAttribute(p, 3)); shape.setAttribute('aSeed', new THREE.BufferAttribute(s, 1));
  const uniforms = { uWind: wind, uGust: gust, uSun: { value: new THREE.Vector3() }, uTone: { value: new THREE.Color() }, uAmount: { value: 0 } };
  const mesh = new THREE.Points(shape, new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `attribute float aSeed; uniform float uWind, uGust, uAmount; uniform vec3 uSun; varying float vShow;
      void main() { float t = uWind * 0.6 + aSeed * 50.0; vec3 q = position + vec3(${WAY[0]} * uWind * (0.35 + aSeed * 0.3) + sin(t) * 0.5, sin(t * 0.7) * 0.6 - uWind * 0.05, ${WAY[1]} * uWind * (0.35 + aSeed * 0.3) + cos(t * 0.8) * 0.5);
        vec3 near = mod(q - cameraPosition, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)}; vec4 mv = viewMatrix * vec4(cameraPosition + near, 1.0); float d = length(near); float toward = pow(max(0.0, dot(near / d, uSun)), 3.0);
        vShow = smoothstep(${(BOX / 2).toFixed(1)}, ${(BOX / 4).toFixed(1)}, d) * smoothstep(0.8, 2.5, d) * (0.16 + 0.84 * toward) * (0.5 + 0.5 * sin(t * 2.0)) * uAmount; gl_Position = projectionMatrix * mv; gl_PointSize = clamp((9.0 + 12.0 * aSeed) / -mv.z, 1.0, 5.0); }`,
    fragmentShader: `uniform vec3 uTone; varying float vShow; void main() { float a = smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5)) * vShow; if (a < 0.01) discard; gl_FragColor = vec4(uTone, a); ${film} }` }));
  mesh.frustumCulled = false; mesh.renderOrder = 5; scene.add(mesh);
  return { mesh, set(amount: number, sky: Sky) { uniforms.uAmount.value = amount; mesh.visible = amount > 0.01; uniforms.uSun.value.copy(sky.sunAt); uniforms.uTone.value.copy(sky.sunlight).multiplyScalar(2.6); } };
}

const LEAF = 'M-90 2030l45-863a95 95 0 0 0-111-98l-859 151 116-320a65 65 0 0 0-20-73l-941-762 212-99a65 65 0 0 0 34-79l-186-572 542 115a65 65 0 0 0 73-38l105-247 423 454a65 65 0 0 0 111-57l-204-1052 327 189a65 65 0 0 0 91-27l332-652 332 652a65 65 0 0 0 91 27l327-189-204 1052a65 65 0 0 0 111 57l423-454 105 247a65 65 0 0 0 73 38l542-115-186 572a65 65 0 0 0 34 79l212 99-941 762a65 65 0 0 0-20 73l116 320-859-151a95 95 0 0 0-111 98l45 863z';
/** A Canadian flag on a pole. The wave starts at the hoist and grows to the free edge; a gust lifts it. */
export function flagPole(tall = 11) {
  const group = new THREE.Group(); const steel = new THREE.MeshStandardMaterial({ color: '#c9ccce', metalness: 0.7, roughness: 0.35 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.1, tall, 12), steel); pole.position.y = tall / 2; pole.castShadow = true; const ball = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), new THREE.MeshStandardMaterial({ color: '#c7a24a', metalness: 0.9, roughness: 0.25 })); ball.position.y = tall + 0.08; group.add(pole, ball);
  const canvas = document.createElement('canvas'); canvas.width = 768; canvas.height = 384; const c = canvas.getContext('2d')!; c.fillStyle = '#f4f2ee'; c.fillRect(0, 0, 768, 384); c.fillStyle = '#c0221b'; c.fillRect(0, 0, 192, 384); c.fillRect(576, 0, 192, 384); c.translate(384, 192); c.scale(0.08, 0.08); c.fill(new Path2D(LEAF));
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; const W = 3.6; const cloth = new THREE.PlaneGeometry(W, W / 2, 26, 8).translate(W / 2, 0, 0);
  const material = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.85 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uWind: wind, uGust: gust, noiseMap });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nuniform sampler2D noiseMap; varying float vFold;\n${windGlsl}`)
      .replace('#include <beginnormal_vertex>', /* glsl */ `float out_ = uv.x; float blow = 0.3 + gustAt((modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz) * 0.9; float phase = out_ * 8.4 - uWind * (3.4 + uGust * 2.6) + position.y * 0.5; float fold = sin(phase) * 0.2 + sin(phase * 1.9 + 1.3) * 0.07; vFold = cos(phase) * out_;
        vec3 objectNormal = normalize(vec3(-(cos(phase) * 0.2 * 2.3) * out_ * 1.4, 0.0, 1.0));`)
      .replace('#include <begin_vertex>', /* glsl */ `float droop = (1.0 - min(1.0, blow)) * 0.95; vec3 transformed = position; transformed.x *= 1.0 - droop * 0.34 * out_; transformed.y -= droop * out_ * out_ * 1.5; transformed.z += fold * out_ * (0.6 + blow);`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFold;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= 0.86 + 0.16 * vFold;');
  };
  const flag = new THREE.Mesh(cloth, material); flag.castShadow = true; flag.position.y = tall - W / 4 - 0.25; flag.rotation.y = -Math.atan2(WAY[1], WAY[0]); const turn = new THREE.Group(); turn.add(flag); group.add(turn);
  return { group, /** Keeps the cloth pointing downwind whichever way the pole's own group is turned. */ settle: () => { group.updateWorldMatrix(true, false); const e = group.matrixWorld.elements; turn.rotation.y = -Math.atan2(-e[2], e[0]); } };
}

/** Wind turbines on the ridges to the west, the way they stand below the mountains south of Calgary. */
function turbines(scene: THREE.Scene, spots: [number, number, number][], heightAt: (x: number, z: number) => number) {
  const white = new THREE.MeshStandardMaterial({ color: '#dcdedd', roughness: 0.5 }); const HUB = 44; const parts: THREE.BufferGeometry[] = []; const place = new THREE.Object3D();
  parts.push(new THREE.CylinderGeometry(0.95, 1.9, HUB, 18, 1).translate(0, HUB / 2, 0), new THREE.CylinderGeometry(1.25, 1.05, 6, 14).rotateX(Math.PI / 2).translate(0, HUB + 0.6, -1.4)); const still = mergeGeometries(parts.map((g) => g.toNonIndexed()))!;
  // Each blade tapers and twists from root to tip, and the three together make one rotor.
  const blade = (turn: number) => { const g = new THREE.BoxGeometry(1, 21, 1, 1, 14, 1).translate(0, 11.4, 0); const p = g.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i += 1) { const t = (p.getY(i) - 0.9) / 21; const wide = (t < 0.16 ? 0.7 + t * 6.2 : 1.75 * (1 - (t - 0.16) * 0.95)); const twist = 0.5 * (1 - t); const x = p.getX(i) * wide + wide * 0.18; const z = p.getZ(i) * (0.62 - t * 0.5); p.setXYZ(i, x * Math.cos(twist) - z * Math.sin(twist), p.getY(i), x * Math.sin(twist) + z * Math.cos(twist)); } g.computeVertexNormals(); return g.rotateZ(turn).toNonIndexed(); };
  const wheel = mergeGeometries([0, 1, 2].map((k) => blade((k * Math.PI * 2) / 3)).concat([new THREE.SphereGeometry(1.35, 14, 10).scale(1, 1, 1.3).toNonIndexed()]))!;
  const towers = new THREE.InstancedMesh(still, white, spots.length); const rotors = new THREE.InstancedMesh(wheel, white, spots.length); const face = Math.atan2(WAY[0], WAY[1]) + Math.PI;
  const bases = spots.map(([x, z, size]) => new THREE.Vector4(x, heightAt(x, z) - 1, z, size)); bases.forEach((b, i) => { place.position.set(b.x, b.y, b.z); place.rotation.set(0, face, 0); place.scale.setScalar(b.w); place.updateMatrix(); towers.setMatrixAt(i, place.matrix); });
  towers.computeBoundingSphere(); rotors.frustumCulled = false; scene.add(towers, rotors); const spin = new THREE.Matrix4(); const at = new THREE.Matrix4();
  return () => { bases.forEach((b, i) => { place.position.set(b.x + Math.sin(face) * 2.6 * b.w, b.y + (HUB + 0.6) * b.w, b.z + Math.cos(face) * 2.6 * b.w); place.rotation.set(0, face, 0); place.scale.setScalar(b.w); place.updateMatrix(); rotors.setMatrixAt(i, at.multiplyMatrices(place.matrix, spin.makeRotationZ(-wind.value * (1.05 + i * 0.06) + i * 1.3))); }); rotors.instanceMatrix.needsUpdate = true; };
}

/** A pumpjack, nodding: walking beam, horse head, pitman arms and counterweights, at about eight strokes a minute. */
export function pumpjack() {
  const group = new THREE.Group(); const steel = new THREE.MeshStandardMaterial({ color: '#3d5a4c', roughness: 0.6, metalness: 0.35 }); const dark = new THREE.MeshStandardMaterial({ color: '#26292c', roughness: 0.7, metalness: 0.4 }); const rust = new THREE.MeshStandardMaterial({ color: '#7a4a35', roughness: 0.85, metalness: 0.2 });
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, into: THREE.Object3D = group, rx = 0, rz = 0) => { const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); mesh.rotation.set(rx, 0, rz); mesh.castShadow = mesh.receiveShadow = true; into.add(mesh); return mesh; };
  add(new THREE.BoxGeometry(9.4, 0.3, 2.4), new THREE.MeshStandardMaterial({ color: '#9b968c', roughness: 0.95 }), 0.6, 0.15, 0);
  // The samson post, the gearbox and the motor.
  [[-0.9, 0.7], [0.9, 0.7], [-0.9, -0.7], [0.9, -0.7]].forEach(([x, z]) => add(new THREE.CylinderGeometry(0.09, 0.12, 4.6, 8), steel, x * 0.55, 2.5, z * 0.6, group, z > 0 ? -0.12 : 0.12, x > 0 ? 0.22 : -0.22)); add(new THREE.BoxGeometry(1.5, 1.3, 1.1), steel, 3.4, 1.0, 0); add(new THREE.CylinderGeometry(0.42, 0.42, 1.1, 16), dark, 5.0, 0.75, 0, group, Math.PI / 2);
  const beam = new THREE.Group(); beam.position.set(0, 4.75, 0); group.add(beam); add(new THREE.BoxGeometry(7.4, 0.46, 0.34), steel, 0.1, 0.2, 0, beam); add(new THREE.CylinderGeometry(0.2, 0.2, 0.9, 12), dark, 0, 0, 0, beam, Math.PI / 2);
  const head = new THREE.Shape(); head.moveTo(0, 1.05); head.quadraticCurveTo(-0.95, 0.1, -0.5, -1.35); head.lineTo(0.1, -0.5); head.lineTo(0.35, 0.2); head.closePath(); add(new THREE.ExtrudeGeometry(head, { depth: 0.4, bevelEnabled: false }).translate(0, 0, -0.2), rust, -3.6, 0.25, 0, beam);
  const crank = new THREE.Group(); crank.position.set(3.4, 1.35, 0); group.add(crank); [-0.72, 0.72].forEach((z) => { add(new THREE.BoxGeometry(0.34, 2.3, 0.16), dark, 0, 0.45, z, crank); add(new THREE.BoxGeometry(1.1, 0.9, 0.3), rust, 0, -0.75, z, crank); });
  const arms = [-0.72, 0.72].map((z) => add(new THREE.BoxGeometry(0.14, 1, 0.12), steel, 0, 0, z)); const rod = add(new THREE.CylinderGeometry(0.035, 0.035, 1, 6), dark, -4.02, 0, 0); add(new THREE.CylinderGeometry(0.2, 0.26, 1.2, 12), rust, -4.02, 0.6, 0);
  const R = 1.35; const REACH = 3.45;
  return { group, update: () => {
    const a = wind.value * 0.86; crank.rotation.z = a; const px = 3.4 - Math.sin(a) * R; const py = 1.35 + Math.cos(a) * R; const tilt = Math.sin(a + Math.PI / 2) * 0.27; beam.rotation.z = tilt;
    const ex = Math.cos(tilt) * REACH; const ey = 4.75 + Math.sin(tilt) * REACH; const long = Math.hypot(ex - px, ey - py); arms.forEach((arm) => { arm.position.x = (px + ex) / 2; arm.position.y = (py + ey) / 2; arm.scale.y = long; arm.rotation.z = Math.atan2(px - ex, ey - py); });
    const top = 4.75 + Math.sin(tilt + Math.PI) * 3.7 - 0.5; rod.position.y = (top + 1.1) / 2; rod.scale.y = Math.max(0.2, top - 1.1);
  } };
}

export function createLife(scene: THREE.Scene, roofs: THREE.Vector3[], pad: THREE.Vector3, heightAt: (x: number, z: number) => number) {
  const over = (metres: number, side: number, y: number) => earthRoad.beside(metres, side).clone().setY(y);
  const geese = [flock(scene, over(210, 0, 62), { rx: 120, rz: 160, lap: 0.05, count: 13, size: 1.25 }), flock(scene, over(470, 30, 58), { rx: 150, rz: 120, lap: 0.043, count: 9, size: 1.2 })];
  const hawks = flock(scene, over(585, 8, 40), { rx: 34, rz: 30, lap: 0.14, count: 3, size: 1.7, soar: true });
  const steam = plumes(scene, roofs.map((at) => ({ at, size: 5.5, rise: 15 })), 13, 'steam');
  const vapour = plumes(scene, [[3.4, 7, 1.2], [-3.1, 9.5, 1.8], [2.6, 15, -2.4]].map(([x, y, z]) => ({ at: new THREE.Vector3(pad.x + x, pad.y + y, pad.z + z), size: 2.8, rise: -2.6 })), 15, 'steam');
  const farm = turbines(scene, [[-163, -233, 0.95], [-222, -205, 1.05], [-209, -248, 1]], heightAt);
  const random = seeded(909); const dustSpots = Array.from({ length: 16 }, () => { const at = earthRoad.beside(545 + random() * 135, (random() < 0.5 ? -1 : 1) * (6 + random() * 20)).clone(); at.y = heightAt(at.x, at.z) + 0.35; return { at, size: 3.6 + random() * 2.4, rise: 0.8 }; }).filter(({ at }) => at.y < 3);
  const dust = plumes(scene, dustSpots, 6, 'dust'); const specks = motes(scene); const tone = new THREE.Color();
  const meteor = shootingStar(scene); const ground = (x: number, z: number) => new THREE.Vector3(x, heightAt(x, z), z);
  const birds = magpies(scene, [ground(23, -268.6), ground(27.6, -265.4), ground(29.8, -275.5), ground(7, -323)]); const devil = dustDevil(scene, ground(6, -604), heightAt);
  return (sky: Sky, altitude: number) => {
    const { hour, horizon, sunlight, lamps } = sky; const near = (at: number, width: number) => Math.max(0, 1 - Math.abs(hour - at) / width) * (altitude > 0.02 ? 0 : 1);
    lampLevel.value = lamps; meteor(altitude > 0.02 ? 0 : sky.stars); birds(); devil(near(3.2, 0.7) > 0 ? Math.min(1, near(3.2, 0.7) * 2.4) : 0, sunlight); farm(); geese.forEach((v) => v.tint(horizon)); hawks.tint(horizon); hawks.mesh.visible = hour > 2.5 && hour < 3.95;
    steam.set(near(0.8, 1.15) * 0.62, tone.copy(horizon).lerp(sunlight, 0.45).multiplyScalar(1.15 - lamps * 0.3)); vapour.set(hour > 3.4 && altitude < 0.01 ? 0.5 : 0, tone.copy(horizon).lerp(sunlight, 0.3));
    dust.set(near(3.15, 0.65) * 0.42, tone.set('#c99c78').multiplyScalar(1.1)); specks.set(altitude > 0.02 ? 0 : Math.min(1, Math.max(0.25, hour * 0.9)), sky);
  };
}
