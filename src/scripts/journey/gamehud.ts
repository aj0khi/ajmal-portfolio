// The page's side of the games: countdown, readings, thumb buttons and the result card.
import { game } from './game';

export function createGameHud(hold: (on: boolean) => void) {
  const hud = document.querySelector<HTMLElement>('[data-game]');
  if (!hud) return;
  const find = (name: string) => hud.querySelector<HTMLElement>(`[data-g-${name}]`)!;
  const [title, rule, left, right, beat, card, line, score, best, pads, again, done, quit] = ['title', 'rule', 'left', 'right', 'beat', 'card', 'line', 'score', 'best', 'pads', 'again', 'done', 'quit'].map(find);
  const marks = [...hud.querySelectorAll<HTMLElement>('[data-g-star]')];
  const page = document.documentElement; let shown = ''; let held = false;
  const paint = () => {
    const { current, phase, result, text } = game;
    page.classList.toggle('is-playing', phase !== 'off');
    hud.toggleAttribute('inert', phase === 'off');
    if (held !== (phase !== 'off' && Boolean(current?.shot))) { held = !held; hold(held); }
    if (!current) { shown = ''; return; }
    hud.dataset.phase = phase;
    if (shown !== current.id) {
      shown = current.id; title.textContent = current.title; rule.textContent = current.rule;
      pads.replaceChildren(...(current.pads ?? []).map((pad) => {
        const button = document.createElement('button'); button.type = 'button'; button.className = `g-pad is-${pad.side ?? 'right'}`; button.textContent = pad.label;
        const press = (down: boolean) => { game.key(pad.key, down); button.classList.toggle('is-held', down); };
        button.addEventListener('pointerdown', (event) => { event.preventDefault(); button.setPointerCapture(event.pointerId); press(true); });
        ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) => button.addEventListener(type, () => press(false)));
        button.addEventListener('contextmenu', (event) => event.preventDefault());
        // From the keyboard (or a screen reader) a click is a short press.
        button.addEventListener('click', (event) => { if (event.detail === 0) { press(true); setTimeout(() => press(false), 160); } });
        return button;
      }));
    }
    left.textContent = text.left; right.textContent = text.right; left.classList.toggle('is-late', text.alarm);
    const now = phase === 'ready' ? String(game.beat) : '';
    if (beat.textContent !== now) { beat.textContent = now; if (now) beat.animate([{ transform: 'scale(1.7)', opacity: 0 }, { transform: 'scale(1)', opacity: 1, offset: 0.35 }, { transform: 'scale(0.94)', opacity: 0.85 }], { duration: 680, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
    const over = phase === 'done' && result;
    if (over && card.hidden) {
      score.textContent = current.show(result.score); line.textContent = result.line;
      best.textContent = result.best ? 'Your best yet' : result.stars ? `Best ${current.show(result.bestScore)}` : 'No star this time';
      marks.forEach((mark, i) => { mark.classList.toggle('is-won', i < result.stars); mark.style.setProperty('--i', String(i)); });
      card.hidden = false; card.setAttribute('aria-label', `${result.stars} of 3 stars`);
      setTimeout(() => again.focus({ preventScroll: true }), 350); // not at once: a held key would restart it
    } else if (!over) card.hidden = true;
  };
  game.watch(paint);
  again.addEventListener('click', () => game.again());
  [done, quit].forEach((button) => button.addEventListener('click', () => game.leave()));
  const used = new Set(['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'w', 'a', 's', 'd', '1', '2', '3', '4']);
  addEventListener('keydown', (event) => {
    if (game.phase === 'off' || event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === 'escape') { event.preventDefault(); event.stopImmediatePropagation(); game.leave(); return; }
    if (game.phase === 'done' || !used.has(key)) return;
    // Space on a focused button is that button's own click.
    if (key === ' ' && (event.target as Element).closest?.('button')) (document.activeElement as HTMLElement | null)?.blur();
    event.preventDefault(); event.stopImmediatePropagation();
    if (!event.repeat) game.key(key, true);
  }, { capture: true });
  addEventListener('keyup', (event) => { if (game.phase !== 'off') game.key(event.key.toLowerCase(), false); }, { capture: true });
  addEventListener('blur', () => { ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'w', 'a', 's', 'd'].forEach((key) => game.key(key, false)); });
}
