// The two scenes after the cloud deck. Space: Earth's limb below, the Moon ahead, hard
// sunlight, silence. The Moon: a cratered landing site at the south pole, where the sun sits
// on the horizon and every rim throws a long shadow, with Earth hanging in the black sky.
import * as THREE from 'three';
import { milkyWay } from './galaxy';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ending, stops } from '../../../data/journey';
import { rocks as gathered } from '../keep';
import { atmosphere, clamp, craterTexture, earthTextures, fbm, seeded, smoothstep, softDot, starField } from '../util';
import { spaceStation } from './passing';
import { makeRoad } from './route';
import { boulderGeometry, rockMaterial } from './rock';
import { picture, surfaceMaterial } from './surfaces';
import { regolithRelief } from './textures';

const SUN_DIRECTION = new THREE.Vector3(1, 0.28, 0.35).normalize();

// NASA's public-domain maps (see CREDITS.md). The procedural textures stand in until each one
// arrives, so a slow or failed download only costs detail, never the scene.
const loader = new THREE.TextureLoader();
function photoMap(url: string, apply: (texture: THREE.Texture) => void) {
  loader.load(url, (texture) => {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    apply(texture);
  }, undefined, () => undefined);
}

function makeEarth(radius: number, textures: ReturnType<typeof earthTextures>, photo: string) {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ map: textures.map, roughness: 0.85, metalness: 0 });
  const cloudMaterial = new THREE.MeshStandardMaterial({ map: textures.cloudMap, transparent: true, depthWrite: false, roughness: 1 });
  // Over the real map the drawn clouds only need to be a thin veil.
  photoMap(photo, (texture) => { material.map = texture; cloudMaterial.opacity = 0.45; });
  const surface = new THREE.Mesh(new THREE.SphereGeometry(radius, 96, 64), material);
  const clouds = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.008, 96, 64), cloudMaterial);
  group.add(surface, clouds, atmosphere(radius * 1.035, '#5fa8ff', 3.4, 1.6));
  return { group, spin: (time: number) => { surface.rotation.y = time * 0.004; clouds.rotation.y = time * 0.0055; } };
}

export function createSpace() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#010103');
  scene.add(milkyWay(3400, 0.8), starField(4200, 3000, 5));
  const sun = new THREE.DirectionalLight(0xfff6e8, 3.4);
  sun.position.copy(SUN_DIRECTION).multiplyScalar(1000);
  scene.add(sun, new THREE.AmbientLight(0x5b6c98, 0.7));
  const glare = new THREE.Sprite(new THREE.SpriteMaterial({ color: '#fff4dc', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.9 }));
  glare.position.copy(SUN_DIRECTION).multiplyScalar(2600);
  glare.scale.setScalar(160);
  scene.add(glare);

  const textures = earthTextures();
  const earth = makeEarth(620, textures, '/journey/earth-2048.webp');
  earth.group.position.set(0, -720, 300);
  earth.group.rotation.z = 0.35;
  scene.add(earth.group);

  const moonMap = craterTexture();
  const moonMaterial = new THREE.MeshStandardMaterial({ map: moonMap, bumpMap: moonMap, bumpScale: 3, roughness: 1, metalness: 0 });
  // The real Moon, from LRO: its own albedo doubles as a bump map, which is close enough at
  // this distance (maria are low and dark, highlands bright and rough).
  photoMap('/journey/moon-2048.webp', (texture) => { moonMaterial.map = moonMaterial.bumpMap = texture; moonMaterial.bumpScale = 1.6; });
  const moon = new THREE.Mesh(new THREE.SphereGeometry(160, 128, 96), moonMaterial);
  moon.position.set(0, 60, -1650);
  // The familiar near side faces the arriving rocket, tipped so the south pole, where it
  // lands, leans toward the camera.
  moon.rotation.set(-0.35, -Math.PI / 2, 0);
  scene.add(moon);

  // The transfer arc: a bulge to the side, so the rocket never flies a straight line.
  const start = new THREE.Vector3(0, 0, 0);
  const toStart = start.clone().sub(moon.position).normalize();
  const arrival = moon.position.clone().addScaledVector(toStart, 160 + 40);
  const path = new THREE.QuadraticBezierCurve3(start, new THREE.Vector3(280, 150, -760), arrival);

  // A station in low orbit, passed early in the coast, on the far side from the camera.
  const station = spaceStation();
  { const by = path.getPoint(0.27); const along = path.getTangent(0.27).normalize(); const side = new THREE.Vector3().crossVectors(along, new THREE.Vector3(0, 1, 0)).normalize(); station.position.copy(by).addScaledVector(side, -150).setY(by.y + 10); station.rotation.set(0.25, 0.9, 0.12); }
  station.scale.setScalar(1.35);
  scene.add(station);

  return { scene, path, moon, textures, update: (time: number) => { earth.spin(time); station.rotation.z = 0.12 + Math.sin(time * 0.05) * 0.04; } };
}

