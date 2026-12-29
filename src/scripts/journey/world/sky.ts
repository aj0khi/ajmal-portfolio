// Time of day for the ground chapters. One number (0 pre-dawn, 1 morning, 2 dusk) blends
// the sky dome, sun, fog, street lamps and stars; altitude then drains it all to black as
// the rocket climbs. The cloud band above the horizon is the Chinook arch: a lid of cloud
// with a strip of clear amber sky under it, the weather Calgary is known for.
import * as THREE from 'three';
import { stops } from '../../../data/journey';
import { air } from '../look';
import { clamp, lerp, starField } from '../util';
import { cloudShade, noiseGlsl, noiseMap } from './surfaces';

interface Keyframe {
  at: number; // the hour, on the same 0 to 4 scale as each stop's `sky`
  top: string; horizon: string; ground: string; arch: string; archStrength: number;
  sun: string; sunIntensity: number; sunElevation: number;
  hemiSky: string; hemiGround: string; hemi: number; lamps: number; stars: number; puffs: number;
  fog: string; // the horizon on the side away from the light: cooler and a little darker than `horizon`
  aurora: number; glow: number; // northern lights, and how high the horizon's colour climbs
}

// 0 the blue hour under the northern lights, 0.3 first light, 1.05 the Chinook arch at sunrise, 2 a clear
// morning on campus, 3 noon over the badlands, 4 a gold and violet dusk at the pad. Every one is a bright
// hour: shade is filled with sky light, so nothing on the ground ever sinks to black.
const keys: Keyframe[] = [
  { at: 0, top: '#1c3568', horizon: '#d09a86', ground: '#4a5068', arch: '#56608c', archStrength: 0.34, sun: '#c4d2f4', sunIntensity: 2.2, sunElevation: 0.68, hemiSky: '#9db3dc', hemiGround: '#6d6a70', hemi: 2.6, lamps: 1, stars: 0.8, fog: '#6f80ac', puffs: 0.12, aurora: 0.85, glow: 0.2 },
  { at: 0.3, top: '#3a62a4', horizon: '#f3b68e', ground: '#6a6468', arch: '#8f86a8', archStrength: 0.45, sun: '#ffc592', sunIntensity: 3.9, sunElevation: 0.3, hemiSky: '#a9bfe8', hemiGround: '#6f6459', hemi: 1.35, lamps: 0.7, stars: 0.1, fog: '#a99fbe', puffs: 0.35, aurora: 0, glow: 0.4 },
  { at: 1.05, top: '#3f74b8', horizon: '#f2c39a', ground: '#746a5e', arch: '#a79cb0', archStrength: 0.3, sun: '#ffd6a6', sunIntensity: 5.6, sunElevation: 0.36, hemiSky: '#b0c6ea', hemiGround: '#75654f', hemi: 0.6, lamps: 0.12, stars: 0, fog: '#c2b0c0', puffs: 0.6, aurora: 0, glow: 0.5 },
  { at: 2, top: '#1a52aa', horizon: '#a3c2da', ground: '#75705f', arch: '#cfd8e2', archStrength: 0.1, sun: '#fff0da', sunIntensity: 6.8, sunElevation: 0.62, hemiSky: '#b9d0ee', hemiGround: '#6f6650', hemi: 0.45, lamps: 0, stars: 0, fog: '#8db4d8', puffs: 1, aurora: 0, glow: 0.62 },
  { at: 3, top: '#174ca4', horizon: '#adc6d6', ground: '#85705c', arch: '#dfe4e8', archStrength: 0.08, sun: '#fff4e2', sunIntensity: 6.8, sunElevation: 0.8, hemiSky: '#c3d8ee', hemiGround: '#86684f', hemi: 0.45, lamps: 0, stars: 0, fog: '#97bcd8', puffs: 1, aurora: 0, glow: 0.62 },
  { at: 4, top: '#27427f', horizon: '#eda27a', ground: '#5d5258', arch: '#8f7f9c', archStrength: 0.45, sun: '#ffc393', sunIntensity: 3.8, sunElevation: 0.25, hemiSky: '#8397d6', hemiGround: '#6d5d62', hemi: 1.9, lamps: 0.5, stars: 0.25, fog: '#9f8bb0', puffs: 0.75, aurora: 0.2, glow: 0.42 }
];
// Which way the light and the glow on the horizon lie at each stop's hour. Before sunrise the two differ:
// the light is the moon's, and the glow is where the sun is about to come up.
const bearings = stops.filter((stop) => stop.sun !== undefined).map((stop, i) => ({ at: stop.sky, light: stop.sun!, glow: i === 0 ? 1.9 : stop.sun! }));
const bearing = (time: number, name: 'light' | 'glow') => { const i = Math.min(bearings.length - 2, Math.max(0, bearings.findIndex((b) => b.at > time) - 1)); const from = time >= bearings[bearings.length - 1].at ? bearings.length - 2 : i; const a = bearings[from]; const b = bearings[from + 1]; const t = clamp((time - a.at) / (b.at - a.at)); return lerp(a[name], b[name], t * t * (3 - 2 * t)); };
// The sky the visitor can pick for themselves, whatever stop they're at (see `moods` below).
const night: Keyframe = { at: 0, top: '#0b1a3e', horizon: '#40568a', ground: '#1d2743', arch: '#2a3a6e', archStrength: 0.25, sun: '#c0d0f6', sunIntensity: 2, sunElevation: 0.72, hemiSky: '#8fa6dc', hemiGround: '#444c62', hemi: 2.1, lamps: 1, stars: 1, fog: '#2b3c68', puffs: 0.18, aurora: 1, glow: 0.4 };
export type Mood = 'auto' | 'noon' | 'sunset' | 'night';
const moods: { name: Mood; key: Keyframe; amount: number }[] = [{ name: 'noon', key: keys[3], amount: 0 }, { name: 'sunset', key: keys[5], amount: 0 }, { name: 'night', key: night, amount: 0 }];

