// A detour west: the Valley of the Ten Peaks, the view in the banner of Ajmal's LinkedIn page. A
// glacial lake with the peaks standing in it, a camp on the near shore, a canoe to take out, a
// crate of books, and stones to skip. The group's origin is the middle of the lake; the road is
// at +z, the peaks at -z.
import * as THREE from 'three';
import { closeup, type Shot } from '../closeup';
import { accent } from '../look';
import { game, launchers, type Game } from '../game';
import { log } from '../log';
import { hitbox, hotspots } from '../play';
import { sound } from '../sound';
import { clamp, display, fbm, lerp, seeded, smoothstep, softDot } from '../util';
import { Kit } from './dress';
import { boulderGeometry } from './rock';
import { burster } from './games';
import { Glow } from './glow';
import type { Interaction } from './sites';
import { cloudShade, cloudShadeGlsl, noiseGlsl, noiseMap, picture } from './surfaces';

const LONG = 25; const DEEP = 15; // the lake's half-lengths, along the road and away from it
const RING = 96; // metres from the lake to the line of summits
// The ten, left to right as they stand over the lake: bearing (radians off straight ahead), height,
// and how far each shoulder runs to the left and right.
const PEAKS: [number, number, number, number][] = [[-1.36, 44, 30, 20], [-1.08, 54, 17, 24], [-0.8, 47, 20, 16], [-0.55, 60, 21, 18], [-0.29, 53, 15, 24], [-0.03, 63, 22, 17], [0.25, 74, 19, 27], [0.55, 59, 24, 16], [0.84, 55, 18, 25], [1.18, 48, 26, 30]];
const shore = (a: number) => 1 + 0.07 * Math.sin(a * 3 + 1) + 0.045 * Math.sin(a * 5 + 2.4) + 0.02 * Math.sin(a * 11);
/** Is this spot (in the lake's own space) wet? */
const wet = (x: number, z: number, margin = 0) => { const a = Math.atan2(z / DEEP, x / LONG); return Math.hypot(x / LONG, z / DEEP) < shore(a) + margin; };

const ridged = (x: number, y: number, octaves: number) => 1 - Math.abs(fbm(x, y, octaves) * 2 - 1);
/** The skyline: a broken wall with ten summits on it, `along` in metres round the ring. */
function skyline(turn: number) {
  const along = turn * RING; let y = 27 + fbm(along * 0.05 + 3, 1, 3) * 9;
  PEAKS.forEach(([at, tall, left, right]) => { const off = along - at * RING; const t = Math.abs(off) / (off < 0 ? left : right); if (t < 1.4) y = Math.max(y, tall - (tall - 24) * (0.18 * t + 0.82 * t ** 1.25) ); });
  return y + (ridged(along * 0.13, 7, 3) - 0.6) * 6.5 + (ridged(along * 0.45, 2, 2) - 0.6) * 1.8;
}
function massif() {
  const ACROSS = 620; const OUT = 84; const FROM = 46; const TO = 142; const SPAN = 1.66;
  const position: number[] = []; const index: number[] = [];
  for (let j = 0; j <= OUT; j += 1) for (let i = 0; i <= ACROSS; i += 1) {
    const turn = -SPAN + (2 * SPAN * i) / ACROSS; const u = j / OUT; const r = FROM + (TO - FROM) * (u < 0.72 ? (u / 0.72) * 0.55 : 0.55 + ((u - 0.72) / 0.28) * 0.45); const along = turn * RING; const x = Math.sin(turn) * r; const z = -Math.cos(turn) * r;
    const top = skyline(turn); const crest = RING + (fbm(along * 0.03, 5, 2) - 0.5) * 16;
    // Spurs reach out towards the lake and couloirs cut back between them: the wall is one slope
    // whose distance from the crest is pushed in and out along the way.
    const bend = along + (fbm(r * 0.06, along * 0.02, 3) - 0.5) * 9; const spur = ridged(bend * 0.052 + 11, r * 0.006, 2) * 0.62 + ridged(bend * 0.15 + 3, r * 0.012 + 4, 3) * 0.38;
    let y: number;
    if (r < crest) { const s = clamp(1 - (crest - r) / (30 + spur * 25) ); const wall = s ** (1.55 - spur * 0.55); y = top * wall; const apron = clamp(1 - (crest - r) / 52); y = Math.max(y, 13 * apron ** 1.5 * (0.7 + spur * 0.6)); }
    else y = top * (1 - Math.min(1, (r - crest) / 48) ** 1.1);
    const rough = clamp(y / 14); y += (fbm(x * 0.2 + 40, z * 0.2, 4) - 0.47) * 6.5 * rough + (ridged(x * 0.33, z * 0.33 + 9, 2) - 0.6) * 2.2 * rough;
    // The beds dip to the west, and give a ledge only here and there.
    const BED = 5.4; const bed = (y + along * 0.17 + fbm(x * 0.05, z * 0.05 + 9, 3) * 7) / BED; const step = bed - Math.floor(bed); y += (smoothstep(0.3, 0.75, step) - step) * BED * 0.5 * rough * smoothstep(0.35, 0.6, fbm(along * 0.06 + 20, y * 0.08, 2));
    const end = smoothstep(SPAN, SPAN - 0.2, Math.abs(turn)); position.push(x, Math.max(0, y) * end - 4 * (1 - rough * end), z);
    if (i < ACROSS && j < OUT) { const a = j * (ACROSS + 1) + i; const b = a + ACROSS + 1; index.push(a, a + 1, b, b, a + 1, b + 1); }
  }
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); geometry.setIndex(index); geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, envMapIntensity: 0.8 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.noiseMap = noiseMap;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying vec3 vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position; vUp = normal;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt; varying vec3 vUp;\n${noiseGlsl}`)
      .replace('#include <map_fragment>', /* glsl */ `
        // Quartzite over limestone: blue-grey walls with a rust stain, scree below, snow packed in
        // the couloirs and lying wherever a ledge or a shoulder will hold it.
        float around = atan(vAt.x, -vAt.z) * 96.0; float up = normalize(vUp).y; float grain = fbm3(vec2(around, vAt.y * 0.7) * 0.42); float fine = vnoise(vec2(around * 2.6, vAt.y * 1.7)); float beds = (vAt.y + around * 0.17) / 2.7 + fbm3(vAt.xz * 0.05 + 9.0) * 3.2; float layer = vnoise(vec2(beds, around * 0.03));
        float gully = fbm3(vec2(around * 0.2 + fbm3(vAt.xy * 0.05) * 2.0, vAt.y * 0.022) + 4.0);
        vec3 stone = mix(vec3(0.085, 0.10, 0.15), vec3(0.30, 0.31, 0.35), layer * 0.55 + grain * 0.5); stone = mix(stone, vec3(0.36, 0.235, 0.15), 0.5 * smoothstep(0.58, 0.8, fbm3(vec2(around * 0.05, beds * 0.22) + 2.0))); stone *= 0.45 + 0.8 * grain + 0.25 * fine;
        float scree = smoothstep(17.0, 7.0, vAt.y + grain * 9.0); stone = mix(stone, vec3(0.24, 0.24, 0.26) * (0.6 + 0.7 * vnoise(vAt.xz * 2.2)), scree);
        float cold = smoothstep(9.0, 34.0, vAt.y); float hold = up + (grain - 0.5) * 0.42 + (fine - 0.5) * 0.07;
        float snow = smoothstep(0.60 - cold * 0.16, 0.70 - cold * 0.14, hold) * smoothstep(7.0, 15.0, vAt.y + grain * 5.0); snow = max(snow, smoothstep(0.57, 0.66, gully + (fine - 0.5) * 0.06) * smoothstep(8.0, 20.0, vAt.y) * smoothstep(0.16, 0.34, up) * 0.95);
        diffuseColor.rgb = mix(stone, vec3(0.80, 0.87, 1.0), clamp(snow, 0.0, 1.0));`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        { vec3 sx = dFdx(-vViewPosition); vec3 sy = dFdy(-vViewPosition); vec3 r1 = cross(sy, normal); vec3 r2 = cross(normal, sx); float det = dot(sx, r1); float lift = (grain * 2.6 + layer * 0.7 + gully * 3.4) * (1.0 - 0.75 * clamp(snow, 0.0, 1.0));
          normal = normalize(abs(det) * normal - sign(det) * (dFdx(lift) * r1 + dFdy(lift) * r2) * 0.28); }`);
  };
  const mesh = new THREE.Mesh(geometry, material); mesh.receiveShadow = true;
  return mesh;
}

