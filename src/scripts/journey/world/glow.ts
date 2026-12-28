// Small warm lights (the porch, the garage bulb, the tower's torch, the rocket's glare). Every
// real light in a scene is worked out for every pixel of it, lit or not, so these are only
// markers: one real point light per scene stands in for whichever is burning nearest the rover.
// They are far enough apart that only one ever matters.
import * as THREE from 'three';

const all: Glow[] = [];
export class Glow extends THREE.Object3D {
  color: THREE.Color;
  constructor(color: THREE.ColorRepresentation, public intensity = 0, public distance = 20, public decay = 1.5) {
    super();
    this.color = new THREE.Color(color);
    all.push(this);
  }
}

export function createGlowLight(scene: THREE.Scene) {
  const light = new THREE.PointLight(0xffffff, 0, 20, 1.5);
  scene.add(light);
  const at = new THREE.Vector3();
  return (focus: THREE.Vector3) => {
    let best: Glow | null = null; let nearest = Infinity;
    all.forEach((glow) => {
      if (glow.intensity < 0.05) return;
      let root: THREE.Object3D = glow;
      while (root.parent) root = root.parent;
      if (root !== scene) return;
      const away = Math.max(0, at.setFromMatrixPosition(glow.matrixWorld).distanceTo(focus) - glow.distance);
      if (away < nearest) { nearest = away; best = glow; }
    });
    const glow = best as Glow | null;
    light.intensity = glow ? glow.intensity : 0;
    if (!glow) return;
    light.position.setFromMatrixPosition(glow.matrixWorld);
    light.color.copy(glow.color); light.distance = glow.distance; light.decay = glow.decay;
  };
}
