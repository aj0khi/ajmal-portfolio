// What stands at each stop, grey-boxed for Phase 1: houses on the street, the Chinook Clean job
// site, the HVAC Express house, three road signs, the campus (gate, lab, BlackBox cart, arcade
// lounge, soccer pitch), the rover team garage, the Mars yard in the badlands, and the pad.
// Everything is placed by stop metres, so moving a stop in journey.ts moves its site with it.
import * as THREE from 'three';
import { stops, type StopId } from '../../../data/journey';
import { hashChain, motorBus, roverLoop, snakeBoard, waybionicArm, type Sculpture } from '../models/sculptures';
import { display, materialMaker, mergeStatic, sans, seeded, softDot } from '../util';
import { bannerPole, banners } from './banners';
import { calgaryTower, glassLibrary, olympicOval, saddledome, skyline } from './calgary';
import { earthRoad, river, type Flat } from './route';
import { brick, concrete, corrugated, curtainWall, hazardStripes, shingles, siding } from './textures';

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

// A group standing beside the road at a stop, turned so its front (+z) faces the road.
function site(metres: number, side: number, along = 0) {
  const group = new THREE.Group();
  const at = earthRoad.beside(metres, side, along);
  group.position.copy(at);
  const facing = earthRoad.beside(metres, 0, along);
  group.lookAt(facing.x, 0, facing.z);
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
    van.add(box(0.12, 0.5, 0.06, material('#a01f1a', { emissive: '#a01f1a', emissiveIntensity: 0.4, roughness: 0.3 }), side * 0.95, 1.3, -2.71));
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
  const always: ((time: number, dt: number) => void)[] = [];
  const flats: Flat[] = [];
  const interactions: Partial<Record<StopId, Interaction>> = {};
  const chimneys: THREE.Vector3[] = [];
  const windowGlow = material('#2a2a30', { emissive: '#ffc77a', emissiveIntensity: 1 });

  // ---------- The street ----------
  const house = (metres: number, side: number, colour: string, along = 0) => {
    const { group, at } = site(metres, side, along);
    const lap = siding(colour);
    lap.repeat.set(2, 1);
    group.add(box(9, 4.6, 8, material('#ffffff', { map: lap }), 0, 2.3));
    const roofShape = new THREE.Shape([new THREE.Vector2(-5.2, 0), new THREE.Vector2(5.2, 0), new THREE.Vector2(0, 3.2)]);
    const tiles = shingles();
    tiles.repeat.set(0.45, 0.45);
    const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(roofShape, { depth: 9, bevelEnabled: false }), material('#ffffff', { map: tiles, roughness: 0.9 }));
    roof.position.set(0, 4.6, -4.5);
    roof.castShadow = true;
    group.add(roof);
    group.add(box(3.6, 2.8, 0.2, '#cfc6b4', 2.2, 1.4, 4.05));
    [-2.6, 0].forEach((x) => { const pane = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.2, 0.1), windowGlow); pane.position.set(x, 2.8, 4.05); group.add(pane); });
    group.add(box(4, 0.08, 7, '#9a978f', 2.2, 0.05, 7.5));
    // A brick chimney through the roof and a mailbox at the end of the driveway.
    const chimneyBrick = brick('#7a3e32');
    chimneyBrick.repeat.set(0.5, 1);
    group.add(box(0.9, 3, 0.9, material('#ffffff', { map: chimneyBrick }), -2.8, 6.2, -1.6));
    group.add(box(0.08, 1.1, 0.08, '#3a3a40', 4.6, 0.55, 10.6));
    group.add(box(0.36, 0.3, 0.5, '#33363c', 4.6, 1.2, 10.6));
    mergeStatic(group);
    group.updateMatrixWorld(true);
    chimneys.push(group.localToWorld(new THREE.Vector3(-2.8, 7.8, -1.6)));
    scene.add(group);
    flats.push({ at, radius: 16 });
    return group;
  };
  house(metresOf('home'), -12, '#d9ccb2');
  house(54, 13, '#c9b49a');
  house(66, -13, '#b9c2c4');
  house(112, -13, '#d3c7a4'); // clear of the Bow's bank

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
    const chinook = house(metresOf('chinook'), -12, '#c8bfae');
    // The driveway is clean concrete under a grime layer; the cleaner erases grime as it passes.
    const W = 128; const H = 224;
    const display = document.createElement('canvas'); display.width = W; display.height = H;
    const grime = document.createElement('canvas'); grime.width = W; grime.height = H;
    const view = display.getContext('2d')!; const dirt = grime.getContext('2d')!;
    const random = seeded(31);
    const soil = () => {
      dirt.globalCompositeOperation = 'source-over';
      dirt.fillStyle = '#3f3c34';
      dirt.fillRect(0, 0, W, H);
      for (let i = 0; i < 900; i += 1) { dirt.fillStyle = `rgba(24,22,18,${random() * 0.5})`; dirt.fillRect(random() * W, random() * H, 3 + random() * 8, 3 + random() * 8); }
    };
    const compose = () => {
      view.fillStyle = '#e2ded2';
      view.fillRect(0, 0, W, H);
      view.strokeStyle = '#a9a598'; view.lineWidth = 2;
      for (let y = 0; y <= H; y += 32) { view.beginPath(); view.moveTo(0, y); view.lineTo(W, y); view.stroke(); }
      view.drawImage(grime, 0, 0);
      texture.needsUpdate = true;
    };
    const texture = new THREE.CanvasTexture(display);
    texture.colorSpace = THREE.SRGBColorSpace;
    soil();
    const slab = new THREE.Mesh(new THREE.PlaneGeometry(4, 7), new THREE.MeshStandardMaterial({ map: texture, roughness: 0.9 }));
    slab.rotation.x = -Math.PI / 2;
    slab.position.set(2.2, 0.1, 7.5);
    slab.receiveShadow = true;
    chinook.add(slab);
    compose();
    // A flat surface cleaner, the tool for driveways, with its spray skirt.
    const cleaner = new THREE.Group();
    cleaner.add(box(0.06, 1.1, 0.06, '#2b2c31', 0, 0.75, -0.45));
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.5, 0.16, 24), material('#d8342c'));
    deck.position.y = 0.12;
    deck.castShadow = true;
    cleaner.add(deck);
    const mist = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.7, 0.12, 24, 1, true), new THREE.MeshBasicMaterial({ color: '#d9f2ff', transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }));
    mist.position.y = 0.08;
    cleaner.add(mist);
    chinook.add(cleaner);
    // A work light on the trailer, the way crews light a driveway before sunrise.
    const worklight = new THREE.PointLight(0xfff1dc, 26, 16, 1.4);
    worklight.position.set(2.4, 4.4, 8.4);
    chinook.add(worklight);
    // The cleaner works in rows across the driveway. Until the visitor takes over it runs as a
    // demo; after that it only cleans while they hold the button.
    let progress = 0; let spraying = false; let touched = false;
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
    interactions.chinook = {
      control: (key, value) => {
        if (key === 'spray') { spraying = value > 0; touched = true; }
        if (key === 'reset') { progress = 0; soil(); compose(); placeCleaner(); }
      },
      update: (time, dt, active) => {
        const working = touched ? spraying : active > 0.6;
        mist.visible = working;
        deck.rotation.y = working ? time * 14 : deck.rotation.y;
        if (active < 0.05 && !touched && progress > 0) { progress = 0; soil(); compose(); }
        if (!working || progress >= 1) return;
        progress = Math.min(1, progress + dt * 0.08);
        const at = placeCleaner();
        dirt.globalCompositeOperation = 'destination-out';
        dirt.beginPath(); dirt.arc(at.x, at.y, W / ROWS * 0.95, 0, Math.PI * 2); dirt.fill();
        compose();
      }
    };
    const trailer = new THREE.Group();
    trailer.add(box(2.2, 1.3, 3.4, '#e9e4d8', 0, 1.15));
    trailer.add(box(1.2, 0.9, 1, '#2b2c31', 0, 2.25, -0.8));
    const lettering = material('#ffffff', { map: signTexture('Chinook Clean', { board: '#e9e4d8', ink: '#b8281f' }, [768, 224]), roughness: 0.6 });
    [-1, 1].forEach((side) => { const plate = new THREE.Mesh(new THREE.PlaneGeometry(3, 0.875), lettering); plate.position.set(side * 1.11, 1.2, 0); plate.rotation.y = (side * Math.PI) / 2; trailer.add(plate); });
    const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.5, 18), material('#d8342c'));
    reel.rotation.z = Math.PI / 2;
    reel.position.set(0, 2.1, 0.9);
    trailer.add(reel);
    [-1.2, 1.2].forEach((x) => { const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.25, 14), material('#1e1f23')); wheel.rotation.z = Math.PI / 2; wheel.position.set(x, 0.4, 0); trailer.add(wheel); });
    trailer.position.set(-1.6, 0, 9.5);
    trailer.rotation.y = 0.35;
    chinook.add(trailer);
  }

  // HVAC Express: a house with a condenser on the roof and the company van out front.
  {
    const hvac = house(metresOf('hvac'), 13, '#d6cdb8');
    const condenser = box(2.2, 1.3, 2.2, '#c3c6c8', -2.2, 6.2, -1.2);
    const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.06, 28), material('#2b2c31'));
    guard.position.set(-2.2, 6.88, -1.2);
    const fan = new THREE.Group();
    fan.position.set(-2.2, 6.95, -1.2);
    for (let i = 0; i < 3; i += 1) { const blade = box(0.22, 0.04, 0.72, '#9ea3a8', 0, 0, 0.36); const arm = new THREE.Group(); arm.rotation.y = (i / 3) * Math.PI * 2; arm.add(blade); fan.add(arm); }
    hvac.add(condenser, guard, fan);
    let setpoint = 21; let spin = 0;
    interactions.hvac = {
      control: (key, value) => { if (key === 'setpoint') setpoint = value; },
      update: (_time, dt, active) => {
        // An illustration, not a model: below about 24°C the cooling side runs, harder the lower it goes.
        const target = active * Math.max(0, 24.5 - setpoint) * 2.2;
        spin += (target - spin) * (1 - Math.exp(-dt * 2));
        fan.rotation.y += spin * dt;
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
    interactions.thread = {
      control: (key) => { if (key === 'torch') { lit = !lit; tower.light(lit); } },
      update: () => undefined
    };
    always.push(tower.update);
    // Downtown towers: two rows set back from the road, leaving the Calgary Tower its own gap.
    const random = seeded(53);
    const domeSpot = earthRoad.beside(metresOf('soccer') + 36, 82);
    const pitchSpot = earthRoad.beside(metresOf('soccer'), 32);
    const spots: { x: number; z: number; height: number; width: number; depth: number }[] = [];
    for (let metres = 160; metres < 255; metres += 9) {
      [-1, 1].forEach((side) => {
        if (random() < 0.3) return;
        const at = earthRoad.beside(metres, side * (34 + random() * 70));
        // Keep clear of the Calgary Tower, the Saddledome and the pitch.
        if (at.distanceTo(tower.group.position) < 26 || at.distanceTo(domeSpot) < 62 || at.distanceTo(pitchSpot) < 34 || river.distance(at.x, at.z) < 28) return;
        spots.push({ x: at.x, z: at.z, height: 22 + random() ** 2 * 90, width: 12 + random() * 10, depth: 12 + random() * 10 });
      });
    }
    const city = skyline(spots);
    scene.add(city.group);
    spots.forEach((spot) => flats.push({ at: new THREE.Vector3(spot.x, 0, spot.z), radius: Math.max(spot.width, spot.depth) * 0.8 }));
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
      material('#1c5a3c'), material('#1c5a3c'), material('#1c5a3c'), material('#1c5a3c'),
      material('#ffffff', { map: signTexture(word, { board: '#1c5a3c', ink: '#f3eee4' }, [Math.round(512 * width / 4.6), 192]), roughness: 0.6 }), material('#1c5a3c')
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
    const name = new THREE.Mesh(new THREE.PlaneGeometry(9, 1), material('#ffffff', { map: signTexture('University of Calgary', { board: '#e8dfc9', ink: '#8f2f24' }, [1024, 114]), roughness: 0.6 }));
    name.position.set(0, 8.4, 0.72);
    group.add(name);
    scene.add(mergeStatic(group));
    flats.push({ at, radius: 26 });
    // The library, glass panes in campus colours, beside the gate.
    const library = glassLibrary();
    const libraryAt = earthRoad.beside(metresOf('societies') + 4, -30);
    library.position.copy(libraryAt);
    library.lookAt(earthRoad.beside(metresOf('societies') + 4, 0).setY(0));
    scene.add(mergeStatic(library));
    flats.push({ at: libraryAt, radius: 24 });
    // A banner for every team, hackathon and business, two to a pole, on four poles lining the
    // approach to the gate. The poles alternate sides of the road, and on each side alternate
    // close and set back, so looking up the road each pair peeks out beside the last. Every
    // pole turns its banners toward the stop's camera.
    const viewpoint = earthRoad.beside(metresOf('societies') - 18, 4);
    const poles = Array.from({ length: Math.ceil(banners.length / 2) }, (_, k) => {
      const pole = bannerPole(banners.slice(k * 2, k * 2 + 2));
      const left = k % 2 === 0;
      const close = k % 4 === 0 || k % 4 === 3;
      const metres = metresOf('societies') - 2 + k * 4.5;
      pole.group.position.copy(earthRoad.beside(metres, (left ? -1 : 1) * (close ? 5 : 8)));
      pole.group.lookAt(viewpoint.x, 0, viewpoint.z);
      scene.add(pole.group);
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
    const formwork = concrete();
    formwork.repeat.set(6, 2);
    (lab.children[0] as THREE.Mesh).material = material('#ffffff', { map: formwork });
    const panes = curtainWall();
    panes.repeat.set(2, 1);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(14, 5, 0.1), material('#ffffff', { map: panes, emissive: '#ffffff', emissiveMap: panes, emissiveIntensity: 0.45, roughness: 0.15, metalness: 0.5 }));
    glass.position.set(-2, 3.6, 0.06);
    const labSign = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.1), material('#ffffff', { map: signTexture('WayBionic Robotics', { board: '#e9e6df', ink: '#2c3a73' }, [1024, 125]), roughness: 0.6 }));
    labSign.position.set(-2, 7.2, 0.07);
    lab.add(glass, labSign);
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
    interactions.waybionic = fromSculpture(arm);
  }
  // BlackBox: the flight recorder on a cart by the loading dock. Real ones are orange.
  {
    const { group, at } = site(metresOf('blackbox'), 9);
    group.add(box(1.8, 0.12, 1.2, '#55575d', 0, 0.75));
    [-0.7, 0.7].forEach((x) => [-0.45, 0.45].forEach((z) => group.add(box(0.12, 0.62, 0.12, '#55575d', x, 0.37, z))));
    group.add(box(1.2, 0.9, 0.9, '#ea6a1f', 0, 1.26));
    group.add(box(1.22, 0.14, 0.92, '#1d1d20', 0, 1.26));
    mergeStatic(group); // the cart, before the animated chain joins it
    const chain = hashChain();
    chain.object.position.y = 1.6;
    chain.object.scale.setScalar(1.5);
    group.add(chain.object);
    interactions.blackbox = fromSculpture(chain);
    // The loading dock: board-formed concrete, a slatted roll-up door, a hazard-striped
    // bumper along the dock edge and the bay's number.
    const dockWalls = concrete();
    dockWalls.repeat.set(4, 2);
    const dock = new THREE.Group();
    dock.add(box(16, 7, 10, material('#ffffff', { map: dockWalls }), 0, 3.5, -12));
    const slats = corrugated();
    slats.center.set(0.5, 0.5);
    slats.rotation = Math.PI / 2; // ribs run across a roll-up door
    slats.repeat.set(1.5, 1);
    dock.add(box(4.5, 4, 0.12, material('#c9ccd0', { map: slats, metalness: 0.4, roughness: 0.5 }), -3, 2, -6.95));
    dock.add(box(4.9, 0.3, 0.2, '#3a3b40', -3, 4.15, -6.9));
    dock.add(box(16, 0.45, 0.25, material('#ffffff', { map: hazardStripes() }), 0, 1.0, -6.88));
    const bay = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.1), material('#ffffff', { map: signTexture('3', { board: '#f2c12e', ink: '#1d1d20' }, [256, 176]), roughness: 0.6 }));
    bay.position.set(1.4, 3.4, -6.94);
    dock.add(bay);
    group.add(mergeStatic(dock));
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
    ['#46e0b0', '#ff8a3c', '#8a7dff'].forEach((screen, i) => {
      const cabinet = new THREE.Group();
      cabinet.add(box(1.3, 2.3, 1.1, '#1e1f24', 0, 1.15));
      const face = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.8), material('#000000', { emissive: screen, emissiveIntensity: 1.4 }));
      face.position.set(0, 1.75, 0.56);
      face.rotation.x = -0.2;
      cabinet.add(face);
      cabinet.position.set(-4 + i * 4, 0.2, -3.5);
      lounge.add(cabinet);
    });
    const table = box(2.4, 0.9, 2.4, '#3a3b40', 0, 0.65, -8.5);
    const snake = snakeBoard();
    snake.object.position.set(0, 1.1, -8.5);
    snake.object.scale.setScalar(1.4);
    lounge.add(table, snake.object);
    interactions.lounge = fromSculpture(snake);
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
    canvas.width = 512; canvas.height = 340;
    const context = canvas.getContext('2d')!;
    for (let i = 0; i < 10; i += 1) { context.fillStyle = i % 2 ? '#4c8a3e' : '#559645'; context.fillRect(i * 51.2, 0, 51.2, 340); }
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
    const drawScoreboard = () => {
      const { home, draw, away } = outcomes(xg.home, xg.away);
      score.fillStyle = '#0d0f14';
      score.fillRect(0, 0, 680, 250);
      score.font = `600 30px ${sans()}`;
      score.textBaseline = 'middle';
      [['Home', home, '#7fc4ad'], ['Draw', draw, '#bdb7aa'], ['Away', away, '#d8342c']].forEach(([label, share, colour], row) => {
        const y = 52 + row * 72;
        score.fillStyle = '#f3eee4';
        score.fillText(label as string, 24, y);
        score.fillStyle = '#262a33';
        score.fillRect(140, y - 18, 400, 36);
        score.fillStyle = colour as string;
        score.fillRect(140, y - 18, 400 * (share as number), 36);
        score.fillStyle = '#f2a541';
        score.fillText(`${Math.round((share as number) * 100)}%`, 560, y);
      });
      scoreTexture.needsUpdate = true;
    };
    drawScoreboard();
    document.fonts?.ready.then(drawScoreboard, () => undefined);
    interactions.soccer = {
      control: (key, value) => { if (key === 'home' || key === 'away') { xg[key] = value; drawScoreboard(); } },
      update: () => undefined
    };
    board.position.set(0, 0, -17);
    group.add(board);
    scene.add(mergeStatic(group));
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

  // ---------- The badlands ----------
  // The rover team garage: a shed with the door rolled up, three motors on the bench inside.
  {
    const { group, at } = site(metresOf('garage'), -17);
    const sheet = corrugated();
    sheet.repeat.set(3, 1);
    const wall = material('#ffffff', { map: sheet, metalness: 0.35, roughness: 0.55 });
    const shed = new THREE.Group();
    shed.add(box(16, 7, 0.3, wall, 0, 3.5, -12));
    [-8, 8].forEach((x) => shed.add(box(0.3, 7, 12, wall, x, 3.5, -6)));
    shed.add(box(16.4, 0.4, 12.4, '#6f7377', 0, 7.2, -6));
    [-5, 5].forEach((x) => shed.add(box(6, 7, 0.3, wall, x, 3.5, 0)));
    shed.add(box(4, 1.6, 0.3, '#a8322a', 0, 6.2, 0)); // the roller door, rolled up, in team red
    const shedSign = new THREE.Mesh(new THREE.PlaneGeometry(5, 1.05), material('#ffffff', { map: signTexture('Space Rover Team', { board: '#a8322a', ink: '#f3eee4' }, [1024, 215]), roughness: 0.6 }));
    shedSign.position.set(5, 5.4, 0.16);
    shed.add(shedSign);
    shed.add(box(5, 0.9, 1.6, '#4a3a2c', 0, 0.45, -5));
    group.add(mergeStatic(shed));
    // The three CAN motors on one bus, with data pulses running along the cable.
    const bus = motorBus();
    bus.object.position.set(0.3, 0.9, -5);
    bus.object.scale.setScalar(1.5);
    group.add(bus.object);
    interactions.garage = fromSculpture(bus);
    const bulb = new THREE.PointLight(0xffd7a0, 30, 16, 1.6);
    bulb.position.set(0, 6, -6);
    group.add(bulb);
    scene.add(group);
    flats.push({ at, radius: 18 });
  }
  // The Mars yard: red rock, hoodoos, cones, and the little obstacle-avoiding rover.
  {
    const { group, at } = site(metresOf('mars'), 20);
    const random = seeded(41);
    const sandstone = material('#c07a4c', { flatShading: true });
    const cap = material('#6b4a36', { flatShading: true });
    const yard = new THREE.Group(); // the rock, merged once laid out
    for (let i = 0; i < 9; i += 1) {
      const angle = random() * Math.PI * 2; const r = 6 + random() * 16; const h = 3 + random() * 6;
      const column = new THREE.Mesh(new THREE.CylinderGeometry(0.5 + random() * 0.4, 1.1 + random() * 0.6, h, 7), sandstone);
      column.position.set(Math.cos(angle) * r, h / 2, Math.sin(angle) * r - 6);
      column.castShadow = true;
      const top = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.1, 0.6, 7), cap);
      top.position.set(column.position.x, h + 0.2, column.position.z);
      top.castShadow = true;
      yard.add(column, top);
    }
    for (let i = 0; i < 18; i += 1) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.3 + random() * 0.9), sandstone);
      rock.position.set((random() - 0.5) * 30, 0.2, (random() - 0.5) * 22 - 4);
      rock.rotation.set(random(), random(), random());
      rock.castShadow = true;
      yard.add(rock);
    }
    [[-3, 2], [2, -1], [5, 4]].forEach(([x, z]) => {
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
    interactions.mars = fromSculpture(rover);
    scene.add(group);
    flats.push({ at, radius: 22 });
  }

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
    interactions,
    tick(time: number, dt: number) { always.forEach((run) => run(time, dt)); },
    update(lamps: number) {
      windowGlow.emissiveIntensity = 0.05 + lamps * 1.6;
    }
  };
}
