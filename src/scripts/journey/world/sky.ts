// Time of day for the ground chapters. One number (0 pre-dawn, 1 morning, 2 dusk) blends
// the sky dome, sun, fog, street lamps and stars; altitude then drains it all to black as
// the rocket climbs. The cloud band above the horizon is the Chinook arch: a lid of cloud
// with a strip of clear amber sky under it, the weather Calgary is known for.
import * as THREE from 'three';
import { stops } from '../../../data/journey';
import { air } from '../look';
import { clamp, lerp, starField } from '../util';
import { cloudShade, noiseGlsl, noiseMap, picture } from './surfaces';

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
  { at: 0, top: '#1f4690', horizon: '#eaa88c', ground: '#525c7c', arch: '#6470a4', archStrength: 0.26, sun: '#ccd8f6', sunIntensity: 3, sunElevation: 0.68, hemiSky: '#a6bdec', hemiGround: '#76747c', hemi: 2.9, lamps: 1, stars: 0.8, fog: '#7f92c4', puffs: 0.12, aurora: 1, glow: 0.22 },
  { at: 0.3, top: '#3a70c0', horizon: '#ffc090', ground: '#746e72', arch: '#a596ba', archStrength: 0.3, sun: '#ffcd9c', sunIntensity: 4.6, sunElevation: 0.32, hemiSky: '#b2caf2', hemiGround: '#786c60', hemi: 1.2, lamps: 0.6, stars: 0.08, fog: '#b3b2d6', puffs: 0.4, aurora: 0, glow: 0.42 },
  { at: 1.05, top: '#2f78d0', horizon: '#ffdcb0', ground: '#7e745f', arch: '#ccc6dc', archStrength: 0.14, sun: '#ffdeb4', sunIntensity: 6.4, sunElevation: 0.4, hemiSky: '#b8d2f4', hemiGround: '#7d6d54', hemi: 0.4, lamps: 0.08, stars: 0, fog: '#b9c8e4', puffs: 0.75, aurora: 0, glow: 0.5 },
  { at: 2, top: '#1a62cc', horizon: '#b2d8f4', ground: '#7d7862', arch: '#d8e4f0', archStrength: 0.08, sun: '#fff2de', sunIntensity: 7.2, sunElevation: 0.62, hemiSky: '#bfd8f6', hemiGround: '#776d54', hemi: 0.25, lamps: 0, stars: 0, fog: '#9ccaf0', puffs: 1, aurora: 0, glow: 0.5 },
  { at: 3, top: '#165cc6', horizon: '#bcdef4', ground: '#8f785e', arch: '#e4ecf4', archStrength: 0.06, sun: '#fff5e4', sunIntensity: 7.2, sunElevation: 0.8, hemiSky: '#c8def6', hemiGround: '#906f52', hemi: 0.25, lamps: 0, stars: 0, fog: '#a4d0f2', puffs: 1, aurora: 0, glow: 0.5 },
  { at: 4, top: '#2f55aa', horizon: '#ffb07a', ground: '#665a60', arch: '#b592b2', archStrength: 0.34, sun: '#ffcd98', sunIntensity: 4.8, sunElevation: 0.27, hemiSky: '#8fa6e8', hemiGround: '#776468', hemi: 2, lamps: 0.45, stars: 0.2, fog: '#b49cca', puffs: 0.75, aurora: 0.2, glow: 0.44 }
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
  const strip = picture('clouds', false); strip.generateMipmaps = false; strip.minFilter = THREE.LinearFilter; strip.wrapT = THREE.ClampToEdgeWrapping;
  const uniforms = {
    noiseMap, uClouds: { value: strip },
    uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uGround: { value: new THREE.Color() },
    uArch: { value: new THREE.Color() }, uArchStrength: { value: 0 },
    uAurora: { value: 0 }, uGlow: { value: 0.6 }, uTime: { value: 0 }, uPuffs: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color() }, uAir: { value: new THREE.Color() }, airSide: { value: air.side }
  };
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(5200, 48, 24),
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uClouds; uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uGround; uniform vec3 uArch; uniform float uArchStrength;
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
          // Fair-weather cumulus, baked once by scripts/bake-clouds.c as how each cloud takes light from the right, from
          // the left and from above, so the same clouds are lit from wherever the sun stands. They drift round with the wind.
          if (uPuffs > 0.01 && h > 0.0 && h < 0.5) {
            float round_ = atan(dir.z, dir.x) / 3.14159265 + uTime * 0.00016; vec4 heap = textureLod(uClouds, vec2(round_, asin(h) / 0.5235988), 0.0);
            float body = heap.a * smoothstep(0.0, 0.6, uPuffs) * smoothstep(0.0, 0.03, h);
            if (body > 0.003) {
              vec2 way = normalize(dir.xz); vec2 lamp = normalize(uSunDir.xz + vec2(1e-4)); float side = dot(lamp, vec2(-way.y, way.x)); float past = dot(lamp, way);
              float both = 0.5 * (heap.r + heap.g); float thin = 1.0 - heap.a;
              float lit = side * side * (side > 0.0 ? heap.r : heap.g) + past * past * (past < 0.0 ? min(1.0, both * 1.24) : both * 0.6 + 0.9 * sqrt(thin));
              vec3 beam = min(uSunColor, vec3(1.0)); vec3 puff = beam * (0.12 + 2.5 * lit * lit) + (mix(rim, uTop, 0.25) * 0.85 + 0.16 * beam) * (0.35 + 0.75 * heap.b);
              puff += uSunColor * pow(sun, 14.0) * (0.3 + 1.4 * thin); // silver lining
              color = mix(color, mix(rim, puff, smoothstep(-0.03, 0.17, h)), body);
              sun *= 1.0 - body * 0.9;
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

  const stars = starField(1800, 5000, 11);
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

  const scratch = new THREE.Color();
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
    colour('fog', fog.color).lerp(scratch.set(space.fog), up ** 3); uniforms.uAir.value.copy(fog.color); Object.assign(air.warm, { r: uniforms.uHorizon.value.r, g: uniforms.uHorizon.value.g, b: uniforms.uHorizon.value.b });
    // The air is clearest over downtown, so the skyline stands out. A borrowed sky brings its own air.
    const hour = moods.reduce((value, { key, amount }) => lerp(value, key.at, amount), time); const clear = Math.max(0, 1 - Math.abs(hour - 1.2) / 0.7);
    // `near` is read by look.ts as thickness. Mornings are misty and noon in Alberta is not.
    const day = clamp(Math.min(hour - 1.3, 3.9 - hour) * 1.6); fog.near = lerp(0.84 - clear * 0.2, 0.6, day);
    fog.far = 330 + clear * 170 + day * (1 - clear) * 90 - up * 90; // from high up the haze lies over the land like a sheet, thickest toward the skyline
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

  return { update, state, lightbox, /** How far out the stars are, 0 to 1. */ stars: () => (stars.material as THREE.PointsMaterial).opacity, drift: uniforms.uTime, cloudTint, horizon: uniforms.uHorizon.value, sunAt: uniforms.uSunDir.value, sunlight: uniforms.uSunColor.value };
}
