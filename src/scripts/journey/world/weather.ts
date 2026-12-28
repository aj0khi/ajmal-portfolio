// The HVAC stop's thermostat, taken at its word: turn it right down and it snows on the street,
// turn it right up and the lawn bakes to straw. `season` is shared by the ground and the grass:
// the centre (x, z), and an amount from -1 (drought) through 0 to 1 (snow).
import * as THREE from 'three';

export const season = { value: new THREE.Vector3(0, 0, 0) };
export const seasonGlsl = /* glsl */ `
  uniform vec3 uSeason;
  float seasonNear(vec2 at) { return 1.0 - smoothstep(14.0, 38.0, distance(at, uSeason.xy)); }`;

export function createWeather(centre: THREE.Vector3) {
  season.value.set(centre.x, centre.z, 0);
  const COUNT = 1800; const start = new Float32Array(COUNT * 3); const seed = new Float32Array(COUNT);
  for (let i = 0; i < COUNT; i += 1) { start.set([(Math.random() - 0.5) * 56, Math.random() * 18, (Math.random() - 0.5) * 56], i * 3); seed[i] = Math.random(); }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(start, 3)); geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const uniforms = { uTime: { value: 0 }, uAmount: { value: 0 } };
  const flakes = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      attribute float aSeed; uniform float uTime, uAmount; varying float vAlpha; varying float vHot;
      void main() {
        vHot = step(uAmount, 0.0); float t = uTime * (vHot > 0.5 ? -0.55 : 1.0);
        vec3 p = position; p.y = mod(p.y - t * (1.1 + aSeed), 18.0);
        p.x += sin(uTime * (0.6 + aSeed) + aSeed * 40.0) * 0.9; p.z += cos(uTime * 0.5 + aSeed * 60.0) * 0.7;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vAlpha = step(aSeed, abs(uAmount) * (vHot > 0.5 ? 0.22 : 1.0)) * min(1.0, abs(uAmount) * 2.0) * smoothstep(0.0, 1.5, p.y) * (vHot > 0.5 ? 1.0 - smoothstep(4.0, 9.0, p.y) : 1.0);
        gl_Position = projectionMatrix * mv; gl_PointSize = clamp((38.0 + 34.0 * aSeed) / -mv.z, 1.5, 9.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vAlpha; varying float vHot;
      void main() { float a = (1.0 - smoothstep(0.15, 0.5, length(gl_PointCoord - 0.5))) * vAlpha; if (a < 0.02) discard; gl_FragColor = vec4(mix(vec3(0.85, 0.89, 0.97), vec3(1.0, 0.72, 0.36), vHot), a * mix(0.85, 0.5, vHot));
        #include <colorspace_fragment>
      }`
  }));
  flakes.position.set(centre.x, 0, centre.z); flakes.frustumCulled = false; flakes.visible = false;
  let amount = 0;
  return {
    object: flakes,
    update(time: number, dt: number, target: number, still: boolean) {
      amount += (target - amount) * (1 - Math.exp(-dt * 0.9));
      if (Math.abs(amount) < 0.004) amount = 0;
      season.value.z = amount;
      flakes.visible = amount !== 0; uniforms.uTime.value = still ? 5 : time % 2000; uniforms.uAmount.value = amount;
    }
  };
}