// The Moon's road: from where the rover rolls off the ramp, toward Earth on the horizon. It is
// paved for the first stretch; past that it is only survey stakes. That's the next wing.
const moonRoad = makeRoad([[12.6, 9.6], [17, -8], [14, -26], [6, -44], [-2, -62]], 200);
const PAVED = 0.62;

/** One of the ten hidden rocks: dark, faceted, and lit from inside so it can be spotted. */
export function moonRock(size = 0.5) {
  const group = new THREE.Group();
  const stone = new THREE.Mesh(boulderGeometry(Math.round(size * 90), 3).scale(size * 1.15, size, size * 0.95), new THREE.MeshStandardMaterial({ color: '#b9ab92', emissive: '#d99a3c', emissiveIntensity: 0.16, roughness: 0.75, metalness: 0.15 })); stone.castShadow = stone.receiveShadow = true;
  // It isn't from round here, so it catches the light: a small star of glare every few seconds.
  const flare = document.createElement('canvas'); flare.width = flare.height = 64; const c = flare.getContext('2d')!; [[30, 2.2], [2.2, 30]].forEach(([w, h]) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,240,210,0.5)'); g.addColorStop(1, 'rgba(255,220,160,0)'); c.fillStyle = g; c.beginPath(); c.ellipse(32, 32, w, h, 0, 0, 7); c.fill(); }); { const g = c.createRadialGradient(32, 32, 0, 32, 32, 10); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,230,180,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); }
  const shine = (map: THREE.Texture, colour: string, across: number) => { const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: colour, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); sprite.scale.setScalar(size * across); return sprite; };
  const star = shine(new THREE.CanvasTexture(flare), '#ffe9c0', 5.5); star.position.set(size * 0.35, size * 0.75, size * 0.3); const halo = shine(softDot(), '#f2b25a', 4.2); group.add(stone, star, halo);
  group.userData.glint = (time: number) => { const lap = (time % 3.4) / 3.4; const flash = Math.max(0, 1 - Math.abs(lap - 0.14) / 0.12) ** 2; star.material.opacity = 0.12 + flash * 0.9; star.material.rotation = lap * 1.2; halo.material.opacity = 0.14 + flash * 0.16; };
  group.userData.glint(0.3); return group;
}

