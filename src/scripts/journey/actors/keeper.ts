// The goalkeeper: an original player, sculpted by scripts/build-keeper.py from an open (CC0) body.
// The file holds shapes and a skeleton only. His kit, skin and hair are painted here per pixel from
// where each point sits on him at rest, so the edges stay sharp however close the camera gets.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clamp, easeOut, lerp, smoothstep } from '../util';

const MODEL_URL = '/models/keeper.glb';
type Marks = { collar: number; hem: number; cuff: number; knee: number; brow: number; eye: number[]; ear: number; sole: number; palm: number[]; shoulder: number[]; elbow: number[]; wrist: number[] };
const f = (n: number) => n.toFixed(4); const v3 = (n: number[]) => `vec3(${n.map(f).join(',')})`;

// `q` is the point at rest in metres (he faces +z, his left is +x), `m` the same with both sides
// folded onto his left, `rn` the way the surface faces at rest.
const looks = (k: Marks): Record<string, { colour: string; bump: string; rough?: string; sheen?: boolean }> => ({
  shirt: { sheen: true, bump: `kNoise(q * vec3(9.0, 6.0, 9.0) + q.y * 5.0) * 0.012 + kNoise(q * 26.0) * 0.0022 + sin(q.x * 1500.0) * sin(q.y * 1500.0) * 0.00012 * near`, colour: `
    vec3 arm = m - ${v3(k.shoulder)}; vec3 reach = ${v3(k.wrist)} - ${v3(k.shoulder)}; float down = dot(arm, reach) / dot(reach, reach);
    if (q.y > ${f(k.collar)} + max(0.0, 0.02 - q.z) * 0.32 && abs(q.x) < 0.13) discard;
    c = vec3(0.006, 0.235, 0.15);
    float chevron = q.y - ${f(k.hem + 0.42)} - abs(q.x) * 0.55;
    float bars = step(0.5, fract(chevron * 9.0)) * step(0.0, chevron) * step(chevron, 0.34) * smoothstep(0.34, 0.0, chevron);
    if (down < 0.05) c = mix(c, vec3(0.03, 0.42, 0.25), bars * 0.75);
    float flank = smoothstep(0.184, 0.187, abs(q.x)) * step(down, 0.06) * step(q.y, ${f(k.shoulder[1] - 0.17)}); c = mix(c, vec3(0.004, 0.045, 0.055), flank);
    c = mix(c, vec3(0.55, 0.86, 0.05), smoothstep(0.176, 0.178, abs(q.x)) * (1.0 - flank) * step(abs(q.x), 0.19) * step(down, 0.06) * step(q.y, ${f(k.shoulder[1] - 0.17)}));
    c = mix(c, vec3(0.004, 0.045, 0.055), smoothstep(0.62, 0.63, down)); c = mix(c, vec3(0.55, 0.86, 0.05), step(abs(down - 0.615), 0.018)); c = mix(c, vec3(0.55, 0.86, 0.05), step(0.955, down));
    if (q.y > ${f(k.collar - 0.022)} + max(0.0, 0.02 - q.z) * 0.32 && abs(q.x) < 0.14) c = vec3(0.55, 0.86, 0.05);
    if (q.y < ${f(k.hem + 0.016)} && down < 0.3) c *= 0.72;` },
  shorts: { sheen: true, bump: `kNoise(q * vec3(13.0, 5.0, 13.0)) * 0.010 + kNoise(q * 30.0) * 0.002`, colour: `
    c = vec3(0.004, 0.045, 0.055); if (q.y < ${f(k.cuff + 0.045)} && q.y > ${f(k.cuff + 0.03)}) c = vec3(0.55, 0.86, 0.05);` },
  sock: { sheen: true, bump: `sin(atan(m.x - 0.17, q.z) * 90.0) * 0.0004 * near + kNoise(q * vec3(20.0, 60.0, 20.0)) * 0.0016`, colour: `
    c = vec3(0.006, 0.235, 0.15); float below = ${f(k.knee - 0.04)} - q.y; if (below < 0.0) discard; if (below < 0.055) c = vec3(0.004, 0.045, 0.055); if (abs(below - 0.075) < 0.008 || abs(below - 0.1) < 0.008) c = vec3(0.55, 0.86, 0.05);` },
  boot: { bump: `kNoise(q * 60.0) * 0.0006`, rough: `r = q.y < ${f(k.sole + 0.016)} ? 0.7 : 0.3;`, colour: `
    c = vec3(0.86); if (q.z > 0.06 && fract(q.z * 28.0) < 0.32 && rn.y > 0.72) c = vec3(0.6); if (fract((q.z - q.y * 0.7) * 11.0) < 0.42 && abs(rn.x) > 0.55 && q.z > -0.02 && q.z < 0.13) c = vec3(0.70, 0.012, 0.02);
    if (q.y < ${f(k.sole + 0.016)}) c = vec3(0.60, 0.01, 0.018); if (q.y > 0.095 && q.z < 0.03) c = vec3(0.012);` },
  glove: { bump: `kNoise(q * 34.0) * 0.0022 + kNoise(q * 120.0) * 0.0004 * near`, colour: `
    vec3 side = vec3(q.x < 0.0 ? -rn.x : rn.x, rn.yz); float palm = dot(side, normalize(${v3(k.palm)})); vec3 hand = m - ${v3(k.wrist)}; float out_ = dot(hand, normalize(${v3(k.wrist)} - ${v3(k.elbow)}));
    c = mix(vec3(0.55, 0.86, 0.05), vec3(0.83, 0.83, 0.80), smoothstep(0.10, 0.16, palm)); if (palm < -0.45 && fract(out_ * 26.0) < 0.3 && out_ > 0.05) c = vec3(0.006, 0.235, 0.15);
    if (out_ < 0.03) c = vec3(0.012, 0.03, 0.035); if (abs(out_ - 0.002) < 0.006) c = vec3(0.70, 0.012, 0.02);` },
  skin: { bump: `kNoise(q * 90.0) * 0.0005 * near`, rough: `r = 0.5 + 0.12 * kNoise(q * 20.0);`, colour: `
    c = vec3(0.47, 0.245, 0.145) * (0.95 + 0.1 * kNoise(q * 22.0)); vec3 e = q - vec3(0.0, ${f(k.eye[1])}, ${f(k.eye[2])}); float ax = abs(q.x);
    if (q.y > ${f(k.collar)} && q.z > ${f(k.ear)}) {
      c = mix(c, vec3(0.50, 0.17, 0.10), 0.35 * smoothstep(0.03, 0.0, length(vec2(ax, e.y + 0.045) * vec2(1.0, 0.8))) + 0.18 * smoothstep(0.03, 0.0, length(vec2(ax - 0.045, e.y + 0.035))));
      vec2 lip = vec2(ax / 0.027, (e.y + 0.0775) / 0.0105); c = mix(c, vec3(0.36, 0.10, 0.075), 0.7 * smoothstep(1.15, 0.7, length(lip)));
      float jaw = smoothstep(0.045, 0.075, -e.y) * smoothstep(0.75, 1.5, length(lip)) * step(e.y, -0.03); c = mix(c, vec3(0.16, 0.095, 0.07), 0.28 * jaw * (0.6 + 0.4 * kNoise(q * 420.0)));
      vec2 b = vec2((ax - 0.034) / 0.024, (e.y - 0.0205 - 0.004 * cos((ax - 0.036) * 70.0)) / 0.0042); c = mix(c, vec3(0.03, 0.018, 0.012), 0.88 * smoothstep(1.2, 0.75, length(vec2(pow(abs(b.x), 1.6), b.y * (1.0 + 0.7 * max(0.0, b.x))))) );
      c *= 1.0 - 0.35 * smoothstep(1.35, 0.8, length(vec2((ax - ${f(Math.abs(k.eye[0]))}) / 0.017, e.y / 0.009)));
    }
    ${hairline(k)} c = mix(c, vec3(0.03, 0.019, 0.013), 0.86 * hair);` },
  hair: { bump: `kNoise(q * vec3(150.0, 90.0, 150.0)) * 0.004 + kNoise(q * 60.0) * 0.006`, colour: `${hairline(k)} if (hair < 0.35 + 0.4 * kNoise(q * 260.0)) discard; c = vec3(0.032, 0.02, 0.014) * (0.6 + 0.9 * kNoise(q * vec3(170.0, 100.0, 170.0)));` },
  eye: { bump: '0.0', rough: 'r = 0.08;', colour: `
    vec2 e = vec2(abs(q.x) - ${f(Math.abs(k.eye[0]))}, q.y - ${f(k.eye[1])}); float d = length(e); c = mix(vec3(0.015), vec3(0.10, 0.05, 0.022), smoothstep(0.0020, 0.0025, d)); c = mix(c, vec3(0.62, 0.58, 0.55), smoothstep(0.0052, 0.0060, d)); if (q.z < ${f(k.eye[2])}) c = vec3(0.6);` }
});
// Short at the temples, squared off at the forehead and round the ears, fading down the neck.
const hairline = (k: Marks) => `float front = smoothstep(${f(k.ear + 0.005)}, ${f(k.ear + 0.062)}, q.z); float line = ${f(k.brow)} + mix(-0.055, 0.062 - 1.6 * max(0.0, abs(q.x) - 0.045), front); float hair = smoothstep(line - mix(0.035, 0.002, front), line + mix(0.02, 0.006, front), q.y + (kNoise(q * 190.0) - 0.5) * 0.006) * step(${f(k.collar)}, q.y);`;

