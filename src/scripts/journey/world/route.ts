// Roads and the land around them. A road is a spline the rover follows, measured in metres,
// with fast "how far am I from the road, and how far along it" lookups for the terrain,
// trees and props. The Earth road also decides the landscape: which chapter (biome) each
// place belongs to, how hilly it is, and where ridges hide the next stop.
import * as THREE from 'three';
import { fbm, lerp, smoothstep } from '../util';

export type RoadFrame = { position: THREE.Vector3; forward: THREE.Vector3; right: THREE.Vector3 };
const UP = new THREE.Vector3(0, 1, 0);

export function makeRoad(points: [number, number][], sampleCount = 600) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  const length = curve.getLength();
  const samples = curve.getSpacedPoints(sampleCount);
  const spacing = length / sampleCount;
  // Every road here runs steadily toward -z, so samples are already sorted by z (descending):
  // a binary search finds the nearest stretch without scanning the whole road.
  const nearest = (x: number, z: number) => {
    let lo = 0; let hi = samples.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (samples[mid].z > z) lo = mid; else hi = mid; }
    let best = Infinity; let bestIndex = lo;
    for (const step of [-1, 1]) {
      for (let i = step < 0 ? lo : hi; i >= 0 && i < samples.length; i += step) {
        const dz = samples[i].z - z;
        if (dz * dz > best) break;
        const dx = samples[i].x - x;
        const d = dx * dx + dz * dz;
        if (d < best) { best = d; bestIndex = i; }
      }
    }
    return { distance: Math.sqrt(best), metres: bestIndex * spacing };
  };
  const u = (metres: number) => Math.min(1, Math.max(0, (metres < 0 ? length + metres : metres) / length));
  const frameAt = (t: number, out: RoadFrame = { position: new THREE.Vector3(), forward: new THREE.Vector3(), right: new THREE.Vector3() }) => {
    const clamped = Math.min(1, Math.max(0, t));
    curve.getPointAt(clamped, out.position);
    curve.getTangentAt(clamped, out.forward).setY(0).normalize();
    out.right.crossVectors(out.forward, UP).normalize();
    return out;
  };
  // A point beside the road: `side` metres to the right (negative: left), `along` further on.
  const beside = (metres: number, side: number, along = 0) => {
    const frame = frameAt(u(metres));
    return frame.position.addScaledVector(frame.right, side).addScaledVector(frame.forward, along);
  };
  return { curve, length, nearest, u, frameAt, beside };
}

export type Road = ReturnType<typeof makeRoad>;

// ---------- The Earth road and its landscape ----------

export const ROAD_WIDTH = 5;

export const earthRoad = makeRoad([
  [0, 12], [0, -18], [10, -48], [14, -80], [2, -112], [-16, -140], [-24, -175], [-12, -210], [10, -240],
  [22, -272], [16, -305], [0, -335], [-14, -365], [-16, -400], [-4, -432], [14, -462], [24, -495], [18, -530],
  [0, -560], [-18, -592], [-24, -628], [-10, -662], [2, -690]
]);

// Chapters by metres along the road. Each blends into the next over `blend` metres. `amplitude` is how high its hills get, far from the road.
export const biomes = [
  { name: 'street', from: 0, grass: '#4a7d2c', dry: '#869446', amplitude: 15 },
  { name: 'downtown', from: 150, grass: '#4f7f33', dry: '#8a9650', amplitude: 5 },
  { name: 'campus', from: 270, grass: '#467c2b', dry: '#829444', amplitude: 9 },
  { name: 'badlands', from: 534, grass: '#b5673f', dry: '#d3a074', amplitude: 13 },
  { name: 'prairie', from: 690, grass: '#a6965a', dry: '#ccb66e', amplitude: 8 }
] as const;
const BLEND = 30;

// How much of each chapter a point belongs to, from where it sits along the road.
export const biomeWeights = (metres: number) => biomes.map((biome, i) => {
  const next = biomes[i + 1];
  const entered = i === 0 ? 1 : smoothstep(biome.from - BLEND, biome.from + BLEND, metres);
  const left = next ? smoothstep(next.from - BLEND, next.from + BLEND, metres) : 0;
  return entered * (1 - left);
});

// The Bow River: it meanders across the whole board and crosses the road once, on the way
// into downtown. Described as z = centre(x), which is enough for a river that runs crosswise.
const CROSSING = 146;
const meander = (x: number) => Math.sin(x * 0.011 + 1.3) * 26 + Math.sin(x * 0.029 + 0.4) * 9;
const slope = (x: number) => 0.011 * 26 * Math.cos(x * 0.011 + 1.3) + 0.029 * 9 * Math.cos(x * 0.029 + 0.4);
const crossingAt = earthRoad.frameAt(earthRoad.u(CROSSING)).position;
const riverZ0 = crossingAt.z - meander(crossingAt.x);
export const river = {
  crossing: CROSSING,
  width: 20,
  depth: 3.4,
  water: -1.3,
  centre: (x: number) => riverZ0 + meander(x),
  slope,
  /** Distance from the river's centre line (close to exact while the bends stay gentle). */
  distance: (x: number, z: number) => Math.abs(z - riverZ0 - meander(x)) / Math.sqrt(1 + slope(x) ** 2)
};