/** The survey mark from the banner, on the highest summit. */
function surveyMark() {
  const canvas = document.createElement('canvas'); canvas.width = 768; canvas.height = 128; const c = canvas.getContext('2d')!; const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
  const draw = () => { c.clearRect(0, 0, 768, 128); c.strokeStyle = c.fillStyle = '#ffffff'; c.lineWidth = 4; c.shadowColor = 'rgba(12,38,92,0.95)'; c.shadowBlur = 9; c.beginPath(); c.moveTo(40, 0); c.lineTo(40, 128); c.moveTo(0, 88); c.lineTo(84, 88); c.moveTo(40, 88); c.lineTo(150, 40); c.lineTo(190, 40); c.stroke(); c.beginPath(); c.moveTo(206, 54); c.lineTo(220, 28); c.lineTo(234, 54); c.closePath(); c.stroke(); c.font = '500 40px "IBM Plex Mono", ui-monospace, monospace'; c.textBaseline = 'middle'; c.fillText('TRIANGULATION PT. 01', 252, 43); map.needsUpdate = true; };
  draw(); document.fonts?.ready.then(draw, () => undefined);
  const mark = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, opacity: 1, depthWrite: false, fog: false, toneMapped: false })); mark.center.set(40 / 768, 40 / 128); mark.scale.set(46, 7.67, 1);
  return mark;
}

/** The skyline as a strip of heights, for the water to mirror. */
function crestLine() {
  const N = 256; const data = new Uint8Array(N * 4); for (let i = 0; i < N; i += 1) data.set([clamp(skyline(((i + 0.5) / N - 0.5) * 3.32) / 80) * 255, 0, 0, 255], i * 4);
  const map = new THREE.DataTexture(data, N, 1); map.magFilter = map.minFilter = THREE.LinearFilter; map.needsUpdate = true; return map;
}