const noise = `
float kHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float kNoise(vec3 p) { vec3 i = floor(p); vec3 w = fract(p); w = w * w * (3.0 - 2.0 * w); return mix(mix(mix(kHash(i), kHash(i + vec3(1,0,0)), w.x), mix(kHash(i + vec3(0,1,0)), kHash(i + vec3(1,1,0)), w.x), w.y), mix(mix(kHash(i + vec3(0,0,1)), kHash(i + vec3(1,0,1)), w.x), mix(kHash(i + vec3(0,1,1)), kHash(i + vec3(1,1,1)), w.x), w.y), w.z); }
`;
/** Paints one part of him. `rest` turns stored positions back into metres (the file is packed). */
function painted(name: string, marks: Marks, rest: THREE.Matrix4) {
  const look = looks(marks)[name]; const material = look.sheen ? new THREE.MeshPhysicalMaterial({ roughness: 0.82, sheen: 0.1, sheenRoughness: 0.5, sheenColor: new THREE.Color('#bfe9d8') }) : new THREE.MeshStandardMaterial({ roughness: name === 'boot' ? 0.3 : name === 'hair' ? 0.62 : 0.6 });
  if (['shirt', 'shorts', 'hair', 'sock'].includes(name)) material.side = THREE.DoubleSide;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRest = { value: rest };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uRest; varying vec3 vRest; varying vec3 vRestNormal;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = (uRest * vec4(position, 1.0)).xyz; vRestNormal = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRest; varying vec3 vRestNormal; ${noise}`)
      .replace('#include <color_fragment>', `vec3 q = vRest; vec3 m = vec3(abs(q.x), q.yz); vec3 rn = normalize(vRestNormal); float near = smoothstep(4.0, 1.5, length(vViewPosition)); vec3 c = vec3(1.0); { ${look.colour} } diffuseColor.rgb = c;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n{ float r = roughnessFactor; ${look.rough ?? ''} roughnessFactor = r; }`)
      // The sun and the moon both stand behind this goal, so he carries his own floodlight: brightest where he faces us.
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.97, 0.9) * (0.1 + 0.42 * pow(max(0.0, dot(normal, normalize(vViewPosition))), 1.5));')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float hgt = ${look.bump}; vec3 sx = dFdx(-vViewPosition); vec3 sy = dFdy(-vViewPosition); vec3 r1 = cross(sy, normal); vec3 r2 = cross(normal, sx); float det = dot(sx, r1); vec3 slope = sign(det) * (dFdx(hgt) * r1 + dFdy(hgt) * r2); normal = normalize(max(abs(det), 1e-9) * normal - slope); }`);
  };
  material.customProgramCacheKey = () => `keeper-${name}`;
  return material;
}

