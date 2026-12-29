// Boot: one renderer and camera, the director's three scenes, the scroll engine and the DOM.
// Each frame asks the director for the scene at the current journey position and renders it.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { FLIGHT } from '../../data/journey';
import { wireControls, wireKiosks } from './controls';
import { game } from './game';
import { closeup } from './closeup';
import { createDirector } from './director';
import { wireExtras } from './extras';
import { keep } from './keep';
import type { Loader } from './loader';
import { createBlueprint } from './blueprint';
import { setLook } from './look';
import { createPost } from './post';
import { frameWatch, guessTier, tierNames, tiers, type Tier } from './quality';
import { createScroll } from './scroll';
import { createUi } from './ui';

export async function startJourney(root: HTMLElement, loader?: Loader) {
  const canvas = root.querySelector<HTMLCanvasElement>('[data-journey-canvas]');
  const track = root.querySelector<HTMLElement>('[data-journey-track]');
  if (!canvas || !track) throw new Error('journey markup missing');

  // For timing: ?perf counts the frames drawn in each second of the visit, and ?perf&cold makes every shader new to
  // this machine, so a page that has been open before loads the way it does for someone who has never seen it.
  const perf = import.meta.env.DEV || /[?&]perf/.test(location.search); const tally = { frames: [] as number[], built: 0, compiled: 0, shaders: [] as number[], delivered: 0, warmed: 0, ready: 0, lifted: 0 };
  if (perf && /[?&]cold/.test(location.search)) (THREE.ShaderChunk as Record<string, string>).colorspace_pars_fragment += `\n#define COLD_${Date.now()} 1\n`;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  setLook(renderer);
  renderer.debug.checkShaderErrors = import.meta.env.DEV; // asking for the log makes the page wait for the graphics card
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const camera = new THREE.PerspectiveCamera(42, 1, 0.3, 6000);

  // Build the world before the scroll engine: if anything here throws, nothing has hooked the
  // page's wheel, touch or keys yet, and the static fallback stays an ordinary page.
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  // The models and photographs load through three.js's shared loading manager; the loading
  // screen counts them. They're all asked for while the worlds are built, so "all loaded" only
  // counts once building is over.
  let worldsBuilt = false;
  const files = { loaded: 0, total: 0 };
  THREE.DefaultLoadingManager.onProgress = (_url, loaded, total) => { files.loaded = loaded; files.total = total; loader?.assets(loaded, total); };
  let landed: () => void = () => undefined; const delivered = new Promise<void>((resolve) => { landed = resolve; });
  THREE.DefaultLoadingManager.onLoad = () => { if (worldsBuilt) { loader?.step('assets'); landed(); } };
  const director = await createDirector(reducedMotion.matches, (world) => loader?.step(world));
  worldsBuilt = true; tally.built = performance.now();
  if (files.loaded >= files.total) { loader?.step('assets'); landed(); }
  // A soft studio environment, so the rover's metal and the glass have something to reflect.
  // Kept faint: the sun and sky do the lighting; space gets none, so its night sides stay black.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.04).texture;
  room.dispose();
  const [earthScene, , moonScene] = director.scenes;
  moonScene.environment = environment;
  moonScene.environmentIntensity = 0.2;
  // On the ground everything is lit by, and reflects, the sky it stands under: the dome is
  // photographed into an environment map, and again whenever the time of day has moved on.
  let skyLight: THREE.WebGLRenderTarget | undefined;
  let litAt = { time: -1, up: -1, now: -Infinity };
  const relight = (now: number) => {
    const { time, up } = director.sky.state;
    const moved = Math.abs(time - litAt.time) + Math.abs(up - litAt.up);
    if (moved < 0.02 || (moved < 0.25 && now - litAt.now < 180)) return;
    const next = pmrem.fromScene(director.sky.lightbox, 0, 1, 5500);
    earthScene.environment = next.texture;
    skyLight?.dispose();
    skyLight = next;
    litAt = { time, up, now };
  };
  earthScene.environment = environment; // until the first frame; also what the shaders compile with
  earthScene.environmentIntensity = 0.8; // so shade reads as shade
  const scroll = createScroll(track, reducedMotion.matches);
  // No driving off until the loading screen lifts.
  if (loader) { scroll.pause(true); loader.whenReady(() => { scroll.pause(false); if (tier > 0 && scroll.state.p < 0.5) blueprint.unveil(); }); }
  const ui = createUi(root, scroll);
  wireControls(root, director.control);
  wireKiosks(document, scroll.pause);
  const blueprint = createBlueprint(root, renderer, reducedMotion.matches);
  const extras = wireExtras(root, director, camera, canvas, scroll);
  // The cursor, for the rover's mast at the first stop. Only a hovering pointer counts.
  let pointer: { x: number; y: number } | null = null;
  const hover = matchMedia('(hover: hover) and (pointer: fine)');
  addEventListener('pointermove', (event) => {
    if (hover.matches) pointer = { x: (event.clientX / innerWidth) * 2 - 1, y: -((event.clientY / innerHeight) * 2 - 1) };
  }, { passive: true });
  // Motion settings are baked in at start-up; if the visitor changes them, start over.
  reducedMotion.addEventListener('change', () => location.reload());

  let width = 0;
  let height = 0;
  let post: ReturnType<typeof createPost> | null = null;
  const start = guessTier();
  let tier: Tier = start.tier;
  // A fraction of the tier's pixel ratio. When frames run slow, the picture first gets a
  // little softer (sharp-screen laptops pay for every pixel twice over), and only once it's
  // down to one pixel per CSS pixel does the journey give up a tier's effects.
  let scale = 1;
  const resize = () => {
    width = canvas.clientWidth || innerWidth;
    height = canvas.clientHeight || innerHeight;
    const ratio = Math.max(0.72, Math.min(devicePixelRatio, tiers[tier].pixelRatio) * scale);
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    post?.setSize(width, height, ratio);
    camera.aspect = width / height;
  };
  // Shadows and the off-screen buffer are both built into every shader, so they're settled before the first picture.
  // A machine that falls behind later keeps them: its shadows are redrawn less often and the finish is left off.
  let ready = false;
  const applyTier = () => {
    const settings = tiers[tier];
    if (!ready && renderer.shadowMap.enabled !== settings.shadows) {
      renderer.shadowMap.enabled = settings.shadows;
      // Shadow support is compiled into each material's shader, so they all rebuild once.
      director.scenes.forEach((scene) => scene.traverse((object) => {
        const material = (object as THREE.Mesh).material;
        (Array.isArray(material) ? material : material ? [material] : []).forEach((m) => { m.needsUpdate = true; });
      }));
    }
    if (!ready && settings.post && !post) post = createPost(renderer);
    if (!settings.post && post) { if (ready) post.plain(); else { post.dispose(); post = null; } }
    director.meadow.visible = tier > 0 || start.tier > 0;
    root.dataset.quality = tierNames[tier];
    resize();
  };
  applyTier();
  addEventListener('resize', resize);
  const lost: (() => void)[] = []; // how to undo each step down, latest last
  const stepDown = () => {
    // Post-processing goes first, then sharpness in steps; the grass and shadows go last.
    if (tier === 2) { tier = 1; applyTier(); }
    else if (renderer.getPixelRatio() > 0.75) { scale *= 0.82; lost.push(() => { scale /= 0.82; resize(); }); resize(); }
    else if (tier > 0) { tier = (tier - 1) as Tier; lost.push(() => { tier = (tier + 1) as Tier; applyTier(); }); applyTier(); }
  };
  const watch = start.pinned ? null : frameWatch(stepDown, () => lost.pop()?.());

  // Reduced motion: no drives between stops. The scene shows the last stop reached and cuts to
  // the next one as its card comes up (so scene and card change together), with a short fade
  // instead of the camera travelling. Fades are at least 350 ms apart, so a fast scroll across
  // several stops never strobes.
  const cuts = reducedMotion.matches;
  let shown = -1;
  let fadedAt = -Infinity;
  const heldStop = () => {
    const time = scroll.timeline.time();
    let stop = 0;
    // 0.28 is where ui.ts makes a card live (more than half shown).
    scroll.dwellTimes.forEach(([arrive], i) => { if (time > arrive - 0.28) stop = i; });
    return stop;
  };

  // The page below the journey is a window onto the last stop: its text scrolls up over the
  // live Moon while the stop's card, trip meter and links fade out of its way. `--arrive` runs
  // 0..1 over that last screen of scroll; the CSS does the rest.
  const arrival = document.querySelector<HTMLElement>('#arrival');
  const page = document.documentElement;
  let arrived = 0;
  if (arrival) {
    const arrive = () => {
      const amount = Math.min(1, Math.max(0, 1 - arrival.getBoundingClientRect().top / innerHeight));
      arrived = amount;
      page.style.setProperty('--arrive', amount.toFixed(3));
      page.classList.toggle('has-arrived', amount > 0.4);
    };
    addEventListener('scroll', arrive, { passive: true });
    addEventListener('resize', arrive);
    arrive();
  }

  // Everything in the scene that moves by itself runs off this clock, so a visitor can hold it still
  // ("Pause motion" in the Play panel). It eases to a stop, and runs again on its own for the flight,
  // a game or a close-up, which are the visitor's own doing.
  const clock = { at: performance.now() / 1000, rate: 1, held: false };
  const holders = [...document.querySelectorAll<HTMLButtonElement>('[data-pause-motion]')];
  const hold = (on: boolean) => { clock.held = on; document.documentElement.classList.toggle('is-held', on); holders.forEach((button) => button.setAttribute('aria-pressed', String(on))); };
  if (reducedMotion.matches) holders.forEach((button) => { button.hidden = true; }); // it is all still already
  else { hold(keep.get('held') === 'yes'); if (clock.held) clock.rate = 0; holders.forEach((button) => button.addEventListener('click', () => { hold(!clock.held); keep.set('held', clock.held ? 'yes' : 'no'); })); }
  let last = performance.now();
  let tick = 0;
  let shift = 0;
  const sway = { x: 0, y: 0 };
  let cardHeight = 0;
  const stacked = matchMedia('(max-width: 899px), (orientation: portrait)');
  let focus = 0.45;
  const subject = new THREE.Vector3();
  const frame = (now: number) => {
    // The frame clock can trail performance.now() on the first frame; never step backward.
    const elapsed = Math.max(0, (now - last) / 1000);
    const dt = Math.min(0.05, elapsed);
    last = now;
    if (perf) { const second = Math.floor(performance.now() / 1000); tally.frames[second] = (tally.frames[second] ?? 0) + 1; if (!tally.lifted && tally.ready && !document.documentElement.classList.contains('is-loading')) tally.lifted = performance.now(); }
    if (!blueprint.sweeping) watch?.sample(elapsed);
    const p = cuts ? heldStop() : scroll.state.p;
    if (cuts && p !== shown) {
      // Up from dark rather than from transparent, so the poster under the canvas never shows.
      if (shown >= 0 && now - fadedAt > 350) {
        canvas.animate([{ filter: 'brightness(0.4)' }, { filter: 'brightness(1)' }], { duration: 320, easing: 'ease-out' });
        fadedAt = now;
      }
      shown = p;
    }
    const flowing = !clock.held || game.phase !== 'off' || closeup.current !== null || director.explore.active || director.lander.active || (p > FLIGHT - 0.98 && p < FLIGHT - 0.02) ? 1 : 0;
    clock.rate += (flowing - clock.rate) * (1 - Math.exp(-dt * 5)); if (Math.abs(flowing - clock.rate) < 0.004) clock.rate = flowing;
    clock.at += elapsed * clock.rate;
    const out = director.frame(p, clock.at, dt, camera, pointer, cuts ? Math.round(arrived) : arrived, clock.rate);
    // Parallax: the camera drifts a little with the cursor and turns back toward what it was
    // looking at, so near things slide against far ones and the model reads as solid. Eased,
    // hover-only, and off with reduced motion.
    const roaming = director.explore.active || director.lander.active || director.photo.on || closeup.current !== null;
    const aimX = pointer && !cuts && !roaming ? pointer.x : 0;
    const aimY = pointer && !cuts && !roaming ? pointer.y : 0;
    const follow = 1 - Math.exp(-dt * 2.5);
    sway.x += (aimX - sway.x) * follow;
    sway.y += (aimY - sway.y) * follow;
    if (Math.abs(sway.x) + Math.abs(sway.y) > 0.001) {
      camera.translateX(sway.x * 0.7);
      camera.translateY(sway.y * 0.4);
      camera.rotateY((sway.x * 0.7) / 18);
      camera.rotateX((-sway.y * 0.4) / 18);
    }
    if (ready && out.scene === earthScene) relight(now);
    const card = ui.update(out.flash, out.km);
    // Make room for the card without re-aiming the camera: shift the projection itself,
    // right on wide screens (card on the left), up on tall ones (card along the bottom), by
    // enough to centre the scene in the space the card leaves. Same breakpoint as the CSS.
    const ease = 1 - Math.exp(-dt * 6);
    shift += ((roaming ? 0 : card.presence) - shift) * ease;
    if (card.height > 0) cardHeight += (card.height - cardHeight) * ease;
    camera.fov = out.fov;
    if (!stacked.matches) camera.setViewOffset(width, height, -0.17 * width * shift, 0, width, height);
    else camera.setViewOffset(width, height, 0, Math.min(0.32 * height, 0.5 * cardHeight) * shift, width, height);
    camera.updateProjectionMatrix();
    extras.update(out, arrived, dt);
    // Smoke particles are sized in world units: pixels per unit at distance 1.
    // gl_PointSize is in drawing-buffer pixels, so include the pixel ratio.
    const pixelsPerUnit = (height * renderer.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    director.smoke.material.uniforms.uScale.value = pixelsPerUnit;
    director.dust.material.uniforms.uScale.value = pixelsPerUnit;
    // Until every shader is compiled the poster stays up; the cards keep working meanwhile.
    if (!ready) return;
    // Shadows are redrawn every other frame below the top tier: half the cost, no visible lag.
    renderer.shadowMap.autoUpdate = tier === 2;
    if (tier < 2 && (tick += 1) % (tier === 1 ? 2 : 8) === 0) renderer.shadowMap.needsUpdate = true;
    blueprint.update(dt, p);
    if (blueprint.cut <= 0) { /* all drawing: the photograph is hidden, so it isn't made */ } else if (post) {
      // Focus the tilt-shift between the rover and the middle of the frame, so both the rover
      // and the landmark it has stopped beside stay sharp. Eased so the band never jumps.
      let target = 0.45;
      if (director.rover.object.visible && director.rover.object.parent === out.scene) {
        camera.updateMatrixWorld();
        subject.copy(director.rover.object.position).setY(director.rover.object.position.y + 0.8).project(camera);
        if (Math.abs(subject.z) < 1) target = (THREE.MathUtils.clamp((subject.y + 1) / 2, 0.1, 0.9) + 0.5) / 2;
      }
      focus += (target - focus) * (1 - Math.exp(-dt * 6));
      // A trace of the tilt-shift only: at full strength it makes the world look like a model.
      post.render(out.scene, camera, out.look, 0, focus);
    } else renderer.render(out.scene, camera);
    blueprint.draw(out.scene, camera, [director.meadow], out.scene !== earthScene, !post);
    if (snap) { const done = snap; snap = null; done(canvas); } // the picture only exists until this frame ends
  };

  let snap: ((picture: HTMLCanvasElement) => void) | null = null;
  addEventListener('journey:snap', (event) => { snap = (event as CustomEvent<(picture: HTMLCanvasElement) => void>).detail; });
  let running = false;
  const run = (on: boolean) => {
    if (on === running) return;
    running = on;
    last = performance.now();
    watch?.reset();
    renderer.setAnimationLoop(on ? frame : null);
  };
  // Not in a hidden tab. The scene shows behind the whole page, ending included.
  document.addEventListener('visibilitychange', () => run(!document.hidden));
  // With ?perf in the address (or in development), tests can read and time the scene.
  if (perf) Object.assign(window, { __journey: { camera, director, renderer, scroll, game, tally, stepDown, tier: () => tierNames[tier] } });
  run(!document.hidden);
  // Compile every material's shader for all three scenes up front, off the main thread where
  // the browser can (KHR_parallel_shader_compile). Otherwise each new area compiles its
  // shaders the moment it comes into view, and the drive hitches there.
  // With post-processing the scene draws into an off-screen buffer, which uses different
  // shader variants (no tone mapping, linear colour), so compile for that buffer. Objects that
  // start hidden (the torch flame, the rocket's plume) are shown for the compile too.
  // Each world is compiled with the rover and the rocket standing in it, because a shader is built for the lights around
  // it. That is also why no light may ever be hidden or moved between worlds: turn it down to nothing instead.
  const compileAll = () => {
    const hidden: THREE.Object3D[] = [];
    director.scenes.forEach((scene) => scene.traverse((object) => { if (!object.visible) { hidden.push(object); object.visible = true; } }));
    // (`post` is set inside applyTier, which TypeScript can't see from here.)
    renderer.setRenderTarget((post as ReturnType<typeof createPost> | null)?.target ?? null);
    const all = Promise.all(director.scenes.map((scene) => { director.cast(scene); return renderer.compileAsync(scene, camera); }));
    renderer.setRenderTarget(null); director.cast(earthScene);
    hidden.forEach((object) => { object.visible = false; });
    return all;
  };
  // Once now, and again for the models and photographs once they have arrived.
  const compiled = Promise.all([compileAll(), delivered.then(compileAll)]);
  // Never wait forever: a lost context, for one, leaves the compile pending for good.
  const patience = new Promise((resolve) => setTimeout(resolve, 25000));
  // Then draw everything once, a few pixels wide, behind the loading screen. Shapes and pictures
  // only travel to the graphics card when first drawn; left to the drive, a whole stop's worth went
  // over in one frame and it stalled for most of a second. Phones have less memory to fill, so
  // there things still go over as they come into view.
  const warm = () => {
    if (start.tier === 0) return;
    const culled: THREE.Object3D[] = []; const unseen: THREE.Object3D[] = [];
    director.scenes.forEach((scene) => scene.traverse((object) => { if (!object.visible) { unseen.push(object); object.visible = true; } if (object.frustumCulled) { culled.push(object); object.frustumCulled = false; } }));
    renderer.setRenderTarget((post as ReturnType<typeof createPost> | null)?.target ?? null);
    renderer.setViewport(0, 0, 8, 8); blueprint.warm();
    try { director.scenes.forEach((scene) => { director.cast(scene); renderer.shadowMap.needsUpdate = true; renderer.render(scene, camera); }); } finally {
      director.cast(earthScene);
      culled.forEach((object) => { object.frustumCulled = true; }); unseen.forEach((object) => { object.visible = false; });
      renderer.setRenderTarget(null); renderer.setViewport(0, 0, width, height); watch?.reset();
    }
  };
  void compiled.then(() => { tally.compiled = performance.now(); tally.shaders.push(renderer.info.programs!.length); if (import.meta.env.DEV) Object.assign(window, { __k0: renderer.info.programs!.map((q) => q.cacheKey) }); }); void delivered.then(() => { tally.delivered = performance.now(); });
  Promise.race([Promise.all([compiled, delivered]).then(warm).then(() => { tally.warmed = performance.now(); tally.shaders.push(renderer.info.programs!.length); }), patience])
    .catch((error: unknown) => console.warn('shader precompile', error))
    .finally(() => { ready = true; tally.ready = performance.now(); root.classList.add('is-live'); loader?.step('shaders'); });
}
