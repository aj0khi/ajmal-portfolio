// Calgary landmarks, simplified into the model-landscape style: the Calgary Tower (with the torch
// on top that the city lights for big occasions), the Saddledome and its saddle-shaped roof, the Peace Bridge over the Bow, and the Olympic Oval beside campus.
import * as THREE from 'three';
import { domeDress } from './dress';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { materialMaker, mergeStatic, seeded, softDot } from '../util';
import { Glow } from './glow';
import { noiseGlsl, noiseMap, surfaceMaterial } from './surfaces';
import { concrete, curtainWall } from './textures';

const material = materialMaker(0.8);
const shadowed = <T extends THREE.Object3D>(object: T) => { object.traverse((part) => { part.castShadow = part.receiveShadow = true; }); return object; };

// Sheet roofing in long panels, a shade apart from one another.
function roofPanels() {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
  const c = canvas.getContext('2d')!; const random = seeded(61);
  for (let y = 0; y < 4; y += 1) for (let x = 0; x < 2; x += 1) { const v = 226 + random() * 26; c.fillStyle = `rgb(${v},${v - 1},${v - 5})`; c.fillRect(x * 128, y * 64, 128, 64); }
  c.strokeStyle = 'rgba(70,70,74,0.4)'; c.lineWidth = 2;
  for (let n = 0; n <= 4; n += 1) { c.beginPath(); c.moveTo(0, n * 64); c.lineTo(256, n * 64); c.stroke(); }
  [0, 128].forEach((x) => { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 256); c.stroke(); });
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.anisotropy = 8;
  return texture;
}

/** The Calgary Tower, in the proportions of the real one: a slender slip-formed shaft that swells
 *  into the pod, two storeys of outward-leaning glass, the red crown and mast, and the cauldron
 *  the city lights for big occasions. Built at full size (about 190 m); the caller scales it. */
