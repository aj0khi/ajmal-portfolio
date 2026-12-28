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

// Value noise for shaders, shared by the road, the ground and the sky.
export const noiseGlsl = /* glsl */ `
  float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vnoise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm2(vec2 p) { float s = 0.0; float a = 0.5; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; } return s / 0.97; }`;
