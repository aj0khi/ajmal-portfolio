// What stands at each stop, grey-boxed for Phase 1: houses on the street, the Chinook Clean job
// site, the HVAC Express house, three road signs, the campus (gate, lab, BlackBox cart, arcade
// lounge, soccer pitch), the rover team garage, the Mars yard in the badlands, and the pad.
// Everything is placed by stop metres, so moving a stop in journey.ts moves its site with it.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { stops, type StopId } from '../../../data/journey';
import { rocks } from '../keep';
import { hitbox, hotspots } from '../play';
import { sound } from '../sound';
import { moonRock } from './space';
import { hashChain, motorBus, roverLoop, snakeBoard, waybionicArm, type Sculpture } from '../models/sculptures';
import { display, display as display_, materialMaker, mergeStatic, sans, seeded, softDot } from '../util';
import { banners } from './banner-list';
import { arcade } from './arcade';
import { penalties, plasmaBlade, recorder } from './attractions';
import { Glow } from './glow';
import { burster, busGame, comfortGame, sliceGame, steadyGame, tamperGame, type BladeRig } from './games';
import { clockText, game, launchers, type Game } from '../game';
import { log } from '../log';
import { createBalloons, createTrain, fossil } from './passing';
import { boulderGeometry, plantHoodoos, rockMaterial } from './rock';
import { roverGarage } from './shed';
import { createWeather } from './weather';
import { closeup, say, type Shot } from '../closeup';
import { bannerPole } from './banners';
import { calgaryTower, olympicOval, saddledome } from './calgary';
import { buildCity, campusLibrary, createFireworks, roboticsLab } from './city';
import { earthRoad, river, type Flat } from './route';
import { buildHouse, roomTexture } from './house';
import { driveway } from './hoop';
import { tenPeaks, type LakeTree } from './lake';
import { arcadeSign, containers, Kit, crowdStand, domeDress, labFins, pitchside, shedYard, yard, type Style } from './dress';
import { castConcrete, metricBox, picture } from './surfaces';
import { brick, concrete, corrugated, hazardStripes } from './textures';

// A stop's live parts: `update` runs while the stop is near (`active` 0..1, 1 = parked here);
// `control` takes the card's sliders and buttons.
export interface Interaction {
  update: (time: number, dt: number, active: number) => void;
  control?: (key: string, value: number) => void;
}
const fromSculpture = (piece: Sculpture): Interaction => ({ update: piece.update, control: piece.control });

// Win, draw and loss chances when each side's goals follow a Poisson distribution with the
// given expected goals: the model family the Soccer Intelligence Lab uses (uncalibrated here).
function outcomes(home: number, away: number) {
  const pmf = (rate: number) => { const out: number[] = []; let p = Math.exp(-rate); for (let k = 0; k <= 10; k += 1) { out.push(p); p *= rate / (k + 1); } return out; };
  const h = pmf(home); const a = pmf(away);
  let win = 0; let draw = 0; let loss = 0;
  h.forEach((ph, i) => a.forEach((pa, j) => { if (i > j) win += ph * pa; else if (i === j) draw += ph * pa; else loss += ph * pa; }));
  const total = win + draw + loss;
  return { home: win / total, draw: draw / total, away: loss / total };
}

const metresOf = (id: StopId) => stops.find((stop) => stop.id === id)!.at;
const material = materialMaker(0.82);

function box(w: number, h: number, d: number, paint: THREE.Material | THREE.ColorRepresentation, x = 0, y = h / 2, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), paint instanceof THREE.Material ? paint : material(paint));
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** A camera position or target given in a group’s own space. */
const inside = (group: THREE.Object3D, x: number, y: number, z: number) => { group.updateWorldMatrix(true, false); return group.localToWorld(new THREE.Vector3(x, y, z)); };

/** Every group stood at a stop. Past the fog they can't be seen, so earth.ts doesn't draw them. */
export const placed: THREE.Group[] = [];
// A group standing beside the road at a stop, turned so its front (+z) faces the road.
function site(metres: number, side: number, along = 0) {
  const group = new THREE.Group();
  const at = earthRoad.beside(metres, side, along);
  group.position.copy(at);
  const facing = earthRoad.beside(metres, 0, along);
  group.lookAt(facing.x, 0, facing.z);
  placed.push(group);
  return { group, at };
}

