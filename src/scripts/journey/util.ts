// Small maths and texture helpers shared by every part of the journey.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const range = (value: number, from: number, to: number) => clamp((value - from) / (to - from));
export const smoothstep = (from: number, to: number, value: number) => { const t = range(value, from, to); return t * t * (3 - 2 * t); };
export const easeIn = (t: number, power = 2) => t ** power;
export const easeOut = (t: number, power = 3) => 1 - (1 - t) ** power;
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

// The page's fonts as CSS font-family lists, for canvas text. Astro's font setup registers each
// family under a generated name, so read it from the CSS variable rather than spelling it out.
export const display = () => getComputedStyle(document.documentElement).getPropertyValue('--font-display').trim() || '"Arial Narrow", sans-serif';
export const sans = () => getComputedStyle(document.documentElement).getPropertyValue('--font-sans').trim() || 'system-ui, sans-serif';

// Seeded random, so the world is laid out the same on every visit.
export const seeded = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

// Value noise and fractal noise for terrain heights.
// The corners of its grid are asked for again and again as the land is built, so the last sixteen thousand are kept.
const KEPT = 1 << 14; const keptX = new Int32Array(KEPT).fill(0x7fffffff); const keptY = new Int32Array(KEPT); const kept = new Float64Array(KEPT);
const hash = (x: number, y: number) => {
  const slot = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) >>> 18; if (keptX[slot] === x && keptY[slot] === y) return kept[slot];
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; keptX[slot] = x; keptY[slot] = y; return (kept[slot] = s - Math.floor(s));
};
const noise = (x: number, y: number) => {
  const xi = Math.floor(x); const yi = Math.floor(y);
  const xf = x - xi; const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf); const v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(hash(xi, yi), hash(xi + 1, yi), u), lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v);
};
export const fbm = (x: number, y: number, octaves = 4) => {
  let total = 0; let amplitude = 0.5; let frequency = 1;
  for (let i = 0; i < octaves; i += 1) { total += noise(x * frequency, y * frequency) * amplitude; amplitude *= 0.5; frequency *= 2; }
  return total;
};

// A soft round sprite, for glows, smoke and clouds.
export const softDot = (() => {
  let texture: THREE.CanvasTexture | undefined;
  return () => {
    if (texture) return texture;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const context = canvas.getContext('2d')!;
    const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.45, 'rgba(255,255,255,0.45)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 128, 128);
    texture = new THREE.CanvasTexture(canvas);
    return texture;
  };
})();

// Billows cut out of fractal noise, for clouds and smoke: solid in the middle, ragged at the
// edge, brighter where a billow faces up. Alpha is the density, the grey is the shading, and `fill` is the light that
// reaches the shaded side: none for smoke, the blue of the sky for a cloud.
const billow = (width: number, height: number, seed: number, scale: number, ragged: number, fill = [0, 0, 0]) => {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const context = canvas.getContext('2d')!;
  const density = new Float32Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const u = (x / width) * 2 - 1; const v = (y / height) * 2 - 1;
      const n = fbm((x / height) * scale + seed * 17.3, (y / height) * scale + seed * 9.1, 5);
      density[y * width + x] = 1 - Math.hypot(u, v) * 1.12 + (n - 0.5) * ragged;
    }
  }
  const image = context.createImageData(width, height);
  const above = Math.round(height * 0.07);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = y * width + x;
      const upward = density[i] - density[Math.max(0, y - above) * width + x];
      const shade = clamp(0.76 + upward * 1.1, 0.42, 1);
      const rim = 1 - smoothstep(0.8, 0.98, Math.max(Math.abs((x / width) * 2 - 1), Math.abs((y / height) * 2 - 1))); // never a hard square edge
      for (let c = 0; c < 3; c += 1) image.data[i * 4 + c] = 255 * (shade + (1 - shade) * fill[c]);
      image.data[i * 4 + 3] = 255 * smoothstep(0.08, 0.62, density[i]) * rim;
    }
  }
  context.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
};
const once = <T>(make: () => T) => { let made: T | undefined; return () => (made ??= make()); };
export const cloudPuffs = once(() => [1, 2, 3, 4].map((seed) => billow(256, 128, seed, 3.2, 1.7, [0.52, 0.56, 0.8])));
export const smokePuff = once(() => billow(128, 128, 6, 3.4, 1.1));

// A star field on a sphere, drawn as fixed-size points so stars stay pin-sharp at any zoom.
export function starField(count: number, radius: number, seed = 3) {
  const random = seeded(seed);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    const u = random() * 2 - 1; const angle = random() * Math.PI * 2; const r = Math.sqrt(1 - u * u);
    positions.set([Math.cos(angle) * r * radius, u * radius, Math.sin(angle) * r * radius], i * 3);
    const brightness = 0.35 + random() ** 3 * 0.65; const warm = random() * 0.15;
    colors.set([brightness, brightness - warm * 0.3, brightness - warm], i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const material = new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, fog: false });
  return new THREE.Points(geometry, material);
}