const RIPPLES = 18;
function water(turn: { value: number }) {
  const RINGS = 14; const AROUND = 96; const position: number[] = [0, 0, 0]; const edge: number[] = [0]; const index: number[] = [];
  for (let r = 1; r <= RINGS; r += 1) for (let s = 0; s < AROUND; s += 1) { const a = (s / AROUND) * Math.PI * 2; const k = (r / RINGS) ** 0.8 * shore(a); position.push(Math.cos(a) * LONG * k, 0, Math.sin(a) * DEEP * k); edge.push((r / RINGS) ** 0.8); }
  for (let s = 0; s < AROUND; s += 1) index.push(0, 1 + ((s + 1) % AROUND), 1 + s);
  for (let r = 0; r < RINGS - 1; r += 1) for (let s = 0; s < AROUND; s += 1) { const a = 1 + r * AROUND + s; const b = 1 + r * AROUND + ((s + 1) % AROUND); index.push(a, b, a + AROUND, b, b + AROUND, a + AROUND); }
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); geometry.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 1)); geometry.setIndex(index); geometry.computeVertexNormals();
  const rings = { value: Array.from({ length: RIPPLES }, () => new THREE.Vector4(0, 0, 99, 0)) }; const time = { value: 0 };
  const material = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.09, metalness: 0, envMapIntensity: 1 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { noiseMap, uCloudShade: cloudShade, uRings: rings, uFlow: time, uTurn: turn, uCrest: { value: crestLine() }, uRipple: { value: picture('surfaces/water-n', false) } });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float aEdge; varying float vEdge; varying vec3 vPool; varying vec3 vWorldAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEdge = aEdge; vPool = position; vWorldAt = (modelMatrix * vec4(position, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        varying float vEdge; varying vec3 vPool; varying vec3 vWorldAt; uniform vec4 uRings[${RIPPLES}]; uniform float uFlow, uTurn; uniform sampler2D uCrest; uniform sampler2D uRipple; vec2 slant;
        ${noiseGlsl}
        ${cloudShadeGlsl}`)
      .replace('#include <map_fragment>', /* glsl */ `
        // Rock flour turns a glacial lake this colour: milky at the edge, deep jade in the middle.
        float shoal = smoothstep(0.55, 1.0, vEdge + (fbm3(vPool.xz * 0.22) - 0.5) * 0.3);
        diffuseColor.rgb = mix(mix(vec3(0.0, 0.17, 0.24), vec3(0.0, 0.33, 0.36), smoothstep(0.0, 0.7, vEdge)), vec3(0.14, 0.60, 0.52), shoal) * underCloud(vWorldAt.xz);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.44, 0.38), smoothstep(0.965, 0.995, vEdge + (vnoise(vPool.xz * 2.0) - 0.5) * 0.02));`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        slant = (texture2D(uRipple, vPool.xz * 0.11 + vec2(uFlow * 0.012, uFlow * 0.005)).xy + texture2D(uRipple, vPool.zx * 0.047 - vec2(uFlow * 0.006, uFlow * 0.004)).xy - 1.0) * 0.075;
        for (int i = 0; i < ${RIPPLES}; i++) { vec4 ring = uRings[i]; if (ring.z > 4.0) continue; vec2 off = vPool.xz - ring.xy; float d = length(off) + 1e-3; float front = ring.z * 1.5; float wave = sin((d - front) * 9.0) * exp(-abs(d - front) * 2.6) * exp(-ring.z * 1.1) * ring.w; slant += off / d * wave * 0.5; }
        normal = normalize((viewMatrix * vec4(normalize(vec3(-slant.x, 1.0, -slant.y)), 0.0)).xyz);`)
      .replace('#include <opaque_fragment>', /* glsl */ `
        { // The peaks, upside down: find where the mirrored view ray meets the line of summits.
          vec3 look = normalize(vWorldAt - cameraPosition); vec3 back = reflect(look, normalize(vec3(-slant.x, 1.0, -slant.y))); float c = cos(uTurn); float s = sin(uTurn); vec2 way = vec2(c * back.x - s * back.z, s * back.x + c * back.z);
          float flat_ = max(length(way), 1e-3); way /= flat_; float along = dot(vPool.xz, way); float reach = -along + sqrt(max(0.0, along * along + ${(RING * RING).toFixed(1)} - dot(vPool.xz, vPool.xz))); vec2 hit = vPool.xz + way * reach; float bearing = atan(hit.x, -hit.y); float high = back.y / flat_ * reach;
          float crest = texture2D(uCrest, vec2(clamp(bearing / 3.32 + 0.5, 0.0, 1.0), 0.5)).r * 80.0 * step(abs(bearing), 1.62);
          float rough_ = vnoise(vec2(bearing * 70.0, high * 0.16)); vec3 rock = mix(vec3(0.10, 0.125, 0.18), vec3(0.62, 0.70, 0.84), smoothstep(0.42, 0.72, rough_ * 0.6 + vnoise(vec2(bearing * 24.0, high * 0.1)) * 0.5) * smoothstep(6.0, 20.0, high));
          // The forest stands closer than the peaks, just behind the shore.
          float bank = -dot(vPool.xz / vec2(${LONG.toFixed(1)}, ${DEEP.toFixed(1)}), way / vec2(${LONG.toFixed(1)}, ${DEEP.toFixed(1)})); float aa = dot(way / vec2(${LONG.toFixed(1)}, ${DEEP.toFixed(1)}), way / vec2(${LONG.toFixed(1)}, ${DEEP.toFixed(1)})); float cc = dot(vPool.xz / vec2(${LONG.toFixed(1)}, ${DEEP.toFixed(1)}), vPool.xz / vec2(${LONG.toFixed(1)}, ${DEEP.toFixed(1)})) - 1.5; float toBank = (bank + sqrt(max(0.0, bank * bank - aa * cc))) / aa; vec2 stand = vPool.xz + way * toBank; float tree = back.y / flat_ * toBank;
          float spire = abs(fract(atan(stand.x, -stand.y) * 21.0 + vnoise(vec2(atan(stand.x, -stand.y) * 40.0, 1.0))) - 0.5) * 2.0; float canopy = (5.2 + 4.6 * vnoise(vec2(atan(stand.x, -stand.y) * 13.0, 5.0))) * (1.0 - 0.5 * spire) * 0.72 * smoothstep(9.0, -3.0, stand.y);
          float wood = smoothstep(canopy + 0.5, canopy - 0.5, tree); rock = mix(rock, vec3(0.012, 0.05, 0.028), wood); float seen = max(wood, smoothstep(crest + 1.5, crest - 1.5, high));
          float sheer = pow(1.0 - clamp(dot(-look, vec3(0.0, 1.0, 0.0)), 0.0, 1.0), 2.0); float bright = clamp(dot(irradiance, vec3(0.33)) * 0.34, 0.05, 1.3);
          outgoingLight = mix(outgoingLight, rock * bright, seen * (0.08 + 0.58 * sheer)); }
        #include <opaque_fragment>`);
  };
  accent(material); const mesh = new THREE.Mesh(geometry, material); mesh.receiveShadow = true; mesh.position.y = 0.05;
  let next = 0;
  return { mesh, tick(dt: number, now: number) { time.value = now % 5000; rings.value.forEach((ring) => { ring.z += dt; }); }, ripple(x: number, z: number, strength = 1) { rings.value[next].set(x, z, 0, strength); next = (next + 1) % RIPPLES; } };
}

const CEDAR = '#8a5a34'; const BARK = '#5a4030'; const RED = '#c4281c';
function canoe() {
  const RIBS = 28; const ROUND = 12; const HALF = 2.35; const outer: number[] = []; const index: number[] = [];
  const hull = (inset: number) => { const p: number[] = []; for (let i = 0; i <= RIBS; i += 1) { const t = (i / RIBS) * 2 - 1; const beam = 0.44 * (1 - Math.abs(t) ** 2.4) ** 0.72 + 0.012 - inset; const rim = 0.36 + 0.24 * Math.abs(t) ** 3.4; const keel = 0.02 + 0.16 * Math.abs(t) ** 5 + inset; for (let j = 0; j <= ROUND; j += 1) { const a = (j / ROUND) * Math.PI; p.push(-Math.cos(a) * Math.max(0.004, beam), rim - (rim - keel) * Math.sin(a) ** 0.7, t * (HALF - inset * 1.5)); } } return p; };
  for (let i = 0; i < RIBS; i += 1) for (let j = 0; j < ROUND; j += 1) { const a = i * (ROUND + 1) + j; const b = a + ROUND + 1; index.push(a, a + 1, b, b, a + 1, b + 1); }
  outer.push(...hull(0)); const skin = (points: number[], flip: boolean) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3)); g.setIndex(flip ? index.map((_, i) => index[i - (i % 3) + (2 - (i % 3))]) : index); g.computeVertexNormals(); return g; };
  const kit = new Kit(); kit.add(skin(outer, true), RED); kit.add(skin(hull(0.03), false), '#d9a86a');
  [-1, 1].forEach((s) => { const rim = new THREE.CatmullRomCurve3(Array.from({ length: 25 }, (_, i) => { const t = (i / 24) * 2 - 1; return new THREE.Vector3(s * (0.44 * (1 - Math.abs(t) ** 2.4) ** 0.72 + 0.012), 0.365 + 0.24 * Math.abs(t) ** 3.4, t * HALF); })); kit.add(new THREE.TubeGeometry(rim, 48, 0.022, 6), CEDAR); });
  [-1.25, 0, 1.2].forEach((z) => { const w = 0.86 * (1 - Math.abs(z / HALF) ** 2.4) ** 0.72; kit.box(w, 0.03, z ? 0.22 : 0.07, CEDAR, 0, 0.34, z); });
  kit.box(0.05, 0.035, 1.35, '#caa06a', 0.16, 0.4, 0.1, 0.08, 0.02); kit.box(0.17, 0.02, 0.46, '#d6a437', 0.23, 0.42, -0.72, 0.08);
  const boat = new THREE.Group(); { const hull = kit.mesh(0.42); hull.material = accent((hull.material as THREE.MeshStandardMaterial).clone()); boat.add(hull); } return boat;
}