export function calgaryTower(still = false) {
  const group = new THREE.Group();
  const shaftConcrete = surfaceMaterial('concrete', { color: '#fbeccb', normalScale: new THREE.Vector2(1.6, 1.6) });
  const lathe = (outline: [number, number][], paint: THREE.Material, around = 72, tile = 7) => {
    const geometry = new THREE.LatheGeometry(outline.map(([r, y]) => new THREE.Vector2(r, y)), around);
    // Lay the texture out in metres: round the widest part, and up the outline.
    const uv = geometry.attributes.uv as THREE.BufferAttribute; const widest = Math.max(...outline.map(([r]) => r));
    const run = outline.map((_, n) => outline.slice(0, n + 1).reduce((sum, p, m) => (m ? sum + Math.hypot(p[0] - outline[m - 1][0], p[1] - outline[m - 1][1]) : 0), 0));
    for (let n = 0; n < uv.count; n += 1) uv.setXY(n, Math.round((uv.getX(n) * widest * 6.28) / tile * 8) / 8, run[n % outline.length] / tile);
    return new THREE.Mesh(geometry, paint);
  };
  const shaft = lathe([[8.2, 0], [7.4, 6], [6.3, 26], [5.5, 60], [5.1, 100], [5, 122], [5.3, 128], [6.4, 133], [8.6, 137.5], [11.2, 140.5]], shaftConcrete, 48);
  // Slip-forming left shallow vertical ribs all the way up.
  const ribs = Array.from({ length: 12 }, (_, n) => {
    const a = (n / 12) * Math.PI * 2; const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 126, 4), shaftConcrete);
    rib.position.set(Math.cos(a) * 5.75, 63, Math.sin(a) * 5.75); rib.rotation.order = 'YXZ'; rib.rotation.y = -a + Math.PI / 2; rib.rotation.x = -0.0125;
    return rib;
  });
  const white = material('#e6e0d3', { roughness: 0.55 });
  const steel = material('#6c7176', { metalness: 0.7, roughness: 0.38 });
  const red = material('#dc1810', { roughness: 0.42, metalness: 0.15 });
  const dark = material('#26292e', { roughness: 0.6, metalness: 0.3 });
  // The pod: a white soffit, then dining room and observation deck, each leaning out over the last.
  const soffit = lathe([[11.2, 140.3], [14.2, 142], [15.4, 143.1], [15.6, 144]], white);
  const glazing = new THREE.MeshStandardMaterial({ color: '#9db7c2', metalness: 0.75, roughness: 0.07, emissive: '#ffd7a0', emissiveIntensity: 0.35 });
  const deckLow = lathe([[15, 144.1], [16.6, 148.4]], glazing);
  const band = lathe([[16.9, 148.3], [17.5, 148.7], [17.5, 150], [16.9, 150.3]], red);
  const deckHigh = lathe([[16.3, 150.3], [18, 155.2]], glazing);
  const brim = lathe([[18.3, 155], [18.9, 155.5], [18.9, 156.5], [16.5, 157.7], [11.8, 158.9], [7.2, 159.5]], white);
  const crown = lathe([[7, 159.3], [7, 165.6], [6.2, 166.3], [5, 166.5]], red, 40);
  const louvres = Array.from({ length: 30 }, (_, n) => { const a = (n / 30) * Math.PI * 2; const fin = new THREE.Mesh(new THREE.BoxGeometry(0.22, 5.6, 0.5), dark); fin.position.set(Math.cos(a) * 7.1, 162.4, Math.sin(a) * 7.1); fin.rotation.y = -a; return fin; });
  const drum = lathe([[4, 166.4], [4, 170.5], [3.5, 171]], white, 32);
  const cauldron = lathe([[1.4, 171], [1.9, 172], [3.1, 174], [3.3, 174.4], [2.9, 174.4]], dark, 32);
  // Mullions on both glass floors, one instanced bar each.
  const bars = (lowR: number, lowY: number, highR: number, highY: number, count: number) => {
    const length = Math.hypot(highR - lowR, highY - lowY); const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, length, 0.26), steel, count); const at = new THREE.Object3D();
    for (let n = 0; n < count; n += 1) { const a = (n / count) * Math.PI * 2; at.position.set(Math.cos(a) * (lowR + highR) / 2, (lowY + highY) / 2, Math.sin(a) * (lowR + highR) / 2); at.rotation.set(0, -a, -Math.atan2(highR - lowR, highY - lowY), 'YXZ'); at.updateMatrix(); mesh.setMatrixAt(n, at.matrix); }
    return mesh;
  };
  const antenna = (x: number, z: number, h: number) => { const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.22, h, 8), steel); rod.position.set(x, 170.5 + h / 2, z); return rod; };
  // The base building and its canopy.
  const base = lathe([[20, 0], [20, 7], [20.8, 7.2], [20.8, 8.4], [19, 8.6], [8, 8.8]], shaftConcrete, 56);
  const lobby = lathe([[20.1, 0.4], [20.1, 5.6]], glazing, 56);
  group.add(shaft, ...ribs, soffit, band, brim, crown, ...louvres, drum, cauldron, antenna(3.2, 1.2, 11), antenna(-2.6, -2.4, 8), base);
  mergeStatic(shadowed(group)); // the still parts; what lights up joins below
  group.add(deckLow, deckHigh, lobby, bars(15.1, 144.1, 16.7, 148.4, 60), bars(16.4, 150.3, 18.1, 155.2, 60));
  // Rings of coloured light under the pod and round the crown, as the tower wears at night.
  const ring = new THREE.MeshBasicMaterial({ color: '#ff5a3c', fog: false });
  const halo = (r: number, y: number) => { const hoop = new THREE.Mesh(new THREE.TorusGeometry(r, 0.24, 8, 96).rotateX(Math.PI / 2), ring); hoop.position.y = y; return hoop; };
  group.add(halo(15.9, 143.9), halo(18.8, 156.6), halo(7.3, 165.9));

  // The torch: a card of shader flame that always faces the visitor, its glow, and its light.
  const spec = { uTime: { value: 0 }, uLit: { value: 0 }, noiseMap };
  const flame = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), new THREE.ShaderMaterial({
    uniforms: spec,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { // turn round the upright axis only
        vUv = uv; vec4 root = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0); float size = length(modelMatrix[1].xyz);
        vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), cameraPosition - root.xyz));
        gl_Position = projectionMatrix * viewMatrix * vec4(root.xyz + side * position.x * 13.0 * size + vec3(0.0, position.y * 21.0 * size, 0.0), 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uLit; varying vec2 vUv;
      ${noiseGlsl}
      void main() {
        vec2 p = vec2((vUv.x - 0.5) * 2.0, vUv.y);
        float n = fbm2(vec2(p.x * 2.2, p.y * 2.6 - uTime * 2.4)); float m = fbm2(vec2(p.x * 5.0 + 9.0, p.y * 5.5 - uTime * 4.2));
        float lean = (n - 0.5) * 0.75 * p.y;
        float wide = mix(0.62, 0.05, pow(p.y, 0.8)) * (0.7 + 0.6 * m);
        float body = 1.0 - smoothstep(wide * 0.45, wide, abs(p.x + lean));
        body *= smoothstep(0.0, 0.05, p.y) * (1.0 - smoothstep(0.45, 0.98, p.y + (m - 0.5) * 0.7));
        float core = body * (1.0 - smoothstep(0.0, wide * 0.7, abs(p.x + lean))) * (1.0 - p.y);
        vec3 colour = mix(vec3(1.25, 0.26, 0.03), vec3(1.9, 0.9, 0.2), core);
        gl_FragColor = vec4(colour, body * uLit);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  }));
  flame.position.y = 173.6;
  flame.frustumCulled = false;
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot(), color: '#ff8a34', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  glow.scale.setScalar(62);
  glow.position.y = 181;
  const light = new Glow(0xff8a3c, 0, 90, 1.4);
  light.position.y = 183;
  group.add(flame, glow, light);
  flame.visible = glow.visible = false; // dark until someone lights it
  let lit = 0; let target = 0;
  return {
    group,
    light(on: boolean) { target = on ? 1 : 0; },
    get lit() { return target > 0; },
    update(time: number, dt: number, lamps = 0) {
      lit += (target - lit) * (1 - Math.exp(-dt * 2.5));
      flame.visible = glow.visible = lit > 0.01;
      const flicker = still ? 1 : 1 + Math.sin(time * 17) * 0.06 + Math.sin(time * 29) * 0.04;
      spec.uTime.value = still ? 3 : time % 1000; spec.uLit.value = lit;
      flame.scale.y = Math.max(0.001, lit);
      glow.material.opacity = lit * 0.55 * flicker;
      light.intensity = lit * flicker * 3000;
      glazing.emissiveIntensity = 0.12 + lamps * 0.9 + lit * 0.3;
      ring.color.setHSL(still ? 0.03 : 0.03 + lit * 0.05 * Math.sin(time * 2), 0.95, 0.3 + 0.3 * Math.max(lamps, lit));
    }
  };
}

