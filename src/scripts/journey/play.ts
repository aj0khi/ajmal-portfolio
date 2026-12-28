// Touching the world. Anything in the scene can register a hotspot: an invisible box around the
// thing, the stop where it's live, a label, and what a click or a drag does. Each one also gets
// a real button on the page (a small amber ring drawn over the thing), so everything that can be
// clicked can be reached by keyboard and is easy to hit with a thumb.
import * as THREE from 'three';
import type { StopId } from '../../data/journey';
import { game } from './game';

export interface Hotspot {
  /** What the pointer has to hit; its centre is where the ring sits. */
  target: THREE.Object3D;
  /** The stop it belongs to, or 'any' for the rover, which is everywhere. */
  stop: StopId | 'any';
  label: () => string;
  /** No ring until the pointer or the keyboard finds it. */
  quiet?: () => boolean;
  /** Stays live while this says a game is using it; everything else waits until the game is over. */
  playable?: () => boolean;
  /** Part of a game: clickable, but never ringed or labelled. */
  bare?: boolean;
  /** Where the ring floats, relative to the target. */
  lift?: number;
  ready?: () => boolean;
  /** Told where on the target the click landed, in the world. */
  act?: (point?: THREE.Vector3) => void;
  drag?: { start?: (ray: THREE.Ray) => void; move: (ray: THREE.Ray) => void; end?: () => void };
}

export const hotspots: Hotspot[] = [];
/** Where the pointer aims into the scene, pressed or not, for games that follow it. `stamp` counts its moves. */
export const cursor = { ray: new THREE.Ray(), stamp: 0, down: false };
const ghost = new THREE.MeshBasicMaterial();
/** An invisible box for the pointer to hit. (Raycasts ignore visibility; the renderer doesn't.) */
export function hitbox(w: number, h: number, d: number, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), ghost);
  mesh.position.set(x, y, z);
  mesh.visible = false;
  mesh.userData.ghost = true;
  return mesh;
}

const interface_ = 'a, button, input, label, dialog, textarea, .j-card.is-live, .trip, .arrival, .j-loader, .x-hud';

export function createPicker(holder: HTMLElement, camera: THREE.PerspectiveCamera, hold: (on: boolean) => void) {
  const raycaster = new THREE.Raycaster();
  const spots = hotspots.map((spot) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = spot.bare ? 'j-spot is-bare' : 'j-spot';
    if (spot.bare) button.tabIndex = -1;
    button.innerHTML = '<i></i><span></span>';
    button.hidden = true;
    holder.append(button);
    // `detail` is 0 for a keyboard press, which is never the end of a drag.
    button.addEventListener('click', (event) => { if (event.detail === 0 || !moved) spot.act?.(); });
    return { spot, button, text: button.lastElementChild as HTMLElement, live: false, label: '' };
  });
  type Spot = (typeof spots)[number];
  const mouse = new THREE.Vector2();
  let inside = false; // a hovering pointer over the bare scene
  let hot: Spot | null = null;
  let pressed: Spot | null = null;
  let landed: THREE.Vector3 | null = null; // where the last press hit it
  let dragging: Spot | null = null;
  let moved = false;
  let downAt = { x: 0, y: 0 };

  const aim = (event: { clientX: number; clientY: number }) => {
    mouse.set((event.clientX / innerWidth) * 2 - 1, -((event.clientY / innerHeight) * 2 - 1));
    raycaster.setFromCamera(mouse, camera);
    cursor.ray.copy(raycaster.ray); cursor.stamp += 1;
  };
  let struck: THREE.Vector3 | null = null;
  const under = () => {
    let best: Spot | null = null; let near = Infinity; struck = null;
    spots.forEach((entry) => {
      if (!entry.live) return;
      const hit = raycaster.intersectObject(entry.spot.target, false)[0];
      if (hit && hit.distance < near) { near = hit.distance; best = entry; struck = hit.point; }
    });
    return best as Spot | null;
  };
  const find = (event: PointerEvent | Touch) => {
    const target = (event.target as Element | null);
    const button = target?.closest?.('.j-spot');
    if (button) return spots.find((entry) => entry.button === button) ?? null;
    if (target?.closest?.(interface_)) return null;
    aim(event);
    return under();
  };

  addEventListener('pointermove', (event) => {
    if (Math.hypot(event.clientX - downAt.x, event.clientY - downAt.y) > 6) moved = true;
    if (dragging) { aim(event); dragging.spot.drag!.move(raycaster.ray); return; }
    if (game.phase !== 'off') aim(event);
    inside = event.pointerType === 'mouse' && !(event.target as Element).closest?.(interface_);
    if (inside) mouse.set((event.clientX / innerWidth) * 2 - 1, -((event.clientY / innerHeight) * 2 - 1));
  }, { passive: true });
  addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    moved = false;
    downAt = { x: event.clientX, y: event.clientY };
    pressed = find(event);
    landed = struck?.clone() ?? null;
    if (!pressed?.spot.drag) return;
    dragging = pressed;
    hold(true);
    aim(event);
    dragging.spot.drag!.start?.(raycaster.ray);
    document.documentElement.classList.add('is-dragging');
  });
  const release = (event: PointerEvent) => {
    const from = pressed;
    pressed = null;
    if (dragging) {
      dragging.spot.drag!.end?.();
      dragging = null;
      hold(false);
      document.documentElement.classList.remove('is-dragging');
    }
    // A press on a ring is the button's own click; a press on the thing itself is handled here.
    if (event.type === 'pointerup' && from && !moved && !(event.target as Element).closest?.(interface_)) from.spot.act?.(landed ?? undefined);
  };
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);
  // A finger dragging something in the scene must not also scroll the page.
  addEventListener('touchstart', (event) => { if (event.touches.length === 1 && find(event.touches[0])?.spot.drag) event.preventDefault(); }, { passive: false });

  const at = new THREE.Vector3();
  return {
    /** Once a frame, after the camera is placed: which rings show, and where. */
    update(presence: (stop: StopId) => number, off: boolean) {
      camera.updateMatrixWorld();
      spots.forEach((entry) => {
        const { spot, button } = entry;
        const live = !off && (game.phase === 'off' || Boolean(spot.bare) || Boolean(spot.playable?.())) && (spot.stop === 'any' || presence(spot.stop) > 0.6) && (spot.ready?.() ?? true) && spot.target.parent !== null;
        if (live) {
          spot.target.getWorldPosition(at);
          at.y += spot.lift ?? 0;
          at.project(camera);
        }
        const show = live && game.phase === 'off' && at.z < 1 && Math.abs(at.x) < 0.98 && Math.abs(at.y) < 0.96;
        entry.live = live;
        if (button.hidden === show) button.hidden = !show;
        if (!show) return;
        button.style.transform = `translate3d(${(((at.x + 1) / 2) * innerWidth).toFixed(1)}px, ${(((1 - at.y) / 2) * innerHeight).toFixed(1)}px, 0)`;
        const label = spot.label();
        if (label !== entry.label) { entry.label = label; entry.text.textContent = label; button.setAttribute('aria-label', label); }
        button.classList.toggle('is-quiet', spot.quiet?.() ?? false);
      });
      if (inside && !dragging) { raycaster.setFromCamera(mouse, camera); }
      const next = dragging ?? (inside && !off ? under() : null);
      if (next !== hot) {
        hot?.button.classList.remove('is-hot');
        next?.button.classList.add('is-hot');
        hot = next;
        document.documentElement.classList.toggle('is-over', Boolean(hot));
      }
    }
  };
}
