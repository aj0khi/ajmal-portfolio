// The ground chapters, grey-boxed: the street, the foothills, campus, the badlands and the
// prairie pad, joined by one winding road. Terrain takes its colour and relief from the
// chapter it belongs to; ridges sit inside the bends so each stop appears as you round it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { flight, follow, stops, type StopId } from '../../../data/journey';
import { cloudPuffs, fbm, mergeStatic, seeded, smoothstep, softDot } from '../util';
import { peaceBridge } from './calgary';
import { growFlowers, growGrass, plantShrubs, plantTrees, type Bloom, type Planting, type Tuft } from './foliage';
import { createLife } from './life';
import { setWind } from './wind';
import { groundMaterial, roadMaterial, shoulderMaterial, wornPaint } from './ground';
import { biomes, biomeWeights, createLand, earthRoad, river, ROAD_WIDTH, type Ridge } from './route';
import { castConcrete, metricBox, noiseGlsl, noiseMap, picture } from './surfaces';
import { concrete, groundDetail, sandstone } from './textures';
import { createAir, createCloudSea } from './air';
import { createGlowLight, Glow } from './glow';
import { launchPad } from './pad';
import { boulderGeometry, plantHoodoos, rockMaterial } from './rock';
import { buildSites, placed } from './sites';
import { createSky } from './sky';

const BOARD = { centre: new THREE.Vector3(0, 0, -340), width: 720, depth: 920 };
const FIELD = '#7c7545';

