// The pre-flight screen while the world loads: a road with the rover inching along it, a
// percentage, and a checklist that ticks as each real stage finishes (the engine code arrives,
// Calgary is built, the Moon is built, the models and photographs are in, the shaders are
// compiled). It lives in the first, tiny script, so it shows before three.js has downloaded.
// It never holds the page for long: after a while it lets the visitor in regardless.
export type LoadStep = 'engine' | 'calgary' | 'space' | 'assets' | 'shaders';

// How much of the bar each stage is worth, roughly in proportion to how long it takes.
const WEIGHTS: Record<LoadStep, number> = { engine: 0.3, calgary: 0.25, space: 0.1, assets: 0.2, shaders: 0.15 };
// What the headline says while each stage is the one being worked on.
const DOING: Record<LoadStep, string> = { engine: 'Fuelling the engine', calgary: 'Building Calgary', space: 'Hanging the Moon', assets: 'Unpacking the models', shaders: 'Warming the shaders' };
const PATIENCE = 12000; // ms before the journey opens whatever is still loading

export function createLoader() {
  const html = document.documentElement;
  const panel = document.querySelector<HTMLElement>('[data-loader]');
  const fill = panel?.querySelector<HTMLElement>('[data-loader-fill]');
  const percent = panel?.querySelector<HTMLElement>('[data-loader-pct]');
  const stage = panel?.querySelector<HTMLElement>('[data-loader-stage]');
  const done = new Set<LoadStep>();
  let assets = 0; // 0..1 of the models and photographs
  let finished = false;
  let onReady: (() => void) | null = null;

  const render = () => {
    if (!panel) return;
    let total = 0;
    (Object.keys(WEIGHTS) as LoadStep[]).forEach((step) => {
      total += WEIGHTS[step] * (done.has(step) ? 1 : step === 'assets' ? assets : 0);
      panel.querySelector(`[data-step="${step}"]`)?.classList.toggle('is-done', done.has(step));
    });
    const shown = Math.round(total * 100);
    panel.style.setProperty('--progress', String(total));
    if (fill) fill.style.transform = `scaleX(${total})`;
    if (percent) percent.textContent = String(shown);
    panel.setAttribute('aria-valuenow', String(shown));
    const next = (Object.keys(WEIGHTS) as LoadStep[]).find((step) => !done.has(step));
    if (stage && next && !finished) stage.textContent = DOING[next];
  };

  const finish = () => {
    if (finished) return;
    finished = true;
    (Object.keys(WEIGHTS) as LoadStep[]).forEach((step) => done.add(step));
    render();
    if (stage) stage.textContent = 'Ready. Scroll to drive.';
    // A beat on "Ready" so the full bar registers, then the screen lifts.
    setTimeout(() => {
      html.classList.remove('is-loading');
      panel?.classList.add('is-gone');
      onReady?.();
    }, 650);
  };

  if (panel && html.classList.contains('gl')) {
    html.classList.add('is-loading');
    setTimeout(finish, PATIENCE);
  }
  render();

  return {
    /** Marks a stage finished; once every stage is, the screen lifts. */
    step(step: LoadStep) {
      done.add(step);
      render();
      if ((Object.keys(WEIGHTS) as LoadStep[]).every((s) => done.has(s))) finish();
    },
    /** Progress of the models and photographs, as files loaded of files asked for. */
    assets(loaded: number, total: number) {
      assets = total > 0 ? loaded / total : 1;
      render();
    },
    /** The world failed: lift the screen at once so the photograph page shows. */
    abort() { finished = true; html.classList.remove('is-loading'); panel?.classList.add('is-gone'); },
    /** Called once the screen has lifted. */
    whenReady(run: () => void) { if (finished && !html.classList.contains('is-loading')) run(); else onReady = run; }
  };
}

export type Loader = ReturnType<typeof createLoader>;
