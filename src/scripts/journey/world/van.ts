// The HVAC Express van: a cargo van cut from its side profile and rounded over at every edge, with the
// company's logo on both flanks. Its nose is +z, it stands on y = 0, and it is 5.4 m long.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { materialMaker } from '../util';

const material = materialMaker(0.6);

export function serviceVan(logo: THREE.Material) {
  const van = new THREE.Group();
  const paint = material('#e9e7e0', { roughness: 0.26, metalness: 0.05, envMapIntensity: 1.15 }); const dark = material('#17191d', { roughness: 0.62 }); const rubber = material('#0d0e10', { roughness: 0.9 });
  const glass = material('#0a1018', { roughness: 0.06, metalness: 0.2, envMapIntensity: 1.7 }); const seam = material('#8f8d87', { roughness: 0.7 }); const chrome = material('#aeb4ba', { roughness: 0.22, metalness: 0.9 });
  const add = (geometry: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, casts = false) => { const mesh = new THREE.Mesh(geometry, m); mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz); mesh.castShadow = casts; mesh.receiveShadow = true; van.add(mesh); return mesh; };
  const soft = (w: number, h: number, d: number, r = 0.04) => new RoundedBoxGeometry(w, h, d, 3, r);

  // ---------- The body ----------
  const SKIN = 1.06; const EDGE = 0.14; const AXLES = [-1.72, 1.72]; const ARCH = 0.47; const SILL = 0.4;
  const side = new THREE.Shape(); side.moveTo(-2.5, SILL);
  AXLES.forEach((z) => { side.lineTo(z - ARCH, SILL); side.absarc(z, SILL, ARCH, Math.PI, 0, true); });
  side.lineTo(2.5, SILL); side.quadraticCurveTo(2.72, 0.42, 2.74, 0.66); side.lineTo(2.73, 1.0); side.quadraticCurveTo(2.71, 1.22, 2.46, 1.31); side.lineTo(2.02, 1.47); side.quadraticCurveTo(1.93, 1.5, 1.87, 1.58);
  side.lineTo(1.24, 2.33); side.quadraticCurveTo(1.1, 2.5, 0.86, 2.53); side.quadraticCurveTo(-0.9, 2.62, -2.45, 2.53); side.quadraticCurveTo(-2.66, 2.51, -2.68, 2.3); side.lineTo(-2.67, 0.6); side.quadraticCurveTo(-2.66, 0.41, -2.5, SILL); side.closePath();
  const upright = (geometry: THREE.BufferGeometry, x = 0) => geometry.rotateY(-Math.PI / 2).translate(x, 0, 0); // drawn in (forward, up)
  const shell = toCreasedNormals(new THREE.ExtrudeGeometry(side, { depth: (SKIN - EDGE) * 2, bevelThickness: EDGE, bevelSize: EDGE, bevelOffset: -EDGE, bevelSegments: 5, curveSegments: 10 }), 0.75); shell.deleteAttribute('uv');
  add(upright(shell, SKIN - EDGE), paint, 0, 0, 0, 0, 0, 0, true); add(new THREE.BoxGeometry(1.8, 0.62, 4.6), rubber, 0, 0.66, 0);

  // The windscreen lies on the slope between the bonnet and the roof and wraps round the corners, in a black surround.
  const lean = -Math.atan2(0.643, 0.766); const bowed = (w: number, h: number) => { const g = new THREE.PlaneGeometry(w, h, 48, 1); const p = g.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i += 1) { const past = Math.min(EDGE, Math.max(0, Math.abs(p.getX(i)) - (SKIN - EDGE))); p.setZ(i, Math.sqrt(EDGE * EDGE - past * past) - EDGE); } g.computeVertexNormals(); return g; };
  const at = (up: number, out: number): [number, number, number] => [0, 1.955 + up * 0.766 + out * 0.643, 1.555 - up * 0.643 + out * 0.766];
  add(bowed(2.04, 0.96), rubber, ...at(0, 0.008), lean); add(bowed(1.92, 0.84), glass, ...at(0.01, 0.016), lean);
  [[-0.42, 0.3], [0.44, 0.3]].forEach(([x, turn]) => { const arm = add(new THREE.BoxGeometry(0.78, 0.018, 0.02), rubber, x, ...(at(-0.35, 0.03).slice(1) as [number, number]), lean); arm.rotateZ(-turn * 0.35); });

  [-1, 1].forEach((s) => {
    const panel = (points: [number, number][], m: THREE.Material, proud = 0.004) => { const g = upright(new THREE.ShapeGeometry(new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)))), s * (SKIN + proud)); if (s > 0) { const index = g.index!; for (let i = 0; i < index.count; i += 3) { const first = index.getX(i); index.setX(i, index.getX(i + 2)); index.setX(i + 2, first); } g.computeVertexNormals(); } add(g, m); };
    const strip = (z0: number, z1: number, y0: number, y1: number, m: THREE.Material, proud?: number) => panel([[z0, y0], [z1, y0], [z1, y1], [z0, y1]], m, proud);
    panel([[0.46, 1.5], [1.7, 1.5], [1.15, 2.2], [0.46, 2.2]], rubber, 0.003); panel([[0.52, 1.55], [1.6, 1.55], [1.12, 2.15], [0.52, 2.15]], glass, 0.008);
    // Door seams, the sliding door's rail, the company stripe and a rubbing strip.
    strip(0.39, 0.405, 0.5, 2.36, seam); strip(1.72, 1.735, 0.98, 1.46, seam); strip(-2.45, 0.32, 1.1, 1.118, dark); strip(-2.52, 2.54, 0.93, 1.02, material('#d2622a', { roughness: 0.4 }), 0.005); strip(-1.12, 1.12, 0.5, 0.66, dark, 0.006);
    add(soft(0.05, 0.055, 0.22, 0.02), dark, s * (SKIN + 0.02), 1.32, 0.62); add(soft(0.05, 0.055, 0.2, 0.02), dark, s * (SKIN + 0.02), 1.32, 0.18);
    const sign = add(new THREE.PlaneGeometry(2.5, 1.15), logo, s * (SKIN + 0.007), 1.75, -1.1); sign.rotation.y = (s * Math.PI) / 2;
    // Black arches, a mirror on its arm, a marker lamp.
    AXLES.forEach((z) => add(new THREE.TorusGeometry(ARCH + 0.09, 0.065, 8, 26, Math.PI), dark, s * (SKIN - 0.028), SILL + 0.02, z, 0, Math.PI / 2)); add(soft(0.03, 0.05, 0.1, 0.012), material('#d98a2a', { emissive: '#d98a2a', emissiveIntensity: 0.35 }), s * (SKIN + 0.01), 1.2, 2.2);
    add(new THREE.BoxGeometry(0.16, 0.04, 0.05), dark, s * (SKIN + 0.05), 1.58, 1.6); add(soft(0.17, 0.36, 0.13, 0.05), dark, s * (SKIN + 0.19), 1.72, 1.62, 0, s * -0.12, 0, true); add(new THREE.PlaneGeometry(0.13, 0.29), chrome, s * (SKIN + 0.19), 1.72, 1.55, 0, Math.PI + s * -0.12);
    // Lamps: a lens in a dark bezel at the front, a tall cluster at the back.
    add(soft(0.5, 0.3, 0.14, 0.06), dark, s * 0.76, 0.99, 2.665, -0.1, s * 0.16); add(soft(0.42, 0.21, 0.1, 0.05), material('#fbf4e2', { emissive: '#ffedc4', emissiveIntensity: 0.55, roughness: 0.12 }), s * 0.76, 1.0, 2.705, -0.1, s * 0.16); add(new THREE.CylinderGeometry(0.055, 0.055, 0.06, 18), material('#f6efdc', { roughness: 0.15 }), s * 0.8, 0.58, 2.775, Math.PI / 2);
    add(soft(0.14, 0.56, 0.08, 0.03), material('#8c1f1a', { emissive: '#a01f1a', emissiveIntensity: 0.4, roughness: 0.2 }), s * 0.9, 1.34, -2.66); add(new THREE.PlaneGeometry(0.72, 0.5), glass, s * 0.44, 1.98, -2.686, 0, Math.PI);
  });

  // ---------- Nose, tail and running gear ----------
  add(soft(1.04, 0.3, 0.12, 0.05), rubber, 0, 0.99, 2.69); [-0.08, 0, 0.08].forEach((y) => add(new THREE.BoxGeometry(0.94, 0.022, 0.05), chrome, 0, 0.99 + y, 2.745)); add(new THREE.CylinderGeometry(0.085, 0.085, 0.04, 24), chrome, 0, 1.0, 2.765, Math.PI / 2);
  add(soft(2.1, 0.34, 0.3, 0.1), dark, 0, 0.57, 2.65, 0, 0, 0, true); add(soft(2.08, 0.22, 0.22, 0.07), dark, 0, 0.5, -2.66); add(new THREE.BoxGeometry(0.012, 1.8, 0.012), seam, 0, 1.45, -2.685);
  [2.806, -2.776].forEach((z) => add(new THREE.BoxGeometry(0.42, 0.14, 0.012), material('#dcd9d0'), 0, 0.57, z));
  const tyre = new THREE.LatheGeometry([[0.25, -0.12], [0.385, -0.125], [0.415, -0.095], [0.42, 0], [0.415, 0.095], [0.385, 0.125], [0.25, 0.12]].map(([r, y]) => new THREE.Vector2(r, y)), 30).rotateZ(Math.PI / 2); const steel = material('#8f959b', { roughness: 0.4, metalness: 0.6 });
  AXLES.forEach((z) => [-1, 1].forEach((s) => { const x = s * 0.93; add(tyre.clone(), rubber, x, 0.42, z, 0, 0, 0, true); add(new THREE.CylinderGeometry(0.265, 0.265, 0.2, 28), steel, x, 0.42, z, 0, 0, Math.PI / 2); add(new THREE.CylinderGeometry(0.2, 0.16, 0.05, 28), dark, x + s * 0.09, 0.42, z, 0, 0, (-s * Math.PI) / 2); add(new THREE.CylinderGeometry(0.085, 0.1, 0.08, 20), steel, x + s * 0.1, 0.42, z, 0, 0, (-s * Math.PI) / 2);
    for (let i = 0; i < 5; i += 1) { const a = (i / 5) * Math.PI * 2; add(new THREE.CylinderGeometry(0.014, 0.014, 0.05, 6), chrome, x + s * 0.105, 0.42 + Math.cos(a) * 0.13, z + Math.sin(a) * 0.13, 0, 0, Math.PI / 2); } }));
  // Roof bars with a ladder and a length of flue pipe.
  [-1.9, -0.5, 0.7].forEach((z) => { add(new THREE.BoxGeometry(1.9, 0.05, 0.07), dark, 0, 2.72, z, 0, 0, 0, true); [-0.86, 0.86].forEach((x) => add(new THREE.BoxGeometry(0.06, 0.16, 0.07), dark, x, 2.62, z)); });
  [0.22, 0.7].forEach((x) => add(new THREE.BoxGeometry(0.05, 0.09, 3.7), chrome, x, 2.79, -0.65, 0, 0, 0, true)); for (let z = -2.3; z <= 1.1; z += 0.3) add(new THREE.CylinderGeometry(0.018, 0.018, 0.48, 8), chrome, 0.46, 2.79, z, 0, 0, Math.PI / 2);
  add(new THREE.CylinderGeometry(0.1, 0.1, 2.9, 20), material('#c4c9cd', { roughness: 0.3, metalness: 0.7 }), -0.42, 2.85, -0.7, Math.PI / 2, 0, 0, true);
  return van;
}
