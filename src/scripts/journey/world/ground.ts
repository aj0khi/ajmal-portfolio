// The Earth terrain's surface: photographed meadow ground (grass, soil, pebbles) tinted by each
// chapter's own colours, and layered sandstone in the badlands. Both are projected from above
// and from the sides and blended by slope, so nothing smears on steep ground, and both carry
// normal maps, so low light rakes across them.
import * as THREE from 'three';
import { cloudShade, cloudShadeGlsl, noiseGlsl, noiseMap, picture, surfaceMaps } from './surfaces';
import { aloft, prairieGlsl } from './prairie';
import { strata } from './textures';
import { season, seasonGlsl } from './weather';

/** Expects vertex colours, and an `aRock` attribute: 0 grass, 1 badlands. `board` is the terrain's middle and size: seen
 *  from the air, its rim turns into the fields around it. */
export function groundMaterial(board: { centre: THREE.Vector3; width: number; depth: number }) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  const meadow = surfaceMaps('meadow'); const gravel = surfaceMaps('gravel');
  const uniforms = {
    noiseMap, uSeason: season, uCloudShade: cloudShade, uAloft: aloft, uBoard: { value: new THREE.Vector4(board.centre.x, board.centre.z, board.width, board.depth) },
    uMeadow: { value: meadow.map }, uMeadowN: { value: meadow.normalMap }, uGravel: { value: gravel.map }, uGravelN: { value: gravel.normalMap },
    uRock: { value: picture('surfaces/rock', true) }, uRockN: { value: picture('surfaces/rock-n', false) }, uStrata: { value: strata() }
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aRock;\nvarying float vRock;\nvarying vec3 vGround;\nvarying vec3 vUpright;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRock = aRock;\nvGround = (modelMatrix * vec4(position, 1.0)).xyz;\nvUpright = mat3(modelMatrix) * normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        uniform sampler2D uMeadow, uMeadowN, uGravel, uGravelN, uRock, uRockN, uStrata;
        uniform vec4 uBoard; varying float vRock; varying vec3 vGround; varying vec3 vUpright;
        ${noiseGlsl}
        ${seasonGlsl}
        ${cloudShadeGlsl}
        ${prairieGlsl}
        vec3 dGx, dGy; // how the ground position changes across a pixel, for lookups inside branches
        vec4 look(sampler2D map, vec2 at, vec2 dx, vec2 dy, float tile) { return textureGrad(map, at / tile, dx / tile, dy / tile); }
        // From above, and from each side only where the slope lets that side show.
        vec3 across(sampler2D map, float tile, vec3 blend) {
          vec3 sum = look(map, vGround.xz, dGx.xz, dGy.xz, tile).rgb * blend.y;
          if (blend.x > 0.02) sum += look(map, vGround.zy, dGx.zy, dGy.zy, tile).rgb * blend.x;
          if (blend.z > 0.02) sum += look(map, vGround.xy, dGx.xy, dGy.xy, tile).rgb * blend.z;
          return sum / (blend.y + (blend.x > 0.02 ? blend.x : 0.0) + (blend.z > 0.02 ? blend.z : 0.0));
        }`)
      .replace('#include <map_fragment>', /* glsl */ `
        vec3 upright = normalize(vUpright);
        vec3 blend = pow(abs(upright), vec3(5.0));
        blend /= blend.x + blend.y + blend.z;
        dGx = dFdx(vGround); dGy = dFdy(vGround);
        float broad = 0.78 + 0.44 * fbm3(vGround.xz * 0.035 + 7.0);
        vec3 lawn = vec3(0.0); vec3 stone = vec3(0.0);
        if (vRock < 0.99) {
        // Two sizes of the same photograph, mixed in drifting patches, hide the tiling.
        float drift = smoothstep(0.35, 0.65, fbm3(vGround.xz * 0.09));
        vec3 turf = mix(across(uMeadow, 2.6, blend), across(uMeadow, 7.3, blend), 0.25 + 0.5 * drift);
        float light = dot(turf, vec3(0.3, 0.59, 0.11)) / 0.085;
        lawn = mix(diffuseColor.rgb * light * 0.8, turf * 1.15, 0.36) * broad;
        // The same clumps and dry patches the blades take their colour from (foliage.ts), so a field reads as one.
        { float straw = smoothstep(0.45, 0.95, textureLod(noiseMap, vGround.xz * 0.0043, 0.0).r * 0.6 + textureLod(noiseMap, vGround.xz * 0.00036 + 0.31, 0.0).r * 0.5); vec3 tinted = lawn * vColor.rgb; lawn = mix(lawn, tinted.g * vec3(1.18, 0.96, 0.46) / max(vColor.rgb, vec3(0.05)), straw * 0.32); }
        // Past the blades a field still has clumps in it: tufts a pace across, and broad drifts where it grows thicker. Gone before they'd shimmer.
        { float fine = 1.0 - smoothstep(0.12, 0.55, length(dGx.xz) + length(dGy.xz)); float tufts = vnoise(vGround.xz * 1.9 + 5.0) * 0.6 + vnoise(vGround.xz * 4.3) * 0.4; float drifts = fbm3(vGround.xz * 0.21 + 17.0);
          lawn *= 1.0 + (tufts - 0.5) * 0.62 * fine + (drifts - 0.5) * 0.34; lawn.r *= 1.0 + (drifts - 0.5) * 0.3; }
        // Where a hill gets steep the turf breaks: grey ledges through the green, darker grass and
        // heather in the hollows between.
        float steep = 1.0 - upright.y;
        if (steep > 0.12) {
          vec3 bare = 1.0 / max(vColor.rgb, vec3(0.05)); float tear = fbm3(vec2(vGround.x + vGround.z * 0.6, vGround.y * 2.6) * 0.16); float fray = fbm3(vGround.xz * 0.42 + vGround.y * 0.3);
          float ledge = smoothstep(0.5, 0.6, tear * 0.72 + fray * 0.3 + (steep - 0.3) * 0.45) * smoothstep(0.16, 0.3, steep);
          lawn *= mix(1.0, 0.62 + 0.7 * fray, smoothstep(0.12, 0.3, steep));
          lawn = mix(lawn, bare * vec3(0.19, 0.135, 0.12) * light, 0.45 * smoothstep(0.6, 0.72, fbm3(vGround.xz * 0.2 + 31.0)) * smoothstep(0.14, 0.26, steep));
          if (ledge > 0.01) { float grain = across(uRock, 7.0, blend).r / 0.42; lawn = mix(lawn, bare * vec3(0.27, 0.25, 0.235) * grain * (0.7 + 0.6 * fray), ledge); }
        }
        if (abs(uSeason.z) > 0.0) {
          vec3 undo = 1.0 / max(vColor.rgb, vec3(0.05)); // the vertex colours are multiplied in after this
          float here = seasonNear(vGround.xz); float lie = fbm3(vGround.xz * 0.6);
          lawn = mix(lawn, undo * vec3(0.8, 0.84, 0.92) * (0.86 + 0.2 * lie), here * smoothstep(0.0, 0.35, max(uSeason.z, 0.0) * 1.35 - (1.0 - lie)) * smoothstep(0.5, 0.8, upright.y));
          lawn = mix(lawn, undo * vec3(0.4, 0.28, 0.1) * light * 0.75, here * max(-uSeason.z, 0.0) * 0.85);
        }
        }
        if (vRock > 0.01) {
        // Badlands: gritty ground, and on the faces the beds, coloured by height.
        vec3 grit = across(uGravel, 3.4, blend);
        float gritLight = dot(grit, vec3(0.3, 0.59, 0.11)) / 0.23;
        float bed = vGround.y + sin(vGround.x * 0.045 + vGround.z * 0.03) * 1.6 + sin(vGround.z * 0.13 - vGround.x * 0.09) * 0.5 + (fbm2(vGround.xz * 0.35) - 0.5) * 0.9;
        float cliff = smoothstep(0.1, 0.38, 1.0 - upright.y) * smoothstep(0.6, 3.0, vGround.y);
        stone = mix(diffuseColor.rgb, texture2D(uStrata, vec2(0.5, bed / 36.0)).rgb, cliff * 0.86); stone = mix(vec3(dot(stone, vec3(0.3, 0.59, 0.11))), stone, 1.0 - 0.17 * cliff);
        // Two scales of the same cliff face, traded in broad drifts, so no patch is seen twice.
        float face = 0.0;
        if (cliff > 0.01) {
          vec3 far_ = across(uRock, 23.0, blend); vec3 near_ = across(uRock, 6.1, blend);
          face = mix(far_.r, near_.r, 0.3 + 0.4 * fbm3(vGround.xz * 0.05 + vGround.y * 0.07)) / 0.42;
          face = mix(1.0, face, 0.62) * (0.88 + 0.24 * fbm3(vec2(vGround.x + vGround.z, vGround.y * 3.0) * 0.12));
        }
        stone *= mix(vec3(gritLight), vec3(face), cliff) * broad;
        }
        diffuseColor.rgb = mix(lawn, stone, vRock);
        if (uAloft > 0.0) { vec2 out_ = abs(vGround.xz - uBoard.xy) / uBoard.zw; float rim = smoothstep(0.33, 0.44, max(out_.x, out_.y) + (vnoise(vGround.xz * 0.03) - 0.5) * 0.09) * uAloft; if (rim > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, prairie(vGround.xz, length(dGx.xz) + length(dGy.xz)) / max(vColor.rgb, vec3(0.05)), rim); }
        diffuseColor.rgb *= underCloud(vGround.xz);`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        {
          // The maps' slopes, laid along the world axes each projection uses.
          vec2 top = vec2(0.0); vec2 sideX = vec2(0.0); vec2 sideZ = vec2(0.0);
          if (vRock < 0.99) top += look(uMeadowN, vGround.xz, dGx.xz, dGy.xz, 2.6).xy * (1.0 - vRock);
          if (vRock > 0.01) top += look(uGravelN, vGround.xz, dGx.xz, dGy.xz, 3.4).xy * vRock;
          top = top * 2.0 - 1.0;
          if (blend.x > 0.02) sideX = (look(uRockN, vGround.zy, dGx.zy, dGy.zy, 7.5).xy * 2.0 - 1.0) * 1.5;
          if (blend.z > 0.02) sideZ = (look(uRockN, vGround.xy, dGx.xy, dGy.xy, 7.5).xy * 2.0 - 1.0) * 1.5;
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
    shader.uniforms.uWet = wet; shader.uniforms.noiseMap = noiseMap; shader.uniforms.uCloudShade = cloudShade;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRoad;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoad = vec3((modelMatrix * vec4(position, 1.0)).xz, uv.x);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        uniform float uWet; varying vec3 vRoad;
        ${noiseGlsl}
        ${cloudShadeGlsl}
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
        float crack = 0.0;
        if (worn > 0.5) {
          vec2 bent = vRoad.xy + (vec2(fbm3(vRoad.xy * 1.3), fbm3(vRoad.yx * 1.3 + 5.0)) - 0.5) * 1.1;
          crack = (1.0 - smoothstep(0.004, 0.022, cracks(bent * 0.42))) * smoothstep(0.5, 0.66, worn);
        }
        float patched = smoothstep(0.66, 0.675, vnoise(vRoad.xy * 0.13 + 3.0));
        // Aged asphalt: pale grey, darker where tyres polish it, one shade off where it was patched.
        vec3 plain = textureLod(map, vMapUv, 9.0).rgb; diffuseColor.rgb = mix(plain, diffuseColor.rgb, 0.42); diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.333))), diffuseColor.rgb, 0.4) * 0.82 * (0.93 + worn * 0.16) * (1.0 - tracks * 0.13) * (1.0 - patched * 0.16) * (1.0 - crack * 0.6);
        damp = uWet * smoothstep(0.47, 0.66, fbm2(vRoad.xy * 0.42 + 11.0) + tracks * 0.05);
        diffuseColor.rgb *= (1.0 - damp * 0.45) * underCloud(vRoad.xy);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(clamp(roughnessFactor + 0.14 - tracks * 0.1, 0.0, 1.0), 0.17, damp);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nonPerturbedNormal, damp * 0.93));');
  };
  return { material, wet };
}

// Paint scuffed thin by tyres, and gravel that thins out raggedly into the grass.
export function wornPaint(color: string) {
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.75, transparent: true, depthWrite: false });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.noiseMap = noiseMap;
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
    shader.uniforms.noiseMap = noiseMap;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = vec3((modelMatrix * vec4(position, 1.0)).xz, uv.x);');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt;\n${noiseGlsl}`)
      .replace('#include <map_fragment>', '#include <map_fragment>\nfloat out_ = abs(vAt.z - 0.5) * 2.0;\ndiffuseColor.a = 1.0 - smoothstep(0.35, 0.75, out_ + (fbm2(vAt.xy * 2.2) - 0.5) * 0.9);');
  };
  return material;
}