/** The Saddledome: a bowl of precast ribs under its hyperbolic-paraboloid roof, high at the ends
 *  and dipping in the middle, like a saddle. */
export function saddledome() {
  const group = new THREE.Group();
  const A = 38; const B = 32; const H = 21; const SAG = 7; const SEGMENTS = 96; const RINGS = 16;
  const roofHeight = (r: number, angle: number) => H + SAG * r * r * Math.cos(2 * angle) + 2.5 * (1 - r * r);
  const vertices: number[] = []; const uvs: number[] = []; const indices: number[] = [];
  for (let step = 0; step <= RINGS; step += 1) {
    const r = step / RINGS;
    for (let s = 0; s <= SEGMENTS; s += 1) {
      const angle = (s / SEGMENTS) * Math.PI * 2; const x = Math.cos(angle) * A * r * 1.04; const z = Math.sin(angle) * B * r * 1.04;
      vertices.push(x, roofHeight(r, angle), z); uvs.push(x / 6, z / 6);
    }
  }
  for (let step = 0; step < RINGS; step += 1) for (let s = 0; s < SEGMENTS; s += 1) {
    const a = step * (SEGMENTS + 1) + s; const b = a + SEGMENTS + 1;
    indices.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const roofGeometry = new THREE.BufferGeometry();
  roofGeometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  roofGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  roofGeometry.setIndex(indices);
  roofGeometry.computeVertexNormals();
  const roof = new THREE.Mesh(roofGeometry, material('#e7e4dc', { map: roofPanels(), side: THREE.DoubleSide, roughness: 0.62 }));
  // The ring beam the roof's cables hang from.
  const rim = new THREE.CatmullRomCurve3(Array.from({ length: SEGMENTS }, (_, s) => { const a = (s / SEGMENTS) * Math.PI * 2; return new THREE.Vector3(Math.cos(a) * A * 1.04, roofHeight(1, a), Math.sin(a) * B * 1.04); }), true);
  const cast = concrete().clone(); cast.repeat.set(0.5, 0.5); cast.needsUpdate = true;
  const pale = material('#f3eee4', { map: cast, roughness: 0.85, emissive: '#b9b2a6', emissiveIntensity: 0.2, envMapIntensity: 1.5 });
  const beam = new THREE.Mesh(new THREE.TubeGeometry(rim, 192, 0.95, 8, true), pale);
  const strip = (lowScale: number, low: (a: number) => number, highScale: number, high: (a: number) => number, paint: THREE.Material, tile: number) => {
    const p: number[] = []; const t: number[] = []; const n: number[] = [];
    for (let s = 0; s <= SEGMENTS; s += 1) {
      const a = (s / SEGMENTS) * Math.PI * 2; const u = (s / SEGMENTS) * 220 / tile;
      p.push(Math.cos(a) * A * lowScale, low(a), Math.sin(a) * B * lowScale, Math.cos(a) * A * highScale, high(a), Math.sin(a) * B * highScale);
      t.push(u, low(a) / tile, u, high(a) / tile);
      if (s < SEGMENTS) { const i = s * 2; n.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geometry.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2));
    geometry.setIndex(n); geometry.computeVertexNormals();
    return new THREE.Mesh(geometry, paint);
  };
  const panes = curtainWall().clone(); panes.repeat.set(1.2, 1); panes.needsUpdate = true;
  const glass = material('#ffffff', { map: panes, emissive: '#ffffff', emissiveMap: panes, emissiveIntensity: 0.3, metalness: 0.6, roughness: 0.12, side: THREE.DoubleSide });
  group.add(
    strip(0.99, () => 0, 0.99, () => 3.2, pale, 7),
    strip(0.9, () => 3.2, 0.935, () => 8.4, glass, 6),
    strip(0.99, () => 8.2, 1.0, (a) => roofHeight(1, a) - 0.4, pale, 7)
  );
  // Precast ribs lean out from the plaza to the ring beam.
  const ribs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.7, 1, 1.5), pale, 48);
  const at = new THREE.Object3D(); const foot = new THREE.Vector3(); const head = new THREE.Vector3(); const upright = new THREE.Vector3(0, 1, 0);
  for (let n = 0; n < 48; n += 1) {
    const a = ((n + 0.5) / 48) * Math.PI * 2;
    foot.set(Math.cos(a) * A * 1.0, 0, Math.sin(a) * B * 1.0); head.set(Math.cos(a) * A * 1.035, roofHeight(1, a), Math.sin(a) * B * 1.035);
    at.position.copy(foot).add(head).multiplyScalar(0.5); at.quaternion.setFromUnitVectors(upright, head.clone().sub(foot).normalize());
    at.rotateY(-a + Math.PI / 2); at.scale.set(1, head.distanceTo(foot), 1); at.updateMatrix(); ribs.setMatrixAt(n, at.matrix);
  }
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(1, 64), surfaceMaterial('concrete', { color: '#a19c91' }));
  const spread = plaza.geometry.attributes.uv as THREE.BufferAttribute;
  for (let n = 0; n < spread.count; n += 1) spread.setXY(n, spread.getX(n) * 24, spread.getY(n) * 24);
  plaza.scale.set(A + 14, B + 14, 1);
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.y = 0.06;
  group.add(plaza, roof, beam, domeDress(A, B, (a) => roofHeight(1, a), 48));
  mergeStatic(shadowed(group));
  group.add(shadowed(ribs));
  return group;
}