// A cratered surface texture, for the Moon seen from space.
export function craterTexture(width = 1024, height = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#8f8d88';
  context.fillRect(0, 0, width, height);
  const random = seeded(7);
  for (let i = 0; i < 260; i += 1) {
    const shade = 95 + random() * 70;
    context.fillStyle = `rgba(${shade},${shade},${shade - 4},0.35)`;
    context.beginPath();
    context.ellipse(random() * width, random() * height, 20 + random() * 120, 14 + random() * 70, random() * Math.PI, 0, Math.PI * 2);
    context.fill();
  }
  for (let i = 0; i < 1100; i += 1) {
    const x = random() * width; const y = random() * height; const r = random() ** 3 * 26 + 1.5;
    const shade = 80 + random() * 70;
    context.fillStyle = `rgb(${shade},${shade},${shade - 3})`;
    context.beginPath(); context.arc(x, y, r, 0, Math.PI * 2); context.fill();
    context.strokeStyle = 'rgba(225,223,216,0.4)';
    context.lineWidth = Math.max(1, r * 0.14);
    context.beginPath(); context.arc(x - r * 0.12, y - r * 0.12, r, Math.PI * 0.9, Math.PI * 1.75); context.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

// A procedural Earth: oceans, continents, ice caps and a separate cloud layer. It's half a
// million pixels of noise and not needed until the flight (and the surface only until NASA's
// map arrives), so the textures start as plain ocean and clear sky and are painted a few rows
// at a time while the browser is idle, instead of holding up the start of the journey.
const whenIdle = (work: (deadline?: IdleDeadline) => void) => ('requestIdleCallback' in window ? requestIdleCallback(work, { timeout: 500 }) : setTimeout(work, 16));
export function earthTextures(width = 1024, height = 512) {
  const surface = document.createElement('canvas');
  surface.width = width; surface.height = height;
  const clouds = document.createElement('canvas');
  clouds.width = width; clouds.height = height;
  const s = surface.getContext('2d')!; const c = clouds.getContext('2d')!;
  s.fillStyle = '#1a4a7a';
  s.fillRect(0, 0, width, height);
  const map = new THREE.CanvasTexture(surface); map.colorSpace = THREE.SRGBColorSpace;
  const cloudMap = new THREE.CanvasTexture(clouds); cloudMap.colorSpace = THREE.SRGBColorSpace;
  const land = s.createImageData(width, height); const sky = c.createImageData(width, height);
  const paintRow = (y: number) => {
    const lat = Math.abs(y / height - 0.5) * 2;
    for (let x = 0; x < width; x += 1) {
      const u = x / width * 6; const v = y / height * 3;
      const h = fbm(u + 11, v + 3, 5) + (1 - lat) * 0.06;
      const i = (y * width + x) * 4;
      let r: number; let g: number; let b: number;
      if (lat > 0.86) { r = 232; g = 238; b = 242; }
      else if (h > 0.52) {
        const dry = fbm(u * 2 + 40, v * 2, 3);
        if (dry > 0.55) { r = 176; g = 150; b = 104; } else { r = 62 + dry * 40; g = 104 + dry * 30; b = 58; }
      } else { r = 16 + h * 30; g = 52 + h * 70; b = 112 + h * 90; }
      land.data[i] = r; land.data[i + 1] = g; land.data[i + 2] = b; land.data[i + 3] = 255;
      sky.data[i] = sky.data[i + 1] = sky.data[i + 2] = 255;
      sky.data[i + 3] = smoothstep(0.5, 0.72, fbm(u * 1.7 + 5, v * 2.4 + 9, 5)) * 230;
    }
  };
  let row = 0;
  const paint = (deadline?: IdleDeadline) => {
    // As much as the idle period allows (or 8 ms when forced by the timeout), short enough
    // never to delay a frame.
    const budget = deadline && !deadline.didTimeout ? Math.max(2, deadline.timeRemaining()) : 8;
    const until = performance.now() + budget;
    while (row < height && performance.now() < until) paintRow(row++);
    if (row < height) { whenIdle(paint); return; }
    s.putImageData(land, 0, 0); c.putImageData(sky, 0, 0);
    map.needsUpdate = cloudMap.needsUpdate = true;
  };
  whenIdle(paint);
  return { map, cloudMap };
}

// A thin glowing shell, brighter at the rim, for Earth's atmosphere.
export function atmosphere(radius: number, color: THREE.ColorRepresentation, power = 3.2, strength = 1.4) {
  const material = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uPower: { value: power }, uStrength: { value: strength } },
    vertexShader: /* glsl */ `
      varying vec3 vNormal; varying vec3 vView;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vNormal = normalize(mat3(modelMatrix) * normal);
        vView = normalize(cameraPosition - world.xyz);
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uPower; uniform float uStrength;
      varying vec3 vNormal; varying vec3 vView;
      void main() {
        // Clamped at both ends: dead centre the dot can round to just over 1, and pow() of a
        // negative is not a number, which bloom then spreads into a black frame.
        float rim = pow(1.0 - clamp(dot(vNormal, vView), 0.0, 1.0), uPower);
        gl_FragColor = vec4(uColor * rim * uStrength, rim);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  });
  return new THREE.Mesh(new THREE.SphereGeometry(radius, 64, 48), material);
}

/**
 * A material maker that hands back the same material for the same plain settings (colours,
 * numbers, flags), so builders can say `box(…, '#3a3b40')` freely and identical parts still
 * share one material, which is what lets `mergeStatic` fold them into one draw call. Anything
 * with a texture gets its own. Callers must not change a shared material afterwards.
 */
export function materialMaker(roughness: number) {
  const cache = new Map<string, THREE.MeshStandardMaterial>();
  return (color: THREE.ColorRepresentation, extra: THREE.MeshStandardMaterialParameters = {}) => {
    const plain = Object.values(extra).every((value) => typeof value !== 'object' || value === null);
    if (!plain) return new THREE.MeshStandardMaterial({ color, roughness, ...extra });
    const key = `${new THREE.Color(color).getHexString()}|${JSON.stringify(extra)}`;
    let made = cache.get(key);
    if (!made) { made = new THREE.MeshStandardMaterial({ color, roughness, ...extra }); cache.set(key, made); }
    return made;
  };
}

/**
 * Bakes a group of meshes that never move into one mesh per material. Each mesh is a draw
 * call (twice with shadows), so a skyline of forty boxes with six faces' materials each costs
 * hundreds; merged it costs one per material. Multi-material meshes are split by their groups.
 * Only for parts nothing animates or toggles afterwards: the originals are removed.
 */
export function mergeStatic(group: THREE.Object3D) {
  group.updateMatrixWorld(true);
  const toLocal = group.matrixWorld.clone().invert();
  // Parts merge when they share a material and the same vertex attributes (a part without
  // texture coordinates can't join one with them).
  const buckets = new Map<string, { material: THREE.Material; parts: THREE.BufferGeometry[]; cast: boolean; receive: boolean }>();
  const sources: THREE.Mesh[] = [];
  group.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || (mesh as THREE.InstancedMesh).isInstancedMesh) return;
    sources.push(mesh);
    const matrix = toLocal.clone().multiply(mesh.matrixWorld);
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    // Work on unindexed triangles, so a group's start and count index vertices directly.
    const whole = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    const groups = Array.isArray(mesh.material) && mesh.geometry.groups.length ? mesh.geometry.groups : [{ start: 0, count: Infinity, materialIndex: 0 }];
    for (const range of groups) {
      const material = materials[range.materialIndex ?? 0];
      if (!material) continue;
      const part = new THREE.BufferGeometry();
      for (const [name, attribute] of Object.entries(whole.attributes)) {
        const size = attribute.itemSize;
        const end = Math.min(attribute.count, range.start + range.count);
        part.setAttribute(name, new THREE.BufferAttribute((attribute.array as Float32Array).slice(range.start * size, end * size), size, attribute.normalized));
      }
      part.applyMatrix4(matrix);
      // Shadow flags are part of the key, so merging never makes a part cast a shadow it didn't.
      const key = `${material.uuid}|${Object.keys(part.attributes).sort().join()}|${mesh.castShadow}${mesh.receiveShadow}`;
      const bucket = buckets.get(key) ?? { material, parts: [], cast: mesh.castShadow, receive: mesh.receiveShadow };
      bucket.parts.push(part);
      buckets.set(key, bucket);
    }
    whole.dispose();
  });
  sources.forEach((mesh) => { mesh.removeFromParent(); mesh.geometry.dispose(); });
  buckets.forEach(({ material, parts, cast, receive }) => {
    const geometry = parts.length === 1 ? parts[0] : mergeGeometries(parts);
    if (!geometry) throw new Error('mergeStatic: parts could not be merged');
    if (geometry !== parts[0]) parts.forEach((part) => part.dispose());
    const merged = new THREE.Mesh(geometry, material);
    merged.castShadow = cast;
    merged.receiveShadow = receive;
    group.add(merged);
  });
  return group;
}

// How much of the stop behind, and of the one ahead, is in the camera's framing at a share `f` of the drive between them.
export const leaving = (f: number) => 1 - smoothstep(0, 0.42, f);
export const arriving = (f: number) => smoothstep(0.58, 1, f);
