// The blueprint view: the banner of Ajmal's LinkedIn page, where a photograph of the Valley of the
// Ten Peaks turns into an engineering drawing halfway across. Here it is the whole world. The
// scene is drawn a second time into a buffer that keeps its depth; edges come from the depth
// (so every line is a real corner or outline), contours from the height of each point, and a
// divider can be dragged across to choose how much is still a photograph.
import * as THREE from 'three';
import { stops } from '../../data/journey';
import { log } from './log';
import { sound } from './sound';
import { clamp } from './util';

const fragment = /* glsl */ `
  uniform sampler2D tColour, tDepth; uniform vec2 uPixel, uSize; uniform float uNear, uFar, uScale, uMoon, uShown; uniform mat4 uUnproject; varying vec2 vUv;
  // One over the distance is linear in the depth buffer, and linear across any flat surface on
  // screen, so its second difference is zero on a wall and jumps at a corner or an outline.
  float near_(vec2 at) { return max(1e-6, (uFar - (uFar - uNear) * texture2D(tDepth, at).x) / (uNear * uFar)); }
  vec3 seen_(vec2 at) { vec3 c = texture2D(tColour, at).rgb; return mix(c, pow(max(c, 0.0), vec3(2.2)), uShown); }
  float light(vec2 at) { return log2(0.06 + dot(seen_(at), vec3(0.3, 0.55, 0.15))); }
  vec3 place(vec2 at) { vec4 p = uUnproject * vec4(at * 2.0 - 1.0, texture2D(tDepth, at).x * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
  // Whole pixels only: the depth can't be blended between pixels, and half steps would put lines on every slope.
  float edge(vec2 at) {
    vec2 a = vec2(uPixel.x, 0.0); vec2 b = vec2(0.0, uPixel.y); float c = near_(at); float bend = (abs(near_(at - a) + near_(at + a) - 2.0 * c) + abs(near_(at - b) + near_(at + b) - 2.0 * c)) / c; return smoothstep(0.0011, 0.0050, bend);
  }
  float rule(float at, float every, float width) { float f = abs(fract(at / every - 0.5) - 0.5) * every; return 1.0 - smoothstep(width - 0.6, width + 0.6, f); }
  void main() {
    float depth = texture2D(tDepth, vUv).x; float away = 1.0 / near_(vUv); float sky = step(0.99999, depth) + step(900.0, away); sky = min(1.0, sky);
    vec2 px = vUv * uSize / uScale; vec3 paper = mix(vec3(0.022, 0.15, 0.42), vec3(0.035, 0.22, 0.56), vUv.y * 0.7 + 0.3 * (1.0 - length(vUv - 0.5)));
    float grid = max(rule(px.x, 24.0, 0.5) * 0.10, rule(px.y, 24.0, 0.5) * 0.10); grid = max(grid, max(rule(px.x, 120.0, 0.5), rule(px.y, 120.0, 0.5)) * 0.2);
    float w = max(0.75, uScale * 0.62); // Softer shoulders where the picture has fewer pixels than the screen, or lines come out fat.
    float fine = smoothstep(1.3, 0.75, uScale); float line = edge(vUv) * (0.6 + 0.3 * fine) + (edge(vUv + vec2(uPixel.x, 0.0)) + edge(vUv - vec2(uPixel.x, 0.0)) + edge(vUv + vec2(0.0, uPixel.y)) + edge(vUv - vec2(0.0, uPixel.y))) * (0.17 - 0.11 * fine);
    // Printed things (signs, windows, road lines) have no depth: take those from the picture.
    vec2 q = uPixel * w * 1.2; float gx = light(vUv + vec2(q.x, 0.0)) - light(vUv - vec2(q.x, 0.0)); float gy = light(vUv + vec2(0.0, q.y)) - light(vUv - vec2(0.0, q.y)); float ink = smoothstep(0.9, 1.9, length(vec2(gx, gy))) * smoothstep(130.0, 40.0, away) * (1.0 - sky);
    // Contours every two metres on anything that slopes, with every fifth drawn heavier. The road is
    // at height 0, halfway between two of them, so flat ground stays clean paper.
    vec3 at = place(vUv); float every = mix(2.0, 0.5, uMoon); float level = at.y / every + 0.5; float run = max(fwidth(level), 1e-4); float thin = 1.0 - smoothstep(0.6, 1.5, abs(fract(level - 0.5) - 0.5) / run); float thick = 1.0 - smoothstep(0.9, 2.0, abs(fract(level / 5.0 - 0.5) - 0.5) * 5.0 / run);
    float contour = (thin * 0.34 + thick * 0.3) * (1.0 - sky) * smoothstep(0.42, 0.16, run) * step(0.004, run);
    vec3 seen = seen_(vUv); float tone = clamp(dot(seen, vec3(0.3, 0.55, 0.15)), 0.0, 1.0); paper += vec3(0.02, 0.07, 0.13) * (sqrt(tone) - 0.45) * (1.0 - sky);
    float fade = mix(1.0, 0.55, smoothstep(60.0, 420.0, away)); float all = clamp(max(line * 0.95 * fade, max(ink * 0.55, contour)), 0.0, 1.0);
    vec3 colour = mix(paper, vec3(0.80, 0.91, 1.0), grid * mix(0.5, 1.0, sky)); colour = mix(colour, vec3(0.96, 0.985, 1.0), all);
    gl_FragColor = vec4(colour, 1.0);
  }`;

