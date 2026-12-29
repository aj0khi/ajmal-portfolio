// The Milky Way, for the skies with no air in them: the glow of stars too far off to see singly, thousands of faint
// ones that can be, and the dust lying in front of both. It stands up from the horizon between the rover and the Earth
// at the last stop, and stays faint enough that the bright stars and the Earth still lead.
import * as THREE from 'three';
import { seeded } from '../util';
import { noiseGlsl, noiseMap } from './surfaces';

const pole = new THREE.Vector3(0.2465, -0.795, -0.5537).normalize(); // square to the band
const heart = new THREE.Vector3(-0.5185, 0.3746, -0.7687).normalize(); // its brightest part

export function milkyWay(radius: number, strength = 1) {
  const material = new THREE.ShaderMaterial({
    uniforms: { noiseMap, uPole: { value: pole }, uHeart: { value: heart }, uStrength: { value: strength } },
    side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform vec3 uPole, uHeart; uniform float uStrength; varying vec3 vDir;
      ${noiseGlsl}
      void main() {
        vec3 dir = normalize(vDir); float off = dot(dir, uPole); vec3 color = vec3(0.0011, 0.0013, 0.0024);
        if (abs(off) < 0.42) {
          vec3 level = normalize(dir - uPole * off); float along = atan(dot(cross(uPole, uHeart), level), dot(uHeart, level));
          vec2 at = vec2(along, off * 1.25); float soft = fbm2(at * 5.0 + 11.0); float fine = fbm2(at * 17.0 + soft * 3.0 + 4.0);
          float bulge = exp(-along * along * 1.6); float wander = off + (soft - 0.5) * 0.07;
          float glow = exp(-pow(wander / (0.075 + 0.085 * bulge), 2.0)) * (0.42 + 0.58 * bulge);
          float lane = exp(-pow((wander + 0.012) / 0.055, 2.0)); float dust = smoothstep(0.36, 0.62, fbm2(at * vec2(8.0, 12.0) + fine * 1.1 + 31.0)) * lane;
          float light = glow * (0.45 + 0.75 * fine) * (0.62 + 0.62 * soft) * (1.0 - 0.86 * dust);
          vec3 tint = mix(vec3(0.50, 0.68, 1.0), vec3(1.0, 0.83, 0.66), clamp(bulge * 0.9 - abs(wander) * 3.0, 0.0, 1.0));
          color += tint * light * 0.082 * uStrength + vec3(0.9, 0.22, 0.36) * glow * smoothstep(0.66, 0.80, fine) * smoothstep(0.5, 0.64, soft) * 0.022 * uStrength;
        }
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
      }`
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 20), material); dome.renderOrder = -5; dome.frustumCulled = false;
  // The faint stars crowd towards the middle of the band, as the far ones do.
  const random = seeded(77); const count = 7000; const spots = new Float32Array(count * 3); const colors = new Float32Array(count * 3);
  const side = new THREE.Vector3().crossVectors(pole, heart); const dir = new THREE.Vector3();
  for (let i = 0; i < count; i += 1) {
    const along = (random() + random() + random() - 1.5) * 2.05; const across = (random() + random() + random() - 1.5) * 0.36;
    dir.copy(heart).multiplyScalar(Math.cos(along)).addScaledVector(side, Math.sin(along)).addScaledVector(pole, across).normalize().multiplyScalar(radius * 0.98).toArray(spots, i * 3);
    const light = (0.10 + random() ** 4 * 0.5) * strength; const warm = random() * 0.22; colors.set([light * (0.9 + warm), light * 0.96, light * (1.1 - warm)], i * 3);
  }
  const dots = new THREE.BufferGeometry(); dots.setAttribute('position', new THREE.BufferAttribute(spots, 3)); dots.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const stars = new THREE.Points(dots, new THREE.PointsMaterial({ size: 1.15, sizeAttenuation: false, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  stars.renderOrder = -4; stars.frustumCulled = false;
  const group = new THREE.Group(); group.add(dome, stars); return group;
}
