// Free roam on the Moon: drive the rover anywhere around the landing site and hop it off crater
// rims. The idea comes from the explore-on-foot mode in SouthPoint, the lunar-landing navigator
// our NASA Space Apps team built: look around by dragging, drive with WASD or the arrows, hold
// Shift to go faster, and a marker that always points home. This is a fresh take on it for the
// rover, with real lunar gravity (1.62 m/s²) and a hop, which a real rover would not attempt.
import * as THREE from 'three';
import type { createRover } from './actors/rover';
import { rocks } from './keep';
import { sound } from './sound';
import { clamp, lerp, smoothstep } from './util';
import type { createMoon } from './world/space';

const GRAVITY = 1.62;
const HOP = 4; // m/s straight up: 4.9 m high, five seconds in the air
const BOOST = 2.6; // one more push while airborne
const CRUISE = 9; const FAST = 19;
const REACH = 165; // metres from the landing site before the rover is turned back
const TREADS = 900;

type Moon = ReturnType<typeof createMoon>;
type Rover = ReturnType<typeof createRover>;

export function createExplore(moon: Moon, rover: Rover) {
  const at = new THREE.Vector3(); const velocity = new THREE.Vector3();
  const normal = new THREE.Vector3(0, 1, 0); const up = new THREE.Vector3(0, 1, 0);
  const forward = new THREE.Vector3(); const right = new THREE.Vector3();
  const eye = new THREE.Vector3(); const look = new THREE.Vector3(); const want = new THREE.Vector3();
  const basis = new THREE.Matrix4(); const turn = new THREE.Quaternion(); const v = new THREE.Vector3();
  const keys = new Set<string>();
  const stick = { x: 0, y: 0 };
  const view = { yaw: 0, pitch: 0.24, held: false, idle: 9 };
  let active = false; let heading = 0; let grounded = true; let boosted = false; let hopAsked = false;
  let air = 0; let bestAir = 0; let travelled = 0; let puff = 0; let dip = 0; let tread = 0;

  // Wheel tracks: dark presses in the dust, laid along the ground and reused oldest first.
  const mark = new THREE.PlaneGeometry(0.34, 0.3).rotateX(-Math.PI / 2);
  const tracks = new THREE.InstancedMesh(mark, new THREE.MeshStandardMaterial({ color: '#25231f', roughness: 1, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), TREADS);
  tracks.frustumCulled = false;
  tracks.receiveShadow = true;
  tracks.count = 0;
  moon.scene.add(tracks);
  const stamp = new THREE.Matrix4(); let printed = 0;
  const lay = () => {
    [-0.92, 0.92].forEach((side) => {
      v.copy(at).addScaledVector(right, side);
      v.y = moon.surface(v.x, v.z) + 0.025;
      stamp.makeRotationFromQuaternion(rover.object.quaternion).setPosition(v);
      tracks.setMatrixAt(printed % TREADS, stamp);
      printed += 1;
    });
    tracks.count = Math.min(TREADS, printed);
    tracks.instanceMatrix.needsUpdate = true;
  };

  const down = (...names: string[]) => names.some((name) => keys.has(name));
  const state = {
    get active() { return active; },
    position: at,
    velocity,
    eye, look, fov: 52,
    speed: 0, height: 0, bestAir: 0, travelled: 0,
    /** How hard the dust is being thrown up this frame: wheels, thrusters and landings. */
    dust: 0,
    grounded: true,
    /** Held on the start line. */
    locked: false
  };

  return Object.assign(state, {
    enter() {
      if (active) return;
      active = true;
      at.copy(rover.object.position);
      at.y = moon.surface(at.x, at.z);
      forward.set(0, 0, 1).applyQuaternion(rover.object.quaternion);
      heading = Math.atan2(forward.x, forward.z);
      velocity.set(0, 0, 0); normal.copy(up);
      grounded = true; boosted = false; hopAsked = false; air = 0; travelled = 0; bestAir = 0; dip = 0;
      keys.clear(); stick.x = stick.y = 0;
      view.yaw = 0; view.pitch = 0.24; view.idle = 9;
      eye.copy(at).addScaledVector(forward, -11).setY(at.y + 4.5);
      look.copy(at).setY(at.y + 1.4);
    },
    /** Set down somewhere else, facing `way`. */
    put(x: number, z: number, way: number) { at.set(x, moon.surface(x, z), z); heading = way; velocity.set(0, 0, 0); normal.copy(up); grounded = true; keys.clear(); view.yaw = 0; view.pitch = 0.24; eye.set(x - Math.sin(way) * 11, at.y + 4.5, z - Math.cos(way) * 11); look.copy(at).setY(at.y + 1.4); },
    leave() { active = false; keys.clear(); moon.focus(0, 0); },
    key(name: string, pressed: boolean) { if (pressed) keys.add(name); else keys.delete(name); },
    release() { keys.clear(); stick.x = stick.y = 0; },
    stick(x: number, y: number) { stick.x = x; stick.y = y; },
    hop() { hopAsked = true; },
    drag(dx: number, dy: number) { view.yaw -= dx * 0.006; view.pitch = clamp(view.pitch + dy * 0.004, -0.05, 1.1); view.idle = 0; },
    hold(on: boolean) { view.held = on; },

    step(dt: number, time: number) {
      const throttle = clamp((down('w', 'arrowup') ? 1 : 0) - (down('s', 'arrowdown') ? 1 : 0) + stick.y, -1, 1) * (state.locked ? 0 : 1);
      const steer = clamp((down('a', 'arrowleft') ? 1 : 0) - (down('d', 'arrowright') ? 1 : 0) - stick.x, -1, 1);
      const top = down('shift') ? FAST : CRUISE;

      forward.set(Math.sin(heading), 0, Math.cos(heading));
      let along = velocity.x * forward.x + velocity.z * forward.z;
      if (grounded) {
        heading += steer * dt * 1.9 * clamp(Math.abs(along) / 3.5) * Math.sign(along || 1);
        forward.set(Math.sin(heading), 0, Math.cos(heading));
        right.set(forward.z, 0, -forward.x);
        along = velocity.x * forward.x + velocity.z * forward.z;
        // Loose dust: the wheels grip lengthways and let the back end drift a little sideways.
        const across = (velocity.x * right.x + velocity.z * right.z) * Math.exp(-dt * 3.2);
        const target = throttle * (throttle < 0 ? top * 0.45 : top);
        along += (target - along) * (1 - Math.exp(-dt * (throttle ? 0.9 : 1.5)));
        velocity.x = forward.x * along + right.x * across;
        velocity.z = forward.z * along + right.z * across;
      } else heading += steer * dt * 1.1; // no air and no grip: it can turn, but not change course
      forward.set(Math.sin(heading), 0, Math.cos(heading));
      right.set(forward.z, 0, -forward.x);

      if (hopAsked) {
        if (grounded) { velocity.y = Math.max(velocity.y, 0) + HOP; grounded = false; boosted = false; puff = 1; sound.play('hop'); }
        else if (!boosted) { velocity.y = Math.max(velocity.y, 0) + BOOST; boosted = true; puff = 0.6; sound.play('hop'); }
        hopAsked = false;
      }

      const before = at.y;
      at.x += velocity.x * dt; at.z += velocity.z * dt;
      // The edge of the map: a gentle shove back toward the lander.
      const out = Math.hypot(at.x, at.z);
      if (out > REACH) { const k = REACH / out; at.x *= k; at.z *= k; velocity.x *= 0.9; velocity.z *= 0.9; }
      // Solid things: the lander, the dish and the bigger boulders.
      moon.solids.forEach((solid) => {
        const dx = at.x - solid.x; const dz = at.z - solid.z; const gap = solid.r + 1.25;
        const d2 = dx * dx + dz * dz;
        if (d2 > gap * gap || at.y > solid.top) return;
        const d = Math.sqrt(d2) || 0.01;
        at.x = solid.x + (dx / d) * gap; at.z = solid.z + (dz / d) * gap;
        const into = (velocity.x * dx + velocity.z * dz) / d;
        if (into < 0) { velocity.x -= (dx / d) * into * 1.35; velocity.z -= (dz / d) * into * 1.35; if (into < -2.5) { sound.play('thud'); dip = 0.25; } }
      });

      // The ground under the four corners gives both the height and the slope.
      const L = 1.05; const W = 0.95;
      const front = moon.surface(at.x + forward.x * L, at.z + forward.z * L); const back = moon.surface(at.x - forward.x * L, at.z - forward.z * L);
      const rightY = moon.surface(at.x + right.x * W, at.z + right.z * W); const leftY = moon.surface(at.x - right.x * W, at.z - right.z * W);
      const floor = Math.max((front + back + rightY + leftY) / 4, moon.surface(at.x, at.z) - 0.12);
      velocity.y -= GRAVITY * dt;
      at.y += velocity.y * dt;
      state.dust = 0;
      if (at.y <= floor + (grounded ? 0.1 : 0)) {
        if (!grounded) {
          const hit = Math.max(0, -velocity.y);
          bestAir = Math.max(bestAir, air);
          if (hit > 1) { sound.play('thud'); puff = Math.max(puff, clamp(hit / 5)); dip = clamp(hit / 14, 0, 0.4); }
        }
        // Riding the ground: keep the climb rate, so a crest taken fast becomes a jump.
        const climb = clamp((floor - before) / Math.max(dt, 0.001), -9, 7);
        velocity.y = grounded ? lerp(velocity.y, climb, 0.6) : 0;
        at.y = floor; grounded = true; air = 0; boosted = false;
      } else { if (at.y > floor + 0.1) grounded = false; air += dt; }

      // Lean with the slope on the ground; level off, nose along the arc, in the air.
      if (grounded) v.set(0, 0, 0).addScaledVector(right, -(rightY - leftY) / (2 * W)).addScaledVector(forward, -(front - back) / (2 * L)).setY(1).normalize();
      else v.copy(up).addScaledVector(forward, clamp(-velocity.y * 0.035, -0.25, 0.25)).normalize();
      normal.lerp(v, 1 - Math.exp(-dt * (grounded ? 11 : 1.8))).normalize();
      const x = v.crossVectors(normal, forward).normalize().clone();
      const z = v.crossVectors(x, normal).normalize();
      turn.setFromRotationMatrix(basis.makeBasis(x, normal, z));
      dip *= Math.exp(-dt * 7);
      rover.object.position.copy(at); rover.object.position.y -= dip * 0.35;
      rover.object.quaternion.copy(turn);
      rover.object.visible = true; rover.object.scale.setScalar(1);

      travelled += along * dt;
      state.speed = Math.hypot(velocity.x, velocity.z);
      state.height = Math.max(0, at.y - floor);
      state.bestAir = Math.max(bestAir, air); state.travelled += state.speed * dt; state.grounded = grounded;
      if (grounded && state.speed > 0.4) {
        tread += state.speed * dt;
        if (tread > 0.3) { tread %= 0.3; lay(); }
        state.dust = smoothstep(4, 17, state.speed) * 7;
      }
      puff *= Math.exp(-dt * 6);
      state.dust += puff * 60;
      rover.update(travelled, time, 1, grounded ? clamp(state.speed / 8) : 0);

      moon.finds.forEach((rock) => { if (!rocks.has(rock.id) && rock.at.distanceToSquared(at) < 7.5) { rocks.take(rock.id); sound.play('rock'); } });
      moon.focus(at.x, at.z);

      // The chase camera swings in behind the rover, unless the visitor is looking around.
      if (!view.held) view.idle += dt;
      if (view.idle > 1.6 && state.speed > 1) { const k = 1 - Math.exp(-dt * 1.8); view.yaw -= view.yaw * k; view.pitch += (0.24 - view.pitch) * k; }
      const aim = heading + Math.PI + view.yaw; const distance = 9.5 + state.speed * 0.16 + state.height * 0.35;
      want.set(at.x + Math.sin(aim) * Math.cos(view.pitch) * distance, at.y + 1.3 + Math.sin(view.pitch) * distance, at.z + Math.cos(aim) * Math.cos(view.pitch) * distance);
      eye.lerp(want, 1 - Math.exp(-dt * (view.held ? 14 : 4.2)));
      eye.y = Math.max(eye.y, moon.surface(eye.x, eye.z) + 0.9);
      v.copy(at).setY(at.y + 1.5 - dip).addScaledVector(forward, 1.2 * Math.cos(view.yaw));
      look.lerp(v, 1 - Math.exp(-dt * 9));
      state.fov = lerp(state.fov, 50 + clamp(state.speed / FAST) * 13, 1 - Math.exp(-dt * 3));
    }
  });
}
export type Explore = ReturnType<typeof createExplore>;
