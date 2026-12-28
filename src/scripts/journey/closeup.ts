// A close-up: the camera leaves the stop's framing and steps in on one thing (the penalty spot,
// the arcade cabinet, the flight recorder). It ends when the visitor presses Escape or Done, or
// simply scrolls on.
import * as THREE from 'three';
import type { StopId } from '../../data/journey';

export interface Shot {
  stop: StopId;
  eye: THREE.Vector3;
  look: THREE.Vector3;
  fov: number;
  /** Metres across that have to be in the picture; on a narrow screen the camera backs off to fit them. */
  wide?: number;
  /** Text for the hint under the scene. */
  hint: string;
  /** Takes the keyboard while it's open; return true for keys it used. */
  key?: (name: string) => boolean;
  /** The page holds still while this one is open (a game that uses the arrow keys). */
  holds?: boolean;
  leave?: () => void;
}
let current: Shot | null = null;
const listeners: ((shot: Shot | null) => void)[] = [];
export const closeup = {
  get current() { return current; },
  enter(shot: Shot) { if (current === shot) return; current?.leave?.(); current = shot; listeners.forEach((run) => run(shot)); },
  leave() { const was = current; if (!was) return; current = null; was.leave?.(); listeners.forEach((run) => run(null)); },
  watch(run: (shot: Shot | null) => void) { listeners.push(run); }
};
export const say = (text: string) => { dispatchEvent(new CustomEvent('journey:say', { detail: text })); };