// Canvas text on a board, redrawn once the display font has loaded.
function signTexture(text: string, colors: { board: string; ink: string }, size: [number, number] = [512, 192]) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = size;
  const context = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const draw = () => {
    context.fillStyle = colors.board;
    context.fillRect(0, 0, size[0], size[1]);
    context.strokeStyle = colors.ink;
    context.lineWidth = 6;
    context.strokeRect(10, 10, size[0] - 20, size[1] - 20);
    context.fillStyle = colors.ink;
    context.font = `800 ${Math.round(size[1] * 0.5)}px ${display()}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(text, size[0] / 2, size[1] / 2 + 4);
    texture.needsUpdate = true;
  };
  draw();
  document.fonts?.load(`800 64px ${display()}`).then(draw, () => undefined);
  return texture;
}

// The HVAC Express van: a cargo van cut from its side profile, wheel arches and all, with the
// company's logo on both flanks. Its nose is +z; it stands on y = 0.
function serviceVan() {
  const van = new THREE.Group();
  const HALF = 1.02; // half the body's width, before its bevel
  const SKIN = HALF + 0.055; // where the side panels sit, just proud of the bevelled body
  const paint = material('#f1efe9', { roughness: 0.38, metalness: 0.1 });
  const dark = material('#1b1d23', { roughness: 0.6 });
  const glass = material('#141b26', { roughness: 0.12, metalness: 0.4 });
  const seam = material('#a9a8a3');
  // Shapes are drawn in (forward, up); this stands them up along the van.
  const upright = (geometry: THREE.BufferGeometry, x = 0) => geometry.rotateY(-Math.PI / 2).translate(x, 0, 0);
  const add = (geometry: THREE.BufferGeometry, paintwork: THREE.Material, casts = false) => {
    const mesh = new THREE.Mesh(geometry, paintwork);
    mesh.castShadow = casts; mesh.receiveShadow = true;
    van.add(mesh);
    return mesh;
  };
  const AXLES = [-1.72, 1.72]; const ARCH = 0.55; const SILL = 0.42;
  const body = new THREE.Shape();
  body.moveTo(-2.66, SILL);
  AXLES.forEach((z) => { body.lineTo(z - ARCH, SILL); body.absarc(z, SILL, ARCH, Math.PI, 0, true); });
  ([[2.62, SILL], [2.7, 0.75], [2.66, 1.12], [2.42, 1.32], [1.98, 1.46], [1.32, 2.42], [1.08, 2.54], [-2.56, 2.54], [-2.66, 2.42]] as const).forEach(([z, y]) => body.lineTo(z, y));
  body.closePath();
  add(upright(new THREE.ExtrudeGeometry(body, { depth: HALF * 2, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2, curveSegments: 14 }), HALF), paint, true);
  // Dark wells, so the arches read as openings.
  van.add(box(1.9, 0.62, 4.7, dark, 0, 0.66, 0));

  // Windscreen, laid on the slope between the bonnet and the roof.
  const slope = Math.atan2(0.66, 0.96);
  const screen = box(1.78, 0.98, 0.03, glass, 0, 1.94, 1.65);
  screen.position.add(new THREE.Vector3(0, Math.sin(slope), Math.cos(slope)).multiplyScalar(0.055));
  screen.rotation.x = -slope;
  van.add(screen);

  const logo = vanLogo();
  [-1, 1].forEach((side) => {
    const x = side * SKIN;
    const panel = (points: [number, number][], paintwork: THREE.Material, proud = 0.004) => {
      const geometry = upright(new THREE.ShapeGeometry(new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)))), x + side * proud);
      // Drawn facing -x; the right-hand side needs its triangles turned around.
      if (side > 0) { const index = geometry.index!; for (let i = 0; i < index.count; i += 3) { const first = index.getX(i); index.setX(i, index.getX(i + 2)); index.setX(i + 2, first); } geometry.computeVertexNormals(); }
      add(geometry, paintwork);
    };
    panel([[0.5, 1.5], [1.84, 1.5], [1.27, 2.3], [0.5, 2.3]], glass); // cab door glass
    panel([[0.36, 0.5], [0.385, 0.5], [0.385, 2.44], [0.36, 2.44]], seam);
    panel([[-2.6, 0.98], [2.6, 0.98], [2.6, 1.07], [-2.6, 1.07]], material('#f26a1b', { roughness: 0.45 }));
    panel([[-1.1, 0.5], [1.1, 0.5], [1.1, 0.62], [-1.1, 0.62]], dark); // the sill's rubbing strip
    van.add(box(0.03, 0.05, 0.2, dark, x + side * 0.015, 1.3, 0.66)); // door handle
    van.add(box(0.2, 0.3, 0.1, dark, side * (SKIN + 0.12), 1.68, 1.66)); // mirror
    const sign = add(new THREE.PlaneGeometry(2.5, 1.15), logo);
    sign.position.set(side * (SKIN + 0.008), 1.75, -1.12);
    sign.rotation.y = (side * Math.PI) / 2;
    // Lights, front and back.
    van.add(box(0.44, 0.2, 0.08, material('#fff4da', { emissive: '#ffe9bd', emissiveIntensity: 0.7, roughness: 0.2 }), side * 0.76, 1.02, 2.72));
    van.add(box(0.12, 0.5, 0.06, material('#d8130c', { emissive: '#d8130c', emissiveIntensity: 0.4, roughness: 0.3 }), side * 0.95, 1.3, -2.71));
  });
  // Grille, bumpers and number plates.
  van.add(box(0.98, 0.24, 0.06, dark, 0, 1.0, 2.74));
  [-0.05, 0.05].forEach((y) => van.add(box(0.94, 0.02, 0.08, material('#8f949b', { roughness: 0.3, metalness: 0.7 }), 0, 1 + y, 2.745)));
  van.add(box(2.14, 0.26, 0.2, dark, 0, 0.55, 2.7), box(2.14, 0.2, 0.18, dark, 0, 0.52, -2.72));
  [2.81, -2.82].forEach((z) => van.add(box(0.46, 0.14, 0.02, material('#e9e6df'), 0, 0.56, z)));
  // Wheels: a tyre and a steel hub.
  AXLES.forEach((z) => [-1, 1].forEach((side) => {
    ([[0.42, 0.26, '#17181b', 0], [0.25, 0.28, '#a6aab0', 0.005], [0.08, 0.3, '#3a3a40', 0.01]] as const).forEach(([radius, width, colour, out]) => {
      const wheel = add(new THREE.CylinderGeometry(radius, radius, width, 22), material(colour), true);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(side * (0.94 + out), 0.42, z);
    });
  }));
  // A ladder on the roof bars.
  [-1.9, -0.4, 0.8].forEach((z) => van.add(box(2, 0.06, 0.07, dark, 0, 2.7, z)));
  [0.25, 0.75].forEach((x) => van.add(box(0.06, 0.09, 3.7, '#c9ccd0', x, 2.78, -0.65)));
  for (let z = -2.3; z <= 1.1; z += 0.34) van.add(box(0.5, 0.04, 0.05, '#c9ccd0', 0.5, 2.78, z));
  return van;
}

// The company's own logo (white and orange, so it sits on a navy panel), redrawn once it loads.
function vanLogo() {
  const canvas = document.createElement('canvas');
  canvas.width = 640; canvas.height = 294;
  const context = canvas.getContext('2d')!;
  const board = () => { context.fillStyle = '#10264a'; context.fillRect(0, 0, 640, 294); };
  board();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  new THREE.ImageLoader().load('/journey/logos/hvac-express.webp', (image) => {
    const fit = Math.min(560 / image.width, 250 / image.height);
    board();
    context.drawImage(image, (640 - image.width * fit) / 2, (294 - image.height * fit) / 2, image.width * fit, image.height * fit);
    texture.needsUpdate = true;
  }, undefined, () => undefined);
  return material('#ffffff', { map: texture, roughness: 0.45 });
}

export function buildSites(scene: THREE.Scene, still: boolean) {
  // Things that keep running wherever the rover is (a lit torch is seen from several stops).
  let look: (eye: THREE.Vector3) => void = () => undefined;
  const always: ((time: number, dt: number, lamps: number) => void)[] = [];
  let dusk = 1; // how dark it is: the street lamps' level
  const flats: Flat[] = [];
  const interactions: Partial<Record<StopId, Interaction>> = {};
  const chimneys: THREE.Vector3[] = [];

  // ---------- The street ----------
  const windowGlass = new THREE.MeshStandardMaterial({ color: '#0d1016', emissive: '#ffffff', emissiveMap: roomTexture(), emissiveIntensity: 1, roughness: 0.08, metalness: 0.1, envMapIntensity: 1.4 });
  const porchLamp = new THREE.MeshStandardMaterial({ color: '#fff4dc', emissive: '#ffcf8a', emissiveIntensity: 1, roughness: 0.4 });
  const shrubs: THREE.Vector3[] = [];
  const house = (metres: number, side: number, colour: string, style: Style) => {
    const { group, at } = site(metres, side);
    const built = buildHouse(colour, windowGlass, porchLamp, style);
    group.add(yard(style));
    group.add(built.group);
    group.updateMatrixWorld(true);
    shrubs.push(...built.shrubs.map((spot) => group.localToWorld(spot)));
    chimneys.push(group.localToWorld(new THREE.Vector3(-2.8, 8.05, -1.6)));
    scene.add(group);
    flats.push({ at, radius: 16 });
    return group;
  };
  const mine = house(metresOf('home'), -12, '#ffc21c', { door: '#e0150c', accent: '#0e4fc4' });
  interactions.home = { update: driveway(mine) };
  house(54, 13, '#ff4f93', { door: '#ffc800', accent: '#ffffff', car: '#ffc400' });
  house(66, -13, '#1668ea', { door: '#ff6a00', accent: '#ffd21f', car: '#f5190e' });
  house(112, -13, '#12a551', { door: '#ffc800', accent: '#fff3d0', car: '#0b62d6' }); // clear of the Bow's bank

  // A small flock wheeling over town in a loose V, wings beating, gliding now and then.
  // Each wing is its own instance so the pair can beat up and down together.
  {
    const BIRDS = 9;
    const wingShape = (tip: number) => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.35, tip, 0, -0.05, 0, 0, -0.3], 3));
      return geometry;
    };
    const feathers = new THREE.MeshBasicMaterial({ color: '#1c1d24', side: THREE.DoubleSide });
    const wings = [wingShape(-1.1), wingShape(1.1)].map((shape) => new THREE.InstancedMesh(shape, feathers, BIRDS));
    wings.forEach((wing) => { wing.frustumCulled = false; scene.add(wing); });
    const bird = new THREE.Object3D();
    const beat = new THREE.Matrix4(); const matrix = new THREE.Matrix4();
    const head = new THREE.Vector3();
    const centre = earthRoad.beside(230, 0);
    const fly = (time: number) => {
      const lap = time * 0.05;
      head.set(centre.x + Math.cos(lap) * 120, 58 + Math.sin(lap * 3) * 6, centre.z + Math.sin(lap) * 160);
      const heading = Math.atan2(-Math.sin(lap) * 120, Math.cos(lap) * 160);
      for (let b = 0; b < BIRDS; b += 1) {
        const rank = Math.ceil(b / 2); const side = b === 0 ? 0 : b % 2 ? -1 : 1;
        bird.position.copy(head).setY(head.y - rank * 0.4);
        bird.rotation.set(0, heading, 0);
        bird.translateZ(-rank * 3.2);
        bird.translateX(side * rank * 2.6);
        bird.scale.setScalar(1.3);
        bird.updateMatrix();
        const glide = Math.sin(time * 0.7 + b) > 0.6 ? 0.12 : 1;
        const flap = Math.sin(time * 9 + b * 0.9) * 0.55 * glide;
        wings.forEach((wing, w) => wing.setMatrixAt(b, matrix.multiplyMatrices(bird.matrix, beat.makeRotationZ(w === 0 ? -flap : flap))));
      }
      wings.forEach((wing) => { wing.instanceMatrix.needsUpdate = true; });
    };
    fly(0);
    if (!still) always.push(fly);
  }

  // Chinook Clean: a neighbour's driveway, half washed, with the pressure-washer trailer.
  {
    const chinook = house(metresOf('chinook'), -12, '#0fb9b4', { door: '#ff5a1f', accent: '#ffd21f' });
    // The driveway is clean concrete under a grime layer; the cleaner erases grime as it passes.
    const W = 512; const H = 896;
    const display = document.createElement('canvas'); display.width = W; display.height = H;
    const grime = document.createElement('canvas'); grime.width = W; grime.height = H;
    const view = display.getContext('2d')!; const dirt = grime.getContext('2d')!;
    const random = seeded(31);
    const soil = () => {
      dirt.globalCompositeOperation = 'source-over';
      dirt.fillStyle = '#4a463b';
      dirt.fillRect(0, 0, W, H);
      // Years of it: soft algae and soil stains, oil drips where a car parks, tyre marks.
      const stain = (x: number, y: number, r: number, tone: string, strength: number) => {
        const spot = dirt.createRadialGradient(x, y, 0, x, y, r);
        spot.addColorStop(0, `rgba(${tone},${strength})`); spot.addColorStop(0.55, `rgba(${tone},${strength * 0.55})`); spot.addColorStop(1, `rgba(${tone},0)`);
        dirt.fillStyle = spot; dirt.fillRect(x - r, y - r, r * 2, r * 2);
      };
      for (let i = 0; i < 150; i += 1) stain(random() * W, random() * H, 14 + random() ** 2 * 110, ['28,27,20', '96,88,70', '48,54,34', '70,60,48'][i % 4], 0.1 + random() * 0.25);
      for (let i = 0; i < 26; i += 1) stain(W * 0.5 + (random() - 0.5) * 120, H * 0.4 + (random() - 0.5) * 200, 5 + random() * 24, '10,9,9', 0.5);
      [0.27, 0.73].forEach((x) => { for (let y = 0; y < H; y += 12) stain(x * W + (random() - 0.5) * 10, y, 34, '18,17,16', 0.13); });
      for (let i = 0; i < 16000; i += 1) { dirt.fillStyle = `rgba(${random() > 0.4 ? '16,14,11' : '150,142,122'},${random() * 0.28})`; dirt.fillRect(random() * W, random() * H, 1 + random() * 1.6, 1 + random() * 1.6); }
    };
    const slabPhoto = new Image();
    slabPhoto.onload = () => compose();
    slabPhoto.src = '/journey/surfaces/concrete.webp';
    const compose = () => {
      view.fillStyle = '#cfcbc0';
      view.fillRect(0, 0, W, H);
      if (slabPhoto.complete && slabPhoto.naturalWidth) { view.save(); view.globalAlpha = 0.75; for (let y = 0; y < H; y += 256) for (let x = 0; x < W; x += 256) view.drawImage(slabPhoto, x, y, 256, 256); view.restore(); }
      // Chalked on the concrete, for whoever washes it.
      view.save(); view.globalAlpha = 0.82; view.fillStyle = '#2f6fa8'; view.textAlign = 'center'; view.textBaseline = 'middle';
      view.font = `800 118px ${display_()}`; view.fillText('YOU', W / 2, H * 0.26); view.fillText('MISSED', W / 2, H * 0.42); view.fillText('A SPOT', W / 2, H * 0.58); view.restore();
      view.drawImage(grime, 0, 0);
      // Expansion joints stay dark, washed or not.
      view.fillStyle = 'rgba(38,35,30,0.85)';
      [1 / 3, 2 / 3].forEach((y) => view.fillRect(0, y * H - 2, W, 4));
      view.fillRect(W / 2 - 2, 0, 4, H);
      texture.needsUpdate = true;
    };
    const texture = new THREE.CanvasTexture(display);
    texture.anisotropy = 8;
    const slabNormals = picture('surfaces/concrete-n', false).clone(); slabNormals.repeat.set(3, 5);
    texture.colorSpace = THREE.SRGBColorSpace;
    soil();
    const slab = new THREE.Mesh(new THREE.PlaneGeometry(4, 7), new THREE.MeshStandardMaterial({ map: texture, normalMap: slabNormals, roughness: 0.88 }));
    slab.rotation.x = -Math.PI / 2;
    slab.position.set(2.2, 0.1, 7.5);
    slab.receiveShadow = true;
    chinook.add(slab);
    compose();
    // A flat surface cleaner, the tool for driveways, with its spray skirt.
    const cleaner = new THREE.Group();
    cleaner.add(box(0.06, 1.1, 0.06, '#2b2c31', 0, 0.75, -0.45));
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.5, 0.16, 24), material('#f5190e'));
    deck.position.y = 0.12;
    deck.castShadow = true;
    cleaner.add(deck);
    const mist = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.7, 0.12, 24, 1, true), new THREE.MeshBasicMaterial({ color: '#d9f2ff', transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }));
    mist.position.y = 0.08;
    cleaner.add(mist);
    chinook.add(cleaner);
    // A work light on the trailer, the way crews light a driveway before sunrise.
    const worklight = new Glow(0xfff1dc, 26, 16, 1.4);
    worklight.position.set(2.4, 4.4, 8.4);
    chinook.add(worklight);
    // The cleaner works in rows across the driveway. Until the visitor takes over it runs as a
    // demo; after that it only cleans while they hold the button.
    let progress = 0; let spraying = false; let touched = false;
    const washed = new Set<number>(); let shone = false; let steering = false; let painted = -1;
    const ROWS = 7;
    const placeCleaner = () => {
      const row = Math.min(ROWS - 1, Math.floor(progress * ROWS));
      const across = (progress * ROWS) % 1;
      const u = row % 2 ? 1 - across : across;
      const v = (row + 0.5) / ROWS;
      cleaner.position.set(2.2 - 1.6 + u * 3.2, 0.1, 7.5 - 3.5 + v * 7);
      return { x: (0.1 + u * 0.8) * W, y: v * H };
    };
    placeCleaner();
    const wash = (x: number, y: number) => {
      dirt.globalCompositeOperation = 'destination-out';
      dirt.beginPath(); dirt.arc(x, y, W / ROWS * 0.95, 0, Math.PI * 2); dirt.fill();
      for (let gx = 0; gx < 8; gx += 1) for (let gy = 0; gy < 14; gy += 1) if (Math.hypot((gx + 0.5) * 64 - x, (gy + 0.5) * 64 - y) < 74) washed.add(gy * 8 + gx);
      if (washed.size >= 108 && !shone) { shone = true; if (touched && game.current !== race) { sound.play('win'); say('Spotless. Chinook Clean would like a word about a job.'); } }
    };
    const again = () => { progress = 0; washed.clear(); shone = false; soil(); compose(); placeCleaner(); };
    // Push the cleaner about by hand.
    const face = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.1); const spot = new THREE.Vector3(); const was = new THREE.Vector2(-1, -1);
    const push = (ray: THREE.Ray) => {
      if (!ray.intersectPlane(face, spot)) return;
      chinook.worldToLocal(spot);
      const x = Math.min(1.95, Math.max(-1.95, spot.x - 2.2)); const z = Math.min(3.45, Math.max(-3.45, spot.z - 7.5));
      cleaner.position.set(2.2 + x, 0.1, 7.5 + z);
      const px = (x / 4 + 0.5) * W; const py = (z / 7 + 0.5) * H;
      const steps = was.x < 0 ? 1 : Math.max(1, Math.ceil(Math.hypot(px - was.x, py - was.y) / 24));
      for (let n = 1; n <= steps; n += 1) wash(was.x < 0 ? px : was.x + ((px - was.x) * n) / steps, was.x < 0 ? py : was.y + ((py - was.y) * n) / steps);
      was.set(px, py); compose();
    };
    const drive = hitbox(4, 0.5, 7, 2.2, 0.2, 7.5); chinook.add(drive);
    hotspots.push({ target: drive, stop: 'chinook', label: () => 'Drag to wash it yourself', playable: () => game.current?.id === 'wash', drag: { start: (ray) => { touched = steering = true; was.set(-1, -1); push(ray); }, move: push, end: () => { steering = false; } } });
    // The same driveway against the clock.
    const splash = burster(chinook, 420, 0.13, 6.5, false); const LIMIT = 45; let clock = 0; let was_ = 0;
    const race: Game = {
      id: 'wash', title: 'Rinse run', rule: 'Drag the washer over every last bit of grime before the time runs out.', low: true, show: clockText,
      shot: { stop: 'chinook', wide: 7.4, eye: inside(chinook, 5.4, 7.6, 16.4), look: inside(chinook, 1.9, 0, 7.6), fov: 40, hint: '' },
      ready: () => { again(); touched = true; spraying = false; clock = 0; }, leave: () => { touched = steering = false; }
    };
    launchers.wash = () => game.open(race);
    const spatter = (dt: number) => {
      splash.update(dt); if (!steering) return; was_ -= dt; if (was_ > 0) return; was_ = 0.03;
      splash.throw(cleaner.position.x, 0.16, cleaner.position.z, 7, 2.6, ['#dff4ff', '#a9dcf5', '#ffffff'][Math.floor(Math.random() * 3)], 0.75, 0.55);
    };
    const timed = (dt: number) => {
      if (game.current !== race) return;
      if (game.phase === 'ready' && washed.size) again(); // no head starts
      if (game.phase !== 'on') return;
      clock += dt; const share = Math.min(1, washed.size / 108); game.status(clockText(LIMIT - clock), `${Math.round(share * 100)}% clean`, LIMIT - clock < 8);
      if (share >= 1) game.finish(clock, clock < 14 ? 3 : clock < 22 ? 2 : 1, 'Spotless. Chinook Clean would like a word about a job.');
      else if (clock >= LIMIT) game.finish(clock, 0, `${Math.round(share * 100)}% clean. Work in rows, overlapping a little.`);
    };
    interactions.chinook = {
      control: (key, value) => {
        if (key === 'spray') { spraying = value > 0; touched = true; if (value > 0 && progress >= 1) again(); }
        if (key === 'reset') again();
      },
      update: (time, dt, active) => {
        spatter(dt); timed(dt);
        const working = steering || (touched ? spraying : active > 0.6);
        mist.visible = working;
        sound.level('spray', active > 0.3 && working && touched ? 0.07 : 0);
        deck.rotation.y = working ? time * 14 : deck.rotation.y;
        if (active < 0.05 && !touched && progress > 0) again();
        if (steering || !working || progress >= 1) return;
        progress = Math.min(1, progress + dt * 0.08);
        const at = placeCleaner();
        wash(at.x, at.y);
        // Repainting and re-uploading the picture is the dear part; fifteen times a second is plenty.
        if (time - painted > 0.066 || progress >= 1) { painted = time; compose(); }
      }
    };
    // The rig: a tandem-frame utility trailer with a water tank, an engine-driven washer, a hose
    // reel and the company's name along its boards. Its tongue is +z.
    const trailer = new THREE.Group();
    const frame = material('#1d1f24', { roughness: 0.45, metalness: 0.55 }); const steel = material('#a9adb2', { roughness: 0.32, metalness: 0.85 });
    const red = material('#e0150c', { roughness: 0.38 }); const rubber = material('#141416', { roughness: 0.92 });
    trailer.add(box(1.9, 0.07, 3.3, '#6b5640', 0, 0.66), box(2.0, 0.12, 0.08, frame, 0, 0.62, 1.68), box(2.0, 0.12, 0.08, frame, 0, 0.62, -1.68));
    const lettering = material('#ffffff', { map: signTexture('Chinook Clean', { board: '#e9e4d8', ink: '#e0150c' }, [1024, 176]), roughness: 0.5 });
    [-1, 1].forEach((side) => {
      trailer.add(box(0.05, 0.52, 3.36, '#e9e4d8', side * 0.98, 0.93), box(0.07, 0.06, 3.42, frame, side * 0.98, 1.21));
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 0.5), lettering); plate.position.set(side * 1.008, 0.93, 0); plate.rotation.y = (side * Math.PI) / 2; trailer.add(plate);
      // Wheel, hub and mudguard.
      ([[0.36, 0.22, rubber], [0.2, 0.235, steel], [0.06, 0.26, frame]] as const).forEach(([r, w, m]) => { const wheel = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 28), m); wheel.rotation.z = Math.PI / 2; wheel.position.set(side * 1.16, 0.36, -0.1); wheel.castShadow = true; trailer.add(wheel); });
      const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.3, 24, 1, true, Math.PI / 2, Math.PI), new THREE.MeshStandardMaterial({ color: '#1d1f24', roughness: 0.4, metalness: 0.5, side: THREE.DoubleSide })); guard.rotation.set(0, 0, Math.PI / 2); guard.position.set(side * 1.17, 0.4, -0.1); guard.castShadow = true; trailer.add(guard);
      trailer.add(box(0.16, 0.1, 0.03, material('#d8130c', { emissive: '#ff2a1c', emissiveIntensity: 0.7, roughness: 0.3 }), side * 0.84, 0.62, -1.73));
      const beam = box(0.07, 0.09, 1.35, frame, side * 0.36, 0.56, 2.2); beam.rotation.y = -side * 0.5; trailer.add(beam);
    });
    trailer.add(box(0.12, 0.12, 0.5, frame, 0, 0.56, 2.95)); const jack = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.75, 10), steel); jack.position.set(0.16, 0.42, 2.7); trailer.add(jack);
    // The tank: moulded white plastic with a ribbed belt and a screw lid.
    const tank = new THREE.Mesh(new RoundedBoxGeometry(1.45, 1.0, 1.25, 5, 0.16), material('#dfe5e6', { roughness: 0.35 })); tank.position.set(0, 1.2, -0.85); tank.castShadow = tank.receiveShadow = true; trailer.add(tank);
    [-0.25, 0.1].forEach((y) => trailer.add(box(1.49, 0.05, 1.29, steel, 0, 1.2 + y, -0.85)));
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.1, 24), frame); lid.position.set(0, 1.74, -0.85); trailer.add(lid);
    // The washer: engine, exhaust, pump and frame rails.
    trailer.add(box(0.7, 0.42, 0.6, frame, -0.45, 0.92, 0.45), box(0.42, 0.24, 0.4, red, -0.45, 1.24, 0.42), box(0.2, 0.2, 0.32, steel, -0.02, 0.86, 0.45));
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.3, 12), steel); pipe.position.set(-0.68, 1.3, 0.62); trailer.add(pipe);
    // The reel, wound with hose.
    const drum = (r: number, w: number, m: THREE.Material, x = 0) => { const part = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 32), m); part.rotation.z = Math.PI / 2; part.position.set(0.4 + x, 1.16, 1.15); part.castShadow = true; trailer.add(part); };
    drum(0.17, 0.5, steel); drum(0.4, 0.03, red, -0.27); drum(0.4, 0.03, red, 0.27);
    for (let coil = 0; coil < 9; coil += 1) { const hose = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.032, 8, 36), rubber); hose.rotation.y = Math.PI / 2; hose.position.set(0.4 - 0.22 + coil * 0.055, 1.16, 1.15); hose.castShadow = true; trailer.add(hose); }
    [-0.33, 0.33].forEach((x) => trailer.add(box(0.05, 0.5, 0.08, frame, 0.4 + x, 0.93, 1.15)));
    mergeStatic(trailer);
    trailer.position.set(-1.6, 0, 9.5);
    trailer.rotation.y = 0.35;
    chinook.add(trailer);
  }

  // HVAC Express: a house with a condenser on the roof and the company van out front.
  {
    const hvac = house(metresOf('hvac'), 13, '#ef2a1a', { door: '#0e4fc4', accent: '#ffffff' });
    const condenser = box(2.2, 1.3, 2.2, '#c3c6c8', -2.2, 6.2, -1.2);
    const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.06, 28), material('#2b2c31'));
    guard.position.set(-2.2, 6.88, -1.2);
    const fan = new THREE.Group();
    fan.position.set(-2.2, 6.95, -1.2);
    for (let i = 0; i < 3; i += 1) { const blade = box(0.22, 0.04, 0.72, '#9ea3a8', 0, 0, 0.36); const arm = new THREE.Group(); arm.rotation.y = (i / 3) * Math.PI * 2; arm.add(blade); fan.add(arm); }
    hvac.add(condenser, guard, fan);
    let setpoint = 21; let spin = 0;
    const weather = createWeather(earthRoad.beside(metresOf('hvac'), 5));
    scene.add(weather.object);
    const comfort = comfortGame(hvac);
    interactions.hvac = {
      control: (key, value) => { if (key === 'setpoint') setpoint = value; },
      update: (time, dt, active) => {
        // An illustration, not a model: below about 24°C the cooling side runs, harder the lower it goes.
        const target = active * Math.max(0, 24.5 - setpoint) * 2.2;
        spin += (target - spin) * (1 - Math.exp(-dt * 2));
        fan.rotation.y += spin * dt;
        const cold = Math.max(0, 19.5 - setpoint) / 3.5; const hot = Math.max(0, setpoint - 23) / 3;
        comfort.update(time, dt, active);
        const push = comfort.weather(); if (setpoint < 18 && active > 0.6) log.did('snow');
        weather.update(time, dt, push ?? (active > 0.02 ? cold - hot : 0), still);
      }
    };
    const van = serviceVan();
    van.position.set(2.2, 0, 9.2);
    van.rotation.y = -0.18;
    hvac.add(mergeStatic(van));
  }

  // ---------- Downtown: the skyline, the Calgary Tower, and the three road signs ----------
  {
    // Scaled to sit with the model city's towers, and set just past the Saddledome: from the
    // road-sign stop it rises behind the signs, from the soccer stop it stands beside the dome.
    const tower = calgaryTower(still);
    tower.group.scale.setScalar(0.55);
    tower.group.position.copy(earthRoad.beside(metresOf('thread') + 150, 60));
    scene.add(tower.group);
    flats.push({ at: tower.group.position.clone(), radius: 18 });
    // The torch starts dark; the stop's button lights it, and a second press puts it out.
    let lit = false;
    // The skyline around it: every tower's lights can be sent up by hand.
    const city = buildCity(still);
    scene.add(city.group);
    city.towers.forEach(({ x, z, radius, height, id, name }) => {
      flats.push({ at: new THREE.Vector3(x, 0, z), radius: radius + 5 });
      const grip = hitbox(radius * 1.5, height, radius * 1.5, x, height / 2, z);
      city.group.add(grip);
      hotspots.push({ target: grip, stop: 'thread', label: () => `Light ${name.replace(/^./, (c) => c.toLowerCase())}`, lift: height * 0.12, quiet: () => ![0, 3].includes(id), act: () => {
        city.toggle(id); sound.play('tick');
        if (city.allOn) party();
      } });
    });
    const fireworks = createFireworks();
    scene.add(fireworks.object);
    const party = () => { lit = true; tower.light(true); fireworks.show(new THREE.Vector3(tower.group.position.x + 6, 101, tower.group.position.z - 12), still ? 3 : 8, (what) => sound.play(what)); log.did('fireworks'); };
    const cap = hitbox(26, 46, 26, 0, 160, 0);
    // Past the campus the road turns away from downtown, and the skyline would stand in the lake.
    look = (eye) => { city.group.visible = tower.group.visible = eye.z > -398 || eye.y > 40; };
    tower.group.add(cap);
    hotspots.push({ target: cap, stop: 'thread', label: () => 'Fireworks', lift: 6, act: party });
    interactions.thread = {
      control: (key) => {
        if (key === 'torch') { lit = !lit; tower.light(lit); sound.play(lit ? 'ignite' : 'tick'); }
        if (key === 'fireworks') party();
        if (key === 'skyline') { const on = !city.allOn; city.everything(on); sound.play('win'); }
      },
      update: () => undefined
    };
    always.push((time, dt, lamps) => { tower.update(time, dt, lamps); city.update(time, dt, lamps); fireworks.update(time); });
  }
  // The three road signs alternate sides of the road, so none hides behind the one before it.
  ['Compressors.', 'Nozzles.', 'Joints.'].forEach((word, i) => {
    const metres = metresOf('thread') + 14 + i * 14;
    const side = i % 2 ? -5.5 : 5.5;
    const width = Math.max(4.6, word.length * 0.46);
    const { group, at } = site(metres, side);
    const behind = earthRoad.beside(metres - 25, side); // faces oncoming traffic
    group.lookAt(behind.x, 0, behind.z);
    [-1, 1].forEach((x) => group.add(box(0.14, 3.4, 0.14, '#6d6f74', x * (width / 2 - 0.7), 1.7)));
    const board = new THREE.Mesh(new THREE.BoxGeometry(width, 1.75, 0.12), [
      material('#00713a'), material('#00713a'), material('#00713a'), material('#00713a'),
      material('#ffffff', { map: signTexture(word, { board: '#00713a', ink: '#f3eee4' }, [Math.round(512 * width / 4.6), 192]), roughness: 0.6 }), material('#00713a')
    ]);
    board.position.y = 3.6;
    board.castShadow = true;
    group.add(board);
    scene.add(mergeStatic(group));
    flats.push({ at, radius: 6 });
  });

  // ---------- Campus ----------
  // The gate: brick pillars, a lintel over the road, and club banners on the approach.
  {
    const { group, at } = site(metresOf('societies') + 16, 0);
    const brickwork = brick('#8f4436');
    brickwork.repeat.set(1, 4);
    const pillar = material('#ffffff', { map: brickwork });
    [-5.2, 5.2].forEach((x) => group.add(box(1.6, 8, 1.6, pillar, x, 4)));
    const lintel = brick('#8f4436');
    lintel.repeat.set(4, 0.6);
    group.add(box(12, 1.2, 1.4, material('#ffffff', { map: lintel }), 0, 8.4));
    const name = new THREE.Mesh(new THREE.PlaneGeometry(9, 1), material('#ffffff', { map: signTexture('University of Calgary', { board: '#e8dfc9', ink: '#c81a10' }, [1024, 114]), roughness: 0.6 }));
    name.position.set(0, 8.4, 0.72);
    group.add(name);
    scene.add(mergeStatic(group));
    flats.push({ at, radius: 26 });
    // The library, glass panes in campus colours, beside the gate.
    const library = campusLibrary();
    const libraryAt = earthRoad.beside(metresOf('societies') + 4, -30);
    library.position.copy(libraryAt);
    library.lookAt(earthRoad.beside(metresOf('societies') + 4, 0).setY(0));
    scene.add(library);
    flats.push({ at: libraryAt, radius: 24 });
    // A banner for every team, hackathon and business, two to a pole. The poles are set out from
    // the parked camera's own point of view (degrees off its line of sight, metres away), two on
    // each side of the road, so no banner hides behind another, the gate, a lamp or the card.
    const parked = stops.find((stop) => stop.id === 'societies')!;
    const view = earthRoad.frameAt(earthRoad.u(parked.at)); const { yaw, pitch, distance, ahead, toward } = parked.framing;
    const viewpoint = view.position.clone().addScaledVector(view.forward, -Math.cos(yaw) * Math.cos(pitch) * distance).addScaledVector(view.right, Math.sin(yaw) * Math.cos(pitch) * distance);
    const sight = view.position.clone().addScaledVector(view.forward, ahead).addScaledVector(view.right, toward).sub(viewpoint).setY(0).normalize();
    flats.push({ at: viewpoint.clone().addScaledVector(sight, -10), radius: 12 }); // no tree between a phone's camera and the gate
    const settings: [number, number][] = [[-15.2, 22], [-7.3, 22.5], [10.2, 22.5], [18.4, 22]];
    const poles = settings.map(([degrees, away], k) => {
      const pole = bannerPole(banners.slice(k * 2, k * 2 + 2));
      pole.group.scale.setScalar(0.96);
      pole.group.position.copy(viewpoint).addScaledVector(sight.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), -degrees * Math.PI / 180), away);
      pole.group.lookAt(viewpoint.x, 0, viewpoint.z);
      scene.add(pole.group);
      // A banner opens its team's story (the dialogs are in the page, in the banners' order).
      pole.faces.forEach((face, i) => {
        const grip = hitbox(1.1, 2.2, 0.3);
        face.add(grip);
        const which = k * 2 + i;
        hotspots.push({ target: grip, stop: 'societies', label: () => banners[which].name, lift: -1.75, act: () => dispatchEvent(new CustomEvent('journey:open', { detail: `team-${which}` })) });
      });
      return pole;
    });
    interactions.societies = { update: (time) => { if (!still) poles.forEach((pole) => pole.update(time)); } };
  }
  const campusBuilding = (metres: number, side: number, w: number, h: number, d: number, color: string, along = 0) => {
    const { group, at } = site(metres, side, along);
    group.add(box(w, h, d, color, 0, h / 2, -d / 2));
    scene.add(group);
    flats.push({ at, radius: Math.max(w, d) * 0.75 });
    return group;
  };
  // WayBionic: a concrete lab with a lit window wall, and the arm on a bench out front.
  {
    const lab = campusBuilding(metresOf('waybionic'), -21, 24, 10, 14, '#ffffff');
    lab.children[0].visible = false; // its footprint still keeps the ground level
    const hall = roboticsLab(signTexture('WayBionic Robotics', { board: '#0b3fc0', ink: '#ffffff' }, [1024, 125])); mergeStatic(hall); lab.add(hall, labFins());
    const bench = new THREE.Group();
    bench.add(box(3, 0.9, 1.4, '#3a3b40', 0, 0.45));
    // The WayBionic old arm, loaded from the team's MIT-licensed URDF and meshes.
    const arm = waybionicArm();
    arm.object.position.y = 0.9;
    arm.object.scale.setScalar(2.4);
    arm.object.rotation.y = 0.5;
    bench.add(arm.object);
    bench.position.set(4, 0, 5);
    lab.add(bench);
    // Two stands in front of the arm, and a sample to carry between them. Drag the arm's hand: the
    // joints work out how to follow, and it picks the sample up when it gets there.
    const stands = [1.7, 6.3].map((x) => { const post = box(0.62, 1.5, 0.62, '#4b4e55', x, 0.75, 7.1); const pad = box(0.74, 0.06, 0.74, material('#2a5f52', { emissive: '#46e0b0', emissiveIntensity: 0.25 }), x, 1.53, 7.1); lab.add(post, pad); return { at: new THREE.Vector3(x, 1.82, 7.1), pad, post }; });
    const sample = box(0.44, 0.44, 0.44, material('#f5190e', { roughness: 0.35 }), 1.7, 1.78, 7.1); lab.add(sample);
    const hand = hitbox(1.1, 1.1, 1.1); lab.add(hand);
    const plane = new THREE.Plane(); const outward = new THREE.Vector3(); const through = new THREE.Vector3(); const goal = new THREE.Vector3(); const tool = new THREE.Vector3();
    let held = false; let where = 0; let reaching = false; let delivered = 0;
    const follow = (ray: THREE.Ray) => {
      lab.updateWorldMatrix(true, false); outward.set(0, 0, 1).transformDirection(lab.matrixWorld); through.set(0, 0, 7.1).applyMatrix4(lab.matrixWorld);
      plane.setFromNormalAndCoplanarPoint(outward, through);
      if (!ray.intersectPlane(plane, goal)) return;
      lab.worldToLocal(goal); goal.x = Math.min(8, Math.max(0, goal.x)); goal.y = Math.min(5.6, Math.max(1.5, goal.y)); lab.localToWorld(goal);
      arm.reach(goal);
    };
    const let_go = () => { if (held) { held = false; sound.play('grab'); where = Math.abs(sample.position.x - stands[1].at.x) < Math.abs(sample.position.x - stands[0].at.x) ? 1 : 0; } };
    const bay = (x: number, y: number, z: number) => { lab.updateWorldMatrix(true, false); return lab.localToWorld(new THREE.Vector3(x, y, z)); };
    const near: Shot = { stop: 'waybionic', eye: bay(3.6, 4.2, 17.5), look: bay(4, 2.6, 6), fov: 36, hint: 'Drag the hand to the red sample, then to the other stand.' };
    const whole = hitbox(3.4, 4, 2.4, 4, 2.6, 5); lab.add(whole);
    hotspots.push({ target: whole, stop: 'waybionic', label: () => 'Take the arm', lift: 1.4, ready: () => closeup.current !== near, act: () => { closeup.enter(near); sound.play('servo'); } });
    hotspots.push({ target: hand, stop: 'waybionic', label: () => (held ? 'Set it on the other stand' : 'Drag me to the red sample'), ready: () => closeup.current === near && arm.tip(tool) !== null, drag: { start: () => { reaching = true; sound.play('servo'); }, move: follow, end: () => { reaching = false; let_go(); arm.reach(null); } } });
    const steady = steadyGame(lab, arm);
    interactions.waybionic = {
      control: arm.control,
      update: (time, dt, active) => {
        if (closeup.current === near && !reaching) arm.reach(null); // hold still for the visitor's hand
        stands.forEach(({ pad, post }) => { pad.visible = post.visible = !steady.busy(); }); sample.visible = !steady.busy();
        steady.update(time, dt, active);
        arm.update(time, dt, active);
        if (!arm.tip(tool)) return;
        lab.worldToLocal(tool); hand.position.copy(tool);
        if (!held && reaching && tool.distanceTo(sample.position) < 0.55) { held = true; sound.play('grab'); }
        if (held) {
          sample.position.lerp(tool.setY(tool.y - 0.24), 0.5);
          const other = 1 - where;
          if (sample.position.distanceTo(stands[other].at) < 0.5) { held = false; where = other; reaching = false; delivered += 1; sound.play('win'); say(delivered === 1 ? 'Delivered. That was inverse kinematics, solved as you dragged.' : `Delivered, ${delivered} times now.`); }
        } else if (sample.position.distanceToSquared(stands[where].at) > 1e-5) sample.position.lerp(stands[where].at, 1 - Math.exp(-dt * 9));
        stands.forEach(({ pad }, n) => { (pad.material as THREE.MeshStandardMaterial).emissiveIntensity = n !== where ? 0.5 + 0.4 * Math.sin(time * 4) : 0.12; });
      }
    };
  }
  // BlackBox: the flight recorder on a cart by the loading dock. Real ones are orange.
  {
    const { group, at } = site(metresOf('blackbox'), 9);
    group.add(box(1.8, 0.12, 1.2, '#55575d', 0, 0.75));
    [-0.7, 0.7].forEach((x) => [-0.45, 0.45].forEach((z) => group.add(box(0.12, 0.62, 0.12, '#55575d', x, 0.37, z))));
    mergeStatic(group); // the cart, before the animated chain joins it
    const chain = hashChain();
    chain.object.position.y = 1.6;
    chain.object.scale.setScalar(1.5);
    group.add(chain.object);
    const smash = recorder(group, chain.object); const broken = tamperGame(group);
    interactions.blackbox = {
      control: (key, value) => { chain.control?.(key, value); smash.control?.(key, value); if (key === 'tamper') sound.play('servo'); },
      update: (time, dt, active) => { chain.update(time, dt, active); smash.update(time, dt, active); broken.update(time, dt, active); chain.object.visible = !broken.busy(); }
    };
    // The loading dock: board-formed concrete, a slatted roll-up door, a hazard-striped
    // bumper along the dock edge and the bay's number.
    const dock = new THREE.Group();
    const cast = castConcrete(0.44);
    const block = (w: number, h: number, d: number, x: number, y: number, z: number) => { const mesh = new THREE.Mesh(metricBox(w, h, d, 4), cast); mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; dock.add(mesh); };
    block(16, 7, 10, 0, 3.5, -12.1); block(17, 0.14, 7, 0, 0.02, -3.4);
    // Pilasters and a base course break the wall up; a steel canopy with its own lamp covers the bay.
    [-7.8, -6, 0.1, 4, 7.8].forEach((x) => block(0.42, 7, 0.24, x, 3.5, -7));
    block(16.3, 0.34, 10.4, 0, 7.1, -12.05);
    dock.add(box(6, 0.14, 1.9, '#33363b', -3, 4.75, -6.1), box(6, 0.3, 0.08, '#f01a10', -3, 4.75, -5.14));
    [-5.6, -0.4].forEach((x) => { const tie = box(0.05, 2.1, 0.05, '#33363b', x, 5.45, -6.1); tie.rotation.x = 0.95; dock.add(tie); });
    dock.add(box(4.2, 0.05, 0.16, material('#ffffff', { emissive: '#ffe6bd', emissiveIntensity: 2.2 }), -3, 4.66, -6.2));
    // Rubber door seals, bollards, a personnel door with a push bar, a meter cabinet and conduit.
    dock.add(box(0.36, 4.1, 0.3, '#17181a', -5.45, 2.05, -6.92), box(0.36, 4.1, 0.3, '#17181a', -0.55, 2.05, -6.92));
    [-6.3, 0.35].forEach((x) => { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 1.15, 16), material('#ffc800', { roughness: 0.5 })); post.position.set(x, 0.6, -5.9); post.castShadow = true; dock.add(post); [0.5, 0.85].forEach((y) => { const tape = new THREE.Mesh(new THREE.CylinderGeometry(0.133, 0.133, 0.12, 16), material('#1d1d20')); tape.position.set(x, y, -5.9); dock.add(tape); }); });
    dock.add(box(1.15, 2.3, 0.1, '#3f4a52', 5.6, 1.15, -7.06), box(0.8, 0.06, 0.12, '#b7bbbf', 5.6, 1.1, -6.98), box(0.3, 0.5, 0.03, material('#ffe3ad', { emissive: '#ffcf86', emissiveIntensity: 0.9 }), 5.6, 1.75, -6.99));
    dock.add(box(0.8, 1.1, 0.3, '#8b9196', 2.6, 1.5, -6.95), box(0.06, 5, 0.06, '#8b9196', 2.6, 4.5, -6.95));
    const slats = corrugated();
    slats.center.set(0.5, 0.5);
    slats.rotation = Math.PI / 2; // ribs run across a roll-up door
    slats.repeat.set(1.5, 1);
    dock.add(box(4.5, 4, 0.12, material('#c9ccd0', { map: slats, metalness: 0.4, roughness: 0.5 }), -3, 2, -6.95));
    dock.add(box(5.2, 0.4, 0.3, '#17181a', -3, 4.2, -6.92));
    dock.add(box(4.9, 0.3, 0.25, material('#ffffff', { map: hazardStripes() }), -3, 0.24, -6.72));
    const bay = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.1), material('#ffffff', { map: signTexture('3', { board: '#ffc800', ink: '#1d1d20' }, [256, 176]), roughness: 0.6 }));
    bay.position.set(1.4, 3.4, -6.94);
    dock.add(bay);
    // Freight, stacked beside the bay, and the project's name over it.
    const name = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 1.15), material('#ffffff', { map: signTexture('BlackBox', { board: '#ff6a00', ink: '#14161b' }, [1024, 190]), roughness: 0.5 })); name.position.set(3.7, 5.55, -6.86); dock.add(name);
    group.add(mergeStatic(dock), containers([['#f5190e', -10.3, 0, -4.2, 0.05], ['#ffc800', -10.4, 1, -4.0, -0.04], ['#0b62d6', -13.0, 0, -3.6, 0.1], ['#0fa04a', 10.4, 0, -4.4, 0]]));
    scene.add(group);
    flats.push({ at, radius: 14 });
  }
  // The arcade: a glass pavilion with three cabinets glowing inside.
  {
    const lounge = campusBuilding(metresOf('lounge'), -18, 18, 7, 12, '#d9d4c8');
    lounge.children[0].visible = false; // swapped for glass walls
    const glass = material('#9fb6c8', { transparent: true, opacity: 0.22, roughness: 0.1, metalness: 0.2, depthWrite: false });
    lounge.add(box(18, 7, 12, glass, 0, 3.5, -6));
    lounge.add(box(18.4, 0.5, 12.4, '#d9d4c8', 0, 7.2, -6));
    lounge.add(box(18.4, 0.2, 12.4, '#b9b3a6', 0, 0.1, -6));
    // Steel posts and rails at the glass, an oak soffit with rows of lamps, and a back wall to hold the light.
    const pavilion = new THREE.Group();
    for (let i = 0; i <= 8; i += 1) { const x = -9 + i * 2.25; pavilion.add(box(0.09, 6.9, 0.16, '#26282c', x, 3.55, 0.02), box(0.09, 6.9, 0.16, '#26282c', x, 3.55, -12.02)); }
    for (let i = 1; i < 5; i += 1) [-9.02, 9.02].forEach((x) => pavilion.add(box(0.16, 6.9, 0.09, '#26282c', x, 3.55, -i * 2.4)));
    [0.02, -12.02].forEach((z) => pavilion.add(box(18.1, 0.1, 0.18, '#26282c', 0, 2.75, z), box(18.1, 0.16, 0.2, '#26282c', 0, 0.26, z)));
    pavilion.add(box(17.7, 0.06, 11.8, '#8a6240', 0, 6.86, -6), box(16, 5.4, 0.2, '#35108c', 0, 2.9, -7.6), box(19.4, 0.16, 13.4, '#3a3b40', 0, 7.52, -6));
    const lampGlow = material('#ffffff', { emissive: '#ffd9a0', emissiveIntensity: 2.2 });
    for (let i = 0; i < 6; i += 1) for (const z of [-1.4, -5.4]) { const can = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 16), lampGlow); can.position.set(-7.5 + i * 3, 6.81, z); pavilion.add(can); }
    // A neon line round the back wall, magenta into cyan.
    [['#ff3fa4', -4], ['#38d6ff', 4]].forEach(([colour, x]) => pavilion.add(box(7.8, 0.06, 0.06, material(colour as string, { emissive: colour as string, emissiveIntensity: 2.6 }), x as number, 5.1, -7.45)));
    lounge.add(mergeStatic(pavilion), arcadeSign());
    const machines = arcade(lounge, [[6.9, -3.5], [-1.9, -3.5], [2.5, -3.5], [-6.3, -3.5], [4.7, -3.9]]);
    const table = box(2.4, 0.9, 2.4, '#3a3b40', 0, 0.65, -8.5);
    const snake = snakeBoard();
    snake.object.position.set(0, 1.1, -8.5);
    snake.object.scale.setScalar(1.4);
    lounge.add(table, snake.object);
    interactions.lounge = { update: (time, dt, active) => { snake.update(time, dt, active); machines(time, dt, active); } };
  }
  // Soccer Intelligence: a pitch with goals and a scoreboard.
  {
    const dome = saddledome();
    const domeAt = earthRoad.beside(metresOf('soccer') + 36, 82);
    dome.position.copy(domeAt);
    dome.lookAt(earthRoad.beside(metresOf('soccer') + 36, 0).setY(0));
    scene.add(mergeStatic(dome));
    flats.push({ at: domeAt, radius: 56 });
    const { group, at } = site(metresOf('soccer'), 32);
    const canvas = document.createElement('canvas');
    canvas.width = 2048; canvas.height = 1360;
    const context = canvas.getContext('2d')!; context.scale(4, 4);
    for (let i = 0; i < 10; i += 1) { context.fillStyle = i % 2 ? '#1f9a2e' : '#38b83c'; context.fillRect(i * 51.2, 0, 51.2, 340); }
    // Blades and scuffs, so the grass isn't a flat colour under the penalty camera.
    for (let i = 0; i < 52000; i += 1) { const x = Math.random() * 512; const y = Math.random() * 340; context.fillStyle = Math.random() < 0.5 ? 'rgba(6,70,14,0.24)' : 'rgba(150,235,90,0.17)'; context.fillRect(x, y, 0.5, 1.2 + Math.random() * 1.6); }
    for (let i = 0; i < 90; i += 1) { const end = Math.random() < 0.5 ? 0 : 1; context.fillStyle = 'rgba(150,120,50,0.07)'; context.beginPath(); context.ellipse(end ? 492 - Math.random() * 26 : 20 + Math.random() * 26, 170 + (Math.random() - 0.5) * 60, 6 + Math.random() * 8, 4 + Math.random() * 6, 0, 0, 7); context.fill(); }
    context.strokeStyle = 'rgba(255,255,255,0.85)'; context.lineWidth = 4;
    context.strokeRect(12, 12, 488, 316); context.beginPath(); context.moveTo(256, 12); context.lineTo(256, 328); context.stroke();
    context.beginPath(); context.arc(256, 170, 46, 0, Math.PI * 2); context.stroke();
    context.strokeRect(12, 100, 60, 140); context.strokeRect(440, 100, 60, 140);
    const turf = new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(canvas), roughness: 0.95 });
    (turf.map as THREE.Texture).colorSpace = THREE.SRGBColorSpace;
    const pitch = new THREE.Mesh(new THREE.PlaneGeometry(44, 29), turf);
    pitch.rotation.x = -Math.PI / 2;
    pitch.position.y = 0.04;
    pitch.receiveShadow = true;
    group.add(pitch);
    [-21.5, 21.5].forEach((x) => {
      const goal = new THREE.Group();
      [-3.6, 3.6].forEach((z) => goal.add(box(0.15, 2.4, 0.15, '#f3f1ea', 0, 1.2, z)));
      goal.add(box(0.15, 0.15, 7.4, '#f3f1ea', 0, 2.4, 0));
      goal.position.x = x;
      group.add(goal);
    });
    const board = new THREE.Group();
    [-3, 3].forEach((x) => board.add(box(0.3, 6, 0.3, '#3a3a40', x, 3)));
    board.add(box(7.6, 3.2, 0.5, '#1e1f24', 0, 7));
    const scoreCanvas = document.createElement('canvas');
    scoreCanvas.width = 680; scoreCanvas.height = 250;
    const score = scoreCanvas.getContext('2d')!;
    const scoreTexture = new THREE.CanvasTexture(scoreCanvas);
    scoreTexture.colorSpace = THREE.SRGBColorSpace;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 2.5), material('#000000', { emissive: '#ffffff', emissiveMap: scoreTexture, emissiveIntensity: 1 }));
    screen.position.set(0, 7, 0.27);
    board.add(screen);
    const xg = { home: 1.6, away: 1.1 };
    let penaltyScore = '';
    const drawScoreboard = () => {
      const { home, draw, away } = outcomes(xg.home, xg.away);
      score.fillStyle = '#0d0f14';
      score.fillRect(0, 0, 680, 250);
      score.font = `600 30px ${sans()}`;
      score.textBaseline = 'middle';
      [['Home', home, '#19c79a'], ['Draw', draw, '#bdb7aa'], ['Away', away, '#f5190e']].forEach(([label, share, colour], row) => {
        const y = 52 + row * 72;
        score.fillStyle = '#f3eee4';
        score.fillText(label as string, 24, y);
        score.fillStyle = '#262a33';
        score.fillRect(140, y - 18, 400, 36);
        score.fillStyle = colour as string;
        score.fillRect(140, y - 18, 400 * (share as number), 36);
        score.fillStyle = '#ffa800';
        score.fillText(`${Math.round((share as number) * 100)}%`, 560, y);
      });
      if (penaltyScore) { score.fillStyle = '#0d0f14'; score.fillRect(0, 216, 680, 34); score.fillStyle = '#46e0b0'; score.font = `600 26px ${sans()}`; score.fillText(penaltyScore, 24, 230); }
      scoreTexture.needsUpdate = true;
    };
    drawScoreboard();
    document.fonts?.ready.then(drawScoreboard, () => undefined);
    let kicks: Interaction['update'] = () => undefined;
    interactions.soccer = {
      control: (key, value) => { if (key === 'home' || key === 'away') { xg[key] = value; drawScoreboard(); } },
      update: (time, dt, active) => kicks(time, dt, active)
    };
    board.position.set(0, 0, -20);
    group.add(board, pitchside());
    const stands = [-15, 15].map((x) => { const stand = crowdStand(19); stand.position.set(x, 0, -21); return stand; }); group.add(...stands);
    scene.add(mergeStatic(group));
    kicks = penalties(group, (goals, shots) => { penaltyScore = `Penalties ${goals}/${shots}`; drawScoreboard(); });
    flats.push({ at, radius: 30 });
  }

  // The Olympic Oval, built for the 1988 Winter Games, on campus behind the lounge.
  {
    const { group, at } = site(metresOf('lounge') + 6, -82);
    group.add(olympicOval());
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(14, 1.6), material('#ffffff', { map: signTexture('Olympic Oval', { board: '#e8dfc9', ink: '#1f3b5a' }, [1024, 118]), roughness: 0.6 }));
    sign.position.set(0, 3.6, 18.12);
    group.add(sign);
    scene.add(mergeStatic(group));
    flats.push({ at, radius: 48 });
  }

  // ---------- Between the stops ----------
  const train = createTrain(scene, flats);
  const balloons = createBalloons(scene);
  balloons(0, 1);
  if (!still) always.push((time, _dt, lamps) => balloons(time, lamps));
  {
    const at = earthRoad.beside(613, -11.5); const bones = fossil();
    bones.position.copy(at).setY(0.02); bones.lookAt(earthRoad.beside(600, 0)); bones.rotateY(0.35);
    scene.add(bones);
    flats.push({ at, radius: 13 });
  }

  // ---------- The badlands ----------
  // The rover team garage: a shed with the door rolled up, three motors on the bench inside.
  {
    const { group, at } = site(metresOf('garage'), -17);
    group.add(roverGarage(signTexture('Space Rover Team', { board: '#cf170f', ink: '#f3eee4' }, [1024, 162])), shedYard());
    // The three CAN motors on one bus, with data pulses running along the cable.
    const bus = motorBus();
    bus.object.position.set(0.3, 0.9, -5);
    bus.object.scale.setScalar(1.5);
    group.add(bus.object);
    const queue = busGame(group);
    interactions.garage = { update: (time, dt, active) => { bus.update(time, dt, active); queue(time, dt, active); }, control: bus.control };
    const bulb = new Glow(0xffd7a0, 30, 16, 1.6);
    bulb.position.set(0, 6, -6);
    group.add(bulb);
    scene.add(group);
    flats.push({ at, radius: 18 });
  }
  // The Mars yard: red rock, hoodoos, cones, and the little obstacle-avoiding rover.
  {
    const { group, at } = site(metresOf('mars'), 20);
    const random = seeded(41);
    // Hoodoos round the edge of the yard, and broken rock at their feet.
    group.updateMatrixWorld(true);
    const pillars: Parameters<typeof plantHoodoos>[1] = [];
    ([[-10.5, -5, 6.6], [-8.3, -7.5, 4.2], [-12.5, -9, 5], [11.5, -6, 7.6], [13.6, -3.6, 5.4], [9.6, -10, 4.4], [2, -14, 6.2], [-2.6, -15.5, 4.6], [15.5, 2.5, 3.6]] as const).forEach(([x, z, tall]) => { const p = group.localToWorld(new THREE.Vector3(x, 0, z)); pillars.push({ x: p.x, y: 0, z: p.z, tall, turn: random() * 6 }); });
    plantHoodoos(scene, pillars);
    const rubble = new THREE.InstancedMesh(boulderGeometry(5, 3), rockMaterial({ tint: '#a4623c' }), 90); rubble.castShadow = rubble.receiveShadow = true; const spotAt = new THREE.Object3D();
    for (let i = 0; i < rubble.count; i += 1) { const a = random() * 6.3; const r = 8.5 + random() * 11; const size = 0.09 + random() ** 4 * 0.85; const x = Math.cos(a) * r; const z = Math.sin(a) * r * 0.8 - 4; spotAt.position.set(x, size * 0.3, z); spotAt.rotation.set(random() * 3, random() * 6, random() * 3); spotAt.scale.setScalar(z > 1 && Math.abs(x) < 9 ? size * 0.35 : size); spotAt.updateMatrix(); rubble.setMatrixAt(i, spotAt.matrix); }
    rubble.computeBoundingSphere(); group.add(rubble);
    const yard = new THREE.Group(); // the cones, merged once laid out
    [[-3, 2], [2, -1], [2.4, 4.6]].forEach(([x, z]) => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.75, 12), material('#ff7a1f'));
      cone.position.set(x, 0.38, z);
      yard.add(cone);
    });
    group.add(mergeStatic(yard));
    // The high-school rover, sonar cone out front, steering around the pillars on its own.
    const rover = roverLoop();
    rover.object.position.set(-1, 0, 0);
    rover.object.scale.setScalar(4.2);
    group.add(rover.object);
    const rig: BladeRig = { saber: new THREE.Group(), stand: new THREE.Vector3(6.5, 0, 3.2), taken: false };
    const blade = plasmaBlade(group, rig.stand, [[4.2, 5.2, 0.8], [8.6, 4.6, 0.95], [6.9, 6.4, 0.6]], rig); const slice = sliceGame(group, rig);
    // "Tony Stark built his in a cave with a box of scraps." This is the box.
    {
      const kit = new Kit(); kit.base.makeRotationY(-0.12).scale(new THREE.Vector3(1.3, 1.3, 1.3)).setPosition(5.0, 0, 2.7); const wood = ['#b5793c', '#c98a48', '#a86c33'];
      for (let r = 0; r < 4; r += 1) [-1, 1].forEach((s) => { kit.box(1.1, 0.15, 0.035, wood[(r + (s > 0 ? 1 : 0)) % 3], 0, 0.1 + r * 0.17, s * 0.36); kit.box(0.035, 0.15, 0.72, wood[(r + 2) % 3], s * 0.54, 0.1 + r * 0.17, 0); }); [-1, 1].forEach((x) => [-1, 1].forEach((z) => kit.box(0.07, 0.72, 0.07, '#8a5426', x * 0.5, 0.36, z * 0.32)));
      kit.rod(0.05, 0.95, '#c9ced4', -0.2, 0.72, 0.05, 10, 0.3, 0.5); kit.rod(0.15, 0.06, '#e2a52a', 0.28, 0.72, 0.1, 14, 1.2, 0.3); kit.rod(0.09, 0.5, '#d9120b', 0.1, 0.75, -0.14, 12, -0.4, -0.9); kit.box(0.3, 0.02, 0.22, '#0fa04a', -0.32, 0.74, -0.1, 0.4, 0.5); kit.add(new THREE.TorusGeometry(0.14, 0.03, 8, 18), '#ff7a1a', 0.36, 0.78, -0.1, 0.5, 1.1); kit.add(new THREE.TorusKnotGeometry(0.1, 0.02, 40, 6), '#0b62d6', -0.02, 0.76, 0.16);
      const label = document.createElement('canvas'); label.width = 512; label.height = 192; const pen = label.getContext('2d')!; const print = new THREE.CanvasTexture(label); print.colorSpace = THREE.SRGBColorSpace; const write = () => { pen.clearRect(0, 0, 512, 192); pen.fillStyle = '#1b0f05'; pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.font = `800 86px ${display()}`; pen.fillText('BOX OF SCRAPS', 256, 100, 480); print.needsUpdate = true; }; write(); document.fonts?.load(`800 80px ${display()}`).then(write, () => undefined);
      const stencil = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.375), new THREE.MeshStandardMaterial({ map: print, transparent: true, roughness: 0.9, depthWrite: false })); stencil.position.set(0, 0.36, 0.382).applyMatrix4(kit.base); stencil.rotation.y = -0.12; stencil.scale.setScalar(1.3); group.add(kit.mesh(0.75), stencil);
    }
    interactions.mars = { update: (time, dt, active) => { rover.update(time, dt, active); blade(time, dt, active); slice(time, dt, active); } };
    scene.add(group);
    flats.push({ at, radius: 22 });
  }

  // The detour: a lake under ten peaks, on the right of the road before the badlands.
  const lakeTrees: (LakeTree & { at: THREE.Vector3 })[] = [];
  {
    const { group } = site(metresOf('lake') + 2, 35);
    const valley = tenPeaks(group, still); interactions.lake = valley.interaction; scene.add(group); group.updateMatrixWorld(true);
    const spot = (x: number, z: number) => group.localToWorld(new THREE.Vector3(x, 0, z));
    valley.flats.forEach(({ x, z, radius }) => flats.push({ at: spot(x, z), radius })); valley.trees.forEach((tree) => lakeTrees.push({ ...tree, at: spot(tree.x, tree.z) }));
    always.push((time, _dt, lamps) => valley.tick(time, lamps));
  }

  // Seven of the ten hidden moon rocks, tucked beside the stops. (The other three are on the Moon.)
  ([['home', -6, -10.5, 0.35], ['hvac', 9, 8, 0.5], ['soccer', 6, 12, 0.5], ['waybionic', -8, -9, 0.5], ['lounge', -7, -8.5, 0.5], ['garage', 7, -9, 0.5], ['mars', 8, 9, 0.5]] as [StopId, number, number, number][]).forEach(([stop, along, side, lift], id) => {
    const stone = moonRock(0.22);
    stone.position.copy(earthRoad.beside(metresOf(stop) + along, side));
    stone.position.y += lift;
    stone.userData.settle = lift; // earth.ts sets it on the finished ground
    const grip = hitbox(1.3, 1.3, 1.3);
    stone.add(grip);
    stone.name = 'moon-rock';
    scene.add(stone);
    hotspots.push({ target: grip, stop, label: () => 'A moon rock', quiet: () => true, ready: () => !rocks.has(id), act: () => { rocks.take(id); sound.play('rock'); } });
    always.push((time) => { stone.visible = !rocks.has(id); if (!still) stone.rotation.y = time * 0.7 + id; });
  });

  // Wood smoke from the chimneys (every house is built by now) on a cold Calgary morning: soft puffs that rise, drift east
  // on the breeze, spread and fade. One set of points for every chimney.
  {
    const PUFFS = 12;
    const count = chimneys.length * PUFFS;
    const positions = new Float32Array(count * 3);
    const colours = new Float32Array(count * 4);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colours, 4));
    const smoke = new THREE.Points(geometry, new THREE.PointsMaterial({ size: 2.6, map: softDot(), vertexColors: true, transparent: true, depthWrite: false }));
    smoke.frustumCulled = false;
    scene.add(smoke);
    const drift = (time: number) => {
      chimneys.forEach((top, c) => {
        for (let k = 0; k < PUFFS; k += 1) {
          const i = c * PUFFS + k;
          const age = (time * 0.12 + k / PUFFS + c * 0.37) % 1; // 0 at the chimney, 1 gone
          positions[i * 3] = top.x + age * age * 7 + Math.sin(time * 0.6 + k) * 0.25 * age;
          positions[i * 3 + 1] = top.y + age * 6.5;
          positions[i * 3 + 2] = top.z + Math.cos(time * 0.5 + k * 1.7) * 0.3 * age;
          const shade = 0.78 - age * 0.12;
          colours.set([shade, shade, shade * 1.04, Math.sin(Math.PI * Math.min(1, age * 1.4)) * 0.32 * (1 - age)], i * 4);
        }
      });
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.color.needsUpdate = true;
    };
    drift(0);
    if (!still) always.push(drift);
  }

  return {
    flats,
    lakeTrees,
    shrubs,
    interactions,
    train,
    tick(time: number, dt: number) { always.forEach((run) => run(time, dt, dusk)); },
    look: (eye: THREE.Vector3) => look(eye),
    update(lamps: number) {
      dusk = lamps;
      windowGlass.emissiveIntensity = 0.04 + lamps * 1.5;
      porchLamp.emissiveIntensity = 0.1 + lamps * 5;
    }
  };
}
