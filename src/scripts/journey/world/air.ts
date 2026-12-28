// What hangs in the air: mist lying along the river and the hollows at dawn, fireflies over the
// lawns before it, and leaves coming off the campus trees. All of it is drawn on the graphics
// card from a clock, so it costs almost nothing here.
import * as THREE from 'three';
import { cloudPuffs, seeded } from '../util';
import { earthRoad, river } from './route';
import { noiseGlsl, noiseMap } from './surfaces';

export function createAir(scene: THREE.Scene, heightAt: (x: number, z: number) => number, still: boolean) {
  const random = seeded(303); const clock = { value: 0 };
  // Mist: soft cards that always face the camera and drift with the current.
  const mistSpots: number[] = []; const mistInfo: number[] = [];
  for (let i = 0; i < 46; i += 1) { const x = -190 + random() * 400; const z = river.centre(x) + (random() - 0.5) * 22; mistSpots.push(x, river.water + 1.2 + random() * 1.8, z); mistInfo.push(16 + random() * 22, random()); }
  for (let i = 0; i < 30; i += 1) { const m = 60 + random() * 390; const p = earthRoad.beside(m, (random() < 0.5 ? -1 : 1) * (16 + random() * 34)); if (river.distance(p.x, p.z) < 20 || heightAt(p.x, p.z) > 3.5) continue; mistSpots.push(p.x, heightAt(p.x, p.z) + 1 + random(), p.z); mistInfo.push(14 + random() * 16, random()); }
  const card = new THREE.InstancedBufferGeometry(); const quad = new THREE.PlaneGeometry(1, 1); card.index = quad.index; card.setAttribute('position', quad.attributes.position); card.setAttribute('uv', quad.attributes.uv);
  card.setAttribute('aSpot', new THREE.InstancedBufferAttribute(new Float32Array(mistSpots), 3)); card.setAttribute('aInfo', new THREE.InstancedBufferAttribute(new Float32Array(mistInfo), 2)); card.instanceCount = mistSpots.length / 3;
  const tone = { value: new THREE.Color('#c9b8b4') }; const amount = { value: 0 };
  const mist = new THREE.Mesh(card, new THREE.ShaderMaterial({
    uniforms: { uMap: { value: cloudPuffs()[1] }, uClock: clock, uTone: tone, uAmount: amount }, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `attribute vec3 aSpot; attribute vec2 aInfo; uniform float uClock; varying vec2 vUv; varying float vFade; varying float vLow;
      void main() { vUv = uv; vec3 c = aSpot; c.x += mod(uClock * (0.25 + aInfo.y * 0.3) + aInfo.y * 60.0, 60.0) - 30.0; c.y += sin(uClock * 0.2 + aInfo.y * 9.0) * 0.3;
        vec4 mv = viewMatrix * vec4(c, 1.0); mv.xy += position.xy * vec2(aInfo.x, aInfo.x * 0.2); float d = -mv.z; vFade = smoothstep(7.0, 24.0, d) * (1.0 - smoothstep(150.0, 270.0, d)); vLow = position.y + 0.5; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `uniform sampler2D uMap; uniform vec3 uTone; uniform float uAmount; varying vec2 vUv; varying float vFade; varying float vLow;
      void main() { float a = texture2D(uMap, vUv).a * vFade * uAmount * 0.34 * smoothstep(0.0, 0.3, vLow) * smoothstep(0.0, 0.2, vUv.x) * smoothstep(0.0, 0.2, 1.0 - vUv.x); if (a < 0.004) discard; gl_FragColor = vec4(uTone, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  mist.frustumCulled = false; mist.renderOrder = 3; scene.add(mist);

  // Points with a life of their own: `leaf` ones fall and turn, the others wander and blink.
  const drift = (count: number, leaf: boolean, where: () => THREE.Vector3) => {
    const p = new Float32Array(count * 3); const s = new Float32Array(count); for (let i = 0; i < count; i += 1) { const at = where(); p.set([at.x, at.y, at.z], i * 3); s[i] = random(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(s, 1)); const share = { value: 0 };
    const points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { uClock: clock, uShare: share }, transparent: true, depthWrite: false, blending: leaf ? THREE.NormalBlending : THREE.AdditiveBlending,
      vertexShader: /* glsl */ `attribute float aSeed; uniform float uClock, uShare; varying float vLight; varying float vSeed; varying float vTurn;
        void main() { vec3 p = position; float t = uClock + aSeed * 90.0; vSeed = aSeed; vTurn = t * (1.5 + aSeed * 2.0);
          ${leaf ? 'float fall = mod(t * (0.55 + aSeed * 0.5), 7.0); p.y += 6.6 - fall; p.x += sin(t * 0.9) * 0.9 + fall * 0.5; p.z += cos(t * 0.7) * 0.8; vLight = smoothstep(0.0, 0.6, fall) * (1.0 - smoothstep(6.0, 6.8, fall)) * uShare;'
            : 'p += vec3(sin(t * 0.31) * 1.6 + sin(t * 0.83) * 0.4, sin(t * 0.47) * 0.5, cos(t * 0.27) * 1.6); vLight = pow(max(0.0, sin(t * (0.7 + aSeed * 0.6))), 5.0) * uShare;'}
          vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = vLight > 0.01 ? clamp(${leaf ? '95.0' : '120.0'} / -mv.z, 1.5, ${leaf ? '13.0' : '18.0'}) : 0.0; }`,
      fragmentShader: leaf
        ? /* glsl */ `varying float vLight; varying float vSeed; varying float vTurn; void main() { vec2 q = gl_PointCoord - 0.5; float c = cos(vTurn), s = sin(vTurn); q = vec2(q.x * c - q.y * s, q.x * s + q.y * c); q.x /= 0.25 + 0.75 * abs(sin(vTurn * 0.7)); if (length(q * vec2(1.0, 1.7)) > 0.42) discard; gl_FragColor = vec4(mix(vec3(0.62, 0.3, 0.05), vec3(0.72, 0.5, 0.08), vSeed), vLight);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
        : /* glsl */ `varying float vLight; varying float vSeed; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = (pow(max(0.0, 1.0 - d), 3.0) * 0.8 + smoothstep(0.25, 0.0, d)) * vLight; if (a < 0.01) discard; gl_FragColor = vec4(vec3(0.95, 1.25, 0.35), a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    }));
    points.frustumCulled = false; points.visible = false; scene.add(points); return { points, share };
  };
  const over = (from: number, to: number, out: number, up: number) => () => { const p = earthRoad.beside(from + random() * (to - from), (random() < 0.5 ? -1 : 1) * (3.5 + random() * out)); p.y = heightAt(p.x, p.z) + up * (0.3 + random()); return p; };
  const flies = drift(150, false, over(-8, 100, 17, 1.1)); const leaves = drift(260, true, over(285, 470, 26, 0));
  return (time: number, sky: number, horizon: THREE.Color, lamps: number) => {
    clock.value = still ? 40 : time % 5000;
    amount.value = Math.max(0, 1 - Math.abs(sky - 0.75) / 1.25); mist.visible = amount.value > 0.01; tone.value.copy(horizon).lerp(new THREE.Color('#dfe3ea'), 0.35).multiplyScalar(0.55 + 0.45 * (1 - lamps));
    flies.share.value = Math.max(0, 1 - sky / 0.55); flies.points.visible = flies.share.value > 0.01 && !still;
    leaves.share.value = Math.max(0, 1 - Math.abs(sky - 2.05) / 0.4); leaves.points.visible = leaves.share.value > 0.01 && !still;
  };
}

/** A sea of cloud below the climbing rocket: broken at first, closing over the map as it shrinks. */
export function createCloudSea(scene: THREE.Scene, pad: THREE.Vector3) {
  const WHITE = new THREE.Color('#ffffff'); const LEVEL = 250; const REACH = 4600;
  const uniforms = { noiseMap, uSun: { value: new THREE.Vector2(1, 0) }, uLight: { value: new THREE.Color() }, uShade: { value: new THREE.Color() }, uFar: { value: new THREE.Color() }, uShow: { value: 0 }, uCover: { value: 0 }, uDrift: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vAt; varying float vFar; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vAt = w.xz; vFar = length(position.xz); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      ${noiseGlsl}
      uniform vec2 uSun; uniform vec3 uLight, uShade, uFar; uniform float uShow, uCover, uDrift; varying vec2 vAt; varying float vFar;
      // Billows: folded noise, octave on octave, so every heap is made of smaller heaps.
      float thick(vec2 p) {
        p += (vec2(fbm2(p * 0.45 + 7.0), fbm2(p * 0.45 + 31.0)) - 0.5) * 1.1;
        float sum = 0.0; float amp = 0.5; float total = 0.0;
        for (int i = 0; i < 6; i++) { sum += amp * (1.0 - abs(vnoise(p) * 2.0 - 1.0)); total += amp; p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.7; amp *= 0.54; }
        return sum / total * 0.6 + vnoise(p * 0.011 + 5.0) * 0.12 + fbm2(vAt * 0.0016 + 9.0) * 0.4;
      }
      void main() {
        vec2 p = vAt * 0.0042 + uDrift;
        float n = thick(p);
        // Shade by walking a little way toward the low sun: higher cloud in the way means shadow.
        float block = max(0.0, thick(p + uSun * 0.05) - n) * 1.0 + max(0.0, thick(p + uSun * 0.13) - n) * 0.9 + max(0.0, thick(p + uSun * 0.3) - n) * 0.7;
        float lit = exp(-block * 7.0);
        float edge = mix(0.66, 0.3, uCover);
        float body = smoothstep(edge, edge + 0.13, n);
        vec3 colour = mix(uShade, uLight, clamp(lit * (0.35 + 0.75 * smoothstep(0.4, 0.85, n)), 0.0, 1.0));
        float haze = smoothstep(500.0, ${(REACH * 0.8).toFixed(1)}, vFar);
        gl_FragColor = vec4(mix(colour, uFar, haze * 0.75), mix(body, 1.0, haze) * uShow * (1.0 - smoothstep(${(REACH * 0.86).toFixed(1)}, ${REACH.toFixed(1)}, vFar)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const sea = new THREE.Mesh(new THREE.CircleGeometry(REACH, 72).rotateX(-Math.PI / 2), material);
  sea.position.set(pad.x, LEVEL, pad.z); sea.visible = false; scene.add(sea);
  return (eye: THREE.Vector3, altitude: number, sun: THREE.Vector3, light: THREE.Color, horizon: THREE.Color, time: number) => {
    const above = THREE.MathUtils.smoothstep(eye.y, LEVEL + 12, LEVEL + 150);
    sea.visible = above > 0 && altitude > 0;
    if (!sea.visible) return;
    uniforms.uShow.value = above; uniforms.uCover.value = THREE.MathUtils.smoothstep(eye.y, LEVEL + 60, LEVEL + 420); uniforms.uDrift.value = (time * 0.0016) % 200;
    uniforms.uSun.value.set(sun.x, sun.z).normalize();
    uniforms.uLight.value.copy(light).lerp(WHITE, 0.38).multiplyScalar(1.05); uniforms.uShade.value.set('#75597c'); uniforms.uFar.value.copy(horizon).lerp(uniforms.uShade.value, 0.45);
  };
}