/** Chairs, tent, fire ring, dock, books and signs: everything on the near shore that holds still. */
function camp() {
  const kit = new Kit(); const random = seeded(33); const boulders = Array.from({ length: 6 }, (_, i) => boulderGeometry(i + 40, 2));
  // Two red chairs, the kind the parks put at a view.
  [[-4.9, 18.2, 0.2], [-3.0, 18.0, -0.08]].forEach(([x, z, turn]) => {
    kit.base.makeRotationY(Math.PI + turn).setPosition(x, 0, z);
    for (let i = 0; i < 5; i += 1) kit.box(0.115, 1.0 - Math.abs(i - 2) * 0.07, 0.026, RED, -0.25 + i * 0.125, 0.78 - Math.abs(i - 2) * 0.03, -0.32, 0, -0.42);
    for (let i = 0; i < 5; i += 1) kit.box(0.62, 0.026, 0.1, RED, 0, 0.42 - i * 0.022, 0.32 - i * 0.115, 0, 0.18);
    [-1, 1].forEach((s) => { kit.box(0.15, 0.028, 0.82, RED, s * 0.4, 0.6, 0.06); kit.box(0.09, 0.6, 0.035, RED, s * 0.37, 0.3, 0.38); kit.box(0.035, 0.1, 1.05, RED, s * 0.33, 0.27, -0.12, 0, -0.32); });
  });
  kit.base.identity();
  // The crate of books between them, a mug, a lantern.
  kit.box(0.5, 0.34, 0.4, '#b98448', -3.95, 0.19, 18.35, 0.1); let y = 0.375; ['#1f3f9c', '#e5150d', '#d6a437', '#46795a', '#7a35d6', '#f4efe2'].forEach((tone) => { const high = 0.035 + random() * 0.03; const turn = 0.1 + (random() - 0.5) * 0.5; kit.box(0.24, high, 0.17, tone, -4.0, y + high / 2, 18.35, turn); kit.box(0.225, high * 0.7, 0.172, '#f4efe2', -3.993, y + high / 2, 18.35, turn); y += high + 0.002; });
  kit.rod(0.04, 0.1, '#1668ea', -3.78, 0.42, 18.42, 12); kit.rod(0.075, 0.03, '#26282c', -5.75, 0.02, 18.3, 12); kit.rod(0.06, 0.17, '#ffd977', -5.75, 0.13, 18.3, 12); kit.rod(0.075, 0.04, '#26282c', -5.75, 0.24, 18.3, 12);
  // A ring of stones, and logs to sit on.
  for (let i = 0; i < 12; i += 1) { const a = (i / 12) * 6.283; kit.add(new THREE.DodecahedronGeometry(0.15 + random() * 0.06, 0), ['#6d7078', '#8a8d94', '#585b63'][i % 3], -8.4 + Math.cos(a) * 0.62, 0.08, 18.6 + Math.sin(a) * 0.62, random() * 6); }
  for (let i = 0; i < 5; i += 1) { const a = (i / 5) * 6.283; kit.rod(0.055, 0.85, i % 2 ? '#2a201b' : BARK, -8.4 + Math.cos(a) * 0.16, 0.26, 18.6 + Math.sin(a) * 0.16, 7, Math.sin(a) * 0.75, -Math.cos(a) * 0.75); }
  [[-8.6, 20.9, 0.15], [-10.7, 18.2, 1.35]].forEach(([x, z, turn]) => kit.add(new THREE.CylinderGeometry(0.21, 0.23, 2.3, 10).rotateZ(Math.PI / 2), '#7b5a40', x, 0.2, z, turn));
  // A dock of planks on posts, with the canoe's rope.
  for (let i = 0; i < 21; i += 1) kit.box(1.5, 0.05, 0.29, i % 3 ? '#a57a50' : '#96693f', 4.2, 0.42, 16.6 - i * 0.32, (random() - 0.5) * 0.02); [-0.68, 0.68].forEach((o) => { [16.2, 13.4, 10.3].forEach((z) => kit.rod(0.085, 1.25, BARK, 4.2 + o, 0.35, z, 8)); kit.box(0.09, 0.12, 6.7, '#7b5636', 4.2 + o * 0.85, 0.34, 13.4); });
  // A pack leaning on the log, boots beside it.
  kit.add(new THREE.CapsuleGeometry(0.2, 0.36, 4, 10), '#c56a34', -9.9, 0.42, 20.6, 0, -0.25); kit.box(0.3, 0.2, 0.12, '#1c2230', -9.9, 0.36, 20.8, 0, -0.25); kit.rod(0.09, 0.42, '#1668ea', -9.9, 0.84, 20.52, 10, 0, Math.PI / 2);
  [-0.12, 0.12].forEach((o) => { kit.box(0.11, 0.1, 0.28, '#7a4a24', -9.1 + o, 0.06, 21.3, 0.2); kit.box(0.1, 0.16, 0.12, '#8c5a30', -9.1 + o, 0.16, 21.23, 0.2); });
  // The far stones: a broken shoreline.
  for (let i = 0; i < 150; i += 1) { const a = (i / 150) * 6.283 + random() * 0.03; const k = shore(a) + 0.005 + random() * 0.05; const x = Math.cos(a) * LONG * k; const z = Math.sin(a) * DEEP * k; if (z > 9 && Math.abs(x - 4.2) < 1.5) continue; const s = 0.12 + random() ** 2.4 * (z < 0 ? 0.95 : 0.45); kit.add(boulders[i % 6].clone().scale(s * 1.3, s * 0.8, s * 1.1), ['#7d828c', '#9aa0a8', '#686c76', '#8b8378'][i % 4], x, s * 0.25, z, random() * 6); }
  // Driftwood where the creek leaves.
  for (let i = 0; i < 9; i += 1) kit.add(new THREE.CylinderGeometry(0.09 + random() * 0.09, 0.14 + random() * 0.09, 2.4 + random() * 2.6, 7).rotateZ(Math.PI / 2), ['#a8957c', '#8f7c66', '#b8a78f'][i % 3], 19.5 + random() * 3.6, 0.16 + random() * 0.35, 8.6 + random() * 3.4, random() * 3, 0, (random() - 0.5) * 0.25);
  // The trail sign: routed yellow letters on brown boards, on two posts, facing the road.
  [-1.05, 1.05].forEach((o) => kit.rod(0.09, 2.9, BARK, 10.4 + o, 1.4, 24.6, 8));
  return kit.mesh(0.78);
}