// `still` is prefers-reduced-motion: the river, banners and torch hold still.
export function createEarth(still: boolean) {
  const scene = new THREE.Scene();
  const road = earthRoad;
  const sites = buildSites(scene, still);
  const sitesOnly = [...scene.children];

  // The pad sits past the end of the road.
  const end = road.frameAt(1);
  const pad = end.position.clone().addScaledVector(end.forward, 18);
  // The Peace Bridge stands square across the river, 38 m downstream (east) of the road bridge.
  const bridgeAt = road.frameAt(road.u(river.crossing));
  const peaceX = bridgeAt.position.x + 38;
  const peaceAt = new THREE.Vector3(peaceX, 0, river.centre(peaceX));
  const flats = [...sites.flats, { at: pad, radius: 36 }, { at: peaceAt, radius: 22 }];
  // Level ground under every parked camera, so no hill leans into the picture.
  stops.filter((stop) => stop.world === 'earth' && stop.id !== 'launch').forEach(({ at, framing }) => { const here = road.frameAt(road.u(at)); const away = Math.cos(framing.pitch) * framing.distance; flats.push({ at: here.position.clone().addScaledVector(here.forward, -Math.cos(framing.yaw) * away).addScaledVector(here.right, Math.sin(framing.yaw) * away), radius: 13 }); });
  // The road bridge spans every metre where the river's channel meets the road, which is
  // longer than the river is wide because the road crosses it aslant.
  const span = (() => {
    const reach = river.width / 2 + 8;
    const overRiver = (metres: number) => { const p = road.frameAt(road.u(metres)).position; return river.distance(p.x, p.z) < reach; };
    let from = river.crossing; let to = river.crossing;
    while (overRiver(from - 1)) from -= 1;
    while (overRiver(to + 1)) to += 1;
    return [from - 2, to + 2];
  })();
  const ridge = (metres: number, side: number, radius: number, height: number): Ridge => ({ at: road.beside(metres, side), radius, height });
  const ridges = [ridge(116, 62, 46, 21), ridge(400, 56, 42, 15), ridge(518, -44, 42, 46), ridge(602, 46, 38, 44), ridge(708, -40, 42, 46)];
  const land = createLand(flats, ridges, BOARD);

  // Terrain: a smooth mesh, about 2.4 m to a cell.
  const geometry = new THREE.PlaneGeometry(BOARD.width, BOARD.depth, 300, 384);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(BOARD.centre.x, 0, BOARD.centre.z);
  const position = geometry.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(position.count * 3);
  const rockiness = new Float32Array(position.count);
  const grass = biomes.map((biome) => new THREE.Color(biome.grass));
  const dry = biomes.map((biome) => new THREE.Color(biome.dry));
  const rock = new THREE.Color('#7b7166'); const field = new THREE.Color(FIELD);
  const tint = new THREE.Color(); const mix = new THREE.Color();
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i); const z = position.getZ(i);
    const h = land.heightAt(x, z);
    position.setY(i, h);
    const weights = biomeWeights(road.nearest(x, z).metres);
    const patch = fbm(x * 0.03 + 9, z * 0.03, 3);
    tint.setRGB(0, 0, 0);
    weights.forEach((w, b) => { if (w > 0) tint.add(mix.copy(grass[b]).lerp(dry[b], patch).multiplyScalar(w)); });
    // Where the material draws the badlands' rock layers; the hill over the launch pad has them too.
    const crag = smoothstep(4, 13, h) * weights[4]; rockiness[i] = Math.min(1, weights[3] + crag); if (crag > 0) tint.lerp(mix.copy(grass[3]).lerp(dry[3], patch), crag);
    tint.lerp(rock, smoothstep(34, 60, h) * (1 - weights[3]));
    tint.lerp(field, smoothstep(0.36, 0.5, Math.max(Math.abs(x - BOARD.centre.x) / BOARD.width, Math.abs(z - BOARD.centre.z) / BOARD.depth)));
    colors.set([tint.r, tint.g, tint.b], i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aRock', new THREE.BufferAttribute(rockiness, 1));
  geometry.computeVertexNormals();
  // The landscape's colours come from its vertices; the material multiplies grain over them,
  // so up close the grass isn't flat paint and the cliffs are layered rock.
  const terrain = new THREE.Mesh(geometry, groundMaterial());
  terrain.renderOrder = 2; // after what stands on it, so covered ground is skipped
  terrain.receiveShadow = true;
  scene.add(terrain);
  // The fields beyond the board: a sheet with the board cut out of it (slightly overlapped),
  // so nothing lies under the board to show through where the river cuts below ground.
  const fields = new THREE.Shape([new THREE.Vector2(-6000, -6000), new THREE.Vector2(6000, -6000), new THREE.Vector2(6000, 6000), new THREE.Vector2(-6000, 6000)]);
  const inset = { x: BOARD.width / 2 - 6, z: BOARD.depth / 2 - 6 };
  fields.holes.push(new THREE.Path([new THREE.Vector2(-inset.x, -inset.z), new THREE.Vector2(-inset.x, inset.z), new THREE.Vector2(inset.x, inset.z), new THREE.Vector2(inset.x, -inset.z)]));
  const fieldDetail = groundDetail();
  fieldDetail.repeat.set(0.2, 0.2); // the shape's texture coordinates are in metres
  const outer = new THREE.Mesh(new THREE.ShapeGeometry(fields), new THREE.MeshStandardMaterial({ color: FIELD, map: fieldDetail, roughness: 1 }));
  outer.rotation.x = -Math.PI / 2;
  outer.position.set(BOARD.centre.x, -0.4, BOARD.centre.z);
  outer.receiveShadow = true;
  scene.add(outer);

  // The road: an asphalt ribbon with a dashed centre line, each built as one mesh.
  const ribbon = (width: number, y: number, ranges: [number, number][], steps: number, offset = 0, tiles = 2) => {
    const vertices: number[] = []; const uvs: number[] = []; const indices: number[] = []; const frame = road.frameAt(0);
    ranges.forEach(([from, to]) => {
      const base = vertices.length / 3;
      for (let s = 0; s <= steps; s += 1) {
        const t = from + (to - from) * (s / steps);
        road.frameAt(t, frame);
        const { position: p, right } = frame;
        const a = offset - width / 2; const b = offset + width / 2;
        vertices.push(p.x + right.x * a, y, p.z + right.z * a, p.x + right.x * b, y, p.z + right.z * b);
        // Texture coordinates in road widths, so the asphalt never stretches along the bends.
        const v = (t * road.length) / width;
        uvs.push(0, v * tiles, tiles, v * tiles);
        if (s < steps) { const a = base + s * 2; indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      }
    });
    const built = new THREE.BufferGeometry();
    built.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    built.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    built.setIndex(indices);
    built.computeVertexNormals();
    return built;
  };
  const tarmac = roadMaterial();
  const asphalt = new THREE.Mesh(ribbon(ROAD_WIDTH, 0.04, [[0, 1]], 900), tarmac.material);
  asphalt.receiveShadow = true;
  const dashLength = 3 / road.length; const dashGap = 9 / road.length;
  const dashes: [number, number][] = [];
  for (let t = 0; t < 1; t += dashLength + dashGap) dashes.push([t, Math.min(1, t + dashLength)]);
  const paint = new THREE.Mesh(ribbon(0.15, 0.06, dashes, 2), wornPaint('#d2a43a'));
  const edgePaint = wornPaint('#f4f1ea');
  // Solid edge lines, and gravel shoulders where the road runs on land (not over the bridge).
  const edgeLines = [-1, 1].map((side) => new THREE.Mesh(ribbon(0.12, 0.055, [[0, 1]], 900, side * (ROAD_WIDTH / 2 - 0.25)), edgePaint));
  const onLand: [number, number][] = [[0, road.u(span[0])], [road.u(span[1]), 1]];
  const verge = shoulderMaterial();
  const shoulders = [-1, 1].map((side) => {
    const shoulder = new THREE.Mesh(ribbon(2.2, 0.02, onLand, 900, side * (ROAD_WIDTH / 2 + 0.35), 1), verge);
    shoulder.renderOrder = -1;
    shoulder.receiveShadow = true;
    return shoulder;
  });
  scene.add(asphalt, paint, ...edgeLines, ...shoulders);

  // The Bow: glacier-green water in its channel, sliding east, under a concrete road bridge,
  // with the Peace Bridge just downstream.
  const flow = picture('surfaces/water-n', false);
  const water = new THREE.MeshStandardMaterial({ color: '#1c5459', roughness: 0.07, metalness: 0, envMapIntensity: 1.15, normalMap: flow, normalScale: new THREE.Vector2(0.42, 0.42) });
  // Two drifting layers of the same ripples, so the pattern never settles into tiles.
  const drift = { value: 0 };
  water.onBeforeCompile = (shader) => {
    shader.uniforms.uDrift = drift; shader.uniforms.noiseMap = noiseMap;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float aShore; varying float vShore; varying vec2 vPool;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvShore = aShore; vPool = position.xz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uDrift; varying float vShore; varying vec2 vPool; float foam;\n${noiseGlsl}`)
      .replace('#include <map_fragment>', `
        // Pale and silty over the shallows, deep green in the channel, with foam worrying the banks
        // and riffles where the bed comes up.
        float shoal = smoothstep(0.42, 0.98, abs(vShore) + (fbm3(vPool * 0.16) - 0.5) * 0.35);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.10, 0.30, 0.28), shoal * 0.8);
        vec2 run = vPool * vec2(0.55, 1.5) - vec2(uDrift * 7.0, 0.0);
        float lace = fbm2(run + fbm3(run * 0.6) * 1.6);
        foam = smoothstep(0.57, 0.7, lace + smoothstep(0.7, 1.0, abs(vShore)) * 0.13 + smoothstep(0.55, 0.75, fbm3(vPool * 0.05 + 3.0)) * 0.09) * 0.75;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.84, 0.84), foam);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.7, foam);')
      .replace('#include <normal_fragment_maps>', `vec2 flowAt = vNormalMapUv * vec2(1.0, 1.0);
        vec2 ripple = (texture2D(normalMap, flowAt - vec2(uDrift, 0.0)).xy + texture2D(normalMap, flowAt.yx * 0.43 + vec2(0.3, -uDrift * 0.5)).xy + texture2D(normalMap, flowAt * 0.13 - vec2(uDrift * 0.2, 0.1)).xy * 0.8 - 1.4) * normalScale;
        ripple *= 1.0 - 0.8 * smoothstep(12.0, 110.0, length(vViewPosition));
        normal = normalize(tbn * vec3(ripple, 1.0));`);
  };
  {
    const vertices: number[] = []; const uvs: number[] = []; const indices: number[] = [];
    const shores: number[] = [];
    const half = river.width / 2 + 2;
    const left = BOARD.centre.x - BOARD.width / 2; const steps = 180;
    for (let i = 0; i <= steps; i += 1) {
      const x = left + (i / steps) * BOARD.width;
      const z = river.centre(x);
      const across = half * Math.sqrt(1 + river.slope(x) ** 2); // keep the width even through bends
      vertices.push(x, river.water, z - across, x, river.water, z + across);
      uvs.push(x / 7, (z - across) / 7, x / 7, (z + across) / 7); shores.push(-1, 1);
      if (i < steps) { const a = i * 2; indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const surface = new THREE.BufferGeometry();
    surface.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    surface.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    surface.setAttribute('aShore', new THREE.Float32BufferAttribute(shores, 1));
    surface.setIndex(indices);
    surface.computeVertexNormals();
    const stream = new THREE.Mesh(surface, water);
    stream.receiveShadow = true;
    scene.add(stream);

    // The road bridge: a concrete deck under the asphalt and a parapet on each edge, built
    // along the road itself so it follows the bend, over the whole span found above.
    const frame = road.frameAt(0);
    const [from, to] = span;
    // A strip between two lines that run along the road, each given by (offset right, height).
    const strip = (a: [number, number], b: [number, number]) => {
      const vertices: number[] = []; const uvs: number[] = []; const indices: number[] = [];
      const steps = Math.ceil((to - from) / 2);
      for (let i = 0; i <= steps; i += 1) {
        const metres = from + ((to - from) * i) / steps;
        const { position: p, right } = road.frameAt(road.u(metres), frame);
        vertices.push(p.x + right.x * a[0], a[1], p.z + right.z * a[0], p.x + right.x * b[0], b[1], p.z + right.z * b[0]);
        uvs.push(metres / 4, 0, metres / 4, 1);
        if (i < steps) { const k = i * 2; indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      return geometry;
    };
    const concreteMaterial = new THREE.MeshStandardMaterial({ color: '#b9b4aa', map: concrete(), roughness: 0.9, side: THREE.DoubleSide });
    const edge = ROAD_WIDTH / 2;
    const parts = [strip([-edge - 0.5, -1.1], [edge + 0.5, -1.1])]; // the deck's underside
    [-1, 1].forEach((side) => {
      const inner = side * (edge + 0.12); const outer = side * (edge + 0.5);
      parts.push(
        strip([outer, -1.1], [outer, 0.9]), // the deck's fascia and the parapet's outer face
        strip([inner, 0], [inner, 0.9]), // the parapet's inner face
        strip([inner, 0.9], [outer, 0.9]) // its top
      );
    });
    const bridge = new THREE.Mesh(mergeGeometries(parts), concreteMaterial);
    parts.forEach((part) => part.dispose());
    bridge.castShadow = bridge.receiveShadow = true;
    scene.add(bridge);

    const peace = peaceBridge(river.width + 14);
    peace.position.copy(peaceAt);
    peace.rotation.y = Math.atan2(-river.slope(peaceX), 1); // its axis runs across the flow
    scene.add(mergeStatic(peace));
  }

  // The launch pad: a concrete deck, a lattice service tower and floodlights.
  const padGroup = new THREE.Group();
  padGroup.position.copy(pad);
  const launch = launchPad();
  padGroup.add(launch.group);
  // A concrete apron carries the road's end up to the deck.
  { const apron = new THREE.Mesh(metricBox(ROAD_WIDTH + 1.6, 0.16, 12, 4), castConcrete(0.2)); apron.position.copy(end.position).addScaledVector(end.forward, 4.6).setY(end.position.y + 0.02); apron.lookAt(apron.position.clone().add(end.forward)); apron.receiveShadow = true; scene.add(apron); }
  scene.add(padGroup);

  // Street lamps on the street and through campus, sodium-orange before dawn.
  const lampHead = new THREE.MeshStandardMaterial({ color: '#2b2b2b', emissive: '#ffb257', emissiveIntensity: 1 });
  const glowMaterial = new THREE.SpriteMaterial({ map: softDot(), color: '#ffb257', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const streetLamps = [...[26, 58, 74, 92, 114, 136], ...[162, 180, 240, 258], // none in front of the three road signs
     ...Array.from({ length: 8 }, (_, i) => 290 + i * 26)];
  // Lamps alternate sides; none stands where the road is a bridge over the Bow.
  const lamps = streetLamps.map((metres, i) => ({ metres, side: i % 2 ? 1 : -1 })).filter(({ metres }) => metres < span[0] - 2 || metres > span[1] + 2);
  // Davit poles: a tapered galvanised mast with an arm reaching over the road to a flat head.
  const mast = (() => {
    const bend = new THREE.CatmullRomCurve3([[0, 5.2, 0], [0.12, 5.85, 0], [0.55, 6.2, 0], [1.5, 6.32, 0]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    const parts = [new THREE.CylinderGeometry(0.06, 0.1, 5.2, 12).translate(0, 2.6, 0), new THREE.TubeGeometry(bend, 14, 0.045, 8), new THREE.CylinderGeometry(0.17, 0.2, 0.35, 12).translate(0, 0.17, 0), new THREE.BoxGeometry(0.75, 0.1, 0.27).translate(1.75, 6.33, 0)];
    return mergeGeometries(parts)!;
  })();
  const poles = new THREE.InstancedMesh(mast, new THREE.MeshStandardMaterial({ color: '#6b7076', roughness: 0.45, metalness: 0.7 }), lamps.length);
  const heads = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.03, 0.2), lampHead, lamps.length);
  poles.castShadow = true;
  const matrix = new THREE.Matrix4(); const quaternion = new THREE.Quaternion(); const scale = new THREE.Vector3(1, 1, 1);
  const lampLight: THREE.Vector3[] = [];
  lamps.forEach(({ metres, side }, i) => {
    const base = road.beside(metres, side * (ROAD_WIDTH / 2 + 1.5));
    const over = road.beside(metres, side * (ROAD_WIDTH / 2 - 0.3)).setY(6.26);
    quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), over.clone().sub(base).setY(0).normalize());
    poles.setMatrixAt(i, matrix.compose(base, quaternion, scale));
    heads.setMatrixAt(i, matrix.compose(over, quaternion, scale));
    lampLight.push(over);
    const glow = new THREE.Sprite(glowMaterial);
    glow.position.copy(over);
    glow.scale.setScalar(1.7);
    scene.add(glow);
  });
  quaternion.identity();
  // Real light from the lamps nearest the rover, faded in and out as it passes them.
  const beams = Array.from({ length: 2 }, () => {
    const beam = new THREE.SpotLight(0xffb566, 0, 26, 1.12, 0.85, 1.5);
    scene.add(beam, beam.target);
    return beam;
  });
  // At the launch pad there are no street lamps, and the first beam becomes the rocket's floodlight.
  const lightLamps = (focus: THREE.Vector3, level: number, rocketLit: number) => {
    const [flood] = beams;
    const flooding = rocketLit > 0.01;
    flood.color.set(flooding ? 0xfff0d8 : 0xffb566);
    flood.distance = flooding ? 90 : 26; flood.angle = flooding ? 0.42 : 1.12; flood.decay = flooding ? 1.2 : 1.5; flood.penumbra = flooding ? 0.6 : 0.85;
    const nearest = lampLight.map((at) => ({ at, away: Math.hypot(at.x - focus.x, at.z - focus.z) })).sort((p, q) => p.away - q.away);
    beams.forEach((beam, i) => {
      if (i === 0 && flooding) {
        beam.position.set(pad.x + 20, 22, pad.z + 18); beam.target.position.set(pad.x, 12, pad.z); beam.target.updateMatrixWorld();
        beam.intensity = rocketLit * 300;
        return;
      }
      const { at, away } = nearest[i];
      beam.position.copy(at); beam.target.position.set(at.x, 0, at.z); beam.target.updateMatrixWorld();
      beam.intensity = level * 95 * (1 - smoothstep(30, 52, away));
    });
  };
  // Pools of sodium light on the road under each lamp, fading with them at dawn.
  const poolMaterial = new THREE.MeshBasicMaterial({ map: softDot(), color: '#ffb257', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(11, 11).rotateX(-Math.PI / 2), poolMaterial, lamps.length);
  lamps.forEach(({ metres, side }, i) => {
    pools.setMatrixAt(i, matrix.compose(road.beside(metres, side * (ROAD_WIDTH / 2 - 0.6)).setY(0.09), quaternion, scale));
  });
  pools.renderOrder = 1;
  scene.add(poles, heads, pools);
  const porch = new Glow(0xffc27a, 0, 18, 1.6);
  porch.position.copy(road.beside(8, -7.4)).setY(2.3);
  scene.add(porch);

  // Spruce in the street and foothills, broad street trees on campus, sparse on the prairie,
  // none in the badlands (rocks instead). Those near the road are full trees; the rest pictures.
  const random = seeded(19);
  const boulder = boulderGeometry(3, 3);
  const rocks = new THREE.InstancedMesh(boulder, rockMaterial({ tint: '#a4623c' }), 320);
  rocks.castShadow = rocks.receiveShadow = true;
  const density = [0.45, 0.12, 0.35, 0, 0.12];
  const LIMIT = { spruce: 4200, broad: 420 };
  const spruce: Planting[] = []; const broad: Planting[] = []; let rockCount = 0;
  const at = new THREE.Vector3(); const turn = new THREE.Euler();
  // No tree may stand between a parked camera (a desktop's, or a phone's, which is further back)
  // and the rover it's looking at.
  const sights = stops.filter((stop) => stop.world === 'earth').flatMap((stop) => [stop.framing, { ...stop.framing, ...stop.tall }].flatMap((framing, i) => {
    const here = road.frameAt(road.u(stop.at < 0 ? road.length + stop.at : stop.at)); const away = Math.cos(framing.pitch) * framing.distance * (i ? 1.45 : 1);
    const eye = here.position.clone().addScaledVector(here.forward, -Math.cos(framing.yaw) * away).addScaledVector(here.right, Math.sin(framing.yaw) * away);
    return [here.position.clone(), here.position.clone().addScaledVector(here.forward, Math.min(30, framing.ahead)).addScaledVector(here.right, Math.max(-12, Math.min(12, framing.toward)))].map((to) => new THREE.Line3(eye, to));
  }));
  const nearest = new THREE.Vector3(); const blocks = (x: number, z: number) => sights.some((sight) => { at.set(x, 0, z); sight.closestPointToPoint(at, true, nearest); return nearest.distanceTo(at) < 13 - 9 * Math.min(1, sight.closestPointToPointParameter(at, true) * 1.6); });
  // Nothing stands where the camera rides: behind the rover, or along the way to the launch framing.
  const last = stops.find((stop) => stop.id === 'launch')!; const lens: THREE.Vector3[] = [];
  const between = (t: number) => ({ yaw: follow.yaw + (last.framing.yaw - follow.yaw) * t, pitch: follow.pitch + (last.framing.pitch - follow.pitch) * t, distance: follow.distance + (last.framing.distance - follow.distance) * t });
  [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1].map(between).forEach((view) => { for (let m = 500; m <= road.length + last.at + 2; m += 3) { const here = road.frameAt(road.u(m)); const away = Math.cos(view.pitch) * view.distance; lens.push(here.position.clone().addScaledVector(here.forward, -Math.cos(view.yaw) * away).addScaledVector(here.right, Math.sin(view.yaw) * away)); } });
  // Street trees: fresh green, with a gold or a scarlet one now and then.
  const crown = (light: number, pick: number) => (pick < 0.1 ? new THREE.Color(1.4, 0.98, 0.3) : pick < 0.14 ? new THREE.Color(1.25, 0.52, 0.24) : new THREE.Color(0.7, 0.86, 0.42)).multiplyScalar(light);
  for (let attempt = 0; attempt < 60000; attempt += 1) {
    const x = BOARD.centre.x + (random() - 0.5) * BOARD.width * 0.92;
    const z = BOARD.centre.z + (random() - 0.5) * BOARD.depth * 0.92;
    const { distance, metres } = road.nearest(x, z);
    if (metres > 500 && lens.some((spot) => Math.hypot(spot.x - x, spot.z - z) < 7)) continue;
    if (distance < ROAD_WIDTH + 4 || river.distance(x, z) < river.width / 2 + 4 || flats.some((flat) => Math.hypot(x - flat.at.x, z - flat.at.z) < flat.radius)) continue;
    const weights = biomeWeights(metres);
    const y = land.heightAt(x, z);
    const s = 0.7 + random() * 0.9;
    if (weights[3] > 0.5) {
      // Loose rock lies on the level, not on the cliff faces.
      const steep = Math.max(Math.abs(land.heightAt(x + 2, z) - land.heightAt(x - 2, z)), Math.abs(land.heightAt(x, z + 2) - land.heightAt(x, z - 2)));
      if (rockCount < rocks.count && steep < 1.6 && random() < 0.1) {
        quaternion.setFromEuler(turn.set(random(), random(), random()));
        rocks.setMatrixAt(rockCount++, matrix.compose(at.set(x, y + s * 0.2, z), quaternion, scale.setScalar(s * (0.35 + random() ** 3 * 1.5))));
      }
      continue;
    }
    // Trees gather in stands with clearings between, thicker on the slopes.
    const stand = smoothstep(0.38, 0.6, fbm(x * 0.022 + 70, z * 0.022, 3) + Math.min(0.3, y * 0.022));
    const chance = weights.reduce((sum, w, b) => sum + w * density[b], 0) * (0.12 + 1.1 * stand);
    if (random() > chance) continue;
    const round = weights[2] > 0.5;
    const list = round ? broad : spruce;
    if (list.length >= LIMIT[round ? 'broad' : 'spruce']) continue;
    const light = 0.75 + random() * 0.4;
    if (blocks(x, z)) continue;
    list.push({
      x, y, z, metres, near: distance < 28, turn: random() * 6.3, size: round ? s * 0.85 : s * 0.9, tall: 0.9 + random() * 0.3,
      tone: round ? crown(light, random()) : new THREE.Color(0.37 * light, 0.48 * light, 0.4 * light)
    });
  }
  // The forest at the foot of the ten peaks, set out by lake.ts.
  sites.lakeTrees.forEach(({ at: where, size, near }, i) => { const light = 0.72 + random() * 0.34; spruce.push({ x: where.x, y: land.heightAt(where.x, where.z), z: where.z, metres: road.nearest(where.x, where.z).metres, near, turn: i * 2.4, size, tall: 1 + random() * 0.35, tone: new THREE.Color(0.33 * light, 0.45 * light, 0.39 * light) }); });
  rocks.count = rockCount;
  // Hoodoos on the open ground of the badlands, in loose families.
  const pillars: { x: number; y: number; z: number; tall: number; turn: number }[] = [];
  for (let attempt = 0; attempt < 1500 && pillars.length < 64; attempt += 1) {
    const family = road.beside(535 + random() * 175, (random() < 0.5 ? -1 : 1) * (13 + random() * 46));
    for (let k = 0; k < 4 && pillars.length < 64; k += 1) {
      const x = family.x + (random() - 0.5) * 11; const z = family.z + (random() - 0.5) * 11; const tall = 2.4 + random() ** 1.6 * 6.4;
      if (road.nearest(x, z).distance < 9.5 || flats.some((flat) => Math.hypot(x - flat.at.x, z - flat.at.z) < flat.radius * 0.95) || pillars.some((p) => Math.hypot(p.x - x, p.z - z) < 1.7) || lens.some((spot) => Math.hypot(spot.x - x, spot.z - z) < 9)) continue;
      if (Math.max(Math.abs(land.heightAt(x + 2, z) - land.heightAt(x - 2, z)), Math.abs(land.heightAt(x, z + 2) - land.heightAt(x, z - 2))) > 2.2 || blocks(x, z)) continue;
      pillars.push({ x, y: land.heightAt(x, z), z, tall, turn: random() * 6.3 });
    }
  }
  plantHoodoos(scene, pillars);
  scene.add(rocks);
  plantTrees(scene, 'spruce', spruce);
  plantTrees(scene, 'broad', broad);
  plantShrubs(scene, sites.shrubs);

  // Grass blades in a strip on both sides of the road, thinning outward, wherever nothing is
  // built: `built` marks every spot that has something lying or standing on the ground.
  const built = footprint(sitesOnly);
  const tufts: Tuft[] = [];
  for (let metres = -14; metres < 505; metres += 0.0125) {
    if (metres > span[0] - 6 && metres < span[1] + 6) continue;
    for (const side of [-1, 1]) {
      const out = 3.05 + random() ** 1.7 * 15;
      // The road's own start is open ground, and the first camera stands in it.
      const p = metres < 0 ? road.beside(0, (random() - 0.5) * 36, metres) : road.beside(metres, side * out, (random() - 0.5) * 1.2);
      const near = road.nearest(p.x, p.z);
      if (near.distance < 3 + random() * 0.5 || built(p.x, p.z)) continue;
      const weights = biomeWeights(near.metres);
      if (weights[3] > 0.4 || river.distance(p.x, p.z) < river.width / 2 + 5) continue;
      const patch = fbm(p.x * 0.3 + 40, p.z * 0.3, 3);
      if (patch < 0.34 && random() < 0.75) continue; // bare patches
      const tone = new THREE.Color(0, 0, 0);
      const dryness = Math.min(1, fbm(p.x * 0.03 + 9, p.z * 0.03, 3) + (random() - 0.4) * 0.5);
      weights.forEach((w, b) => { if (w > 0) tone.add(mix.copy(grass[b]).lerp(dry[b], Math.max(0, dryness)).multiplyScalar(w)); });
      tone.multiplyScalar(0.8 + random() * 0.55);
      tufts.push({ x: p.x, y: land.heightAt(p.x, p.z), z: p.z, metres: near.metres, size: (0.65 + random() * 0.8) * (0.75 + patch * 0.7), tone });
    }
  }
  const meadow = growGrass(scene, tufts);
  // Wildflowers in drifts: one colour leads each drift, the way they seed themselves.
  {
    const kinds = ['#f1efe6', '#efe9d6', '#e2c24e', '#8c7bbd', '#c67d8d', '#7290c4', '#c9794c'].map((c) => new THREE.Color(c)); const blooms: Bloom[] = [];
    for (let attempt = 0; attempt < 26000 && blooms.length < 6500; attempt += 1) {
      const m = random() * 520; const side = random() < 0.5 ? -1 : 1; const p = road.beside(m, side * (4.2 + random() ** 1.4 * 17));
      const drift = fbm(p.x * 0.075 + 13, p.z * 0.075 + 5, 3); if (drift < 0.49 && random() < 0.94) continue;
      const near = road.nearest(p.x, p.z);
      if (near.distance < 3.8 || biomeWeights(near.metres)[3] > 0.25 || river.distance(p.x, p.z) < river.width / 2 + 5 || built(p.x, p.z)) continue;
      const lead = Math.floor(fbm(p.x * 0.03 + 90, p.z * 0.03 + 4, 2) * 14) % kinds.length; const kind = kinds[random() < 0.72 ? lead : Math.floor(random() * kinds.length)];
      blooms.push({ x: p.x, y: land.heightAt(p.x, p.z), z: p.z, metres: near.metres, size: 0.8 + random() * 0.75, tone: kind.clone().multiplyScalar(0.75 + random() * 0.35) });
    }
    growFlowers(meadow, blooms);
  }

  // The Rockies on the western horizon: one ridged range, snow lying where it's high and not too
  // steep, hazed toward the sky colour so it sits far away.
  const haze = new THREE.Color();
  const rangeMaterial = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 1, fog: false, envMapIntensity: 0.6 });
  {
    const range = new THREE.PlaneGeometry(520, 1500, 110, 320).rotateX(-Math.PI / 2).translate(-860, 0, -400);
    const points = range.attributes.position as THREE.BufferAttribute;
    const ridged = (x: number, z: number) => { let sum = 0; let amp = 0.55; let f = 0.0055; let carry = 1; for (let o = 0; o < 6; o += 1) { const n = 1 - Math.abs(fbm(x * f + 31 + o * 7, z * f + 11, 1) * 2 - 1); const v = n * n * amp * carry; sum += v; carry = Math.min(1, n * 1.4); amp *= 0.5; f *= 2.1; } return sum; };
    for (let i = 0; i < points.count; i += 1) {
      const x = points.getX(i); const z = points.getZ(i);
      const across = 1 - Math.abs((x + 880) / 260) ** 2.2;
      points.setY(i, Math.max(0, across) * (60 + ridged(x, z) * 390) - 24);
    }
    range.computeVertexNormals();
    const normals = range.attributes.normal as THREE.BufferAttribute;
    const shades = new Float32Array(points.count * 3); const stone = new THREE.Color('#5a606c'); const snow = new THREE.Color('#eef2f8'); const pine = new THREE.Color('#2e3a38'); const shade = new THREE.Color();
    for (let i = 0; i < points.count; i += 1) {
      const y = points.getY(i); const n = fbm(points.getX(i) * 0.05, points.getZ(i) * 0.05, 3);
      shade.copy(pine).lerp(stone, smoothstep(55, 110, y + n * 40)).lerp(snow, smoothstep(120, 185, y + (n - 0.5) * 90) * smoothstep(0.42, 0.7, normals.getY(i) + (n - 0.5) * 0.3));
      shades.set([shade.r, shade.g, shade.b], i * 3);
    }
    range.setAttribute('color', new THREE.BufferAttribute(shades, 3));
    rangeMaterial.onBeforeCompile = (shader) => {
      shader.uniforms.uHaze = { value: haze }; shader.uniforms.noiseMap = noiseMap;
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCrag;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCrag = position;');
      // Crags finer than the mesh: gullies running down the faces, thrust beds across them, and
      // snow that holds in the hollows and slides off the ribs.
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <map_fragment>', `
          float gully = fbm3(vec2((vCrag.x + vCrag.z) * 0.085, vCrag.y * 0.022) + 3.0); float beds = vnoise(vec2(vCrag.y * 0.1 + fbm3(vCrag.xz * 0.02) * 5.0, vCrag.z * 0.012)); float grain = fbm2(vCrag.xz * 0.1 + vCrag.y * 0.06);
          float crag = gully * 0.6 + beds * 0.16 + grain * 0.34;
          float snowy = smoothstep(0.45, 0.8, diffuseColor.b * vColor.b);
          vec3 undoTint = 1.0 / max(vColor.rgb, vec3(0.05));
          float holds = smoothstep(0.4, 0.62, crag + (vCrag.y - 150.0) * 0.0024);
          vec3 face = mix(vec3(0.085, 0.095, 0.12), vec3(0.2, 0.2, 0.215), grain) * (0.75 + beds * 0.5);
          diffuseColor.rgb = mix(diffuseColor.rgb * (0.7 + crag * 0.6), undoTint * mix(face, vec3(0.86, 0.9, 0.97), holds), smoothstep(70.0, 125.0, vCrag.y + gully * 40.0));`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          // The slope of those crags, measured across three metres of mountain: from pixel to pixel it would alias.
          { float here = cragAt(vCrag); vec3 slope = vec3(cragAt(vCrag + vec3(3.0, 0.0, 0.0)), cragAt(vCrag + vec3(0.0, 3.0, 0.0)), cragAt(vCrag + vec3(0.0, 0.0, 3.0))) - here;
            vec3 out_ = (vec4(normal, 0.0) * viewMatrix).xyz; slope -= out_ * dot(slope, out_); normal = normalize((viewMatrix * vec4(normalize(out_ - slope * 4.2), 0.0)).xyz); }`)
        .replace('#include <common>', `#include <common>\nuniform vec3 uHaze; varying vec3 vCrag;\n${noiseGlsl}\nfloat cragAt(vec3 p) { return fbm3(vec2((p.x + p.z) * 0.085, p.y * 0.022) + 3.0) * 0.64 + fbm2(p.xz * 0.1 + p.y * 0.06) * 0.36; }`).replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, uHaze, 0.3 + 0.28 * (1.0 - smoothstep(0.0, 190.0, vCrag.y)));\n#include <opaque_fragment>');
    };
    scene.add(new THREE.Mesh(range, rangeMaterial));
  }

  // The cloud deck the rocket punches through. From the ground it's a high, thin layer.
  const clouds = new THREE.Group();
  const cloudMaterials = cloudPuffs().map((map) => new THREE.SpriteMaterial({ map, color: '#ffffff', transparent: true, opacity: 0.92, depthWrite: false, fog: false }));
  for (let i = 0; i < 90; i += 1) {
    const sprite = new THREE.Sprite(cloudMaterials[i % cloudMaterials.length]);
    sprite.position.set(pad.x + (random() - 0.5) * 1400, flight.cloudDeck + (random() - 0.5) * 50, pad.z + (random() - 0.5) * 1400);
    const breadth = 240 + random() * 280;
    sprite.scale.set(breadth, breadth * (0.42 + random() * 0.14), 1);
    clouds.add(sprite);
  }
  scene.add(clouds);

  const sky = createSky(scene);
  const glowLight = createGlowLight(scene);
  const distant = placed.map((group) => ({ group, radius: new THREE.Box3().setFromObject(group).getBoundingSphere(new THREE.Sphere()).radius + 12 }));
  const cloudSea = createCloudSea(scene, pad);
  const life = createLife(scene, sites.roofs, pad, land.heightAt); const air = createAir(scene, land.heightAt, still); let seconds = 0;
  // Each stop's live parts run while the rover is near, and once more as it leaves so they can
  // settle (the driveway regrimes, motors spin down).
  const wasActive = new Map<StopId, number>();
  scene.children.forEach((child) => { if (child.name === 'moon-rock') child.position.y = land.heightAt(child.position.x, child.position.z) + child.userData.settle; });
  return {
    scene,
    train: sites.train,
    interact(time: number, dt: number, activity: (id: StopId) => number) {
      seconds = time;
      if (!still) { drift.value = (time * 0.03) % 1000; setWind(time); sky.drift.value = time % 3600; } // the river slides downstream
      sites.tick(time, dt);
      (Object.keys(sites.interactions) as StopId[]).forEach((id) => {
        const active = activity(id);
        if (active > 0 || (wasActive.get(id) ?? 0) > 0) sites.interactions[id]?.update(time, dt, active);
        wasActive.set(id, active);
      });
    },
    sky,
    /** The grass blades, so the low tier can leave them out. */
    meadow,
    control(id: StopId, key: string, value: number) { sites.interactions[id]?.control?.(key, value); },
    road,
    heightAt: land.heightAt,
    pad: pad.clone().setY(1.2),
    update(time: number, altitude: number, eye: THREE.Vector3, focus: THREE.Vector3, rocketLit: number) {
      const time_ = seconds;
      sky.update(time, altitude, eye, focus);
      const lamps = sky.state.lamps;
      { const reach = (scene.fog as THREE.Fog).far; distant.forEach(({ group, radius }) => { group.visible = Math.hypot(group.position.x - eye.x, group.position.z - eye.z) - radius < reach; }); }
      lampHead.emissiveIntensity = 0.2 + lamps * 2.4;
      glowMaterial.opacity = lamps * 0.55;
      poolMaterial.opacity = lamps * 0.05;
      porch.intensity = lamps * 9;
      sites.light.sun.copy(sky.sunlight); sites.light.at.copy(sky.sunAt); sites.update(lamps); sites.look(eye);
      // From the ground the painted sky has its own clouds; these are for flying through.
      clouds.visible = altitude > 0.015;
      cloudMaterials.forEach((cloud) => { cloud.color.copy(sky.cloudTint); cloud.opacity = 0.92 * smoothstep(0.015, 0.12, altitude); });
      cloudSea(eye, altitude, sky.sunAt, sky.sunlight, sky.horizon, time_);
      haze.copy(sky.west);
      launch.light(rocketLit);
      air(time_, time, sky.horizon, lamps); life({ hour: time, lamps, stars: sky.stars(), horizon: sky.horizon, sunlight: sky.sunlight, sunAt: sky.sunAt, eye }, altitude);
      tarmac.wet.value = Math.max(0, 1 - time * 1.1);
      lightLamps(focus, lamps, rocketLit);
      glowLight(focus);
      // Grass blades are finer than a pixel past about sixty metres.
      meadow.children.forEach((patch) => { const ball = (patch as THREE.InstancedMesh).boundingSphere!; patch.visible = ball.center.distanceTo(eye) < ball.radius + 48; });
      return lamps;
    }
  };
}

