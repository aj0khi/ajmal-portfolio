// Quality tiers. The journey starts at a tier guessed from the device, then watches its own
// frame rate and steps down when frames run slow for a few seconds. After twenty smooth seconds it
// tries one step back up, twice at most, so a passing hitch doesn't cost the visit its picture
// and the quality can't seesaw. `?quality=low|medium|high` pins a tier and turns the watching off.
//
//   high    post-processing (bloom, tilt-shift, vignette, MSAA), shadows, sharp pixels
//   medium  shadows and grass, the browser's own antialiasing, a little softer
//   low     no shadows, one pixel per CSS pixel; no grass on devices that start here (phones, old
//           laptops). It costs a millisecond or three, so a laptop that dips keeps its lawns.
export type Tier = 0 | 1 | 2;
export const tierNames = ['low', 'medium', 'high'] as const;

export interface TierSettings { pixelRatio: number; shadows: boolean; post: boolean }
export const tiers: Record<Tier, TierSettings> = {
  0: { pixelRatio: 1, shadows: false, post: false },
  1: { pixelRatio: 1.05, shadows: true, post: false },
  2: { pixelRatio: 1.75, shadows: true, post: true }
};

// A first guess from what the browser tells us. deviceMemory is Chromium-only, so a missing
// value means "assume a capable laptop", not "assume the worst".
export function guessTier(): { tier: Tier; pinned: boolean } {
  const asked = new URLSearchParams(location.search).get('quality');
  const pinned = tierNames.indexOf(asked as (typeof tierNames)[number]);
  if (pinned >= 0) return { tier: pinned as Tier, pinned: true };
  const cores = navigator.hardwareConcurrency || 4;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820;
  if (cores <= 2 || memory <= 2) return { tier: 0, pinned: false };
  if (phone || cores <= 4 || memory <= 4) return { tier: 1, pinned: false };
  // Graphics built into the processor share its memory and power: they start in the middle.
  const probe = document.createElement('canvas').getContext('webgl2');
  const info = probe?.getExtension('WEBGL_debug_renderer_info');
  const gpu = info ? String(probe!.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
  probe?.getExtension('WEBGL_lose_context')?.loseContext();
  if (/Intel|Radeon(\(TM\)| \(TM\))? Graphics|Vega \d+ Graphics|Adreno|Mali/i.test(gpu) && !/Arc\(TM\) [AB]\d/i.test(gpu)) return { tier: 1, pinned: false };
  return { tier: 2, pinned: false };
}

// Watches frame times and says when to step down. It judges a window of frames by its median,
// so one-off hitches (a shader compiling as a new scene appears) don't count against it. A
// window closes after 60 frames or 2 seconds, whichever comes first, so a device managing only
// a few frames a second is caught quickly too.
export function frameWatch(onSlow: () => void, onSmooth: () => void) {
  const FRAMES = 60;
  const SECONDS = 2;
  const SLOW = 1 / 38; // seconds per frame: a median under ~38 fps is "slow"
  const SMOOTH = 1 / 57;
  let calm = 0; let tries = 2;
  const samples: number[] = [];
  let elapsed = 0;
  let slow = 0; // slow windows in a row: one could be another program, two is this page
  let warmup = 2.5; // seconds to ignore after start and after each step down
  const close = () => { samples.length = 0; elapsed = 0; };
  return {
    /** `seconds` is the real time since the last frame, before any clamping. */
    sample(seconds: number) {
      if (seconds <= 0) return;
      if (warmup > 0) { warmup -= seconds; return; }
      samples.push(seconds);
      elapsed += seconds;
      if (samples.length < FRAMES && (elapsed < SECONDS || samples.length < 8)) return;
      const median = [...samples].sort((x, y) => x - y)[samples.length >> 1];
      close();
      slow = median > SLOW ? slow + 1 : 0;
      calm = median < SMOOTH ? calm + 1 : 0;
      if (calm >= 20 && tries > 0) { calm = 0; tries -= 1; warmup = 1.5; onSmooth(); }
      if (slow >= 2) { slow = 0; warmup = 2.5; onSlow(); }
    },
    // A paused loop (hidden tab, page scrolled past) resumes with a fresh window.
    reset() { close(); warmup = Math.max(warmup, 0.5); }
  };
}