/** The Peace Bridge: a red tube woven from crossing helices, with the deck running through it.
 *  Built along local z, `span` metres long, its deck at y 0.5. */
export function peaceBridge(span: number) {
  const group = new THREE.Group();
  const RX = 2.8; const RY = 2.5; const COUNT = 12; const TURNS = 0.8;
  const strands: THREE.BufferGeometry[] = [];
  for (const hand of [1, -1]) {
    for (let i = 0; i < COUNT; i += 1) {
      const phase = (i / COUNT) * Math.PI * 2;
      const points = Array.from({ length: 25 }, (_, s) => {
        const t = s / 24;
        const angle = phase + hand * t * TURNS * Math.PI * 2;
        return new THREE.Vector3(Math.cos(angle) * RX, RY + Math.sin(angle) * RY, (t - 0.5) * span);
      });
      strands.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 56, 0.09, 5));
    }
  }
  // One mesh for all the strands: one draw call instead of two dozen.
  const lattice = new THREE.Mesh(mergeGeometries(strands), material('#e8101a', { roughness: 0.45, metalness: 0.35 }));
  strands.forEach((strand) => strand.dispose());
  const deck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.3, span), material('#d6d1c7'));
  deck.position.y = 0.45;
  // The glazed roof strip along the top.
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, span), material('#9fc3d1', { roughness: 0.15, metalness: 0.4, transparent: true, opacity: 0.55 }));
  roof.position.y = RY * 2 - 0.15;
  group.add(lattice, deck, roof);
  return shadowed(group);
}

