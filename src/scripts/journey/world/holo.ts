// A sheet of lit glass standing in the scene, drawn on like a canvas and clicked like a page:
// what the BlackBox and rover-arm games are played on.
import * as THREE from 'three';
import type { StopId } from '../../../data/journey';
import { hotspots } from '../play';

export function holoBoard(parent: THREE.Object3D, stop: StopId, wide: number, high: number, live: () => boolean, press: (x: number, y: number) => void, pixels = 1024) {
  const canvas = document.createElement('canvas'); canvas.width = pixels; canvas.height = Math.round((pixels * high) / wide);
  const c = canvas.getContext('2d')!; const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
  const group = new THREE.Group(); group.visible = false; parent.add(group);
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(wide, high), new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false, side: THREE.DoubleSide, fog: false })); pane.renderOrder = 4; group.add(pane);
  const rail = new THREE.MeshStandardMaterial({ color: '#c9ced3', metalness: 0.85, roughness: 0.25, emissive: '#6fe8ff', emissiveIntensity: 0.25 });
  [-1, 1].forEach((s) => { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, high + 0.2, 14), rail); post.position.x = s * (wide / 2 + 0.05); group.add(post); });
  hotspots.push({ target: pane, stop, label: () => 'Pick', bare: true, ready: () => group.visible && live(), act: (point) => { if (!point) return; const at = group.worldToLocal(point.clone()); press((at.x / wide + 0.5) * canvas.width, (0.5 - at.y / high) * canvas.height); } });
  return { group, c, W: canvas.width, H: canvas.height, flush() { texture.needsUpdate = true; } };
}
