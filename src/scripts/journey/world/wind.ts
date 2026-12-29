// One wind for everything that bends in it. A gust builds over about twenty seconds, holds, and
// takes a little longer to die (the timing measured for real ones), and inside it stripes of
// stronger air cross the ground: longer along the wind than across, moving faster than the breeze.
// Grass, trees, flags, smoke and water all read the same stripes, so they move as one place.
export const WAY: [number, number] = [0.85, 0.52];
export const wind = { value: 0 }; // seconds
export const gust = { value: 0.35 }; // 0 lull, 1 full gust
export const lampLevel = { value: 1 }; // how dark it is, 0 to 1, for the small lights that only show then
const ease = (t: number) => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c); };
export const setWind = (time: number) => {
  wind.value = time % 3600; const at = (time + 9) % 63; const swell = at < 20 ? ease(at / 20) : at < 27 ? 1 : 1 - ease((at - 27) / 27);
  gust.value = 0.22 + 0.78 * swell * (0.72 + 0.28 * Math.sin(time * 0.043));
};
/** Needs `noiseMap` declared before it. `gustAt` is 0 to about 1 at a spot on the ground. */
export const windGlsl = /* glsl */ `
  uniform float uWind, uGust;
  float gustAt(vec2 at) {
    vec2 p = at - vec2(${WAY[0]}, ${WAY[1]}) * uWind * 7.5; vec2 q = vec2(dot(p, vec2(${WAY[0]}, ${WAY[1]})) * 0.024, dot(p, vec2(${-WAY[1]}, ${WAY[0]})) * 0.07);
    return smoothstep(0.3, 0.88, textureLod(noiseMap, (q + 0.5) / 256.0, 0.0).r) * (0.25 + 0.75 * uGust);
  }`;