/** What he's doing: `ball` is in the goal's own space (metres, his left is +x, +z is out of the goal). */
export type Save = { t: number; reach: THREE.Vector3; ball: THREE.Vector3 };

export function createKeeper(ready: () => void) {
  const object = new THREE.Group(); const bones: Record<string, THREE.Bone> = {}; const spot: Record<string, THREE.Vector3> = {}; const turned: Record<string, THREE.Quaternion> = {}; let live = false;
  new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(MODEL_URL, (gltf) => {
    gltf.scene.updateMatrixWorld(true); const marks = gltf.scene.userData as Marks;
    gltf.scene.traverse((part) => { if (part instanceof THREE.Bone) { bones[part.name] = part; spot[part.name] = part.getWorldPosition(new THREE.Vector3()); } });
    gltf.scene.traverse((part) => {
      if (!(part instanceof THREE.SkinnedMesh)) return;
      const rest = new THREE.Matrix4().makeTranslation(spot[part.skeleton.bones[0].name]).multiply(part.skeleton.boneInverses[0]);
      part.material = painted((part.material as THREE.Material).name, marks, rest); part.castShadow = part.receiveShadow = true; part.frustumCulled = false;
    });
    object.add(gltf.scene); live = true; ready();
  });

  // Posing works in his own space: put the hips somewhere, turn the trunk, then solve each arm and
  // leg to put a hand or a boot where it should be.
  const a = new THREE.Vector3(); const b = new THREE.Vector3(); const d = new THREE.Vector3(); const q = new THREE.Quaternion(); const e = new THREE.Euler();
  const at: Record<string, THREE.Vector3> = {}; const place = (name: string) => (at[name] ??= new THREE.Vector3()); const face = (name: string) => (turned[name] ??= new THREE.Quaternion());
  /** Turns a bone to `world` (in his space) and works out where its joint went. */
  const set = (name: string, world: THREE.Quaternion) => {
    const bone = bones[name]; const parent = bone.parent as THREE.Bone; const up = spot[parent.name] ? face(parent.name) : undefined; face(name).copy(world);
    if (up) { bone.quaternion.copy(q.copy(up).invert().multiply(world)); place(name).copy(spot[name]).sub(spot[parent.name]).applyQuaternion(up).add(place(parent.name)); } else bone.quaternion.copy(world);
  };
  const swing = new THREE.Quaternion(); const upper = new THREE.Vector3(); const bendy = new THREE.Vector3(); const joint = new THREE.Vector3(); const want = new THREE.Vector3(); const half = new THREE.Quaternion();
  const frame = (along: THREE.Vector3, hinge: THREE.Vector3, out: THREE.Quaternion) => { const y = a.copy(along).normalize(); const x = b.copy(hinge).addScaledVector(y, -hinge.dot(y)).normalize(); d.crossVectors(x, y); return out.setFromRotationMatrix(basis.makeBasis(x, y, d)); };
  const basis = new THREE.Matrix4(); const restFrame = new THREE.Quaternion(); const goalFrame = new THREE.Quaternion(); const hinge = new THREE.Vector3(); const restHinge = new THREE.Vector3();
  /** Two-bone reach: `top`, `mid` and `end` are joints, `to` where the end goes, `toward` where the bend points. */
  const reach = (top: string, mid: string, end: string, to: THREE.Vector3, toward: THREE.Vector3, restBend: THREE.Vector3) => {
    set(top, face((bones[top].parent as THREE.Bone).name)); const from = joint.copy(place(top)); const one = spot[mid].distanceTo(spot[top]); const two = spot[end].distanceTo(spot[mid]);
    want.copy(to).sub(from); const far = Math.min(want.length(), (one + two) * 0.995); want.normalize(); const lift = Math.acos(clamp((one * one + far * far - two * two) / (2 * one * far), -1, 1));
    bendy.copy(toward).addScaledVector(want, -toward.dot(want)).normalize(); upper.copy(want).multiplyScalar(Math.cos(lift)).addScaledVector(bendy, Math.sin(lift));
    hinge.crossVectors(want, bendy); const restUpper = new THREE.Vector3().subVectors(spot[mid], spot[top]); const restLower = new THREE.Vector3().subVectors(spot[end], spot[mid]); restHinge.crossVectors(restUpper.clone().normalize(), restBend);
    frame(restUpper, restHinge, restFrame); frame(upper, hinge, goalFrame); set(top, swing.copy(goalFrame).multiply(restFrame.invert()));
    const knee = place(top).clone().addScaledVector(upper, one); const lower = place(top).clone().addScaledVector(want, far).sub(knee);
    frame(restLower, restHinge, restFrame); frame(lower, hinge, goalFrame); set(mid, half.copy(goalFrame).multiply(restFrame.invert()));
  };

  const hips = new THREE.Vector3(); const body = new THREE.Quaternion(); const chest = new THREE.Quaternion(); const eyes = new THREE.Quaternion(); const flex = new THREE.Quaternion();
  const hand = [new THREE.Vector3(), new THREE.Vector3()]; const boot = [new THREE.Vector3(), new THREE.Vector3()]; const bend = [new THREE.Vector3(), new THREE.Vector3()]; const elbow = [new THREE.Vector3(), new THREE.Vector3()]; const toe = [0, 0]; const palms = [new THREE.Vector3(), new THREE.Vector3()];
  const sides = ['L', 'R']; const sign = [1, -1]; const forward = new THREE.Vector3(0, 0, 1); const lookAt = new THREE.Vector3(); const aim = new THREE.Vector3();
  const elbowRest = [new THREE.Vector3(0.45, 0.2, -1), new THREE.Vector3(-0.45, 0.2, -1)]; const grip = [new THREE.Quaternion(), new THREE.Quaternion()]; const palmRest = [new THREE.Vector3(-0.756, -0.654, 0), new THREE.Vector3(0.756, -0.654, 0)];
  const rolled = [0, 0]; const before = new Map<THREE.Bone, THREE.Quaternion>();
  const solve = (dt: number) => {
    bones.root.position.copy(hips); place('root').copy(hips); set('root', body);
    set('spine03', flex.copy(body).slerp(chest, 0.5)); set('spine01', chest); set('neck01', flex.copy(chest).slerp(eyes, 0.45)); set('head', eyes);
    sides.forEach((s, i) => {
      // The shoulder rises and rolls towards whatever the hand is reaching for.
      set(`clavicle_${s}`, chest); set(`upperarm01_${s}`, chest); aim.copy(hand[i]).sub(place(`upperarm01_${s}`)); const high = clamp(aim.applyQuaternion(half.copy(chest).invert()).normalize().y, 0, 1);
      set(`clavicle_${s}`, flex.copy(chest).multiply(q.clone().setFromEuler(e.set(0, 0, sign[i] * high * 0.42))));
      reach(`upperarm01_${s}`, `lowerarm01_${s}`, `wrist_${s}`, hand[i], elbow[i], elbowRest[i]);
      // Wrists: carry on from the forearm, then roll until the palm faces where it should.
      const arm = face(`lowerarm01_${s}`); const line = new THREE.Vector3().subVectors(spot[`wrist_${s}`], spot[`lowerarm01_${s}`]).normalize().applyQuaternion(arm); const now = palmRest[i].clone().applyQuaternion(arm).addScaledVector(line, 0); now.addScaledVector(line, -now.dot(line)).normalize();
      const to = palms[i].clone(); to.addScaledVector(line, -to.dot(line)).normalize(); let angle = Math.atan2(d.crossVectors(now, to).dot(line), now.dot(to));
      // Half a turn left or right looks the same to that sum; keep turning the way he already was, and no further than an arm goes.
      angle += 2 * Math.PI * Math.round((rolled[i] - angle) / (2 * Math.PI)); rolled[i] = angle = clamp(angle, -2.1, 2.1); grip[i].setFromAxisAngle(line, angle * 0.9); grip[i].multiply(arm);
      // ...and cock the wrist back, as far as a wrist goes, so the glove shows the ball its palm.
      now.copy(palmRest[i]).applyQuaternion(grip[i]); half.setFromUnitVectors(now.normalize(), to.copy(palms[i]).normalize()); const cock = 2 * Math.acos(clamp(Math.abs(half.w))); if (cock > 1e-3) half.copy(q.identity().slerp(half, Math.min(1, 0.95 / cock)));
      set(`wrist_${s}`, flex.copy(half).multiply(grip[i]));
      reach(`upperleg01_${s}`, `lowerleg01_${s}`, `foot_${s}`, boot[i], bend[i], forward); set(`foot_${s}`, flex.copy(face(`lowerleg01_${s}`)).slerp(q.clone().setFromEuler(e.set(toe[i], sign[i] * 0.3, 0)).multiply(half.identity()), 0.85 - Math.min(0.6, Math.abs(toe[i]))));
    });
    // No joint moves faster than a quick person's: a target that jumps is followed, not teleported to.
    Object.values(bones).forEach((bone) => { const last = before.get(bone); if (last) { if (dt < 0.2) bone.quaternion.copy(q.copy(last).rotateTowards(bone.quaternion, 20 * dt)); last.copy(bone.quaternion); } else before.set(bone, bone.quaternion.clone()); });
  };
  const turn = (out: THREE.Quaternion, x: number, y: number, z: number) => out.setFromEuler(e.set(x, y, z, 'ZYX'));

  /** Set and on his toes: knees bent, chest over them, gloves out, never quite still. */
  const stance = (time: number, x: number, ball: THREE.Vector3) => {
    const hop = Math.abs(Math.sin(time * 3.1)); const sway = Math.sin(time * 1.55); const low = 0.17 - hop * 0.045;
    hips.set(x + sway * 0.05, 1.02 - low - 0.02, -0.12); turn(body, 0.34, 0, sway * 0.03); turn(chest, 0.52 + hop * 0.03, -sway * 0.05, -sway * 0.05);
    for (let i = 0; i < 2; i += 1) {
      const s = sign[i]; const lift = Math.max(0, Math.sin(time * 6.2 + (i ? Math.PI : 0))) * 0.03; boot[i].set(x + s * 0.31, 0.105 + lift, -0.04); toe[i] = 0.12 + lift * 3; bend[i].set(s * 0.45, 0, 1);
      hand[i].set(x + s * (0.42 + 0.03 * Math.sin(time * 2.3 + i)), 1.2 + 0.05 * Math.sin(time * 3.1 + i * 0.8), 0.5); elbow[i].set(s * 0.55, -1, -0.35); palms[i].set(-s * 0.2, 0.12, 1);
    }
    gaze(ball);
  };
  const gaze = (ball: THREE.Vector3) => { lookAt.copy(ball).sub(aim.set(hips.x, hips.y + 0.75, hips.z)).normalize(); turn(eyes, clamp(-Math.asin(clamp(lookAt.y, -1, 1)), -0.45, 0.6), clamp(Math.atan2(lookAt.x, Math.max(0.15, lookAt.z)), -1.1, 1.1), 0); };

  // Two poses are mixed by mixing their targets, so a dive grows out of the stance and hands stay on arms.
  type Pose = { hips: THREE.Vector3; body: THREE.Quaternion; chest: THREE.Quaternion; eyes: THREE.Quaternion; points: THREE.Vector3[]; toe: number[] };
  const live0 = [...hand, ...boot, ...bend, ...elbow, ...palms];
  const kept: Pose = { hips: new THREE.Vector3(), body: new THREE.Quaternion(), chest: new THREE.Quaternion(), eyes: new THREE.Quaternion(), points: live0.map(() => new THREE.Vector3()), toe: [0, 0] };
  const remember = () => { kept.hips.copy(hips); kept.body.copy(body); kept.chest.copy(chest); kept.eyes.copy(eyes); live0.forEach((p, i) => kept.points[i].copy(p)); kept.toe = [...toe]; };
  const from = (k: number) => { hips.lerpVectors(kept.hips, hips, k); body.copy(half.copy(kept.body).slerp(body, k)); chest.copy(half.copy(kept.chest).slerp(chest, k)); eyes.copy(half.copy(kept.eyes).slerp(eyes, k)); live0.forEach((p, i) => p.lerpVectors(kept.points[i], p, k)); toe.forEach((t, i) => { toe[i] = lerp(kept.toe[i], t, k); }); };

  /** A save: load the near leg, push off, stretch both gloves to `reach`, land on the side and slide. */
  const dive = ({ t, reach: to, ball }: Save) => {
    const wide = Math.abs(to.x); const s = Math.sign(to.x) || 1; const near = s > 0 ? 0 : 1; const far = 1 - near; const side = smoothstep(0.5, 1.5, wide);
    const air = easeOut(clamp((t - 0.14) / 0.42), 2); const fall = smoothstep(0.62, 0.98, t); const high = smoothstep(0.7, 1.7, to.y);
    // Centre of the goal: jump and tip it over, or drop behind the ball.
    const jump = clamp(to.y - 0.72, 0.9, 1.5); const drop = 0.5; const centre = lerp(drop, jump, high); const land = lerp(drop, 0.86, high);
    const roll = side * (1.12 + 0.28 * (1 - high)) * lerp(1, 1.36 / (1.12 + 0.28 * (1 - high)), fall);
    hips.set(lerp(to.x * 0.55, s * Math.max(0, wide - 1.12), side), lerp(lerp(centre, land, fall), lerp(lerp(0.34, 1.02, high), 0.17, fall), side), -0.02);
    turn(body, lerp(lerp(0.75, 0.05, high), 0.1, side), side * s * -0.25, -s * roll); turn(chest, lerp(lerp(0.95, -0.12, high), 0.06, side), side * s * -0.15, -s * roll * 1.08);
    const reachK = lerp(1, 0.8, fall); aim.copy(to).setY(Math.max(0.2, to.y * lerp(1, side ? 0.16 : 0.5, fall))); aim.z = 0.34 - 0.06 * fall;
    for (let i = 0; i < 2; i += 1) {
      const gap = i === near ? -0.02 : 0.02; hand[i].copy(aim); hand[i].x += lerp(sign[i] * 0.13, s * (i === near ? 0.02 : -0.08), side) * 1.0; hand[i].y += lerp(0, i === near ? -0.1 : 0.12, side) + gap; hand[i].lerp(place('spine01'), (1 - reachK) * 0.5);
      elbow[i].set(sign[i] * 0.6 * (1 - side) - s * side * 0.2, i === near ? -0.8 : 0.9 * side - 0.4, -0.5); palms[i].set(-sign[i] * 0.1 * (1 - side), lerp(0.1, i === near ? 0.35 : -0.45, side), 1);
    }
    // Legs: the far one drives off the grass and trails straight, the near knee comes through.
    const out = new THREE.Vector3(0, -1, 0).applyQuaternion(body); const front = new THREE.Vector3(0, 0, 1).applyQuaternion(body);
    const push = 1 - clamp((t - 0.14) / 0.3);
    boot[far].copy(hips).addScaledVector(out, 0.9).addScaledVector(front, -0.12); boot[near].copy(hips).addScaledVector(out, 0.56).addScaledVector(front, 0.24);
    if (push > 0) boot[far].lerp(aim.set(-s * 0.31 + s * 0.1, 0.1, -0.04), push * push);
    if (side < 1) for (let i = 0; i < 2; i += 1) { aim.set(hips.x + sign[i] * lerp(0.3, 0.16, high), Math.max(0.1, lerp(0.12, hips.y - 0.84, high)), lerp(-0.34, -0.12, high)); boot[i].lerp(aim, 1 - side); }
    boot.forEach((p, i) => { p.y = Math.max(0.09, p.y); bend[i].copy(front).addScaledVector(aim.set(sign[i], 0, 0), 0.35 * (1 - side)); toe[i] = lerp(0.2, 0.75, Math.max(side, high)); });
    gaze(ball); if (side) { eyes.slerp(half.copy(chest), 0.45); }
    const start = clamp((t - 0.04) / 0.26); from(start * start * (3 - 2 * start));
  };

  return {
    object, get live() { return live; },
    /** `x` is where along his line he stands; `save` runs a dive, then he gets back up. */
    update(time: number, dt: number, x: number, ball: THREE.Vector3, save?: Save) {
      if (!live) return;
      stance(time, x, ball);
      if (save) { remember(); dive(save); const up = smoothstep(1.45, 1.9, save.t); if (up > 0) { remember(); stance(time, lerp(hips.x, x, 1), ball); from(up); } }
      solve(dt);
    }
  };
}
