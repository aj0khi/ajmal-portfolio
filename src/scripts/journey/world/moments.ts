// Small things that happen by themselves, one or two to a stop, so no place holds quite still:
// moths at the porch light, someone up early with the television on, a shooting star, magpies on the
// campus lawn, the beacon over the loading dock, sparks in the rover garage, a dust devil on the Mars
// yard. All of them run off the shared wind clock, so pausing the motion stops them too, and nothing
// here flashes faster than once or twice a second.
import * as THREE from 'three';
import { seeded, softDot } from '../util';
import { Kit } from './dress';
import { noiseGlsl, noiseMap } from './surfaces';
import { gust, lampLevel, WAY, wind } from './wind';

const film = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const hash = 'float hash(float n) { return fract(sin(n * 91.345) * 47453.5453); }';
const rnd = (n: number) => { const s = Math.sin(n * 91.345 + 4.7) * 47453.5453; return s - Math.floor(s); };
const WHITE = new THREE.Color('#ffffff');
const overlay = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } as const;

/** Moths round a lamp at `at`, in the lamp's own space. */
export function moths(at: THREE.Vector3) {
  const COUNT = 8; const seeds = new Float32Array(COUNT); for (let i = 0; i < COUNT; i += 1) seeds[i] = i + 1;
  const shape = new THREE.BufferGeometry(); shape.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3)); shape.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  const points = new THREE.Points(shape, new THREE.ShaderMaterial({ ...overlay, uniforms: { uWind: wind, uLamps: lampLevel },
    vertexShader: `attribute float aSeed; uniform float uWind, uLamps; varying float vShow; ${hash}
      void main() { float t = uWind * (1.5 + hash(aSeed) * 1.4) + aSeed * 9.0; float r = 0.16 + 0.2 * hash(aSeed + 3.0) + 0.1 * sin(t * 0.7);
        vec3 p = vec3(sin(t * 1.7 + sin(t * 2.9)) * r, sin(t * 1.3 + aSeed) * 0.22 + sin(t * 4.1) * 0.05, 0.12 + abs(cos(t * 1.1 + cos(t * 2.3))) * r);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(38.0 / -mv.z, 1.2, 5.0); vShow = smoothstep(0.55, 0.9, uLamps) * (0.65 + 0.35 * sin(t * 5.0)); }`,
    fragmentShader: `varying float vShow; void main() { float a = smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5)) * vShow; if (a < 0.02) discard; gl_FragColor = vec4(vec3(1.5, 1.15, 0.7), a); ${film} }` }));
  points.position.copy(at); points.frustumCulled = false; points.renderOrder = 6; return points;
}

