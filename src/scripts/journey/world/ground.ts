// The Earth terrain's surface: photographed meadow ground (grass, soil, pebbles) tinted by each
// chapter's own colours, and layered sandstone in the badlands. Both are projected from above
// and from the sides and blended by slope, so nothing smears on steep ground, and both carry
// normal maps, so low light rakes across them.
import * as THREE from 'three';
import { noiseGlsl, surfaceMaps } from './surfaces';
import { sandstone, strata } from './textures';

/** Expects vertex colours, and an `aRock` attribute: 0 grass, 1 badlands. */
export function groundMaterial() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  const meadow = surfaceMaps('meadow'); const gravel = surfaceMaps('gravel');
  const uniforms = {
    uMeadow: { value: meadow.map }, uMeadowN: { value: meadow.normalMap }, uGravel: { value: gravel.map }, uGravelN: { value: gravel.normalMap },
    uRock: { value: sandstone() }, uStrata: { value: strata() }
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aRock;\nvarying float vRock;\nvarying vec3 vGround;\nvarying vec3 vUpright;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRock = aRock;\nvGround = (modelMatrix * vec4(position, 1.0)).xyz;\nvUpright = mat3(modelMatrix) * normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        uniform sampler2D uMeadow, uMeadowN, uGravel, uGravelN, uRock, uStrata;
        varying float vRock; varying vec3 vGround; varying vec3 vUpright;
        ${noiseGlsl}
        vec3 across(sampler2D map, float tile, vec3 blend) {
          return texture2D(map, vGround.xz / tile).rgb * blend.y + texture2D(map, vGround.zy / tile).rgb * blend.x + texture2D(map, vGround.xy / tile).rgb * blend.z;
        }`)
      .replace('#include <map_fragment>', /* glsl */ `
        vec3 upright = normalize(vUpright);
        vec3 blend = pow(abs(upright), vec3(5.0));
        blend /= blend.x + blend.y + blend.z;
        // Two sizes of the same photograph, mixed in drifting patches, hide the tiling.
        float drift = smoothstep(0.35, 0.65, fbm2(vGround.xz * 0.09));
        vec3 turf = mix(across(uMeadow, 2.6, blend), across(uMeadow, 7.3, blend), 0.25 + 0.5 * drift);
        float light = dot(turf, vec3(0.3, 0.59, 0.11)) / 0.085;
        float broad = 0.78 + 0.44 * fbm2(vGround.xz * 0.035 + 7.0);
        vec3 lawn = mix(diffuseColor.rgb * light * 0.8, turf * 1.15, 0.38) * broad;
        // Badlands: gritty ground, and on the faces the beds, coloured by height.
        vec3 grit = across(uGravel, 3.4, blend);
        float gritLight = dot(grit, vec3(0.3, 0.59, 0.11)) / 0.23;
        float bed = vGround.y + sin(vGround.x * 0.045 + vGround.z * 0.03) * 1.6 + sin(vGround.z * 0.13 - vGround.x * 0.09) * 0.5 + (fbm2(vGround.xz * 0.35) - 0.5) * 0.9;
        float cliff = smoothstep(0.1, 0.38, 1.0 - upright.y) * smoothstep(0.6, 3.0, vGround.y);
        vec3 stone = mix(diffuseColor.rgb, texture2D(uStrata, vec2(0.5, bed / 36.0)).rgb, cliff * 0.8);
        stone *= mix(vec3(gritLight), across(uRock, 9.0, blend) * mix(1.0, gritLight, 0.45), cliff) * broad;
        diffuseColor.rgb = mix(lawn, stone, vRock);`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        {
          // The maps' slopes, laid along the world axes each projection uses.
          vec2 top = mix(texture2D(uMeadowN, vGround.xz / 2.6).xy, texture2D(uGravelN, vGround.xz / 3.4).xy, vRock) * 2.0 - 1.0;
          vec2 sideX = texture2D(uGravelN, vGround.zy / 3.4).xy * 2.0 - 1.0;
          vec2 sideZ = texture2D(uGravelN, vGround.xy / 3.4).xy * 2.0 - 1.0;
          vec3 slope = vec3(top.x, 0.0, top.y) * blend.y + vec3(0.0, sideX.y, sideX.x) * blend.x + vec3(sideZ.x, sideZ.y, 0.0) * blend.z;
          float near = 1.0 - smoothstep(30.0, 140.0, length(vViewPosition));
          normal = normalize((viewMatrix * vec4(normalize(normalize(vUpright) + slope * mix(0.35, 1.0, near)), 0.0)).xyz);
        }`);
  };
  return material;
}