function trailSign() {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 640; const c = canvas.getContext('2d')!; const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const draw = () => {
    c.fillStyle = '#5a3a20'; c.fillRect(0, 0, 1024, 640); c.strokeStyle = 'rgba(0,0,0,0.14)'; for (let i = 0; i < 90; i += 1) { c.beginPath(); c.moveTo(0, i * 7.3); c.bezierCurveTo(300, i * 7.3 + 5, 700, i * 7.3 - 6, 1024, i * 7.3 + 2); c.stroke(); }
    c.fillStyle = '#ffd24a'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `800 112px ${display()}`; c.fillText('VALLEY OF THE TEN PEAKS', 512, 104, 940); c.fillRect(70, 176, 884, 6);
    c.textAlign = 'left'; c.font = `700 74px ${display()}`; ['KANANASKIS', 'CANMORE', 'LAKE LOUISE'].forEach((place, i) => { c.fillText(place, 150, 246 + i * 88); c.beginPath(); const y = 246 + i * 88; c.moveTo(70, y); c.lineTo(104, y - 22); c.lineTo(104, y - 8); c.lineTo(130, y - 8); c.lineTo(130, y + 8); c.lineTo(104, y + 8); c.lineTo(104, y + 22); c.fill(); });
    c.fillStyle = '#ffd24a'; c.fillRect(0, 512, 1024, 128); c.fillStyle = '#3a2412'; c.textAlign = 'center'; c.font = `800 62px ${display()}`; c.fillText('MODERATE. NO SCRAMBLING. LAKE AT THE END.', 512, 580, 960); map.needsUpdate = true;
  };
  draw(); document.fonts?.load(`800 64px ${display()}`).then(draw, () => undefined);
  const board = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.62, 0.08), [0, 1, 2, 3, 4, 5].map((i) => new THREE.MeshStandardMaterial(i === 4 ? { map, roughness: 0.85 } : { color: '#5a3a20', roughness: 0.9 }))); board.position.set(10.4, 2.0, 24.7); board.castShadow = true; return board;
}

function tent() {
  const group = new THREE.Group(); const W = 1.35; const H = 1.55; const L = 1.7;
  const cloth = new THREE.MeshStandardMaterial({ color: '#cf8138', roughness: 0.7, side: THREE.DoubleSide, emissive: '#ff9a3a', emissiveIntensity: 0 });
  const face = (points: number[][]) => { const g = new THREE.BufferGeometry(); const v = points.slice(2).flatMap((_, i) => [points[0], points[i + 1], points[i + 2]]).flat(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); const mesh = new THREE.Mesh(g, cloth); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); };
  [-1, 1].forEach((s) => { const rows = 7; for (let i = 0; i < rows; i += 1) { const at = (t: number): [number, number] => [s * W * (1 - t) ** 0.8, H * t]; const [x0, y0] = at(i / rows); const [x1, y1] = at((i + 1) / rows); face([[x0, y0, -L], [x1, y1, -L], [x1, y1, L], [x0, y0, L]]); } });
  face([[-W, 0, -L], [W, 0, -L], [0, H, -L]]); face([[-W, 0, L], [-0.5, 0, L + 0.5], [0, H, L]]); face([[W, 0, L], [0.5, 0, L + 0.5], [0, H, L]]);
  const kit = new Kit(); kit.box(2.6, 0.03, 3.3, '#2b3442', 0, 0.03, 0); kit.add(new THREE.CapsuleGeometry(0.25, 1.4, 4, 8).rotateX(Math.PI / 2).scale(1, 0.6, 1), '#1668ea', -0.4, 0.2, 0); [-1, 1].forEach((e) => kit.rod(0.02, 2.0, '#d9dde0', 0, 0.98, e * L, 6)); [[-1.9, -2.2], [1.9, -2.2], [-1.9, 2.2], [1.9, 2.2]].forEach(([x, z]) => { const from = new THREE.Vector3(0, H, Math.sign(z) * L); const to = new THREE.Vector3(x, 0, z * 1.15); kit.add(new THREE.TubeGeometry(new THREE.LineCurve3(from, to), 1, 0.009, 4), '#f4efe2'); }); group.add(kit.mesh(0.8));
  return { group, cloth };
}

export interface LakeTree { x: number; z: number; size: number; near: boolean }