/** A dark room with a television on, behind a window `w` by `h`: the light holds, then eases to the next shot. */
export function television(w: number, h: number) {
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uWind: wind, uLamps: lampLevel },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uWind, uLamps; varying vec2 vUv; ${hash}
      void main() { float t = uWind * 0.62; float cut = floor(t); float k = smoothstep(0.0, 0.28, fract(t)); float now = mix(hash(cut), hash(cut + 1.0), k); float hue = mix(hash(cut + 40.0), hash(cut + 41.0), k);
        gl_FragColor = vec4(mix(vec3(0.05, 0.11, 0.34), vec3(0.17, 0.24, 0.40), hue) * (0.35 + 0.9 * now) * (0.25 + 1.1 * smoothstep(1.1, 0.05, length(vUv - vec2(0.36, 0.12)))), 0.94 * smoothstep(0.1, 0.5, uLamps)); ${film} }` }));
}

/** One meteor every half minute or so, low over the trees at the first stop and wherever else it's night. */
export function shootingStar(scene: THREE.Scene) {
  const shape = new THREE.BufferGeometry(); shape.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0], 3)); shape.setIndex([0, 2, 1, 1, 2, 3]);
  const stars = { value: 0 };
  const streak = new THREE.Mesh(shape, new THREE.ShaderMaterial({ ...overlay, side: THREE.DoubleSide, uniforms: { uWind: wind, uStars: stars },
    vertexShader: `uniform float uWind; varying float vAlong, vAge; ${hash}
      void main() { float turn = uWind / 27.0; float n = floor(turn); vAge = fract(turn) * 27.0 / 1.15; float bearing = 1.75 + 1.0 * hash(n); float high = 0.5 + 0.2 * hash(n + 7.0); float drop = 0.2 + 0.16 * hash(n + 11.0); float slew = (hash(n + 5.0) > 0.5 ? 1.0 : -1.0) * (0.22 + 0.2 * hash(n + 13.0));
        float k = clamp(vAge - (1.0 - position.x) * 0.3, 0.0, 1.0); float a = bearing + slew * k; float e = high - drop * k; vec3 dir = vec3(cos(a) * cos(e), sin(e), sin(a) * cos(e)); float a2 = a + slew * 0.01; float e2 = e - drop * 0.01; vec3 way = normalize(vec3(cos(a2) * cos(e2), sin(e2), sin(a2) * cos(e2)) - dir);
        vAlong = position.x; vec3 p = cameraPosition + (dir + cross(way, dir) * position.y * 0.0016) * 1000.0; gl_Position = vAge > 1.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform float uStars; varying float vAlong, vAge; void main() { gl_FragColor = vec4(vec3(1.5, 1.7, 2.0) * vAlong * vAlong * sin(3.1416 * clamp(vAge, 0.0, 1.0)) * uStars, 1.0); ${film} }` }));
  streak.frustumCulled = false; streak.renderOrder = 11; scene.add(streak);
  return (amount: number) => { stars.value = amount; streak.visible = amount > 0.3; };
}

/** Black-billed magpies: a few hops, a look round, a peck, a few more hops. Calgary has one on every lawn. */
export function magpies(scene: THREE.Scene, homes: THREE.Vector3[]) {
  const kit = new Kit(); const black = '#101319'; const white = '#e9e7df'; const sheen = '#1c3a52';
  kit.add(new THREE.SphereGeometry(0.1, 12, 9).scale(0.8, 0.82, 1.45), black, 0, 0.21, 0, 0, -0.25); kit.add(new THREE.SphereGeometry(0.092, 12, 8).scale(0.78, 0.62, 1.2), white, 0, 0.175, 0.015, 0, -0.25);
  [-1, 1].forEach((s) => { kit.add(new THREE.SphereGeometry(0.06, 9, 7).scale(0.32, 0.7, 1.7), sheen, s * 0.074, 0.2, -0.06, 0, -0.18); kit.add(new THREE.SphereGeometry(0.05, 9, 7).scale(0.34, 0.6, 1.1), white, s * 0.082, 0.235, 0.05, 0, -0.18); kit.rod(0.007, 0.13, '#17181b', s * 0.03, 0.065, 0.02, 5); });
  kit.add(new THREE.SphereGeometry(0.056, 12, 9), black, 0, 0.32, 0.13); kit.add(new THREE.ConeGeometry(0.017, 0.07, 7).rotateX(Math.PI / 2), black, 0, 0.315, 0.205); kit.box(0.045, 0.012, 0.3, sheen, 0, 0.205, -0.27, 0, 0.16);
  const one = kit.mesh(0.45); const flock = new THREE.InstancedMesh(one.geometry, one.material, homes.length); flock.castShadow = true; flock.frustumCulled = false; scene.add(flock);
  const place = new THREE.Object3D(); place.rotation.order = 'YXZ'; const spot = (k: number, n: number) => [homes[k].x + (rnd(n * 3.1 + k * 17) - 0.5) * 3.4, homes[k].z + (rnd(n * 5.7 + k * 29) - 0.5) * 3.4];
  return () => {
    homes.forEach((home, k) => {
      const every = 4.6 + k * 0.7; const t = wind.value / every + k * 0.37; const n = Math.floor(t); const f = t - n; const [x0, z0] = spot(k, n); const [x1, z1] = spot(k, n + 1); const go = Math.min(1, f / 0.3); const hops = Math.max(2, Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.42)); const stride = go * hops; const whole = Math.floor(stride); const part = stride - whole; const along = (whole + part * part * (3 - 2 * part)) / hops;
      const rest = Math.max(0, (f - 0.36) / 0.64); const pecks = rnd(n + k * 7) < 0.6; const peck = pecks ? Math.max(0, Math.sin(rest * Math.PI * 6)) ** 3 : 0; const glance = pecks ? 0 : Math.sign(Math.sin(rest * 11 + k)) * 0.5 * Math.min(1, rest * 9);
      place.position.set(x0 + (x1 - x0) * along, home.y + (go < 1 ? Math.sin(part * Math.PI) * 0.09 : 0), z0 + (z1 - z0) * along); place.rotation.set(peck * 0.95 - (go < 1 ? 0.12 : 0), Math.atan2(x1 - x0, z1 - z0) + glance, 0); place.scale.setScalar(1.12); place.updateMatrix(); flock.setMatrixAt(k, place.matrix);
    });
    flock.instanceMatrix.needsUpdate = true;
  };
}

/** An amber beacon that turns: brightest once a lap, when its mirror faces you. */
export function beacon() {
  const group = new THREE.Group(); const base = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.14, 16), new THREE.MeshStandardMaterial({ color: '#1f2226', roughness: 0.6 })); const dome = new THREE.MeshStandardMaterial({ color: '#8a4a10', emissive: '#ff9a1f', emissiveIntensity: 1, roughness: 0.25 });
  const cap = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.12, 6, 16), dome); cap.position.y = 0.2; const flare = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot(), color: '#ffa02e', ...overlay })); flare.position.y = 0.22; flare.scale.setScalar(1.9); group.add(base, cap, flare);
  return { group, update: () => { const facing = Math.max(0, Math.cos(wind.value * 5.4)) ** 9; dome.emissiveIntensity = 0.7 + facing * 3.4; flare.material.opacity = 0.08 + facing * 0.7; } };
}

/** Somebody welding at the back of the shop: a few seconds on, a few off, sparks falling away from it. */
export function welding() {
  const group = new THREE.Group(); const arc = (size: number, colour: string) => { const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot(), color: colour, ...overlay, opacity: 0 })); sprite.scale.setScalar(size); group.add(sprite); return sprite; };
  const wash = arc(5.2, '#7fb0ff'); const halo = arc(1.3, '#a9ccff'); const core = arc(0.34, '#ffffff');
  const COUNT = 54; const seeds = new Float32Array(COUNT); for (let i = 0; i < COUNT; i += 1) seeds[i] = i + 1; const on = { value: 0 };
  const shape = new THREE.BufferGeometry(); shape.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3)); shape.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  const sparks = new THREE.Points(shape, new THREE.ShaderMaterial({ ...overlay, uniforms: { uWind: wind, uOn: on },
    vertexShader: `attribute float aSeed; uniform float uWind, uOn; varying float vAge; ${hash}
      void main() { float life = 0.45 + hash(aSeed) * 0.5; float t = uWind / life + hash(aSeed + 9.0); float n = floor(t); vAge = fract(t); float s = vAge * life; float a = hash(aSeed + n * 3.0) * 6.283; float out_ = 0.5 + 1.9 * hash(aSeed + n * 5.0);
        vec3 p = vec3(cos(a) * out_, 1.1 + 2.0 * hash(aSeed + n * 7.0), abs(sin(a)) * out_) * s - vec3(0.0, 4.9 * s * s, 0.0); p.y = max(p.y, -0.95); vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv; gl_PointSize = uOn > 0.05 ? clamp(52.0 / -mv.z, 1.3, 4.0) : 0.0; }`,
    fragmentShader: `uniform float uOn; varying float vAge; void main() { float a = smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5)) * (1.0 - vAge) * uOn; if (a < 0.02) discard; gl_FragColor = vec4(mix(vec3(2.6, 1.9, 1.0), vec3(1.6, 0.42, 0.06), vAge), a); ${film} }` }));
  sparks.frustumCulled = false; group.add(sparks);
  return { group, update: () => {
    const t = wind.value; const lap = t % 8.4; const want = (lap > 0.6 && lap < 3.1) || (lap > 4.0 && lap < 5.6) ? 1 : 0; const edge = Math.min(1, Math.min(...[0.6, 3.1, 4.0, 5.6].map((mark) => Math.abs(lap - mark))) / 0.12); on.value = want * edge;
    const waver = 0.84 + 0.1 * Math.sin(t * 9.1) + 0.06 * Math.sin(t * 14.7 + 1); core.material.opacity = on.value; halo.material.opacity = on.value * 0.75 * waver; wash.material.opacity = on.value * 0.34 * waver; core.visible = halo.visible = wash.visible = sparks.visible = on.value > 0.01;
  } };
}

/** A dust devil: a leaning rope of turning dust that wanders over the sand and thins with height. */
export function dustDevil(scene: THREE.Scene, home: THREE.Vector3, heightAt: (x: number, z: number) => number) {
  const TALL = 17; const pipe = (r0: number, r1: number) => { const g = new THREE.CylinderGeometry(1, 1, TALL, 28, 26, true).translate(0, TALL / 2, 0); const p = g.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i += 1) { const t = p.getY(i) / TALL; const r = r0 + (r1 - r0) * t ** 1.5; p.setX(i, p.getX(i) * r); p.setZ(i, p.getZ(i) * r); } return g; };
  const where = { value: home.clone() }; const show = { value: 0 }; const tone = { value: new THREE.Color('#d9a47c') };
  const skin = (turn: number) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uWind: wind, uGust: gust, uAt: where, uShow: show, uTone: tone, noiseMap, uTurn: { value: turn } },
    vertexShader: `uniform float uWind, uGust; uniform vec3 uAt; varying vec2 vAt; varying vec3 vOut; varying vec3 vSee;
      void main() { float t = position.y / ${TALL.toFixed(1)}; float round_ = atan(position.z, position.x); vec3 p = position; p.xz *= 1.0 + 0.2 * sin(round_ * 2.0 + t * 13.0 - uWind * 2.1) + 0.12 * sin(t * 26.0 - uWind * 3.0); p.xz += vec2(sin(uWind * 0.9 + t * 6.0), cos(uWind * 0.7 + t * 5.0)) * (0.15 + t) * 0.8 + vec2(${WAY[0]}, ${WAY[1]}) * t * t * (1.0 + uGust * 2.6); vAt = vec2(atan(position.z, position.x), t); vOut = normalize(vec3(position.x, 0.0, position.z)); p += uAt; vSee = p - cameraPosition; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform float uWind, uShow, uTurn; uniform vec3 uTone; varying vec2 vAt; varying vec3 vOut; varying vec3 vSee; ${noiseGlsl}
      void main() { float a = vAt.x + vAt.y * 9.0 - uWind * uTurn; vec2 round_ = vec2(cos(a), sin(a)); // the noise is read round a circle, so it has no seam, and wound up the column
        float n = fbm3(round_ * 1.5 + vec2(vAt.y * 9.0 - uWind * 0.5, vAt.y * 6.0 - uWind * 0.8)) * 0.7 + fbm3(round_ * 3.4 + vec2(vAt.y * 21.0 - uWind * 1.3, 7.0)) * 0.3;
        float edge = pow(abs(dot(normalize(vSee.xz), normalize(vOut.xz))), 1.6); float thick = smoothstep(0.36 - 0.3 * exp(-vAt.y * 16.0), 0.72, n) * mix(1.0, edge, smoothstep(0.0, 0.1, vAt.y)) * smoothstep(0.0, 0.012, vAt.y) * pow(max(0.0, 1.0 - vAt.y), 1.1);
        gl_FragColor = vec4(uTone * (0.78 + 0.5 * n), thick * 0.72 * uShow); if (gl_FragColor.a < 0.01) discard; ${film} }` });
  const group = new THREE.Group(); [[0.34, 2.5, 3.1], [0.2, 1.5, 4.3]].forEach(([r0, r1, turn]) => { const mesh = new THREE.Mesh(pipe(r0, r1), skin(turn)); mesh.frustumCulled = false; mesh.renderOrder = 4; group.add(mesh); });
  const skirt = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot(), color: '#d9a47c', transparent: true, depthWrite: false, opacity: 0 })); skirt.scale.set(5.6, 1.9, 1); skirt.renderOrder = 4; group.add(skirt); scene.add(group);
  return (amount: number, light: THREE.Color) => {
    // It builds, wanders for a while and falls apart, then starts again somewhere near.
    const lap = (wind.value + 6) % 34; const life = Math.min(1, lap / 4) * Math.min(1, Math.max(0, (28 - lap) / 5)); show.value = amount * life; group.visible = show.value > 0.02; if (!group.visible) return;
    const t = wind.value * 0.13; const x = home.x + Math.sin(t) * 4.4 + Math.sin(t * 2.7) * 1.2; const z = home.z + Math.cos(t * 0.8) * 3.4; where.value.set(x, heightAt(x, z), z); tone.value.set('#d9a47c').lerp(light, 0.25).multiplyScalar(1.25); skirt.position.copy(where.value).setY(where.value.y + 0.5); skirt.material.color.copy(tone.value); skirt.material.opacity = 0.6 * show.value;
  };
}

/** A lawn sprinkler, sweeping: each drop is drawn as the short streak it leaves on film. */
export function sprinkler() {
  const COUNT = 900; const random = seeded(88); const seeds = new Float32Array(COUNT * 2); for (let i = 0; i < COUNT; i += 1) seeds.set([random(), random()], i * 2);
  const shape = new THREE.InstancedBufferGeometry(); shape.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3)); shape.setIndex([0, 1, 2, 2, 1, 3]); shape.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 2)); shape.instanceCount = COUNT;
  const uniforms = { uWind: wind, uTone: { value: new THREE.Color('#ffffff') }, uSun: { value: new THREE.Vector3(0, 1, 0) } };
  const mesh = new THREE.Mesh(shape, new THREE.ShaderMaterial({ ...overlay, side: THREE.DoubleSide, uniforms,
    vertexShader: /* glsl */ `attribute vec2 aSeed; uniform float uWind; uniform vec3 uSun; varying float vShow;
      vec3 drop(float age, float sweep, float jet) { float drag = (1.0 - exp(-age * 0.75)) / 0.75; return vec3(sin(sweep) * jet * drag, 0.28 + (4.5 + aSeed.y * 0.9) * drag - 4.4 * age * age, cos(sweep) * jet * drag); }
      void main() { float life = 1.2; float age = mod(uWind + aSeed.x * life, life); float left = uWind - age; float sweep = sin(left * 0.5) * 1.15 + (fract(aSeed.y * 7.3) - 0.5) * 0.13; float jet = 3.4 + aSeed.y * 3.2;
        vec4 a = modelViewMatrix * vec4(drop(age, sweep, jet), 1.0); vec4 b = modelViewMatrix * vec4(drop(age + 0.034, sweep, jet), 1.0); vec2 way = normalize(b.xy - a.xy + 1e-5); vec4 mv = mix(a, b, position.y); mv.xy += vec2(-way.y, way.x) * position.x * max(0.0035, -mv.z * 0.00034);
        float back = pow(max(0.0, dot(normalize(mv.xyz), normalize((viewMatrix * vec4(uSun, 0.0)).xyz))), 2.0); vShow = step(0.02, drop(age, sweep, jet).y) * smoothstep(0.0, 0.1, age) * (0.45 + 1.6 * back); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uTone; varying float vShow; void main() { if (vShow < 0.01) discard; gl_FragColor = vec4(uTone * vShow * 0.2, 1.0); ${film} }` }));
  mesh.frustumCulled = false; mesh.renderOrder = 5;
  return { mesh, light: (tone: THREE.Color, sun: THREE.Vector3) => { uniforms.uTone.value.copy(tone).lerp(WHITE, 0.72); uniforms.uSun.value.copy(sun); } };
}
