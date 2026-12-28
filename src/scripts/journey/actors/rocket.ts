// The rocket, its engine plume, and the smoke it leaves behind. The rocket's origin is the
// bottom of the engine bell, so standing it on a pad is just setting y. Smoke lives in world
// space (not on the rocket), so the column hangs in the air after lift-off.
import * as THREE from 'three';
import { Glow } from '../world/glow';
import { smokePuff } from '../util';

export function createRocket() {
  const object = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xeceae4, roughness: 0.45, metalness: 0.15 });
  const charcoal = new THREE.MeshStandardMaterial({ color: 0x24252b, roughness: 0.6, metalness: 0.3 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x3a3a40, roughness: 0.3, metalness: 0.85, side: THREE.DoubleSide });
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, y: number, parent: THREE.Object3D = object) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = y;
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  add(new THREE.CylinderGeometry(0.95, 1.9, 2.2, 32, 1, true), metal, 1.1);
  add(new THREE.CylinderGeometry(2.6, 2.6, 26, 48), white, 15.2);
  add(new THREE.CylinderGeometry(2.63, 2.63, 1.6, 48), charcoal, 7);
  add(new THREE.CylinderGeometry(2.63, 2.63, 0.8, 48), charcoal, 26.4);
  add(new THREE.ConeGeometry(2.6, 7.5, 48), white, 31.95);
  for (let i = 0; i < 4; i += 1) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.22, 5.5, 3.2), charcoal);
    const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
    fin.position.set(Math.cos(angle) * 3.4, 4.6, Math.sin(angle) * 3.4);
    fin.rotation.y = -angle;
    fin.castShadow = true;
    object.add(fin);
  }
  // Cargo hatch and the ramp the rover drives up. The ramp folds away for flight.
  const hatch = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.4, 0.2), charcoal);
  hatch.position.set(0, 4.2, 2.55);
  object.add(hatch);
  const ramp = new THREE.Group();
  ramp.position.set(0, 3, 2.7);
  const plank = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 6), metal);
  plank.position.z = 3;
  plank.castShadow = plank.receiveShadow = true;
  ramp.add(plank);
  object.add(ramp);
  const rampDown = Math.asin(3 / 6); // tilts the 6 m plank from the 3 m-high hatch to the ground

  // The plume: a white-hot core with shock diamonds inside a wide, turbulent flame. Both are
  // open shells of revolution; the shader fades them toward their silhouettes, so they read as
  // glowing gas and not as cones, and scrolls noise down them.
  const plume = new THREE.Group();
  const plumeUniforms = { uTime: { value: 0 }, uThrust: { value: 0 } };
  const flame = (length: number, radius: (t: number) => number, core: boolean) => {
    const profile = Array.from({ length: 25 }, (_, i) => new THREE.Vector2(radius(i / 24), (-i / 24) * length));
    const mesh = new THREE.Mesh(
      new THREE.LatheGeometry(profile, 40),
      new THREE.ShaderMaterial({
        uniforms: { ...plumeUniforms, uCore: { value: core ? 1 : 0 } },
        vertexShader: /* glsl */ `
          varying vec2 vUv; varying vec3 vNormalView; varying vec3 vToEye;
          void main() {
            vUv = uv;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vNormalView = normalMatrix * normal; vToEye = -mv.xyz;
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          uniform float uTime, uThrust, uCore;
          varying vec2 vUv; varying vec3 vNormalView; varying vec3 vToEye;
          float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          // Noise that wraps around the plume (x is an angle), so there's no seam.
          float noise(vec2 p, float around) {
            vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
            float a = mod(i.x, around); float b = mod(i.x + 1.0, around);
            return mix(mix(hash(vec2(a, i.y)), hash(vec2(b, i.y)), f.x), mix(hash(vec2(a, i.y + 1.0)), hash(vec2(b, i.y + 1.0)), f.x), f.y);
          }
          void main() {
            float t = vUv.y; // 0 at the bell, 1 at the tail
            float n = noise(vec2(vUv.x * 8.0, t * 7.0 - uTime * 9.0), 8.0) * 0.6 + noise(vec2(vUv.x * 18.0, t * 17.0 - uTime * 16.0), 18.0) * 0.4;
            float facing = abs(dot(normalize(vNormalView), normalize(vToEye)));
            float body = pow(facing, mix(1.7, 1.1, uCore)) * smoothstep(1.0, 0.12, t + (n - 0.5) * mix(0.75, 0.25, uCore));
            vec3 flame = mix(vec3(2.4, 1.15, 0.38), vec3(1.5, 0.3, 0.06), smoothstep(0.05, 0.75, t));
            float diamonds = 0.72 + 0.5 * pow(0.5 + 0.5 * cos(t * 34.0), 3.0) * (1.0 - t);
            vec3 hot = mix(vec3(3.4, 2.9, 2.2), vec3(2.6, 1.3, 0.45), smoothstep(0.15, 0.9, t)) * diamonds;
            gl_FragColor = vec4(mix(flame * (0.55 + n * 0.7), hot, uCore), body * min(1.0, uThrust * 1.5) * mix(0.62, 0.95, uCore));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
      })
    );
    plume.add(mesh);
    return mesh;
  };
  flame(19, (t) => 0.95 + 1.25 * Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5) * (1 - t * 0.55), false);
  flame(11, (t) => 0.8 * (1 - t) ** 0.7 + 0.02, true);
  object.add(plume);
  const glow = new Glow(0xff8a3c, 0, 160, 1.3);
  glow.position.y = -3;
  object.add(glow);

  return {
    object,
    // How far down the ramp is (1 = on the ground, 0 = stowed) and how hard the engine burns.
    update(time: number, thrust: number, rampOut: number, glowScale = 1, still = false) {
      ramp.rotation.x = rampDown * rampOut;
      ramp.visible = rampOut > 0.01;
      const flicker = still ? 1 : 1 + Math.sin(time * 61) * 0.06 + Math.sin(time * 37) * 0.05;
      plume.visible = thrust > 0.01;
      plume.scale.set(0.6 + thrust * 0.4, thrust * flicker, 0.6 + thrust * 0.4);
      plumeUniforms.uTime.value = still ? 0 : time % 600;
      plumeUniforms.uThrust.value = thrust;
      glow.intensity = thrust * flicker * 2400 * glowScale;
    },
    // Where the rover parks to start up the ramp, and where it vanishes inside, in rocket space.
    rampFoot: new THREE.Vector3(0, 0, 8.5),
    hatchPoint: new THREE.Vector3(0, 3, 2.8)
  };
}


// Billowing exhaust smoke (or Moon dust): particles spawn at a nozzle, fall, spread out
// along the ground, swell and fade. Smoke near the burning engine is lit by it: `firelight` is
// how strongly. Simulated on the CPU; a few hundred is plenty.
export function createSmoke(count: number, smokeColor: number, fireColor: number, firelight = 1) {
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const alphas = new Float32Array(count);
  const heats = new Float32Array(count);
  const spins = Float32Array.from({ length: count }, () => Math.random() * Math.PI * 2);
  const velocities = new Float32Array(count * 3);
  const ages = new Float32Array(count).fill(Infinity);
  const lives = new Float32Array(count).fill(1);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));
  geometry.setAttribute('aHeat', new THREE.BufferAttribute(heats, 1));
  geometry.setAttribute('aSpin', new THREE.BufferAttribute(spins, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: smokePuff() }, uEngine: { value: new THREE.Vector3() }, uGlow: { value: 0 }, uSmoke: { value: new THREE.Color(smokeColor) }, uFire: { value: new THREE.Color(fireColor) }, uScale: { value: 600 } },
    vertexShader: /* glsl */ `
      attribute float aSize; attribute float aAlpha; attribute float aHeat; attribute float aSpin;
      uniform float uScale; uniform float uGlow; uniform vec3 uEngine;
      varying float vAlpha; varying float vHeat; varying vec2 vTurn;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uScale / max(1.0, -mv.z);
        gl_Position = projectionMatrix * mv;
        vAlpha = aAlpha; vTurn = vec2(cos(aSpin), sin(aSpin));
        // Lit by the engine: hottest in the jet, warm across the billows around the pad.
        vHeat = min(1.0, aHeat + uGlow * exp(-distance((modelMatrix * vec4(position, 1.0)).xyz, uEngine) / 17.0));
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform vec3 uSmoke; uniform vec3 uFire;
      varying float vAlpha; varying float vHeat; varying vec2 vTurn;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        vec4 puff = texture2D(uMap, vec2(c.x * vTurn.x - c.y * vTurn.y, c.x * vTurn.y + c.y * vTurn.x) + 0.5);
        float a = puff.a * vAlpha;
        if (a < 0.01) discard;
        // Sky light from above, whichever way this puff is turned.
        float light = puff.r * mix(1.08, 0.62, gl_PointCoord.y);
        gl_FragColor = vec4(uSmoke * light * (1.0 - vHeat * 0.6) + uFire * vHeat * (0.55 + puff.r), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  let cursor = 0;
  let owed = 0;

  return {
    object: points,
    material,
    update(dt: number, rate: number, nozzle: THREE.Vector3, groundY: number, spread: number) {
      owed += rate * dt;
      material.uniforms.uEngine.value.copy(nozzle);
      material.uniforms.uGlow.value += (Math.min(1, rate / 140) * firelight - material.uniforms.uGlow.value) * (1 - Math.exp(-dt * 5));
      while (owed >= 1) {
        owed -= 1;
        const i = cursor; cursor = (cursor + 1) % count;
        positions.set([nozzle.x + (Math.random() - 0.5), nozzle.y, nozzle.z + (Math.random() - 0.5)], i * 3);
        velocities.set([(Math.random() - 0.5) * 3, -14 - Math.random() * 6, (Math.random() - 0.5) * 3], i * 3);
        ages[i] = 0;
        lives[i] = 2.5 + Math.random() * 3.5;
      }
      for (let i = 0; i < count; i += 1) {
        if (ages[i] > lives[i]) { alphas[i] = 0; continue; }
        ages[i] += dt;
        const k = i * 3;
        // Hitting the ground turns the downward blast into an outward billow.
        if (positions[k + 1] <= groundY + 0.5 && velocities[k + 1] < 0) {
          const angle = Math.random() * Math.PI * 2;
          const push = spread * (0.6 + Math.random() * 0.8);
          velocities[k] = Math.cos(angle) * push; velocities[k + 1] = 0.6 + Math.random(); velocities[k + 2] = Math.sin(angle) * push;
        }
        const drag = Math.exp(-dt * 0.9);
        velocities[k] *= drag; velocities[k + 2] *= drag;
        velocities[k + 1] = velocities[k + 1] * drag + dt * 0.35;
        positions[k] += velocities[k] * dt; positions[k + 1] += velocities[k + 1] * dt; positions[k + 2] += velocities[k + 2] * dt;
        const life = ages[i] / lives[i];
        sizes[i] = 2.5 + life * 16;
        alphas[i] = Math.min(1, ages[i] * 4) * (1 - life) * 0.75;
        heats[i] = Math.max(0, 1 - ages[i] * 2.2) * firelight;
      }
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.aSize.needsUpdate = true;
      geometry.attributes.aAlpha.needsUpdate = true;
      geometry.attributes.aHeat.needsUpdate = true;
    }
  };
}

