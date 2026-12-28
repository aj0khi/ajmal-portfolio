// Photographic and baked surfaces (public/journey/surfaces, sources in CREDITS.md). Each set is
// a colour map, an OpenGL normal map and, for the library's materials, an ARM map (red ambient
// occlusion, green roughness). They tile, and are laid out in metres.
import * as THREE from 'three';

const loader = new THREE.TextureLoader();
const files = new Map<string, THREE.Texture>();
export function picture(path: string, colour: boolean) {
  let texture = files.get(path);
  if (!texture) {
    texture = loader.load(`/journey/${path}.webp`);
    texture.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 8;
    files.set(path, texture);
  }
  return texture;
}
export type SurfaceName = 'asphalt' | 'meadow' | 'concrete' | 'gravel';
export const surfaceMaps = (name: SurfaceName) => ({ map: picture(`surfaces/${name}`, true), normalMap: picture(`surfaces/${name}-n`, false), arm: picture(`surfaces/${name}-arm`, false) });

/** A standard material from a set. Its geometry's texture coordinates count tiles. */
export function surfaceMaterial(name: SurfaceName, extra: THREE.MeshStandardMaterialParameters = {}) {
  const { map, normalMap, arm } = surfaceMaps(name);
  return new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap: arm, roughness: 1, ...extra });
}

// The concrete photo is of old brown concrete. Dividing by its average colour leaves the pores
// and stains and lets a wall be as pale as clean formwork: `light` is the share it reflects.
export function castConcrete(light: number, extra: THREE.MeshStandardMaterialParameters = {}) {
  const material = surfaceMaterial('concrete', extra);
  material.color.setRGB(light / 0.333, (light * 0.985) / 0.308, (light * 0.94) / 0.256);
  return material;
}

// A box whose texture coordinates are metres divided by `tile`, on every face alike.
export function metricBox(w: number, h: number, d: number, tile = 1) {
  const geometry = new THREE.BoxGeometry(w, h, d);
  const { position, normal, uv } = geometry.attributes as Record<string, THREE.BufferAttribute>;
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i); const y = position.getY(i) + h / 2; const z = position.getZ(i);
    if (Math.abs(normal.getY(i)) > 0.5) uv.setXY(i, x / tile, z / tile);
    else uv.setXY(i, (Math.abs(normal.getX(i)) > 0.5 ? z : x) / tile, y / tile);
  }
  return geometry;
}

// Value noise for shaders, shared by the road, the ground and the sky. The random values live in
// a small texture and the graphics card does the blending, so a sample costs one lookup instead
// of four hashes. Materials that use it need `noiseMap` among their uniforms.
const lattice = (() => {
  const N = 256; const values = new Uint16Array(N * N);
  const fract = (x: number) => x - Math.floor(x);
  for (let y = 0; y < N; y += 1) for (let x = 0; x < N; x += 1) {
    const a = fract(x * 123.34); const b = fract(y * 456.21); const d = a * (a + 45.32) + b * (b + 45.32);
    values[y * N + x] = THREE.DataUtils.toHalfFloat(fract((a + d) * (b + d)));
  }
  const texture = new THREE.DataTexture(values, N, N, THREE.RedFormat, THREE.HalfFloatType);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
})();
export const noiseMap = { value: lattice };
// Cloud shadows drifting over the land: x and y are how far they've blown (metres), z how deep.
export const cloudShade = { value: new THREE.Vector3() };
export const cloudShadeGlsl = 'uniform vec3 uCloudShade; float underCloud(vec2 at) { vec2 p = (at + uCloudShade.xy) * 0.014; return 1.0 - uCloudShade.z * smoothstep(0.46, 0.64, textureLod(noiseMap, (p + 0.5) / 256.0, 0.0).r * 0.62 + textureLod(noiseMap, (p * 2.7 + 9.5) / 256.0, 0.0).r * 0.38); }';
export const noiseGlsl = /* glsl */ `
  uniform sampler2D noiseMap;
  float hash21(vec2 p) { return texelFetch(noiseMap, ivec2(mod(p, 256.0)), 0).r; }
  float vnoise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return textureLod(noiseMap, (i + f + 0.5) / 256.0, 0.0).r;
  }
  float fbm2(vec2 p) { float s = 0.0; float a = 0.5; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; } return s / 0.97; }
  // Three octaves, for broad tints where the fine ones wouldn't show.
  float fbm3(vec2 p) { float s = 0.0; float a = 0.5; for (int i = 0; i < 3; i++) { s += a * vnoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; } return s / 0.875; }`;