export interface Flat { at: THREE.Vector3; radius: number }
export interface Ridge { at: THREE.Vector3; radius: number; height: number }
/** A flat-topped hill of layered rock: a cap, a band of cliff, and a skirt of fallen stone. `wide` and `deep` are half its size. */
export interface Mesa { x: number; z: number; wide: number; deep: number; height: number; turn: number }

/** How high a mesa stands at a spot, 0 to 1. Lobes push its outline in and out, and gullies cut into it. */
export function mesaAt({ x: X, z: Z, wide, deep, turn }: Mesa, x: number, z: number) {
  const dx = x - X; const dz = z - Z; if (Math.abs(dx) + Math.abs(dz) > (wide + deep) * 2.6) return 0;
  const u = (dx * Math.cos(turn) - dz * Math.sin(turn)) / wide; const v = (dx * Math.sin(turn) + dz * Math.cos(turn)) / deep;
  const lobes = (fbm(x * 0.028 + 40, z * 0.028 + 9, 3) - 0.47) * 0.75; const gully = 1 - Math.abs(fbm(x * 0.07 + 21, z * 0.07 + 5, 3) * 2 - 1);
  const r = Math.hypot(u, v) + lobes + (gully ** 3) * 0.22;
  const cliff = 1 - 0.56 * smoothstep(0.66, 0.8, r); const skirt = Math.max(0, 1 - Math.max(0, r - 0.8) / 0.75);
  return r < 0.8 ? cliff : 0.44 * skirt ** 1.7;
}

// The ground only rolls near the road and climbs into hills a good way back from it, so from
// anywhere on the drive the view runs out over it to the mountains. No hill may stand in the road's line of sight.
export function createLand(flats: Flat[], ridges: Ridge[], mesas: Mesa[], board: { centre: THREE.Vector3; width: number; depth: number }) {
  // The river cuts its channel through everything, the road included: the road crosses on a
  // bridge, so the land under it is carved too.
  const BANK = 7;
  const heightAt = (x: number, z: number) => {
    const fromRiver = river.distance(x, z);
    const land = groundAt(x, z) * (0.12 + 0.88 * smoothstep(river.width / 2 + BANK, river.width / 2 + 75, fromRiver)); // a valley, not a trench
    if (fromRiver > river.width / 2 + BANK) return land;
    return lerp(-river.depth, land, smoothstep(river.width / 2 - 3, river.width / 2 + BANK, fromRiver));
  };
  const groundAt = (x: number, z: number) => {
    const { distance, metres } = earthRoad.nearest(x, z);
    let mask = smoothstep(ROAD_WIDTH + 2, 26, distance);
    for (const flat of flats) { const dx = x - flat.at.x; const dz = z - flat.at.z; const away = dx * dx + dz * dz; if (away < (flat.radius * 1.3) ** 2) mask *= smoothstep(flat.radius * 0.75, flat.radius * 1.3, Math.sqrt(away)); }
    const edge = 1 - smoothstep(0.36, 0.5, Math.max(Math.abs(x - board.centre.x) / board.width, Math.abs(z - board.centre.z) / board.depth));
    if (mask <= 0 || edge <= 0) return 0;
    const weights = biomeWeights(metres);
    const amplitude = weights.reduce((sum, w, i) => sum + w * biomes[i].amplitude, 0);
    const climb = 0.2 + 0.8 * smoothstep(22, 120, distance);
    let h = (fbm(x * 0.011 + 3, z * 0.011 + 7, 4) - 0.3) * amplitude * 1.6 * climb + fbm(x * 0.05, z * 0.05, 2) * (1.6 + 2.4 * climb) + (fbm(x * 0.16, z * 0.16, 3) - 0.45) * 1.1;
    // Ridges carry gullies and shoulders: noise bends their outline and cuts into their flanks.
    if (ridges.some((ridge) => Math.hypot(x - ridge.at.x, z - ridge.at.z) < ridge.radius * 5 + 30)) {
      const bendX = (fbm(x * 0.03 + 60, z * 0.03, 3) - 0.45) * 18; const bendZ = (fbm(x * 0.03, z * 0.03 + 60, 3) - 0.45) * 18;
      const cut = 0.78 + 0.42 * (1 - Math.abs(fbm(x * 0.045 + 21, z * 0.045 + 5, 3) * 2 - 1)) ** 2;
      for (const ridge of ridges) h += ridge.height * cut * Math.exp(-((Math.hypot(x + bendX - ridge.at.x, z + bendZ - ridge.at.z) / ridge.radius) ** 2));
    }
    // Badlands: low benches, and flat-topped mesas standing on them, like the coulees east of Calgary.
    const badlands = weights[3];
    if (badlands > 0 && h > 0) h = h * (1 - badlands) + (Math.floor(h / 4) * 4 + (h % 4) * 0.3) * badlands;
    if (mesas.length) { const lumps = (fbm(x * 0.09 + 5, z * 0.09, 2) - 0.45) * 1.4; for (const mesa of mesas) h = Math.max(h, mesa.height * mesaAt(mesa, x, z) + lumps); }
    return Math.max(0, h) * mask * edge;
  };
  return { heightAt };
}