export function createMoon(textures: ReturnType<typeof earthTextures>) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#010103');
  scene.add(milkyWay(2700), starField(3200, 2400, 9));

  // Regolith with craters: bowl, raised rim, fine noise. The landing site, the rover's way off
  // the ramp and the road stay flat; everything else is really dug and heaped, so the low sun
  // does the drawing.
  const random = seeded(23);
  const start = moonRoad.frameAt(0).position;
  const ramp = new THREE.Vector2(4.8, 7); // the ramp's foot, where the rover rolls off
  const rollOut = new THREE.Vector2(start.x, start.z).sub(ramp);
  const fromPath = (x: number, z: number) => {
    const along = clamp(((x - ramp.x) * rollOut.x + (z - ramp.y) * rollOut.y) / rollOut.lengthSq());
    return Math.min(moonRoad.nearest(x, z).distance, Math.hypot(x - ramp.x - rollOut.x * along, z - ramp.y - rollOut.y * along), Math.max(0, Math.hypot(x, z) - 6));
  };
  interface Crater { x: number; z: number; r: number; depth: number }
  const craters: Crater[] = Array.from({ length: 46 }, () => ({ x: (random() - 0.5) * 700, z: (random() - 0.5) * 700 - 120, r: 6 + random() ** 2 * 46, depth: 0 }));
  craters.forEach((crater) => { crater.depth = crater.r * (0.16 + random() * 0.1); });
  // Small fresh ones along the drive, never touching it.
  const near: Crater[] = [];
  for (let attempt = 0; attempt < 900 && near.length < 110; attempt += 1) {
    const x = 6 + (random() - 0.5) * 130; const z = -24 + (random() - 0.5) * 130; const r = 1.1 + random() ** 3 * 6.5;
    if (fromPath(x, z) < r * 1.5 + 2.8 || near.some((other) => Math.hypot(x - other.x, z - other.z) < (r + other.r) * 0.8)) continue;
    near.push({ x, z, r, depth: r * (0.2 + random() * 0.14) });
  }
  const dig = (list: Crater[], x: number, z: number) => {
    let h = 0;
    for (const crater of list) {
      const dx = x - crater.x; const dz = z - crater.z;
      const reach = crater.r * 1.8; // past this the rim term is below a millionth of the depth
      if (dx * dx + dz * dz > reach * reach) continue;
      const d = Math.hypot(dx, dz) / crater.r;
      if (d < 1) h -= crater.depth * (1 - d * d);
      h += crater.depth * 0.3 * Math.exp(-(((d - 1) / 0.22) ** 2));
    }
    return h;
  };
  const heightAt = (x: number, z: number) => {
    const far = Math.hypot(x, z);
    let h = (fbm(x * 0.02, z * 0.02, 4) * 7 + fbm(x * 0.15, z * 0.15, 2) * 0.8 + dig(craters, x, z)) * smoothstep(18, 46, far) * smoothstep(4, 16, moonRoad.nearest(x, z).distance);
    if (far < 110) h += dig(near, x, z) + (fbm(x * 0.35, z * 0.35, 3) - 0.44) * 0.7 * smoothstep(2.6, 7, fromPath(x, z));
    return h;
  };
  // The grid is fine around the road (under half a metre) and coarse at the horizon.
  const spread = (t: number) => (0.1 * t + 0.9 * t ** 3) * 450;
  const CELLS = 280;
  const geometry = new THREE.PlaneGeometry(2, 2, CELLS, CELLS);
  geometry.rotateX(-Math.PI / 2);
  const position = geometry.attributes.position as THREE.BufferAttribute;
  const uv = geometry.attributes.uv as THREE.BufferAttribute;
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i += 1) {
    const x = spread(position.getX(i)) + 6; const z = spread(position.getZ(i)) - 22;
    position.setXYZ(i, x, heightAt(x, z), z);
    uv.setXY(i, x / 13, z / 13); // 13 m a tile
    const shade = 0.4 + fbm(x * 0.05 + 4, z * 0.05, 3) * 0.24;
    colors.set([shade, shade * 0.965, shade * 0.91], i * 3); // the warm grey of the photograph from orbit
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  // The height of the drawn ground itself (its actual triangles, not the formula behind them),
  // so the free-roaming rover's wheels meet what the visitor sees.
  const columns = Float32Array.from({ length: CELLS + 1 }, (_, i) => position.getX(i));
  const lines = Float32Array.from({ length: CELLS + 1 }, (_, i) => position.getZ(i * (CELLS + 1)));
  const cell = (list: Float32Array, value: number) => {
    let low = 0; let high = CELLS;
    while (high - low > 1) { const middle = (low + high) >> 1; if (list[middle] <= value) low = middle; else high = middle; }
    return low;
  };
  const surface = (x: number, z: number) => {
    const i = cell(columns, x); const j = cell(lines, z);
    const u = clamp((x - columns[i]) / (columns[i + 1] - columns[i])); const w = clamp((z - lines[j]) / (lines[j + 1] - lines[j]));
    const at = j * (CELLS + 1) + i;
    const a = position.getY(at); const b = position.getY(at + CELLS + 1); const c = position.getY(at + CELLS + 2); const d = position.getY(at + 1);
    return u + w <= 1 ? a + (d - a) * u + (b - a) * w : c + (b - c) * (1 - u) + (d - c) * (1 - w);
  };
  const solids: { x: number; z: number; r: number; top: number }[] = [{ x: 0, z: 0, r: 4.4, top: 26 }];
  const dustMap = picture('surfaces/lunar', true); const relief = regolithRelief(); const grit = picture('surfaces/lunar-n', false);
  relief.anisotropy = 1; // a bump map is read three times a pixel
  const soil = new THREE.MeshStandardMaterial({ vertexColors: true, map: dustMap, bumpMap: relief, bumpScale: 0.5, roughness: 1 });
  // The scan close to, at two sizes so it never shows as tiles, and its grain in the low sun.
  soil.onBeforeCompile = (shader) => {
    shader.uniforms.uGrit = { value: grit };
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uGrit;')
      .replace('#include <map_fragment>', 'vec3 close = texture2D(map, vMapUv * 4.6).rgb; vec3 wide = texture2D(map, vMapUv * 1.27 + 0.4).rgb; diffuseColor.rgb *= (close * 0.55 + wide * 0.45) * 1.75;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ vec2 g = (texture2D(uGrit, vMapUv * 4.6).xy * 2.0 - 1.0) * (1.0 - smoothstep(18.0, 80.0, length(vViewPosition))); normal = normalize(normal + (viewMatrix * vec4(g.x, 0.0, g.y, 0.0)).xyz * 0.8); }');
  };
  const ground = new THREE.Mesh(geometry, soil);
  ground.receiveShadow = ground.castShadow = true;
  scene.add(ground);

  // Boulders, thrown out of the craters: mostly fist-sized, a few up to the rover's height.
  {
    const lump = boulderGeometry(8, 3);
    const rocks = new THREE.InstancedMesh(lump, rockMaterial({ tint: '#8d8982', dust: '#77736c', dusty: 0.6, tile: 2.2 }), 300);
    rocks.castShadow = rocks.receiveShadow = true;
    const place = new THREE.Object3D();
    let count = 0;
    for (let attempt = 0; attempt < 3000 && count < rocks.count; attempt += 1) {
      const home = attempt % 3 ? near[Math.floor(random() * near.length)] : null; // most lie around a crater
      const angle = random() * Math.PI * 2; const out = home ? home.r * (0.9 + random() * 1.4) : 8 + random() * 75;
      const x = (home?.x ?? 6) + Math.cos(angle) * out; const z = (home?.z ?? -22) + Math.sin(angle) * out;
      const size = 0.07 + random() ** 5 * 1.1;
      if (fromPath(x, z) < 2.9 + size) continue;
      place.position.set(x, heightAt(x, z) + size * 0.2, z);
      place.rotation.set(random() * 0.6, random() * 6.3, random() * 0.6);
      place.scale.setScalar(size);
      place.updateMatrix();
      rocks.setMatrixAt(count++, place.matrix);
      if (size > 0.4) solids.push({ x, z, r: size * 0.8, top: heightAt(x, z) + size * 0.8 });
    }
    rocks.count = count;
    scene.add(rocks);
  }

  // South-pole light: the sun barely above the horizon.
  const sun = new THREE.DirectionalLight(0xfff0dc, 4.9);
  sun.position.set(160, 18, 60);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = sun.shadow.camera.bottom = -70;
  sun.shadow.camera.right = sun.shadow.camera.top = 70;
  sun.shadow.camera.far = 500;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.04;
  // No air, so no sky light. The shade is lifted with blue earthshine, far more than there really is, so it reads as ground and not as a hole.
  const centre = new THREE.Vector2(); // what the sun's shadows are drawn around
  scene.add(sun, sun.target, new THREE.HemisphereLight(0x86a4ff, 0x6a6460, 0.52));

  const earth = makeEarth(26, textures, '/journey/earth-512.webp');
  earth.group.position.set(-150, 92, -430);
  scene.add(earth.group);

  // The paved stretch, then stakes and a string line where the road will go.
  const vertices: number[] = []; const indices: number[] = []; const laid: number[] = [];
  const frame = moonRoad.frameAt(0);
  const steps = 80;
  for (let i = 0; i <= steps; i += 1) {
    moonRoad.frameAt((i / steps) * PAVED, frame);
    const { position: p, right } = frame;
    vertices.push(p.x - right.x * 2.4, 0.05, p.z - right.z * 2.4, p.x + right.x * 2.4, 0.05, p.z + right.z * 2.4); { const run = (i / steps) * PAVED * moonRoad.length / 2.4; laid.push(0, run, 2, run); }
    if (i < steps) { const a = i * 2; indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const paved = new THREE.BufferGeometry();
  paved.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  paved.setAttribute('uv', new THREE.Float32BufferAttribute(laid, 2));
  paved.setIndex(indices);
  paved.computeVertexNormals();
  const pavement = new THREE.Mesh(paved, surfaceMaterial('asphalt', { color: '#8d8d92' }));
  pavement.receiveShadow = true;
  scene.add(pavement);
  const stakeMaterial = new THREE.MeshStandardMaterial({ color: '#ff7a1f', roughness: 0.6 });
  const line: THREE.Vector3[][] = [[], []];
  for (let t = PAVED; t <= 1; t += 0.035) {
    moonRoad.frameAt(t, frame);
    [-1, 1].forEach((side, i) => {
      const stake = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.9, 0.08), stakeMaterial);
      stake.position.copy(frame.position).addScaledVector(frame.right, side * 2.4).setY(0.45);
      stake.castShadow = true;
      scene.add(stake);
      line[i].push(stake.position.clone().setY(0.82));
    });
  }
  line.forEach((points) => scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: '#f3eee4' }))));
  // A dish at the end of the paving, pointed home: the contact stop.
  const dish = new THREE.Group();
  const shell = new THREE.MeshStandardMaterial({ color: '#dedbd3', roughness: 0.48, metalness: 0.2, side: THREE.DoubleSide });
  const strut = new THREE.MeshStandardMaterial({ color: '#8d9095', roughness: 0.4, metalness: 0.75 });
  const foil = new THREE.MeshStandardMaterial({ color: '#d59b3c', roughness: 0.3, metalness: 0.95 });
  const rod = (a: THREE.Vector3, b: THREE.Vector3, r: number, on: THREE.Object3D, material: THREE.Material = strut) => { const bar = new THREE.Mesh(new THREE.CylinderGeometry(r, r, a.distanceTo(b), 8), material); bar.position.lerpVectors(a, b, 0.5); bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); on.add(bar); };
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  // Tripod, foil-wrapped electronics, and the turning head.
  for (let i = 0; i < 3; i += 1) { const t = (i / 3) * Math.PI * 2 + 0.4; const foot = v(Math.cos(t) * 1.25, 0.04, Math.sin(t) * 1.25); rod(foot, v(0, 2.1, 0), 0.055, dish); rod(foot.clone().multiplyScalar(0.62).setY(0.86), v(0, 0.95, 0), 0.03, dish); const shoe = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.07, 18), strut); shoe.position.copy(foot); dish.add(shoe); }
  rod(v(0, 0.7, 0), v(0, 3.15, 0), 0.1, dish);
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.62, 0.6), foil); pack.position.set(0, 1.25, 0); dish.add(pack);
  const drive = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.5, 20).rotateZ(Math.PI / 2), strut); drive.position.y = 3.2; dish.add(drive);
  // The reflector is a paraboloid with its focus where the horn sits: y = r² / 4f.
  const reach = 1.75; const focus = 1.15; const curve = (r: number) => (r * r) / (4 * focus);
  const bowl = new THREE.Group(); bowl.position.y = 3.4;
  bowl.add(new THREE.Mesh(new THREE.LatheGeometry(Array.from({ length: 22 }, (_, i) => new THREE.Vector2((i / 21) * reach, curve((i / 21) * reach))), 56), shell));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(reach, 0.035, 8, 64).rotateX(Math.PI / 2), strut); rim.position.y = curve(reach); bowl.add(rim);
  for (let i = 0; i < 12; i += 1) { const t = (i / 12) * Math.PI * 2; const p = (r: number, drop: number) => v(Math.cos(t) * r, curve(r) - drop, Math.sin(t) * r); rod(p(0.22, 0.2), p(1.0, 0.1), 0.02, bowl); rod(p(1.0, 0.1), p(reach, 0.02), 0.02, bowl); }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.025, 6, 48).rotateX(Math.PI / 2), strut); ring.position.y = curve(1) - 0.1; bowl.add(ring);
  for (let i = 0; i < 3; i += 1) { const t = (i / 3) * Math.PI * 2; rod(v(Math.cos(t) * reach * 0.94, curve(reach * 0.94), Math.sin(t) * reach * 0.94), v(0, focus, 0), 0.022, bowl); }
  const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.09, 0.3, 18), foil); horn.position.y = focus; bowl.add(horn);
  bowl.lookAt(earth.group.position); bowl.rotateX(Math.PI / 2);
  dish.add(bowl);
  dish.traverse((part) => { part.castShadow = true; part.receiveShadow = true; });
  dish.position.copy(moonRoad.beside(moonRoad.length * PAVED, -5));
  scene.add(dish);
  solids.push({ x: dish.position.x, z: dish.position.z, r: 0.5, top: 4 });

  // A transmission: rings leave the dish and travel toward Earth, widening as they go.
  const from = dish.position.clone().setY(3.6);
  const toward = earth.group.position.clone().sub(from).normalize();
  const rings = Array.from({ length: 3 }, () => {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.05, 48), new THREE.MeshBasicMaterial({ color: '#f2a541', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    ring.lookAt(toward);
    scene.add(ring);
    return ring;
  });
  let sentAt = -Infinity;

  // The visitor's flag: a pole with a cross-bar along the top, because nothing flies in a vacuum.
  const flag = new THREE.Group(); flag.visible = false; scene.add(flag);
  const crowd = {} as { poles: THREE.InstancedMesh; cloths: THREE.InstancedMesh };
  const cloth = new THREE.MeshStandardMaterial({ color: '#d8342c', roughness: 0.8, side: THREE.DoubleSide, emissive: '#d8342c', emissiveIntensity: 0.12 });
  {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.8, 10), strut); pole.position.y = 1.4;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.35, 8).rotateZ(Math.PI / 2), strut); bar.position.set(0.66, 2.74, 0);
    const sheet = new THREE.PlaneGeometry(1.3, 0.85, 26, 10); const p = sheet.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i += 1) { const x = p.getX(i); const y = p.getY(i); p.setZ(i, Math.sin(x * 9 + y * 1.5) * 0.045 * (0.5 - y) + Math.sin(x * 4.2) * 0.03); }
    sheet.computeVertexNormals();
    const fabric = new THREE.Mesh(sheet, cloth); fabric.position.set(0.68, 2.3, 0);
    flag.add(pole, bar, fabric); flag.traverse((part) => { part.castShadow = true; });
    crowd.poles = new THREE.InstancedMesh(mergeGeometries([pole.geometry.clone().translate(0, 1.4, 0), bar.geometry.clone().translate(0.66, 2.74, 0)]), strut, 240);
    crowd.cloths = new THREE.InstancedMesh(sheet.clone().translate(0.68, 2.3, 0), new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide }), 240);
    [crowd.poles, crowd.cloths].forEach((mesh) => { mesh.count = 0; mesh.castShadow = true; mesh.frustumCulled = false; scene.add(mesh); });
  }

  // Three of the ten hidden moon rocks need the rover: one down a crater, one hanging over open
  // ground at the top of a hop, one far out on the rim of a big old crater.
  const deep = near.filter((crater) => Math.hypot(crater.x, crater.z) < 62 && Math.hypot(crater.x, crater.z) > 20).sort((a, b) => b.r - a.r)[0];
  const old = craters.filter((crater) => { const d = Math.hypot(crater.x, crater.z); return d > 80 && d < 135; }).sort((a, b) => b.r - a.r)[0];
  const spots = [new THREE.Vector3(deep.x, surface(deep.x, deep.z) + 0.8, deep.z), new THREE.Vector3(-34, surface(-34, 30) + 4.6, 30), new THREE.Vector3(old.x + old.r, surface(old.x + old.r, old.z) + 0.8, old.z)];
  const finds = spots.map((at, i) => { const stone = moonRock(); stone.position.copy(at); scene.add(stone); return { id: 7 + i, at, stone }; });
  let sunAngle = Math.atan2(60, 160);

  return {
    scene,
    surface,
    solids,
    finds,
    plant(at: THREE.Vector3, colour: string) { flag.position.set(at.x, surface(at.x, at.z), at.z); flag.position.x += 1.9; flag.position.y = surface(flag.position.x, at.z); cloth.color.set(colour); cloth.emissive.set(colour); flag.visible = true; },
    /** Everyone else's flags, turned every which way. */
    crowd(flags: { x: number; z: number; colour: string }[]) {
      const at = new THREE.Matrix4(); const colour = new THREE.Color(); let count = 0;
      // Where the last stop is seen from, sitting back and then further back under the page's ending.
      const last = stops.find((stop) => stop.id === 'next')!; const here = moonRoad.frameAt(moonRoad.u(last.at)); const spot = new THREE.Vector3(); const near = new THREE.Vector3();
      const sights = [last.framing, ending.framing].map(({ yaw, pitch, distance }) => new THREE.Line3(here.position.clone().addScaledVector(here.forward, -Math.cos(yaw) * Math.cos(pitch) * distance).addScaledVector(here.right, Math.sin(yaw) * Math.cos(pitch) * distance).setY(0), here.position.clone().setY(0)));
      const inShot = (a: number, b: number) => sights.some((sight) => { spot.set(a, 0, b); return spot.distanceTo(sight.start) < 12 || sight.closestPointToPoint(spot, true, near).distanceTo(spot) < 6; });
      flags.slice(-240).forEach(({ x, z, colour: paint }) => {
        // One planted on the paving, by the rocket or right in front of the last view stands on the nearest clear ground instead.
        const clear = (a: number, b: number) => Math.hypot(a, b) > 9 && moonRoad.nearest(a, b).distance > 5 && !inShot(a, b);
        let px = x + 1.9; let pz = z; const first = Math.sin(x * 78.2 + z * 37.7) * Math.PI;
        for (let i = 0; !clear(px, pz) && i < 96; i += 1) { const turn = first + (i % 12) * (Math.PI / 6); const step = 3 + Math.floor(i / 12) * 2.5; px = x + 1.9 + Math.cos(turn) * step; pz = z + Math.sin(turn) * step; }
        at.makeRotationY(Math.sin(x * 12.9898 + z * 78.233) * Math.PI).setPosition(px, surface(px, pz) - 0.05, pz);
        crowd.poles.setMatrixAt(count, at); crowd.cloths.setMatrixAt(count, at); crowd.cloths.setColorAt(count, colour.set(paint)); count += 1;
      });
      crowd.poles.count = crowd.cloths.count = count;
      crowd.poles.instanceMatrix.needsUpdate = crowd.cloths.instanceMatrix.needsUpdate = true;
      if (crowd.cloths.instanceColor) crowd.cloths.instanceColor.needsUpdate = true;
      return count;
    },
    /** Centre the sun's shadows on the free-roaming rover. */
    focus(x: number, z: number) { centre.set(x, z); },
    road: moonRoad,
    control(key: string, value: number) {
      // The low south-pole sun, swung around the horizon: every crater shadow sweeps with it.
      if (key === 'sun') sunAngle = value;
      if (key === 'transmit') sentAt = performance.now() / 1000;
    },
    /** `end` is how near the last stop the rover is, 0 to 1: the sun has moved round and risen a little by then, to light the road ahead. */
    update(time: number, end = 0) {
      earth.spin(time); const angle = sunAngle + (0.98 - sunAngle) * end;
      sun.position.set(centre.x + Math.cos(angle) * 170, 18 + 14 * end, centre.y + Math.sin(angle) * 170);
      sun.target.position.set(centre.x, 0, centre.y);
      finds.forEach((find, i) => {
        find.stone.visible = !gathered.has(find.id);
        find.stone.userData.glint(time + i * 1.3);
      });
      const age = performance.now() / 1000 - sentAt;
      rings.forEach((ring, i) => {
        const t = (age - i * 0.45) / 2.6;
        const material = ring.material as THREE.MeshBasicMaterial;
        if (t < 0 || t > 1) { material.opacity = 0; return; }
        ring.position.copy(from).addScaledVector(toward, t * 90);
        ring.scale.setScalar(1.5 + t * 9);
        material.opacity = Math.sin(t * Math.PI);
      });
    }
  };
}