/** Builds the lake in `group` and returns its live part and where its trees stand. */
export function tenPeaks(group: THREE.Group, still: boolean): { interaction: Interaction; trees: LakeTree[]; flats: { x: number; z: number; radius: number }[]; tick: (time: number, lamps: number) => void } {
  const turn = { value: 0 }; const pool = water(turn); const peaks = massif(); const mark = surveyMark();
  const high = PEAKS.reduce((best, peak) => (peak[1] > best[1] ? peak : best)); mark.position.set(Math.sin(high[0]) * RING, high[1] - 2, -Math.cos(high[0]) * RING);
  const shelter = tent(); shelter.group.position.set(-13.8, 0, 20.6); shelter.group.rotation.y = 0.75;
  const boat = canoe(); const MOORED = new THREE.Vector3(5.75, 0.02, 11.4); boat.position.copy(MOORED);
  group.add(peaks, mark, pool.mesh, camp(), trailSign(), shelter.group, boat);
  const at = (x: number, y: number, z: number) => { group.updateWorldMatrix(true, false); return group.localToWorld(new THREE.Vector3(x, y, z)); };

  // The fire: crossed flames, sparks, and the one real light on the shore.
  const flameMaterial = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uTime: { value: 0 }, uLit: { value: 0 }, noiseMap }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uTime, uLit; varying vec2 vUv; ${noiseGlsl} void main() { vec2 p = vec2((vUv.x - 0.5) * 2.0, vUv.y); float n = fbm3(vec2(p.x * 2.2, p.y * 2.4 - uTime * 2.1)); p.x += (n - 0.5) * 0.9 * p.y; float body = 1.0 - smoothstep(0.1, 0.62 * (1.0 - p.y) + 0.06, abs(p.x)); body *= smoothstep(1.0, 0.45, p.y + (n - 0.5) * 0.75); vec3 c = mix(vec3(1.0, 0.16, 0.01), vec3(1.0, 0.72, 0.2), body * (1.1 - p.y)); gl_FragColor = vec4(c * 2.2, body * uLit); }` });
  const flames = new THREE.Group(); [0, 1, 2].forEach((k) => { const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.35), flameMaterial); sheet.position.y = 0.72; sheet.rotation.y = (k * Math.PI) / 3; flames.add(sheet); }); flames.position.set(-8.4, 0, 18.6);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot(), color: '#ff8a34', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 })); halo.scale.setScalar(4.6); halo.position.set(-8.4, 0.7, 18.6);
  const warmth = new Glow('#ff8436', 0, 15, 1.5); warmth.position.set(-8.4, 1.1, 18.6); const sparks = burster(group, 90, 0.07, -1.2); group.add(flames, halo, warmth);
  let burning = 0; let lit = false; let crackle = 0;
  const kindle = (on: boolean) => { if (on === lit) return; lit = on; sound.play(on ? 'ignite' : 'tick'); };

  // ---------- Sitting down, and the canoe ----------
  const seat: Shot = { stop: 'lake', wide: 12, eye: at(-4.7, 1.72, 24), look: at(1, 13.5, -46), fov: 58, hint: 'Stay as long as you like. The stars are out.', leave: () => { dispatchEvent(new CustomEvent('journey:sky', { detail: 'back' })); } };
  const sit = () => { closeup.enter(seat); kindle(true); dispatchEvent(new CustomEvent('journey:sky', { detail: 'night' })); log.did('stars'); };
  const chairs = hitbox(3.2, 1.3, 1.3, -3.95, 0.7, 18.3); group.add(chairs); hotspots.push({ target: chairs, stop: 'lake', label: () => 'Stay for the stars', lift: 0.8, ready: () => !closeup.current, act: sit });
  const afloat: Shot = { stop: 'lake', eye: at(5, 1, 10), look: at(0, 8, -60), fov: 56, hint: 'You’re in the bow. Mind the ten peaks.', leave: () => { out = 0; } };
  let out = 0; let paddled = 0; const nose = new THREE.Vector3();
  const grip = hitbox(1.4, 1, 4.6, MOORED.x, 0.4, MOORED.z); group.add(grip); hotspots.push({ target: grip, stop: 'lake', label: () => 'Take the canoe out', lift: 0.7, ready: () => !closeup.current, act: () => board() });
  const crate = hitbox(0.7, 0.9, 0.6, -3.95, 0.55, 18.35); const pile = hitbox(1.5, 1.4, 1.4, -8.4, 0.6, 18.6); group.add(crate, pile);
  hotspots.push({ target: crate, stop: 'lake', label: () => 'What’s in the crate', lift: 1.5, quiet: () => false, ready: () => !closeup.current, act: () => dispatchEvent(new CustomEvent('journey:open', { detail: 'kiosk-shelf' })) });
  hotspots.push({ target: pile, stop: 'lake', label: () => (lit ? 'Put the fire out' : 'Light the fire'), lift: 1, quiet: () => true, ready: () => !closeup.current, act: () => kindle(!lit) });

  // ---------- Skipping stones ----------
  const THROWS = 3; const START = new THREE.Vector3(0.6, 1.05, 16.4);
  const shot: Shot = { stop: 'lake', wide: 5, eye: at(2.2, 2.15, 21.2), look: at(0.6, 2.7, 4), fov: 50, hint: '' }; const settled = shot.look.clone(); const chase = new THREE.Vector3();
  const stone = new THREE.Mesh(new THREE.SphereGeometry(0.13, 18, 10).scale(1, 0.34, 0.86), new THREE.MeshStandardMaterial({ color: '#4a4f5a', roughness: 0.55 })); stone.castShadow = true; stone.visible = false; group.add(stone);
  const drops = burster(group, 260, 0.13, 6.5, false);
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 300; const c = canvas.getContext('2d')!; const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.generateMipmaps = false; map.minFilter = THREE.LinearFilter;
  const gauge = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false })); gauge.scale.set(2.5, 1.465, 1); gauge.position.set(-1.35, 1.75, 15.4); gauge.visible = false; gauge.renderOrder = 20; group.add(gauge);
  let stage: 'aim' | 'power' | 'fly' | 'rest' = 'aim'; let clock = 0; let angle = 20; let power = 0; let skips = 0; let best = 0; let thrown = 0; let hop = 0; let span = 0; let along = 0; let pace = 0; let base = 0; let judged = false; let flash = 0; let note = ''; let x0 = 0;
  const ready = () => { stage = 'aim'; clock = 0; skips = 0; stone.visible = true; stone.position.copy(START); gauge.visible = true; };
  const land = () => { best = Math.max(best, skips); thrown += 1; stage = 'rest'; clock = 0; };
  const press = () => {
    if (!game.on('skip')) return;
    if (stage === 'aim') { stage = 'power'; clock = 0; sound.play('tick'); return; }
    if (stage === 'power') {
      stage = 'fly'; const flat = 1 - Math.min(1, Math.abs(angle - 20) / 22); base = 0.56 + 0.1 * flat; span = 1.7 + 1.9 * power * (0.55 + 0.45 * flat); pace = 8.5 + 4 * power; hop = 0; along = 0; judged = false; x0 = 0; sound.play('kick'); return;
    }
    // In flight: a tap as the stone meets the water keeps its spin.
    if (stage !== 'fly' || judged || skips < 1) return; judged = true;
    const left = span / pace - hop; const off = Math.min(left, hop); keepSpin = off < 0.13; note = keepSpin ? 'SPIN' : left < 0.3 ? 'EARLY' : 'TOO SOON'; flash = 0.5; if (keepSpin) { sound.play('eat'); drops.throw(stone.position.x, 0.3, stone.position.z, 10, 1.6, '#ffe08a', 0.9, 0.5); }
  };
  let keepSpin = false;
  const def: Game = {
    id: 'skip', title: 'Skip a stone', rule: 'Click to set the angle, click again to throw. Then tap each time it touches the water to keep it spinning.', shot, show: (n) => `${n} skips`, pads: [{ label: 'Tap', key: ' ', side: 'right' }],
    ready: () => { best = thrown = 0; ready(); }, key: (name, down) => { if (name === ' ' && down) press(); }, leave: () => { stone.visible = gauge.visible = false; shot.look.copy(settled); },
    peek: () => ({ stage, angle, power, skips, toTouch: span / Math.max(0.01, pace) - hop, judged, thrown })
  };
  launchers.skip = () => game.open(def);
  const lane = hitbox(60, 26, 0.1, 0, 6, 9); group.add(lane); hotspots.push({ target: lane, stop: 'lake', label: () => 'Tap', bare: true, ready: () => game.current === def, act: press });
  const pebbles = hitbox(1.6, 0.9, 1.4, 0.6, 0.3, 16.6); group.add(pebbles); hotspots.push({ target: pebbles, stop: 'lake', label: () => 'Skip a stone', lift: 0.7, ready: () => !closeup.current, act: () => game.open(def) });
  const drawGauge = () => {
    c.clearRect(0, 0, 512, 300); c.fillStyle = 'rgba(8,16,34,0.78)'; c.beginPath(); c.roundRect(4, 4, 504, 292, 22); c.fill(); c.textAlign = 'center'; c.textBaseline = 'middle';
    const ox = 90; const oy = 214; const R = 176; c.lineWidth = 15; [[4, 11, '#ff5a3c'], [11, 16, '#d6a437'], [16, 24, '#27d17f'], [24, 31, '#d6a437'], [31, 46, '#ff5a3c']].forEach(([a, b, tone]) => { c.strokeStyle = tone as string; c.beginPath(); c.arc(ox, oy, R, -(b as number) * 0.02865, -(a as number) * 0.02865); c.stroke(); });
    c.strokeStyle = '#fff'; c.lineWidth = 6; c.beginPath(); c.moveTo(ox, oy); c.lineTo(ox + Math.cos(angle * 0.02865) * (R + 14), oy - Math.sin(angle * 0.02865) * (R + 14)); c.stroke(); c.fillStyle = '#fff'; c.beginPath(); c.arc(ox, oy, 10, 0, 7); c.fill();
    c.font = `800 58px ${display()}`; c.fillText(`${Math.round(angle)}°`, 398, 92); c.font = `700 27px ${display()}`; c.fillStyle = '#a9c4ea'; c.fillText('ANGLE', 398, 46); c.fillText('POWER', 398, 142);
    c.fillStyle = 'rgba(255,255,255,0.14)'; c.fillRect(312, 164, 172, 22); c.fillStyle = power > 0.86 ? '#27d17f' : '#d6a437'; c.fillRect(312, 164, 172 * power, 22); c.fillStyle = '#fff'; c.font = `700 27px ${display()}`; c.fillText(stage === 'aim' ? 'CLICK NEAR 20°' : stage === 'power' ? 'CLICK TO THROW' : note || 'TAP ON THE SPLASH', 256, 262); map.needsUpdate = true;
  };

  // Three mallards who live here: round the lake in their own time, a wake behind each.
  const ducks = [0, 1, 2].map((k) => {
    const kit = new Kit(); const drake = k !== 1; const back = drake ? '#8f8d86' : '#7a6348';
    kit.add(new THREE.SphereGeometry(0.2, 14, 10).scale(0.82, 0.62, 1.55), back, 0, 0.07, 0); kit.add(new THREE.SphereGeometry(0.15, 12, 8).scale(0.95, 0.8, 1), drake ? '#5b3a2a' : '#6d5740', 0, 0.09, 0.2); kit.add(new THREE.ConeGeometry(0.08, 0.2, 8).rotateX(-Math.PI / 2 - 0.35), drake ? '#e6e2d8' : '#8a7354', 0, 0.12, -0.36);
    kit.rod(0.05, 0.2, drake ? '#1f4a38' : '#7a6348', 0, 0.22, 0.27, 10, 0.25); kit.add(new THREE.SphereGeometry(0.082, 12, 10).scale(0.9, 0.95, 1.15), drake ? '#1f4a38' : '#7a6348', 0, 0.34, 0.31); kit.box(0.055, 0.022, 0.12, '#c79a3a', 0, 0.325, 0.43); if (drake) kit.rod(0.054, 0.02, '#e9e5da', 0, 0.255, 0.28, 10, 0.25);
    const duck = kit.mesh(0.8); group.add(duck); return { duck, lap: 0.021 + k * 0.002, from: 2.2 + k * 0.13, wide: 0.52 + k * 0.035, wake: 0 };
  });
  const swim = (time: number, dt: number) => ducks.forEach((d, k) => {
    const along = (t: number) => { const a = d.from + t * d.lap + Math.sin(t * 0.05 + k) * 0.12; const k2 = d.wide + Math.sin(t * 0.031 + k * 2) * 0.09; return [Math.cos(a) * LONG * k2 + 3, Math.sin(a) * DEEP * k2 + 3.4]; };
    const [x, z] = along(time); const [ax, az] = along(time + 0.4); d.duck.position.set(x, 0.05 + Math.sin(time * 1.7 + k * 2) * 0.008, z); d.duck.rotation.set(Math.sin(time * 1.3 + k) * 0.02, Math.atan2(ax - x, az - z), Math.sin(time * 1.9 + k) * 0.03);
    d.wake -= dt; if (d.wake < 0 && dt > 0) { d.wake = 0.9; pool.ripple(x, z, 0.22); }
  });
  swim(40, 0);

  const board = () => { out = 1; closeup.enter(afloat); sound.play('splash'); };
  const interaction: Interaction = { control: (key) => { if (closeup.current) return; if (key === 'stars') sit(); if (key === 'canoe') board(); }, update: (time, dt, active) => {
    pool.tick(dt, still ? 40 : time); if (!still) swim(time, dt); burning += ((lit ? 1 : 0) - burning) * (1 - Math.exp(-dt * 2.4)); const flicker = still ? 1 : 1 + Math.sin(time * 13) * 0.07 + Math.sin(time * 23.7) * 0.05;
    flames.visible = halo.visible = burning > 0.01; flameMaterial.uniforms.uTime.value = still ? 2 : time % 1000; flameMaterial.uniforms.uLit.value = burning; halo.material.opacity = burning * 0.4 * flicker; warmth.intensity = burning * 13 * flicker;
    crackle -= dt; if (lit && !still && crackle < 0) { crackle = 0.12 + Math.random() * 0.3; sparks.throw(-8.4, 0.8, 18.6, 2, 0.8, '#ffb060', 1.4, 1.2); } sparks.update(dt); drops.update(dt);
    // The canoe rocks at the dock, or drifts out to the middle with the visitor in it.
    if (out > 0) { paddled = Math.min(1, paddled + dt / 16); } else paddled = Math.max(0, paddled - dt / 2.5);
    const s = smoothstep(0, 1, paddled); const bob = still ? 0 : Math.sin(time * 1.1) * 0.025; boat.position.set(lerp(MOORED.x, -2, s) + Math.sin(s * 3.1) * 1.5, 0.02 + bob, lerp(MOORED.z, -1, s)); boat.rotation.set(still ? 0 : Math.sin(time * 0.8) * 0.012, Math.sin(s * 3.1) * 0.22, still ? 0 : Math.sin(time * 1.3) * 0.028);
    if (closeup.current === afloat) { nose.set(0, 1.18, 1.05).applyEuler(boat.rotation).add(boat.position); afloat.eye.copy(group.localToWorld(nose)); afloat.look.copy(at(boat.position.x * 0.4 + 4, 15, -60)); if (!still && Math.random() < dt * 1.6) pool.ripple(boat.position.x + (Math.random() - 0.5), boat.position.z - 2.2, 0.35); }
    if (active > 0.4 && !still && Math.random() < dt * 0.35) { const x = (Math.random() - 0.5) * 34; const z = (Math.random() - 0.6) * 18; if (wet(x, z, -0.12)) pool.ripple(x, z, 0.5); } // a trout, rising
    if (game.current !== def) return;
    flash = Math.max(0, flash - dt); if (flash === 0) note = ''; clock += dt;
    const on = game.on('skip');
    if (stage === 'aim' && on) angle = 25 - Math.cos(clock * 2.3) * 20; if (stage === 'power') { angle = Math.round(angle); const t = (clock * 0.85) % 2; power = t < 1 ? t : 2 - t; }
    if (stage === 'aim' && !on) { angle = 5; power = 0; }
    if (stage === 'fly') {
      hop += dt; const T = (skips === 0 ? 4.2 : span) / pace; const k = Math.min(1, hop / T); const FIRST = START.z - 4.2; const from = skips === 0 ? START.y : 0.06;
      stone.position.set(x0, lerp(from, 0.06, k) + Math.sin(k * Math.PI) * (skips === 0 ? 0.12 : 0.1 + span * 0.085), skips === 0 ? lerp(START.z, FIRST, k) : FIRST - along - span * k); stone.rotation.y += dt * 26;
      if (hop >= T) {
        if (skips > 0) along += span; const here = FIRST - along; skips += 1; hop = 0; pool.ripple(x0, here, 1.1); drops.throw(x0, 0.12, here, 12, 2.3, '#dffbff', 1.3, 0.55); sound.play('splash');
        span *= skips === 1 ? 1 : keepSpin ? 0.945 : base; pace *= keepSpin || skips === 1 ? 0.992 : 0.94; judged = false; keepSpin = false;
        if (here < -DEEP + 1.4) { note = 'ALL THE WAY ACROSS'; flash = 1.4; skips += 2; land(); } else if (span < 0.34) land();
      }
      gauge.visible = false;
    } else if (stage === 'rest') { stone.position.y -= dt * 0.5; if (clock > 1.25) { if (thrown >= THROWS) { if (on) game.finish(best, best >= 13 ? 3 : best >= 8 ? 2 : best >= 4 ? 1 : 0, best >= 13 ? 'Twenty degrees and a lot of spin. That really is the trick.' : 'Physicists clocked the best angle at about 20 degrees. The rest is spin.'); } else ready(); } }
    if (stage === 'aim' || stage === 'power') { gauge.visible = true; stone.position.y = START.y + Math.sin(time * 2) * 0.02; drawGauge(); }
    const follow = stage === 'fly' || stage === 'rest'; if (follow) chase.copy(at(x0 * 0.5, 1.3, Math.min(4, stone.position.z - 2))); shot.look.lerp(follow ? chase : settled, 1 - Math.exp(-dt * (follow ? 4 : 5))); shot.fov += ((follow ? 38 : 50) - shot.fov) * (1 - Math.exp(-dt * 3));
    if (on) game.status(`Throw ${Math.min(THROWS, thrown + 1)} of ${THROWS}`, stage === 'fly' || stage === 'rest' ? `${skips} skips` : `Best ${best}`, false);
  } };

  // Spruce along the far shore and round the ends, so the peaks stand on a dark band of forest.
  const random = seeded(71); const trees: LakeTree[] = [];
  for (let i = 0; i < 1500 && trees.length < 300; i += 1) { const a = -Math.PI * random(); const k = 1.12 + random() ** 1.5 * 1.7; const x = Math.cos(a) * LONG * k; const z = Math.sin(a) * DEEP * k * 1.25; if (wet(x, z, 0.1) || Math.hypot(x, z) > 56) continue; trees.push({ x, z, size: 0.4 + random() ** 1.4 * 0.42, near: false }); }
  [[-19.5, 13.5, 1.15], [-22.5, 17, 1.35], [-24.5, 11, 0.95], [-17.8, 24.2, 0.8], [18.5, 16.5, 1.05], [21.5, 19.5, 1.3], [25, 13.8, 0.9]].forEach(([x, z, size]) => trees.push({ x, z, size, near: true }));
  for (let i = 0; i < 26; i += 1) trees.push({ x: -35 - random() * 20, z: -16 + random() * 25, size: 0.6 + random() * 0.55, near: i < 9 }); // and in front of where the wall comes down to the road
  return { interaction, trees, flats: [{ x: 0, z: 0, radius: 33 }, { x: 0, z: -26, radius: 30 }, { x: -24, z: -8, radius: 24 }, { x: 24, z: -8, radius: 24 }, { x: -12, z: 20, radius: 15 }, { x: 11, z: 22, radius: 14 }, { x: -34, z: 12, radius: 18 }], tick: (_time, lamps) => { group.updateWorldMatrix(true, false); turn.value = Math.atan2(group.matrixWorld.elements[8], group.matrixWorld.elements[10]); shelter.cloth.emissiveIntensity = clamp(lamps - 0.35) * 1.1 + burning * 0.12; } };
}