export type Blueprint = ReturnType<typeof createBlueprint>;

export function createBlueprint(root: HTMLElement, renderer: THREE.WebGLRenderer, still: boolean) {
  const frame = root.querySelector<HTMLElement>('[data-blueprint]')!; const divider = frame.querySelector<HTMLElement>('[role="slider"]')!; const buttons = [...document.querySelectorAll<HTMLButtonElement>('[data-blueprint-toggle]')];
  const text = (name: string) => frame.querySelector<HTMLElement>(`[data-bp="${name}"]`)!; const sheet = text('sheet'); const where = text('where'); const bar = text('bar');
  let target: THREE.WebGLRenderTarget | null = null;
  const material = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, fragmentShader: fragment, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    uniforms: { tColour: { value: null }, tDepth: { value: null }, uPixel: { value: new THREE.Vector2() }, uSize: { value: new THREE.Vector2() }, uNear: { value: 0.1 }, uFar: { value: 1000 }, uScale: { value: 1 }, uMoon: { value: 0 }, uShown: { value: 0 }, uUnproject: { value: new THREE.Matrix4() } } });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material); quad.frustumCulled = false; const plate = new THREE.Scene(); plate.add(quad); const flat = new THREE.Camera(); const size = new THREE.Vector2();
  // `cut` is where the photograph ends, 0 to 1 across the screen; it eases towards `goal`.
  const REST = 0.46; let on = false; let cut = 1; let goal = 1; let pace = 5; let kept = REST; let stop = -1; let sweeping = false; let began = 0;
  const show = () => { frame.style.setProperty('--cut', `${(cut * 100).toFixed(2)}%`); frame.toggleAttribute('data-on', on || sweeping); };
  const aim = (value: number) => { goal = kept = clamp(value); divider.setAttribute('aria-valuenow', String(Math.round(goal * 100))); };
  const set = (want: boolean) => {
    if (want === on) return; on = want; sweeping = false; pace = 5; frame.inert = !on; document.documentElement.classList.toggle('is-blueprint', on); buttons.forEach((button) => button.setAttribute('aria-pressed', String(on)));
    if (on) { aim(kept); if (still) cut = goal; log.did('blueprint'); sound.play('paint'); } else { goal = 1; if (still) cut = 1; sound.play('cloth'); } show();
  };
  buttons.forEach((button) => button.addEventListener('click', () => set(!on)));
  addEventListener('keydown', (event) => { if (event.key.toLowerCase() !== 'b' || event.ctrlKey || event.metaKey || event.altKey || event.repeat || (event.target as HTMLElement).closest?.('input, textarea, select, dialog')) return; set(!on); });
  let dragging = false; const follow = (event: PointerEvent) => { aim(event.clientX / innerWidth); cut = goal; show(); };
  divider.addEventListener('pointerdown', (event) => { dragging = true; divider.setPointerCapture(event.pointerId); event.preventDefault(); divider.focus({ preventScroll: true }); });
  divider.addEventListener('pointermove', (event) => { if (dragging) follow(event); }); ['pointerup', 'pointercancel'].forEach((name) => divider.addEventListener(name, () => { dragging = false; }));
  divider.addEventListener('keydown', (event) => { const step = { ArrowLeft: -0.04, ArrowDown: -0.04, ArrowRight: 0.04, ArrowUp: 0.04, Home: -1, End: 1 }[event.key]; if (event.key === 'Escape') set(false); if (step === undefined) return; event.preventDefault(); event.stopPropagation(); aim(goal + step); });
  return {
    get on() { return on; },
    /** How much of the screen is still a photograph: 0 none, 1 all of it. */
    get cut() { return cut; },
    set,
    /** Once, as the loading screen lifts: the drawing turns into the place, left to right. */
    unveil() { if (still || on) return; sweeping = true; began = performance.now(); cut = 0; goal = 1; show(); },
    /** True while the opening sweep runs: twice the drawing, so not a fair time to judge a machine by. */
    get sweeping() { return sweeping; },
    /** Compiles its one shader ahead, behind the loading screen. */
    warm() { renderer.compile(plate, flat); },
    ready(width: number, height: number) { if (!target) { target = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType }); target.depthTexture = new THREE.DepthTexture(width, height, THREE.FloatType); material.uniforms.tColour.value = target.texture; material.uniforms.tDepth.value = target.depthTexture; } else if (target.width !== width || target.height !== height) target.setSize(width, height); return target; },
    update(dt: number, p: number) {
      const now = Math.round(p); if (now !== stop) { stop = now; const { id, name, world } = stops[now]; const number = id === 'lake' ? 8 : id === 'lounge' ? 9 : now; sheet.textContent = `AK-${String(number).padStart(3, '0')}`; where.textContent = world === 'earth' ? 'YYC' : 'MOON'; bar.textContent = id === 'lake' ? 'Valley of the Ten Peaks · AB' : name; } // the lake keeps the number it has on the banner
      if (cut === goal) return;
      if (sweeping) { const t = clamp((performance.now() - began) / 2100); cut = t * t * (3 - 2 * t); } // by the clock, so a slow machine isn't held up by it
       else { cut += (goal - cut) * (1 - Math.exp(-dt * pace)); if (Math.abs(goal - cut) < 0.002) cut = goal; }
      if (sweeping && cut >= 1) sweeping = false; show();
    },
    /** Draws the drawing's share of the screen over the finished picture. */
    draw(scene: THREE.Scene, camera: THREE.PerspectiveCamera, hide: THREE.Object3D[], moon: boolean, straight: boolean) {
      if (cut >= 1) return;
      renderer.getDrawingBufferSize(size); const into = this.ready(size.x, size.y); const from = Math.floor(size.x * cut); const u = material.uniforms; const ratio = renderer.getPixelRatio();
      // Materials have one shader for the screen and another for buffers. Where the scene is normally
      // drawn straight to the screen, ask for that one here too: compiling a second set took a laptop
      // six seconds. The flag is three's own, for headset buffers; it changes nothing else here.
      (into as { isXRRenderTarget?: boolean }).isXRRenderTarget = straight; into.texture.colorSpace = straight ? renderer.outputColorSpace : THREE.NoColorSpace; u.uShown.value = straight ? 1 : 0;
      const shown = hide.map((object) => object.visible); hide.forEach((object) => { object.visible = false; });
      const { autoUpdate, needsUpdate } = renderer.shadowMap; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = false;
      into.scissor.set(from, 0, size.x - from, size.y); into.scissorTest = true; renderer.setRenderTarget(into); renderer.clear(); renderer.render(scene, camera); renderer.setRenderTarget(null);
      renderer.shadowMap.autoUpdate = autoUpdate; renderer.shadowMap.needsUpdate = needsUpdate; hide.forEach((object, i) => { object.visible = shown[i]; });
      u.uPixel.value.set(1 / size.x, 1 / size.y); u.uSize.value.copy(size); u.uScale.value = ratio; u.uNear.value = camera.near; u.uFar.value = camera.far; u.uMoon.value = moon ? 1 : 0; u.uUnproject.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
      const auto = renderer.autoClear; renderer.autoClear = false; renderer.setScissor(from / ratio, 0, (size.x - from) / ratio, size.y / ratio); renderer.setScissorTest(true); renderer.render(plate, flat); renderer.setScissorTest(false); renderer.autoClear = auto;
    }
  };
}
