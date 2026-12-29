// A Calgary house: lap siding, a shingled gable roof with fascia, gutters and downspouts, framed
// windows onto lit rooms, a panelled garage door, a porch and a concrete drive. Its front is +z;
// the walls are 9 m wide, 4.6 m high and 8 m deep around the origin.
import * as THREE from 'three';
import { mergeStatic, seeded } from '../util';
import { metricBox, picture, surfaceMaterial } from './surfaces';
import { brick } from './textures';

const std = (color: string, roughness = 0.6, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const trim = std('#e9e6de', 0.8);
const dark = std('#24262b', 0.45, 0.3);
const door = std('#e4e0d6', 0.45);
let shared: { roof: THREE.Material; concrete: THREE.Material; brick: THREE.Material } | undefined;
const paints = new Map<string, THREE.Material>();
const lapSiding = (colour: string) => {
  let made = paints.get(colour);
  if (!made) { made = new THREE.MeshStandardMaterial({ color: colour, map: picture('surfaces/siding', true), normalMap: picture('surfaces/siding-n', false), roughness: 0.72 }); paints.set(colour, made); }
  return made;
};

// What a lit window shows: a warm room, a lamp, drapes to either side.
export function roomTexture() {
  const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 256;
  const c = canvas.getContext('2d')!; const random = seeded(8);
  const wall = c.createLinearGradient(0, 0, 0, 256); wall.addColorStop(0, '#b98a52'); wall.addColorStop(1, '#6d4524');
  c.fillStyle = wall; c.fillRect(0, 0, 256, 256);
  const lamp = c.createRadialGradient(168, 118, 4, 168, 118, 130); lamp.addColorStop(0, '#fff3d0'); lamp.addColorStop(0.18, '#ffd58c'); lamp.addColorStop(1, 'rgba(255,180,90,0)');
  c.fillStyle = lamp; c.fillRect(0, 0, 256, 256);
  c.fillStyle = '#4a2f1c'; c.fillRect(96, 74, 38, 52); c.fillStyle = '#93714c'; c.fillRect(101, 79, 28, 42); // a picture
  c.fillStyle = '#38241a'; c.fillRect(70, 196, 130, 60); // the back of a sofa
  for (const [from, to] of [[0, 52], [204, 256]]) for (let x = from; x < to; x += 7) { const t = 120 + random() * 70; c.fillStyle = `rgb(${t + 40},${t + 6},${t - 38})`; c.fillRect(x, 0, 7, 256); }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function buildHouse(colour: string, glass: THREE.Material, porchLamp: THREE.Material, paint: { door: string }) {
  shared ??= (() => {
    const bricks = brick('#7a3e32'); bricks.repeat.set(0.9, 0.9);
    return {
      roof: new THREE.MeshStandardMaterial({ map: picture('surfaces/shingles', true), normalMap: picture('surfaces/shingles-n', false), roughness: 0.93, color: '#ffffff' }),
      concrete: surfaceMaterial('concrete', { color: '#d8d5cd' }),
      brick: new THREE.MeshStandardMaterial({ map: bricks, roughness: 0.95 })
    };
  })();
  const { roof, concrete, brick: bricks } = shared;
  const walls = lapSiding(colour);
  const house = new THREE.Group();
  const put = (geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0, casts = true) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z); mesh.castShadow = casts; mesh.receiveShadow = true;
    house.add(mesh);
    return mesh;
  };
  const block = (w: number, h: number, d: number, material: THREE.Material, x: number, y: number, z: number, casts = false) => put(metricBox(w, h, d, 1.3), material, x, y, z, casts);

  // Walls on a concrete foundation, with the gables carried up under the roof.
  const SIDING = 1.35; // metres to a tile: eight courses
  put(metricBox(9, 4.3, 8, SIDING), walls, 0, 2.45, 0);
  block(9.08, 0.34, 8.08, concrete, 0, 0.17, 0);
  const RISE = 3.2; const HALF = 5.2;
  const gable = new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-4.5, 0), new THREE.Vector2(4.5, 0), new THREE.Vector2(4.5, 0.43), new THREE.Vector2(0, RISE), new THREE.Vector2(-4.5, 0.43)]));
  const gableUv = gable.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < gableUv.count; i += 1) gableUv.setXY(i, gableUv.getX(i) / SIDING, (gableUv.getY(i) + 4.3) / SIDING);
  put(gable, walls, 0, 4.6, 4);
  put(gable.clone(), walls, 0, 4.6, -4).rotation.y = Math.PI;
  [-1, 1].forEach((sx) => [-1, 1].forEach((sz) => { block(0.16, 4.35, 0.04, trim, sx * 4.44, 2.45, sz * 4.02); block(0.04, 4.35, 0.16, trim, sx * 4.52, 2.45, sz * 3.94); }));

  // The roof: two shingled slabs meeting at a capped ridge, boarded underneath.
  const slope = Math.atan2(RISE, HALF); const length = Math.hypot(HALF, RISE) + 0.34; const DEPTH = 9.2;
  [-1, 1].forEach((side) => {
    const pitch = new THREE.Group();
    pitch.position.set(0, 4.6 + RISE + 0.07, 0);
    pitch.rotation.z = -side * slope;
    const slab = new THREE.BoxGeometry(length, 0.13, DEPTH);
    const { position, uv } = slab.attributes as Record<string, THREE.BufferAttribute>;
    // Courses run along the ridge (z), stacked down the slope (x).
    for (let i = 0; i < uv.count; i += 1) uv.setXY(i, position.getZ(i) / 2.3, -side * position.getX(i) / 2.3);
    const tiles = new THREE.Mesh(slab, roof);
    tiles.position.x = (side * length) / 2; tiles.castShadow = tiles.receiveShadow = true;
    const soffit = new THREE.Mesh(new THREE.BoxGeometry(length - 0.03, 0.05, DEPTH - 0.06), trim);
    soffit.position.set((side * length) / 2, -0.09, 0);
    pitch.add(tiles, soffit);
    [-1, 1].forEach((end) => { const fascia = new THREE.Mesh(new THREE.BoxGeometry(length, 0.24, 0.05), trim); fascia.position.set((side * length) / 2, -0.08, end * (DEPTH / 2 + 0.01)); fascia.receiveShadow = true; pitch.add(fascia); });
    house.add(pitch);
    // Gutter along the eave, and a downspout at the front corner.
    const eaveX = side * (Math.cos(slope) * length + 0.05); const eaveY = 4.6 + RISE - Math.sin(slope) * length;
    const gutter = put(new THREE.CylinderGeometry(0.085, 0.085, DEPTH, 10, 1, false, 0, Math.PI), trim, eaveX, eaveY + 0.02, 0, false);
    gutter.rotation.set(Math.PI / 2, 0, 0); gutter.rotateY(Math.PI / 2 + 0.0001);
    block(0.07, 3.9, 0.07, trim, side * 4.6, 2.35, 3.85);
    const elbow = block(1.05, 0.07, 0.07, trim, side * 5.02, 4.33, 3.85); elbow.rotation.z = side * 0.16;
  });
  put(new THREE.CylinderGeometry(0.12, 0.12, DEPTH, 8, 1, false), roof, 0, 4.6 + RISE + 0.1, 0).rotation.x = Math.PI / 2;

  // A framed window: casing, sill, sash bars, and glass onto the lit room, set into the wall.
  const window = (w: number, h: number, x: number, y: number, z: number, turn = 0, bars = 1) => {
    const g = new THREE.Group();
    const piece = (pw: number, ph: number, pd: number, m: THREE.Material, px: number, py: number, pz: number) => { const mesh = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, pd), m); mesh.position.set(px, py, pz); mesh.castShadow = pd > 0.05; mesh.receiveShadow = true; g.add(mesh); };
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glass); pane.position.z = 0.015; g.add(pane);
    [-1, 1].forEach((s) => { piece(0.11, h + 0.22, 0.09, trim, s * (w / 2 + 0.05), 0, 0.045); piece(w + 0.02, 0.11, 0.09, trim, 0, s * (h / 2 + 0.05), 0.045); });
    piece(w + 0.36, 0.06, 0.16, trim, 0, -h / 2 - 0.12, 0.08);
    for (let b = 1; b <= bars; b += 1) piece(0.045, h, 0.05, trim, -w / 2 + (w * b) / (bars + 1), 0, 0.03);
    piece(w, 0.045, 0.05, trim, 0, h * 0.12, 0.03);
    g.position.set(x, y, z); g.rotation.y = turn;
    house.add(g);
  };
  window(1.7, 1.35, -2.95, 1.75, 4.0, 0, 1);
  window(1.25, 1.0, -2.6, 3.72, 4.0);
  window(1.25, 1.0, -0.2, 3.72, 4.0);
  window(0.95, 0.95, 0, 5.75, 4.0, 0, 1);
  [-1, 1].forEach((side) => { window(1.4, 1.25, side * 4.5, 1.85, 1.6, (side * Math.PI) / 2); window(1.2, 1.1, side * 4.5, 1.9, -1.8, (side * Math.PI) / 2); });

  // The garage door: four sections of raised panels, the top one glazed, in a trimmed opening.
  const GX = 2.2; const GW = 3.3; const GH = 2.45;
  block(GW + 0.3, 0.18, 0.12, trim, GX, GH + 0.13, 4.11); [-1, 1].forEach((s) => block(0.16, GH + 0.05, 0.12, trim, GX + s * (GW / 2 + 0.07), GH / 2, 4.11));
  block(GW, GH, 0.06, door, GX, GH / 2, 4.06);
  for (let row = 0; row < 4; row += 1) {
    const y = (row + 0.5) * (GH / 4);
    block(GW, 0.014, 0.075, dark, GX, (row * GH) / 4 + 0.01, 4.06);
    for (let col = 0; col < 4; col += 1) {
      const x = GX - GW / 2 + (col + 0.5) * (GW / 4);
      if (row === 3) { const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.33), glass); pane.position.set(x, y, 4.102); house.add(pane); [-1, 1].forEach((s) => { block(0.64, 0.035, 0.05, door, x, y + s * 0.18, 4.1); block(0.035, 0.36, 0.05, door, x + s * 0.31, y, 4.1); }); } else {
        block(0.66, 0.4, 0.03, door, x, y, 4.095); block(0.54, 0.28, 0.03, door, x, y, 4.112);
      }
    }
  }

  // Front door under a small porch roof, with a step, a lamp and a path to the drive.
  const DX = -0.55;
  block(0.96, 2.08, 0.07, std(paint.door, 0.35), DX, 1.42, 4.02); block(0.62, 0.62, 0.03, std(paint.door, 0.35), DX, 0.88, 4.065); block(0.5, 0.7, 0.02, dark, DX, 1.9, 4.06);
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.62), glass); pane.position.set(DX, 1.9, 4.075); house.add(pane);
  [-1, 1].forEach((s) => block(0.12, 2.24, 0.12, trim, DX + s * 0.54, 1.46, 4.05)); block(1.3, 0.14, 0.14, trim, DX, 2.55, 4.06);
  const knob = put(new THREE.SphereGeometry(0.035, 12, 8), std('#b9a06a', 0.25, 0.9), DX + 0.38, 1.36, 4.1); knob.castShadow = false;
  block(1.9, 0.18, 1.3, concrete, DX, 0.27, 4.65); block(1.9, 0.18, 0.34, concrete, DX, 0.09, 5.45);
  const awning = block(2.1, 0.08, 1.15, roof, DX, 2.86, 4.5, true); awning.rotation.x = 0.2;
  [-1, 1].forEach((s) => { const post = put(new THREE.BoxGeometry(0.1, 2.35, 0.1), trim, DX + s * 0.92, 1.53, 4.98); post.castShadow = true; });
  block(0.12, 0.2, 0.12, dark, DX + 0.82, 2.12, 4.08); put(new THREE.CylinderGeometry(0.055, 0.045, 0.16, 10), porchLamp, DX + 0.82, 2.08, 4.2, false); put(new THREE.ConeGeometry(0.1, 0.08, 10), dark, DX + 0.82, 2.2, 4.2, false);
  block(1.1, 0.06, 2.2, concrete, DX, 0.03, 6.7); block(1.5, 0.06, 1.0, concrete, DX + 0.3, 0.032, 7.3);

  // The drive: two slabs wide, cut every couple of metres.
  for (let row = 0; row < 3; row += 1) [-1, 1].forEach((s) => block(1.985, 0.09, 2.32, concrete, GX + s, 0.045, 5.22 + row * 2.335));
  block(3.98, 0.07, 7, dark, GX, 0.036, 7.5);

  // A brick chimney with a corbelled cap and a clay pot.
  block(0.9, 3.05, 0.9, bricks, -2.8, 6.2, -1.6, true); block(1.06, 0.16, 1.06, bricks, -2.8, 7.55, -1.6, true); block(1.12, 0.09, 1.12, concrete, -2.8, 7.68, -1.6);
  put(new THREE.CylinderGeometry(0.15, 0.18, 0.35, 12), std('#9c5a3c', 0.85), -2.8, 7.88, -1.6);

  // The mailbox: a cedar post, a rounded steel box and its red flag.
  block(0.1, 1.05, 0.1, std('#6d543c', 0.9), 4.6, 0.52, 10.6, true);
  const box = new THREE.Shape(); box.moveTo(-0.13, 0); box.lineTo(0.13, 0); box.lineTo(0.13, 0.15); box.absarc(0, 0.15, 0.13, 0, Math.PI, false); box.closePath();
  put(new THREE.ExtrudeGeometry(box, { depth: 0.5, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 1, curveSegments: 12 }), dark, 4.6, 1.06, 10.35);
  block(0.012, 0.16, 0.03, std('#f5190e', 0.5), 4.75, 1.28, 10.45); block(0.012, 0.06, 0.1, std('#f5190e', 0.5), 4.75, 1.34, 10.5);
  // House meter and hose bib on the drive side, for the eye that looks.
  block(0.26, 0.4, 0.14, std('#9ea3a6', 0.45, 0.4), 4.58, 1.45, 3.2);
  const shrubs = [[-4.0, 4.7], [-3.2, 4.85], [-2.3, 4.7], [-5.0, 3.0], [-5.05, 1.2], [4.95, -0.4], [4.2, 5.0]].map(([x, z]) => new THREE.Vector3(x, 0, z));
  return { group: mergeStatic(house), shrubs };
}
