// What stands on the skyline, far past the board: the Rockies, running from the north-west round to the
// south so that every view down the road ends at the mountains, and a few buttes out beyond the badlands.
import * as THREE from 'three';
import { air } from '../look';
import { fbm, smoothstep } from '../util';
import { mesaAt, type Mesa } from './route';
import { noiseGlsl, noiseMap } from './surfaces';

// The crest of the range, from the north-west round to the south-east.
const CREST = [[-960, 560], [-930, 160], [-930, -240], [-920, -640], [-810, -1000], [-520, -1250], [-120, -1360], [320, -1360], [740, -1250], [1080, -1040]].map(([x, z]) => new THREE.Vector3(x, 0, z));
const PIECE = 60; // drawn in pieces, so only the ones in view cost anything
/** `far` stands the same crest further out, `tall` scales it, and `air` is how much haze lies in front of it. */
interface Range { far: number; tall: number; half: number; along: number; across: number; air: number }

function rockies(scene: THREE.Scene, { far, tall, half: HALF, along: ALONG, across: ACROSS, air: thick }: Range) {
  const curve = new THREE.CatmullRomCurve3(CREST.map(({ x, z }) => new THREE.Vector3(x * far, 0, (z + 340) * far - 340)), false, 'centripetal'); const line = curve.getSpacedPoints(ALONG); const way = new THREE.Vector3();
  const position: number[] = []; const high: number[] = []; const color: number[] = []; const index: number[] = [];
  const ridged = (x: number, z: number) => { let sum = 0; let amp = 0.55; let f = 0.0055; let carry = 1; for (let o = 0; o < 6; o += 1) { const n = 1 - Math.abs(fbm(x * f + 31 + o * 7, z * f + 11, 1) * 2 - 1); sum += n * n * amp * carry; carry = Math.min(1, n * 1.4); amp *= 0.5; f *= 2.1; } return sum; };
  for (let i = 0; i <= ALONG; i += 1) {
    const s = i / ALONG; way.subVectors(line[Math.min(ALONG, i + 1)], line[Math.max(0, i - 1)]).normalize();
    // Highest in the west, lower and further off to the south, and gone by the south-east.
    const size = (0.74 - 0.26 * smoothstep(0.34, 0.6, s)) * (1 - smoothstep(0.84, 1, s)) * smoothstep(0, 0.06, s);
    for (let j = 0; j <= ACROSS; j += 1) {
      const v = (j / ACROSS) * 2 - 1; const x = line[i].x + way.z * v * HALF; const z = line[i].z - way.x * v * HALF;
      // A front range, lower, with the main one standing behind it. The far side is never seen.
      const front = Math.max(0, 1 - ((v - 0.42) / 0.5) ** 2) * 0.6; const main = Math.max(0, 1 - Math.abs((v + 0.2) / 0.8) ** 2.2);
      const y = Math.max(front, main) * (60 + ridged(x, z) * 390); high.push(y); position.push(x, y * size * tall - 14, z);
      const n = fbm(x * 0.05, z * 0.05, 3); color.push(smoothstep(45, 95, y + n * 40), smoothstep(58, 112, y + (n - 0.5) * 70), n);
      if (i < ALONG && j < ACROSS) { const a = i * (ACROSS + 1) + j; const b = a + ACROSS + 1; index.push(a, a + 1, b, b, a + 1, b + 1); }
    }
  }
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); geometry.setAttribute('aHigh', new THREE.Float32BufferAttribute(high, 1)); geometry.setAttribute('aCover', new THREE.Float32BufferAttribute(color, 3)); geometry.setIndex(index); geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ roughness: 1, fog: false }); material.customProgramCacheKey = () => `range ${thick}`;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { noiseMap, uWarm: { value: air.warm }, uCool: { value: scene.fog!.color }, uSide: { value: air.side } });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float aHigh; attribute vec3 aCover; varying vec3 vCrag, vCover, vStands;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCrag = vec3(position.x, aHigh, position.z); vCover = aCover; vStands = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform vec3 uWarm, uCool, uSide; varying vec3 vCrag, vCover, vStands;\n${noiseGlsl}\nfloat white; float cragAt(vec3 p) { return fbm3(vec2((p.x + p.z) * 0.085, p.y * 0.022) + 3.0) * 0.64 + fbm2(p.xz * 0.1 + p.y * 0.06) * 0.36; }`)
      // Crags finer than the mesh: gullies running down the faces, thrust beds across them, and
      // snow that holds in the hollows and slides off the ribs. Pine up to the tree line.
      .replace('#include <map_fragment>', /* glsl */ `
        float gully = fbm3(vec2((vCrag.x + vCrag.z) * 0.085, vCrag.y * 0.022) + 3.0); float beds = vnoise(vec2(vCrag.y * 0.1 + fbm3(vCrag.xz * 0.02) * 5.0, (vCrag.x + vCrag.z) * 0.012)); float grain = fbm2(vCrag.xz * 0.1 + vCrag.y * 0.06);
        float chips = vnoise(vec2((vCrag.x + vCrag.z) * 0.31 + grain * 2.0, vCrag.y * 0.13)); float crag = gully * 0.52 + beds * 0.15 + grain * 0.27 + chips * 0.16;
        vec3 stone = mix(vec3(0.11, 0.125, 0.165), vec3(0.32, 0.31, 0.32), grain) * (0.75 + beds * 0.5);
        vec3 pine = vec3(0.036, 0.062, 0.045) * (0.7 + grain * 0.7);
        diffuseColor.rgb = mix(pine, stone, smoothstep(0.25, 0.75, vCover.r + (crag - 0.5) * 0.9));
        float hold = 0.60 - 0.17 * clamp((vCrag.y - 70.0) / 190.0, 0.0, 1.0); // even near the top the ribs stay bare
        white = smoothstep(hold - 0.05, hold + 0.05, crag) * smoothstep(0.05, 0.5, vCover.g + (grain - 0.4) * 0.6);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.90, 0.93, 0.98), white);`)
      // Snow is the brightest thing on the skyline, and in shade it still takes light from the whole sky.
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#if defined( RE_IndirectDiffuse )\n\tiblIrradiance *= mix( vec3( 1.1 ), vec3( 1.25, 1.55, 2.0 ), white );\n#endif')
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        // The slope of those crags, measured across three metres of mountain: from pixel to pixel it would alias.
        { float here = cragAt(vCrag); vec3 slope = vec3(cragAt(vCrag + vec3(3.0, 0.0, 0.0)), cragAt(vCrag + vec3(0.0, 3.0, 0.0)), cragAt(vCrag + vec3(0.0, 0.0, 3.0))) - here;
          vec3 out_ = (vec4(normal, 0.0) * viewMatrix).xyz; slope -= out_ * dot(slope, out_); normal = normalize((viewMatrix * vec4(normalize(out_ - slope * 5.2), 0.0)).xyz); }`)
      // Far enough off to be blue with air, thicker toward the foot. The same two-sided haze as the sky's rim (sky.ts).
      .replace('#include <opaque_fragment>', /* glsl */ `
        { vec2 way = normalize(vStands.xz - cameraPosition.xz); vec3 rim = mix(uCool, uWarm, smoothstep(-0.55, 0.8, dot(way, uSide.xz)));
          outgoingLight = mix(outgoingLight * (1.0 + 0.4 * white), rim, ${thick.toFixed(2)} + 0.42 * (1.0 - smoothstep(0.0, 170.0, vCrag.y))); }
        #include <opaque_fragment>`);
  };
  const row = ACROSS + 1; const local: number[] = []; for (let i = 0; i < PIECE; i += 1) for (let j = 0; j < ACROSS; j += 1) { const a = i * row + j; const b = a + row; local.push(a, a + 1, b, b, a + 1, b + 1); }
  for (let from = 0; from < ALONG; from += PIECE) {
    const piece = new THREE.BufferGeometry(); Object.entries(geometry.attributes).forEach(([name, attribute]) => { const size = attribute.itemSize; piece.setAttribute(name, new THREE.BufferAttribute((attribute.array as Float32Array).slice(from * row * size, (from + PIECE + 1) * row * size), size)); });
    piece.setIndex(local); const mesh = new THREE.Mesh(piece, material); mesh.matrixAutoUpdate = false; scene.add(mesh);
  }
}

