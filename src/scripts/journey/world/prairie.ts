// The prairie past the board, as the climbing rocket sees it. Alberta is surveyed in square quarter sections, so from
// the air it's a patchwork: each square its own crop, some ploughed in strips against the wind, some watered by a
// turning arm that leaves a green circle, and coulees wandering through all of it. None of it is drawn from the road.
import * as THREE from 'three';
import { cloudShade, cloudShadeGlsl, noiseGlsl, noiseMap } from './surfaces';

/** How far up the eye is: 0 at road height, 1 from about 130 metres. */
export const aloft = { value: 0 };

/** Wants `noiseGlsl` before it. The ground's own colour at a spot, where a pixel covers `px` metres. */
export const prairieGlsl = /* glsl */ `
  uniform float uAloft;
  vec3 crop(float pick) {
    return pick < 0.22 ? vec3(0.450, 0.318, 0.118) : pick < 0.42 ? vec3(0.168, 0.226, 0.066) : pick < 0.56 ? vec3(0.092, 0.152, 0.050) // wheat, hay, alfalfa
      : pick < 0.74 ? vec3(0.352, 0.268, 0.134) : pick < 0.87 ? vec3(0.186, 0.130, 0.084) : pick < 0.93 ? vec3(0.470, 0.385, 0.080) : vec3(0.250, 0.232, 0.106); // stubble, ploughed, canola, rough pasture
  }
  vec3 prairie(vec2 at, float px) {
    const float SIDE = 122.0; vec2 grid = mat2(0.985, 0.174, -0.174, 0.985) * at / SIDE; vec2 cell = floor(grid); vec2 spot = grid - cell; float soft = px / SIDE;
    float kind = hash21(cell + 91.0); float other = hash21(cell + 17.0); vec2 rows = hash21(cell + 63.0) < 0.5 ? spot : spot.yx; vec3 tone = crop(hash21(cell + 40.0));
    if (kind < 0.26) tone = mix(tone, crop(other), smoothstep(-soft * 6.0 - 0.01, soft * 6.0 + 0.01, abs(fract(rows.x * 4.0) - 0.5) - 0.25));
    else if (kind < 0.46) tone = mix(tone, crop(other), smoothstep(-soft, soft + 0.001, rows.x - 0.5));
    else if (kind > 0.74) tone = mix(crop(0.26 + other * 0.28), vec3(0.345, 0.270, 0.140), smoothstep(-soft, soft + 0.001, length(spot - 0.5) - 0.455));
    tone *= 0.76 + 0.48 * fbm3(at * 0.034 + cell * 3.1); tone *= 1.0 + 0.09 * sin(rows.x * 230.0) * (1.0 - smoothstep(0.4, 1.4, px));
    // Fences, a gravel road down every second line, and a few shelterbelts of trees.
    vec2 off = (0.5 - abs(spot - 0.5)) * SIDE; float fence = min(off.x, off.y); vec2 lane = abs(mod(grid + 1.0, 2.0) - 1.0) * SIDE; float gravel = min(lane.x, lane.y);
    tone = mix(tone, vec3(0.130, 0.140, 0.060), (1.0 - smoothstep(1.1, 1.8 + px, fence)) * min(1.0, 2.2 / (px + 1.0)) * 0.7);
    tone = mix(tone, vec3(0.400, 0.345, 0.262), (1.0 - smoothstep(1.7, 2.4 + px, gravel)) * min(1.0, 3.4 / (px + 1.0)));
    if (other > 0.62) tone = mix(tone, vec3(0.030, 0.052, 0.026), smoothstep(3.0, 6.0, rows.x * SIDE + vnoise(at * 0.31) * 3.0) * (1.0 - smoothstep(8.5, 11.5, rows.x * SIDE + vnoise(at * 0.27 + 9.0) * 4.0)) * smoothstep(0.34, 0.46, fbm3(vec2(rows.y * 9.0, cell.x * 7.3 + cell.y))) * (1.0 - smoothstep(6.0, 16.0, px)));
    // Coulees: brown grass on their sides, brush along the bottom.
    float fold = abs(fbm3(at * 0.0037 + 21.0) - 0.5) + (vnoise(at * 0.06) - 0.5) * 0.012; float side = vnoise(at * 0.13 + 3.0);
    tone = mix(tone, vec3(0.205, 0.170, 0.088) * (0.7 + 0.6 * side), 1.0 - smoothstep(0.020, 0.034, fold)); tone = mix(tone, vec3(0.048, 0.074, 0.034) * (0.6 + 0.8 * side), 1.0 - smoothstep(0.004, 0.011, fold));
    return mix(tone, vec3(0.262, 0.226, 0.104), smoothstep(24.0, 110.0, px)); // too far to tell one field from the next
  }`;

/** The sheet of land out to the horizon. `map` gives it grain from the road. */
export function prairieMaterial(color: string, map: THREE.Texture) {
  const material = new THREE.MeshStandardMaterial({ color, map, roughness: 1 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { noiseMap, uAloft: aloft, uCloudShade: cloudShade });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPlain;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlain = (modelMatrix * vec4(position, 1.0)).xz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vPlain;\n${noiseGlsl}\n${cloudShadeGlsl}\n${prairieGlsl}`)
      .replace('#include <map_fragment>', '#include <map_fragment>\n{ float px = length(dFdx(vPlain)) + length(dFdy(vPlain)); if (uAloft > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, prairie(vPlain, px) * underCloud(vPlain), uAloft); }');
  };
  return material;
}