/** The Olympic Oval: a long hall under a shallow barrel roof, a band of glass below the eaves.
 *  Its long side runs along local x; the front faces +z. */
export function olympicOval() {
  const group = new THREE.Group();
  const L = 76; const W = 36; const WALL = 7; const RISE = 6.5;
  const walls = new THREE.Mesh(new THREE.BoxGeometry(L, WALL, W), material('#d8d3c8', { map: concrete() }));
  (walls.material.map as THREE.Texture).repeat.set(8, 1);
  walls.position.y = WALL / 2;
  const glazing = new THREE.Mesh(new THREE.BoxGeometry(L + 0.2, 1.8, W + 0.2), material('#1c252e', { emissive: '#ffcf8a', emissiveIntensity: 0.12, roughness: 0.15, metalness: 0.6 }));
  glazing.position.y = WALL - 1.5;
  // The roof: an arc of a cylinder whose chord is the hall's width and whose height is RISE.
  const R = (W * W / 4 + RISE * RISE) / (2 * RISE);
  const arc = 2 * Math.asin(W / 2 / R);
  const roofMaterial = material('#b8bfc5', { metalness: 0.55, roughness: 0.38, side: THREE.DoubleSide });
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(R, R, L, 64, 1, true, Math.PI / 2 - arc / 2, arc), roofMaterial);
  roof.rotation.z = Math.PI / 2;
  roof.position.y = WALL + RISE - R;
  // The gable ends: the arc's segment, closed by the eave line.
  const gable = new THREE.Shape();
  gable.moveTo(-W / 2, 0);
  for (let i = 0; i <= 32; i += 1) {
    const a = Math.PI / 2 + arc / 2 - (i / 32) * arc;
    gable.lineTo(Math.cos(a) * R, Math.sin(a) * R - R + RISE);
  }
  const ends = [-1, 1].map((side) => {
    const end = new THREE.Mesh(new THREE.ShapeGeometry(gable), material('#c9c4b8', { side: THREE.DoubleSide }));
    end.rotation.y = Math.PI / 2;
    end.position.set(side * L / 2, WALL, 0);
    return end;
  });
  group.add(walls, glazing, roof, ...ends);
  return shadowed(group);
}
