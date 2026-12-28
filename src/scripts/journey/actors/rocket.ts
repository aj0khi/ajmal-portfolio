// The rocket, its engine plume, and the smoke it leaves behind. The rocket's origin is the
// bottom of the engine bell, so standing it on a pad is just setting y. Smoke lives in world
// space (not on the rocket), so the column hangs in the air after lift-off.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Glow } from '../world/glow';
import { hullSkin } from '../world/pad';
import { smokePuff } from '../util';

export function createRocket() {
  const object = new THREE.Group();
  const charcoal = new THREE.MeshStandardMaterial({ color: 0x24252b, roughness: 0.6, metalness: 0.3 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x3a3a40, roughness: 0.3, metalness: 0.85, side: THREE.DoubleSide });
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, y: number, parent: THREE.Object3D = object) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = y;
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // The hull, as one lathe-turned skin: a slightly flared skirt, the tanks, and an ogive nose.
  const hull = hullSkin(); const R = 2.6;
  const body = new THREE.CylinderGeometry(R, R, 25.6, 72, 1, true); add(body, hull, 15.2);
  add(new THREE.CylinderGeometry(R, R + 0.32, 1.5, 72, 1, true), charcoal, 1.65);
  const nose = Array.from({ length: 28 }, (_, n) => { const t = n / 27; const L = 8.2; const rho = (R * R + L * L) / (2 * R); const y = t * L; return new THREE.Vector2(Math.max(0.02, Math.sqrt(rho * rho - y * y) + R - rho), y); });
  const fairing = new THREE.MeshStandardMaterial({ color: 0xe9e7e0, roughness: 0.36, metalness: 0.1 }); add(new THREE.LatheGeometry(nose, 72), fairing, 28.2);
  const ring = (y: number, r = R + 0.035, tall = 0.16, m: THREE.Material = charcoal) => add(new THREE.CylinderGeometry(r, r, tall, 72, 1, true), m, y);
  ring(28.05); ring(28.45, R + 0.02, 0.06); ring(2.6); ring(13.1); ring(15.1);
  add(new THREE.SphereGeometry(0.16, 16, 12), metal, 36.35); add(new THREE.CylinderGeometry(0.03, 0.05, 1.4, 8), metal, 37);
  // Two cable raceways down the sides, thruster packs under the nose, and small vents.
  const side = (angle: number, r: number, y: number, g: THREE.BufferGeometry, m: THREE.Material) => { const mesh = add(g, m, y); mesh.position.x = Math.sin(angle) * r; mesh.position.z = Math.cos(angle) * r; mesh.rotation.y = angle; return mesh; };
  [2.5, 2.5 + Math.PI].forEach((a) => { side(a, R + 0.08, 15.6, new RoundedBoxGeometry(0.42, 24.2, 0.24, 2, 0.08), fairing); for (let k = 0; k < 9; k += 1) side(a, R + 0.21, 4.6 + k * 2.7, new THREE.BoxGeometry(0.5, 0.1, 0.05), charcoal); });
  [0.8, 2.34, 3.94, 5.48].forEach((a) => { side(a, R + 0.06, 26.8, new RoundedBoxGeometry(0.72, 0.95, 0.3, 3, 0.1), charcoal); [-0.17, 0.17].forEach((d) => { const jet = side(a + d / R, R + 0.26, 26.8, new THREE.CylinderGeometry(0.06, 0.12, 0.2, 14, 1, true).rotateX(Math.PI / 2), metal); jet.castShadow = false; }); });
  // Engines: one big bell with four round it, each with its stiffening hoops, and the plumbing above.
  const bell = (x: number, z: number, size: number) => {
    const outline = Array.from({ length: 16 }, (_, n) => { const t = n / 15; return new THREE.Vector2((0.3 + 0.78 * t ** 0.62) * size, (1 - t) * 2.0 * size); });
    const holder = new THREE.Group(); holder.position.set(x, 0.9 - 2.0 * size + 0.55, z); const inside = new THREE.MeshStandardMaterial({ color: '#2a2320', roughness: 0.55, metalness: 0.6, side: THREE.DoubleSide });
    holder.add(new THREE.Mesh(new THREE.LatheGeometry(outline, 40), metal), new THREE.Mesh(new THREE.LatheGeometry(outline.map((p) => new THREE.Vector2(p.x * 0.96, p.y)), 40), inside)); [0.12, 0.36, 0.62].forEach((t) => { const p = outline[Math.round((1 - t) * 15)]; const hoop = new THREE.Mesh(new THREE.TorusGeometry(p.x + 0.02, 0.028 * size + 0.012, 8, 40).rotateX(Math.PI / 2), metal); hoop.position.y = p.y; holder.add(hoop); });
    const chamber = new THREE.Mesh(new THREE.CylinderGeometry(0.34 * size, 0.3 * size, 0.6 * size, 20), charcoal); chamber.position.y = 2.2 * size; holder.add(chamber); holder.traverse((o) => { o.castShadow = o.receiveShadow = true; }); object.add(holder);
  };
  bell(0, 0, 0.95); for (let n = 0; n < 4; n += 1) { const a = (n / 4) * Math.PI * 2; bell(Math.cos(a) * 1.75, Math.sin(a) * 1.75, 0.52); }
  add(new THREE.CylinderGeometry(R, R, 0.12, 48), charcoal, 1.3);
  // Swept fins with a proper section, and a folded landing leg against each.
  const plan = new THREE.Shape(); ([[0, 0], [2.7, -1.5], [3.05, -1.35], [3.05, 0.7], [0, 5.4]] as const).forEach(([a, b], n) => (n ? plan.lineTo(a, b) : plan.moveTo(a, b)));
  const finShape = new THREE.ExtrudeGeometry(plan, { depth: 0.1, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.09, bevelSegments: 3 }).translate(0, 0, -0.05);
  for (let i = 0; i < 4; i += 1) {
    const angle = (i / 4) * Math.PI * 2 + Math.PI / 4; const fin = new THREE.Mesh(finShape, i % 2 ? charcoal : fairing); fin.position.set(Math.cos(angle) * 2.52, 2.0, Math.sin(angle) * 2.52); fin.rotation.y = -angle; fin.castShadow = fin.receiveShadow = true; object.add(fin);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.1, 0.32), new THREE.MeshStandardMaterial({ color: '#b8281f', roughness: 0.45 })); edge.position.set(Math.cos(angle) * 5.62, 1.68, Math.sin(angle) * 5.62); edge.rotation.y = -angle; object.add(edge);
  }
  // Cargo hatch and the ramp the rover drives up. The ramp folds away for flight.
  const frameShape = new THREE.Shape(); frameShape.moveTo(-1.45, -1.45); frameShape.lineTo(1.45, -1.45); frameShape.lineTo(1.45, 1.45); frameShape.lineTo(-1.45, 1.45); frameShape.closePath(); const opening = new THREE.Path(); opening.moveTo(-1.18, -1.2); opening.lineTo(-1.18, 1.2); opening.lineTo(1.18, 1.2); opening.lineTo(1.18, -1.2); opening.closePath(); frameShape.holes.push(opening);
  const hatchFrame = new THREE.Mesh(new THREE.ExtrudeGeometry(frameShape, { depth: 0.55, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }), fairing); hatchFrame.position.set(0, 4.2, 2.18); hatchFrame.castShadow = true; object.add(hatchFrame);
  const hatch = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.4, 0.2), new THREE.MeshStandardMaterial({ color: '#0f1114', roughness: 0.8 })); hatch.position.set(0, 4.2, 2.52); object.add(hatch);
  const bay = new THREE.MeshBasicMaterial({ color: '#ffd9a0' }); [-0.95, 0.95].forEach((x) => { const strip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.9, 0.04), bay); strip.position.set(x, 4.2, 2.64); object.add(strip); });
  const ramp = new THREE.Group();
  ramp.position.set(0, 3, 2.7);
  const plank = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.1, 6), charcoal);
  plank.position.z = 3;
  plank.castShadow = plank.receiveShadow = true;
  ramp.add(plank);
  const yellow = new THREE.MeshStandardMaterial({ color: '#d8b02a', roughness: 0.6 });
  [-1.16, 1.16].forEach((x) => { const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.2, 6), yellow); rail.position.set(x, 0.08, 3); rail.castShadow = true; ramp.add(rail); });
  for (let n = 0; n < 17; n += 1) { const cleat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.035, 0.06), metal); cleat.position.set(0, 0.065, 0.4 + n * 0.34); ramp.add(cleat); }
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