const space: Pick<Keyframe, 'top' | 'horizon' | 'ground' | 'fog'> = { top: '#000004', horizon: '#0d1638', ground: '#02030a', fog: '#05070f' };

const mixTarget = new THREE.Color();
const strength = (c: THREE.Color) => Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b);
// Halfway between a gold sky and a blue one, a plain average is grey. Keep the average's hue and
// brightness, and give it back as much colour as the two it came from.
const mixColor = (a: string, b: string, t: number, out: THREE.Color) => {
  out.set(a); mixTarget.set(b); const want = lerp(strength(out), strength(mixTarget), t); out.lerp(mixTarget, t); const have = strength(out);
  if (have < 1e-3) return out; const grey = out.r * 0.2126 + out.g * 0.7152 + out.b * 0.0722; const k = Math.min(1.25, Math.max(1, want / have));
  return out.setRGB(Math.max(0, grey + (out.r - grey) * k), Math.max(0, grey + (out.g - grey) * k), Math.max(0, grey + (out.b - grey) * k));
};

export function createSky(scene: THREE.Scene) {
  const uniforms = {
    noiseMap,
    uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uGround: { value: new THREE.Color() },
    uArch: { value: new THREE.Color() }, uArchStrength: { value: 0 },
    uAurora: { value: 0 }, uGlow: { value: 0.6 }, uTime: { value: 0 }, uPuffs: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color() }, uAir: { value: new THREE.Color() }, airSide: { value: air.side }
  };
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(1200, 48, 24),
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uGround; uniform vec3 uArch; uniform float uArchStrength;
        uniform vec3 uSunDir; uniform vec3 uSunColor; uniform vec3 uAir, airSide; uniform float uAurora, uGlow, uTime, uPuffs;
        varying vec3 vDir;
        ${noiseGlsl}
        void main() {
          vec3 dir = normalize(vDir);
          float h = dir.y;
          // Warm where the light is, cool on the far side: the same sum the land's haze uses (look.ts).
          vec3 rim = mix(uAir, uHorizon, smoothstep(-0.55, 0.8, dot(dir.xz, airSide.xz) / max(1e-3, length(dir.xz))));
          vec3 color = mix(rim, uTop, smoothstep(0.0, uGlow, h));
          color = mix(color, uGround, smoothstep(0.0, -0.2, h));
          // The arch: a lid of cloud from about 9 to 40 degrees up, ragged along its lower edge.
          // Noise on a flat ceiling seen in perspective: streaks near the horizon, billows above.
          vec2 deck = dir.xz / (max(h, 0.0) + 0.12);
          float cloud = fbm2(deck * vec2(0.75, 1.5) + 3.0);
          float wisp = fbm2(deck * vec2(2.1, 3.6) + cloud * 1.8);
          float ragged = (cloud - 0.5) * 0.3 + (wisp - 0.5) * 0.1;
          float lid = smoothstep(0.1, 0.27, h + ragged) * (1.0 - smoothstep(0.34, 0.78, h - ragged * 1.6)) * smoothstep(0.02, 0.1, h);
          // The lid's underside catches the light of the clear strip below it.
          vec3 billow = uArch * (0.7 + 0.75 * wisp) + rim * smoothstep(0.42, 0.75, wisp) * (0.5 * exp(-max(h - 0.12, 0.0) * 5.0));
          color = mix(color, billow, lid * uArchStrength);
          // Northern lights over the driveway before sunrise and on clear nights: folded curtains, green at the hem and
          // violet above, each fold drawn upward from where it meets a flat sheet overhead.
          if (uAurora > 0.01 && h > 0.05) {
            vec3 glow = vec3(0.0);
            for (int k = 0; k < 9; k++) {
              float rise = float(k) / 9.0; vec2 sheet = dir.xz * (1.0 + rise * 0.55) / (h + 0.18);
              float fold = fbm3(sheet * 0.55 + vec2(uTime * 0.018, 3.0));
              float curtain = pow(1.0 - abs(sin((sheet.x * 0.5 + sheet.y * 0.9 + fold * 5.5) * 1.35)), 9.0);
              float ray = 0.45 + 0.75 * vnoise(vec2((sheet.x - sheet.y) * 9.0 + fold * 14.0, uTime * 0.35));
              glow += mix(mix(vec3(0.08, 1.0, 0.46), vec3(0.05, 0.62, 0.72), smoothstep(0.0, 0.45, rise)), vec3(0.62, 0.16, 0.86), smoothstep(0.35, 0.9, rise)) * curtain * ray * (1.0 - rise) * 0.27;
            }
            glow *= uAurora * smoothstep(0.04, 0.17, h) * (1.0 - lid * 0.35);
            color = color * (1.0 - 0.55 * min(1.0, glow.g * 1.3)) + glow; // over deep blue, plain addition would turn the green to cyan
          }
          float sun = max(dot(dir, uSunDir), 0.0);
          // Fair-weather cumulus on a flat ceiling: heaps with bright tops and soft violet bellies,
          // each shaded by looking a little way toward the sun for more cloud in the way.
          if (uPuffs > 0.01 && h > 0.015) {
            vec2 roof = dir.xz / (h + 0.16) * 0.82 + vec2(uTime * 0.0042, uTime * 0.0016);
            vec2 warp = (vec2(vnoise(roof * 2.3 + 4.0), vnoise(roof * 2.3 + 17.0)) - 0.5) * 0.22;
            // The big shape first: most of the sky is clear, and stops here.
            float heap = fbm3(roof * 1.25 + warp); float cover = mix(0.66, 0.49, uPuffs);
            if (heap > cover - 0.11) {
            float n = heap * 0.76 + (vnoise(roof * 7.0 + warp * 4.0) * 0.5 + vnoise(roof * 15.0 + 3.0) * 0.3 + vnoise(roof * 33.0 + 9.0) * 0.2) * 0.24;
            float body = smoothstep(cover, cover + 0.065, n) * smoothstep(0.015, 0.09, h) * (1.0 - smoothstep(0.62, 0.95, h) * 0.6);
            if (body > 0.003) {
              vec2 way = normalize(uSunDir.xz + vec2(1e-4)) * 0.11;
              float block = max(0.0, fbm3((roof + way) * 1.25 + warp) - heap) * 5.0 + smoothstep(cover + 0.02, cover + 0.3, n) * 0.55;
              float lit = exp(-block * 1.5);
              vec3 bright = min(uSunColor, vec3(1.0)) * 2.9 + 0.1; vec3 belly = mix(rim, uTop, 0.26) * 1.05 + 0.12;
              vec3 puff = mix(belly, bright, lit) + uSunColor * pow(sun, 14.0) * 0.4 * (1.0 - body); // silver lining
              color = mix(color, mix(puff, rim, 1.0 - smoothstep(0.02, 0.24, h)), body * (0.94 - 0.25 * step(uPuffs, 0.2)));
              sun *= 1.0 - body * 0.85;
            }
            }
          }
          color += uSunColor * (pow(sun, 6.0) * 0.28 + pow(sun, 900.0) * 2.0) * (1.0 - lid * uArchStrength * 0.8);
          gl_FragColor = vec4(color, 1.0);
          // Tone-map and encode like the built-in materials, so the sky matches the fogged land
          // and looks the same with or without the post-processing pass.
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          // Dither: a wide, slow gradient has fewer screen colours than pixels, so it shows as
          // rings. About a percent of noise breaks them up. Relative, not a fixed step, because
          // with post-processing this colour is still linear and a fixed step would turn into
          // visible grain in the dark night sky once encoded.
          float dither = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
          gl_FragColor.rgb += dither * 0.02 * max(gl_FragColor.rgb, vec3(0.004));
        }`
    })
  );
  dome.renderOrder = 10; // last of the solid things, so hidden sky costs nothing
  scene.add(dome);

  const stars = starField(1800, 1100, 11);
  scene.add(stars);

  const sun = new THREE.DirectionalLight(0xffffff, 1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = sun.shadow.camera.bottom = -60;
  sun.shadow.camera.right = sun.shadow.camera.top = 60;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 400;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  const hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 1);
  scene.add(sun, sun.target, hemi);
  scene.fog = new THREE.Fog(0x000000, 40, 280);

  const scratch = new THREE.Color(); const west = new THREE.Color(); // the horizon behind the Rockies
  const state = { lamps: 0, time: 0, up: 0, clock: 0, mood: 'auto' as Mood };
  // The dome alone, for photographing into an environment map (see main.ts).
  const lightbox = new THREE.Scene();
  lightbox.add(new THREE.Mesh(dome.geometry, dome.material));
  // Clouds take the colour of the light: lilac before dawn, gold in the morning, pink at dusk.
  const cloudTint = new THREE.Color();

  // `time` is 0..4 along the ground chapters; `altitude` is 0 on the ground, 1 at the cloud deck.
  const update = (time: number, altitude: number, eye: THREE.Vector3, focus: THREE.Vector3) => {
    let i = 0; while (i < keys.length - 2 && time >= keys[i + 1].at) i += 1;
    const t = clamp((time - keys[i].at) / (keys[i + 1].at - keys[i].at));
    const a = keys[i]; const b = keys[i + 1];
    const up = clamp(altitude);
    // The hour's own light first, then whatever sky the visitor has picked, eased in over it.
    const clock = performance.now() / 1000; const passed = Math.min(0.1, clock - (state.clock || clock)); state.clock = clock;
    let mixed = 0;
    moods.forEach((mood) => { const goal = mood.name === state.mood ? 1 : 0; mood.amount += (goal - mood.amount) * (1 - Math.exp(-passed * 2.6)); if (Math.abs(goal - mood.amount) < 0.002) mood.amount = goal; mixed += mood.amount * (1 + moods.indexOf(mood)); });
    const colour = (name: 'top' | 'horizon' | 'ground' | 'arch' | 'sun' | 'hemiSky' | 'hemiGround' | 'fog', out: THREE.Color) => { mixColor(a[name], b[name], t, out); moods.forEach(({ key, amount }) => { if (amount > 0) out.lerp(scratch.set(key[name]), amount); }); return out; };
    const number = (name: 'archStrength' | 'sunIntensity' | 'sunElevation' | 'hemi' | 'lamps' | 'stars' | 'puffs' | 'aurora' | 'glow') => moods.reduce((value, { key, amount }) => lerp(value, key[name], amount), lerp(a[name], b[name], t));
    colour('top', uniforms.uTop.value).lerp(scratch.set(space.top), up);
    colour('horizon', uniforms.uHorizon.value).lerp(scratch.set(space.horizon), up * up);
    colour('ground', uniforms.uGround.value).lerp(scratch.set(space.ground), up);
    colour('arch', uniforms.uArch.value);
    uniforms.uArchStrength.value = number('archStrength') * (1 - up);
    uniforms.uPuffs.value = number('puffs') * (1 - up);
    colour('sun', uniforms.uSunColor.value);
    const elevation = number('sunElevation'); const azimuth = bearing(time, 'light'); const dawn = bearing(time, 'glow'); air.side.x = Math.cos(dawn); air.side.z = Math.sin(dawn);
    uniforms.uSunDir.value.set(Math.cos(azimuth) * Math.cos(elevation), Math.sin(elevation), Math.sin(azimuth) * Math.cos(elevation));

    sun.color.copy(uniforms.uSunColor.value);
    sun.intensity = number('sunIntensity') * (i === 0 ? 1 - 0.8 * Math.sin(Math.PI * t) ** 2 * (1 - Math.min(1, mixed)) : 1); // the moon goes down before the sun comes up
    sun.position.copy(focus).addScaledVector(uniforms.uSunDir.value, 200);
    sun.target.position.copy(focus);
    colour('hemiSky', hemi.color); colour('hemiGround', hemi.groundColor);
    // Most of the sky's light now arrives through the environment map made from this dome.
    hemi.intensity = number('hemi') * 0.5;

    const fog = scene.fog as THREE.Fog;
    // The land dissolves into the sky behind it, so the air is the horizon's own colour on either side.
    colour('fog', fog.color).lerp(scratch.set(space.fog), up); uniforms.uAir.value.copy(fog.color); { const w = clamp((0.55 - air.side.x) / 1.35); west.copy(fog.color).lerp(uniforms.uHorizon.value, w * w * (3 - 2 * w)); } Object.assign(air.warm, { r: uniforms.uHorizon.value.r, g: uniforms.uHorizon.value.g, b: uniforms.uHorizon.value.b });
    // The air is clearest over downtown, so the skyline stands out. A borrowed sky brings its own air.
    const hour = moods.reduce((value, { key, amount }) => lerp(value, key.at, amount), time); const clear = Math.max(0, 1 - Math.abs(hour - 1.2) / 0.7);
    // `near` is read by look.ts as thickness. Mornings are misty and noon in Alberta is not.
    const day = clamp(Math.min(hour - 1.3, 3.9 - hour) * 1.6); fog.near = lerp(1.2 - clear * 0.32, 0.92, day);
    fog.far = 330 + clear * 170 + day * (1 - clear) * 90 + up * 3200;
    (stars.material as THREE.PointsMaterial).opacity = Math.max(number('stars'), up);
    state.lamps = number('lamps');
    state.time = time + mixed * 4; state.up = up; // `time` also tells main.ts when to re-light the world
    const dark = moods[2].amount;
    uniforms.uGlow.value = number('glow'); const aurora = number('aurora'); uniforms.uAurora.value = aurora * (1 - up);
    hemi.color.lerp(scratch.set('#8df0cf'), aurora * (0.13 + 0.05 * Math.sin(uniforms.uTime.value * 0.3))); // and it washes over the snow and the roofs
    cloudShade.value.set(uniforms.uTime.value * 0.9, uniforms.uTime.value * 0.35, number('puffs') * 0.5 * (1 - dark));
    cloudTint.copy(uniforms.uHorizon.value).lerp(scratch.set('#ffffff'), 0.45 + up * 0.4);

    dome.position.copy(eye);
    stars.position.copy(eye);
  };

  return { update, state, lightbox, /** How far out the stars are, 0 to 1. */ stars: () => (stars.material as THREE.PointsMaterial).opacity, drift: uniforms.uTime, cloudTint, horizon: uniforms.uHorizon.value, west, sunAt: uniforms.uSunDir.value, sunlight: uniforms.uSunColor.value };
}