// Marks, on a 40 cm grid, the ground covered by anything low in `objects` (drives, walls, pads),
// triangle by triangle, and answers whether a spot is covered.
function footprint(objects: THREE.Object3D[]) {
  const CELL = 0.4; const columns = Math.ceil(BOARD.width / CELL); const rows = Math.ceil(BOARD.depth / CELL);
  const left = BOARD.centre.x - BOARD.width / 2; const back = BOARD.centre.z - BOARD.depth / 2;
  const cells = new Uint8Array(columns * rows);
  const p = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  objects.forEach((object) => {
    object.updateMatrixWorld(true);
    object.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh || (mesh as THREE.InstancedMesh).isInstancedMesh) return;
      const position = mesh.geometry.attributes.position; const index = mesh.geometry.index;
      const count = index ? index.count : position.count;
      for (let i = 0; i + 2 < count; i += 3) {
        p.forEach((v, k) => v.fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(mesh.matrixWorld));
        if (Math.min(p[0].y, p[1].y, p[2].y) > 0.5) continue;
        const x0 = Math.floor((Math.min(p[0].x, p[1].x, p[2].x) - left) / CELL); const x1 = Math.floor((Math.max(p[0].x, p[1].x, p[2].x) - left) / CELL);
        const z0 = Math.floor((Math.min(p[0].z, p[1].z, p[2].z) - back) / CELL); const z1 = Math.floor((Math.max(p[0].z, p[1].z, p[2].z) - back) / CELL);
        const area = (p[1].x - p[0].x) * (p[2].z - p[0].z) - (p[2].x - p[0].x) * (p[1].z - p[0].z);
        for (let z = Math.max(0, z0); z <= Math.min(rows - 1, z1); z += 1) for (let x = Math.max(0, x0); x <= Math.min(columns - 1, x1); x += 1) {
          if (Math.abs(area) > 0.02) {
            const cx = left + (x + 0.5) * CELL; const cz = back + (z + 0.5) * CELL;
            const u = ((p[1].x - cx) * (p[2].z - cz) - (p[2].x - cx) * (p[1].z - cz)) / area;
            const v = ((p[2].x - cx) * (p[0].z - cz) - (p[0].x - cx) * (p[2].z - cz)) / area;
            if (u < -0.15 || v < -0.15 || u + v > 1.15) continue;
          }
          cells[z * columns + x] = 1;
        }
      }
    });
  });
  return (x: number, z: number) => cells[Math.floor((z - back) / CELL) * columns + Math.floor((x - left) / CELL)] === 1;
}