// Asphalt that has been driven on: polished wheel tracks, patches, a web of cracks, and, before
// dawn, damp stretches that mirror the lamps. `uWet` (0..1) is how damp.
export function roadMaterial() {
  const { map, normalMap, arm } = surfaceMaps('asphalt');
  const material = new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap: arm, normalScale: new THREE.Vector2(0.7, 0.7) });
  const wet = { value: 1 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWet = wet;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRoad;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoad = vec3((modelMatrix * vec4(position, 1.0)).xz, uv.x);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        uniform float uWet; varying vec3 vRoad;
        ${noiseGlsl}
        // Distance to the nearest edge between random cells: a cracked-slab pattern.
        float cracks(vec2 p) {
          vec2 cell = floor(p); vec2 f = fract(p); float a = 8.0; float b = 8.0;
          for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
            vec2 g = vec2(float(x), float(y)); vec2 o = vec2(hash21(cell + g), hash21(cell + g + 19.7));
            float d = length(g + o - f); if (d < a) { b = a; a = d; } else if (d < b) b = d;
          }
          return b - a;
        }
        float damp;`)
      .replace('#include <map_fragment>', /* glsl */ `#include <map_fragment>
        float lane = vRoad.z; // 0..1 across the road (in tiles of the map: two)
        float tracks = 0.0;
        for (int k = 0; k < 4; k++) { float c = k == 0 ? 0.3 : k == 1 ? 0.76 : k == 2 ? 1.24 : 1.7; tracks += exp(-pow((lane - c) / 0.09, 2.0)); }
        float worn = fbm2(vRoad.xy * 0.25);
        vec2 bent = vRoad.xy + (vec2(fbm2(vRoad.xy * 1.3), fbm2(vRoad.yx * 1.3 + 5.0)) - 0.5) * 1.1;
        float crack = (1.0 - smoothstep(0.004, 0.022, cracks(bent * 0.42))) * smoothstep(0.5, 0.66, worn);
        float patched = smoothstep(0.66, 0.675, vnoise(vRoad.xy * 0.13 + 3.0));
        diffuseColor.rgb *= 0.52 * (0.8 + worn * 0.45) * (1.0 - tracks * 0.16) * (1.0 - patched * 0.34) * (1.0 - crack * 0.75);
        damp = uWet * smoothstep(0.47, 0.66, fbm2(vRoad.xy * 0.42 + 11.0) + tracks * 0.05);
        diffuseColor.rgb *= 1.0 - damp * 0.45;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(clamp(roughnessFactor - tracks * 0.1, 0.0, 1.0), 0.09, damp);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nonPerturbedNormal, damp * 0.93));');
  };
  return { material, wet };
}

// Paint scuffed thin by tyres, and gravel that thins out raggedly into the grass.
export function wornPaint(color: string) {
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.75, transparent: true, depthWrite: false });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.0)).xz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vAt;\n${noiseGlsl}`)
      .replace('#include <map_fragment>', 'diffuseColor.a = 0.92 - 0.75 * smoothstep(0.42, 0.72, fbm2(vAt * 7.0) * 0.6 + fbm2(vAt * 0.6) * 0.45);\ndiffuseColor.rgb *= 0.75 + 0.3 * vnoise(vAt * 3.0);');
  };
  return material;
}
export function shoulderMaterial() {
  const { map, normalMap, arm } = surfaceMaps('gravel');
  const material = new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap: arm, roughness: 1, color: '#a39d92', transparent: true, depthWrite: false });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = vec3((modelMatrix * vec4(position, 1.0)).xz, uv.x);');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt;\n${noiseGlsl}`)
      .replace('#include <map_fragment>', '#include <map_fragment>\nfloat out_ = abs(vAt.z - 0.5) * 2.0;\ndiffuseColor.a = 1.0 - smoothstep(0.35, 0.75, out_ + (fbm2(vAt.xy * 2.2) - 0.5) * 0.9);');
  };
  return material;
}
