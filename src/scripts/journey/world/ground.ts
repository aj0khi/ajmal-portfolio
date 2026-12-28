// The Earth terrain's surface. One flat texture draped from above smears into streaks on steep
// ground, so this projects the detail from the top or from either side, whichever way each facet
// faces. In the badlands the steep faces also show their rock layers, coloured per
// pixel by height, so the bands stay crisp however coarse the mesh is.
import * as THREE from 'three';
import { groundDetail, regolith, sandstone, strata } from './textures';

/** Expects vertex colours, and an `aRock` attribute: 0 grass, 1 badlands. */
export function groundMaterial() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 });
  const maps = [groundDetail(), regolith(), sandstone()];
  maps.forEach((map) => { map.anisotropy = 4; });
  const [grass, sand, rock] = maps;
  const uniforms = { uGround: { value: grass }, uSand: { value: sand }, uRock: { value: rock }, uStrata: { value: strata() } };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aRock;\nvarying float vRock;\nvarying vec3 vGround;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRock = aRock;\nvGround = (modelMatrix * vec4(position, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        uniform sampler2D uGround; uniform sampler2D uSand; uniform sampler2D uRock; uniform sampler2D uStrata;
        varying float vRock; varying vec3 vGround;`)
      .replace('#include <map_fragment>', /* glsl */ `
        vec3 facet = abs(normalize(cross(dFdx(vGround), dFdy(vGround))));
        // Each facet is flat, so it takes the one projection it faces most squarely: no
        // stretching, no visible seams beyond the facet's own edges, and one lookup, not three.
        vec2 flatOn = facet.y > max(facet.x, facet.z) * 0.8 ? vGround.xz : (facet.x > facet.z ? vGround.zy : vGround.xy);
        bool side = facet.y <= max(facet.x, facet.z) * 0.8;
        vec2 alongX = dFdx(flatOn); vec2 alongY = dFdy(flatOn);
        vec3 grain = vec3(0.0);
        if (vRock < 0.99) grain += textureGrad(uGround, flatOn / 5.0, alongX / 5.0, alongY / 5.0).rgb * (1.0 - vRock);
        if (vRock > 0.01) grain += (side ? textureGrad(uRock, flatOn / 11.0, alongX / 11.0, alongY / 11.0) : textureGrad(uSand, flatOn / 9.0, alongX / 9.0, alongY / 9.0)).rgb * vRock;
        // The layers sag and swell a little along the cliff, as real beds do.
        float bed = vGround.y + sin(vGround.x * 0.045 + vGround.z * 0.03) * 1.6 + sin(vGround.z * 0.13 - vGround.x * 0.09) * 0.5;
        float cliff = vRock * smoothstep(0.12, 0.42, 1.0 - facet.y) * smoothstep(1.0, 4.0, vGround.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(uStrata, vec2(0.5, bed / 36.0)).rgb, cliff * 0.7);
        // Broad patches, tens of metres across, so no two cliffs are the same tone.
        float patches = sin(vGround.x * 0.037 + sin(vGround.z * 0.05) * 1.7) * sin(vGround.z * 0.031 + vGround.y * 0.02);
        diffuseColor.rgb *= grain * (1.0 + patches * 0.1);`);
  };
  return material;
}