/** Buttes on the plain past the board: [x, z, half-width, height]. Too far off for the ground's own material, so their layers are painted on.
 *  They're shaped to be seen from the road, so the caller takes them away once the eye is well above it. */
function buttes(scene: THREE.Scene, spots: [number, number, number, number][], paint: { grass: THREE.Color; dry: THREE.Color }) {
  const group = new THREE.Group(); const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }); const tint = new THREE.Color(); const beds = ['#a8512f', '#cf9068', '#b7603a', '#e0b48c', '#9c4a2c', '#c67c50', '#d9a57c'].map((c) => new THREE.Color(c));
  spots.forEach(([X, Z, wide, height], k) => {
    const mesa: Mesa = { x: X, z: Z, wide, deep: wide * 0.72, height, turn: k * 1.3 }; const RINGS = 40; const TURNS = 96; const p: number[] = []; const c: number[] = []; const index: number[] = [];
    for (let i = 0; i <= RINGS; i += 1) for (let j = 0; j <= TURNS; j += 1) {
      const r = (i / RINGS) ** 0.8 * wide * 2; const a = (j / TURNS) * Math.PI * 2; const x = X + Math.cos(a) * r; const z = Z + Math.sin(a) * r; const tall = mesaAt(mesa, x, z); const y = height * tall + (fbm(x * 0.05, z * 0.05, 2) - 0.45) * 2.4 * Math.min(1, tall * 4) - 0.6;
      const bed = (y + fbm(x * 0.02, z * 0.02, 2) * 5) / 3.1; const n = Math.floor(bed); const blend = smoothstep(0.7, 1, bed - n); const at = (q: number) => beds[((q % beds.length) + beds.length) % beds.length];
      tint.copy(paint.grass).lerp(paint.dry, fbm(x * 0.03 + 9, z * 0.03, 3)); const layered = at(n).clone().lerp(at(n + 1), blend); tint.lerp(layered, smoothstep(0.06, 0.4, tall + (fbm(x * 0.06, z * 0.06, 2) - 0.45) * 0.16) * (1 - smoothstep(0.93, 0.98, tall))); p.push(x, y, z); c.push(tint.r, tint.g, tint.b);
      if (i < RINGS && j < TURNS) { const q = i * (TURNS + 1) + j; const o = q + TURNS + 1; index.push(q, q + 1, o, o, q + 1, o + 1); }
    }
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geometry.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); geometry.setIndex(index); geometry.computeVertexNormals();
    group.add(new THREE.Mesh(geometry, material));
  });
  scene.add(group); return group;
}

export function createHorizon(scene: THREE.Scene, paint: { grass: THREE.Color; dry: THREE.Color }) {
  rockies(scene, { far: 1, tall: 1, half: 270, along: 480, across: 46, air: 0.17 });
  rockies(scene, { far: 1.95, tall: 1.75, half: 520, along: 420, across: 24, air: 0.42 }); // the next range back, paler, through the gaps in the first
  return buttes(scene, [[176, -838, 58, 44], [72, -905, 46, 36], [330, -760, 74, 52], [-196, -842, 62, 40], [-64, -950, 40, 30]], paint);
}
