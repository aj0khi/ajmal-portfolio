// The page's side of the playable parts: the rings over clickable things, the sound switch, the
// rover's paint shop, the moon-rock count, and the free-roam screen on the Moon.
import * as THREE from 'three';
import { FLIGHT, type StopId } from '../../data/journey';
import { closeup } from './closeup';
import type { createDirector } from './director';
import { flagWall, type Planted, type Wall } from './flags';
import { keep, ROCKS, rocks } from './keep';
import { paints } from './paints';
import { game, GAMES, launchers, type GameId } from './game';
import { createGameHud } from './gamehud';
import { log, type Find } from './log';
import { games } from '../../data/games';
import { stops } from '../../data/journey';
import { createPicker, hitbox, hotspots } from './play';
import type { JourneyScroll } from './scroll';
import { sound } from './sound';
import { clamp } from './util';

type Director = Awaited<ReturnType<typeof createDirector>>;
type Out = ReturnType<Director['frame']>;

export function wireExtras(root: HTMLElement, director: Director, camera: THREE.PerspectiveCamera, canvas: HTMLElement, scroll: JourneyScroll) {
  const { pause } = scroll;
  const page = document.documentElement;
  const { explore, rover } = director;
  const one = <T extends HTMLElement>(name: string) => document.querySelector<T>(`[data-${name}]`);

  // ---------- Sound ----------
  const speaker = one<HTMLButtonElement>('sound');
  if (speaker) {
    speaker.hidden = false;
    speaker.addEventListener('click', () => {
      const on = sound.toggle();
      speaker.setAttribute('aria-pressed', String(on));
      speaker.querySelector('span')!.textContent = on ? 'Sound on' : 'Sound off';
      if (on) sound.play('honk');
    });
    document.addEventListener('visibilitychange', () => sound.rest(document.hidden));
  }

  // ---------- The rover: its horn and its paint ----------
  const horn = hitbox(2.6, 2.4, 3.2, 0, 1.2, 0);
  rover.object.add(horn);
  const honk = () => { rover.honk(); sound.play('honk'); };
  hotspots.push({ target: horn, stop: 'any', label: () => 'Honk', lift: 1.3, quiet: () => director.activity('home') < 0.5 || explore.active, ready: () => rover.object.visible, act: honk });

  const swatches = [...root.querySelectorAll<HTMLButtonElement>('[data-paint]')];
  const paintNote = one('paint-note');
  const wear = (name: string, fresh: boolean) => {
    if (name === 'gold' && rocks.count < ROCKS) {
      if (paintNote) paintNote.textContent = `Gold is locked. ${ROCKS - rocks.count} moon rock${ROCKS - rocks.count === 1 ? '' : 's'} still hidden along the road.`;
      sound.play('over');
      return;
    }
    rover.paint(name);
    keep.set('paint', name);
    swatches.forEach((swatch) => swatch.setAttribute('aria-pressed', String(swatch.dataset.paint === name)));
    if (fresh) { sound.play('paint'); if (paintNote) paintNote.textContent = `${paints[name].name}. It keeps the coat all the way to the Moon.`; }
  };
  swatches.forEach((swatch) => swatch.addEventListener('click', () => wear(swatch.dataset.paint!, true)));
  const saved = keep.get('paint');
  wear(saved && saved in paints && (saved !== 'gold' || rocks.count >= ROCKS) ? saved : 'bone', false);

  // ---------- Moon rocks ----------
  const tally = one('rocks'); const toast = one('toast');
  let toastTimer = 0;
  const say = (text: string) => {
    if (!toast) return;
    toast.textContent = text;
    toast.classList.add('is-up');
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('is-up'), 4200);
  };
  rocks.watch((count, fresh) => {
    { const row = document.querySelector('[data-find="rocks"]'); row?.classList.toggle('is-found', count >= ROCKS); const left = one('find-rocks'); if (left) left.textContent = `${count}/${ROCKS}`; }
    if (tally) { tally.hidden = count === 0; tally.textContent = `${count} / ${ROCKS} moon rocks`; }
    page.classList.toggle('has-gold', count >= ROCKS);
    if (!fresh) return;
    if (count >= ROCKS) { wear('gold', false); sound.play('win'); say('All ten moon rocks. The rover is solid gold now.'); }
    else say(count === 1 ? 'A moon rock. Nine more are hidden between here and the south pole.' : `Moon rock ${count} of ${ROCKS}.`);
  });

  // ---------- Buttons in the cards that only open something ----------
  addEventListener('journey:open', (event) => {
    const dialog = document.getElementById((event as CustomEvent<string>).detail) as HTMLDialogElement | null;
    if (!dialog || dialog.open) return;
    sound.play(dialog.id === 'kiosk-ajmalos' ? 'radio' : 'cloth'); if (dialog.id.startsWith('team-')) log.did('banner'); 
    dialog.showModal();
    pause(true); // wireKiosks lets go again when it closes
  });
  addEventListener('journey:say', (event) => say((event as CustomEvent<string>).detail));

  // ---------- Games ----------
  createGameHud(pause); // before the close-ups, so its keys come first
  const starRows = [...document.querySelectorAll<HTMLElement>('[data-stars]')]; const totals = [...document.querySelectorAll<HTMLElement>('[data-star-total]')];
  let shownStars = -1;
  const tallyStars = () => {
    if (game.total === shownStars) return; const first = shownStars < 0; shownStars = game.total;
    starRows.forEach((row) => { const n = game.stars(row.dataset.stars!); row.innerHTML = [0, 1, 2].map((i) => (i < n ? '<b></b>' : '<i></i>')).join(''); });
    totals.forEach((total) => { total.textContent = `${shownStars}/${GAMES.length * 3}`; });
    if (!first && shownStars === GAMES.length * 3) say(`All ${GAMES.length * 3} stars. That is the whole road, mastered.`);
  };
  game.watch(tallyStars); tallyStars();
  const launch = (id: GameId) => {
    if (id !== 'craters' && explore.active) goBack();
    launchers[id]?.();
  };
  document.querySelectorAll<HTMLElement>('[data-play]').forEach((button) => button.addEventListener('click', () => launch(button.dataset.play as GameId)));
  // From the list: drive there first, then start once the rover has parked.
  let heading: { id: GameId; stop: StopId; since: number } | null = null;
  document.querySelectorAll<HTMLElement>('[data-goto-game]').forEach((button) => button.addEventListener('click', () => {
    const entry = games.find(({ id }) => id === button.dataset.gotoGame); if (!entry) return;
    drawer(false); if (explore.active) goBack(); heading = { id: entry.id as GameId, stop: entry.stop, since: performance.now() };
    scroll.goToStop(stops.findIndex(({ id }) => id === entry.stop));
  }));
  addEventListener('journey:explore', () => setOut());
  // The lander takes over the screen without a close-up, so the page is held here.
  let flying = false; const hold = () => { if (flying === director.lander.active) return; flying = !flying; pause(flying); };
  game.watch(hold); addEventListener('journey:landed', hold);

  // ---------- Things to do ----------
  const panel = document.querySelector<HTMLElement>('[data-extras]'); const opener = one('extras-open');
  if (opener) opener.hidden = false;
  const drawer = (open: boolean) => {
    if (!panel || panel.classList.contains('is-open') === open) return;
    panel.classList.toggle('is-open', open); panel.toggleAttribute('inert', !open); opener?.setAttribute('aria-expanded', String(open));
    if (open) panel.querySelector<HTMLElement>('[data-extras-close]')?.focus({ preventScroll: true }); else opener?.focus({ preventScroll: true });
  };
  opener?.addEventListener('click', () => drawer(!panel?.classList.contains('is-open'))); one('extras-close')?.addEventListener('click', () => drawer(false));
  panel?.setAttribute('data-lenis-prevent', '');
  addEventListener('keydown', (event) => { if (event.key === 'Escape' && panel?.classList.contains('is-open')) { event.stopImmediatePropagation(); drawer(false); } }, { capture: true });
  const skies = [...document.querySelectorAll<HTMLElement>('[data-sky]')];
  { const old = document.querySelector<HTMLDialogElement>('#kiosk-ajmalos'); if (old) new MutationObserver(() => { if (old.open) log.did('ajmalos'); }).observe(old, { attributes: true, attributeFilter: ['open'] }); }
  // A place can borrow the sky (night, from the chairs at the lake) and give it back.
  let lent: string | null = null;
  addEventListener('journey:sky', (event) => { const want = (event as CustomEvent<string>).detail; const { state } = director.sky; if (want === 'back') { if (lent !== null) state.mood = lent as 'auto'; lent = null; } else if (state.mood !== want) { lent = state.mood; state.mood = want as 'auto'; } skies.forEach((chip) => chip.setAttribute('aria-pressed', String(chip.dataset.sky === state.mood))); });
  skies.forEach((chip) => chip.addEventListener('click', () => {
    lent = null;
    director.sky.state.mood = chip.dataset.sky as 'auto'; skies.forEach((other) => other.setAttribute('aria-pressed', String(other === chip))); sound.play('radio');
    if (chip.dataset.sky === 'night') { log.did('night'); say('Night. Look up: the northern lights are out.'); }
  }));
  const rows = [...document.querySelectorAll<HTMLElement>('[data-find]')]; const rockCount = one('find-rocks');
  
  log.watch((fresh) => { rows.forEach((row) => { if (row.dataset.find !== 'rocks') row.classList.toggle('is-found', log.has(row.dataset.find as Find)); }); if (fresh && log.count === rows.length - 1) say('Every find found. Nothing on this road got past you.'); });

  // ---------- Photo mode ----------
  const { photo } = director; const camera_ = document.querySelector<HTMLElement>('[data-photo]');
  const frameUp = (on: boolean) => { if (photo.on === on) return; photo.on = on; photo.yaw = photo.pitch = 0; photo.zoom = 1; page.classList.toggle('is-photo', on); camera_?.toggleAttribute('inert', !on); pause(on); if (on) { drawer(false); one('photo-shoot')?.focus({ preventScroll: true }); } };
  one('photo-open')?.addEventListener('click', () => frameUp(true)); one('photo-close')?.addEventListener('click', () => frameUp(false));
  addEventListener('keydown', (event) => { if (photo.on && event.key === 'Escape') { event.stopImmediatePropagation(); frameUp(false); } }, { capture: true });
  const fingers = new Map<number, { x: number; y: number }>();
  addEventListener('pointerdown', (event) => { if (photo.on && !(event.target as Element).closest('button')) fingers.set(event.pointerId, { x: event.clientX, y: event.clientY }); });
  addEventListener('pointermove', (event) => {
    const was = fingers.get(event.pointerId); if (!was || !photo.on) return; const others = [...fingers].filter(([id]) => id !== event.pointerId).map(([, at]) => at);
    if (others.length) { const [o] = others; photo.zoom = clamp(photo.zoom * (Math.hypot(was.x - o.x, was.y - o.y) / Math.max(20, Math.hypot(event.clientX - o.x, event.clientY - o.y))), 0.3, 2.4); }
    else { photo.yaw -= (event.clientX - was.x) * 0.005; photo.pitch = clamp(photo.pitch + (event.clientY - was.y) * 0.004, -1.2, 1.2); }
    was.x = event.clientX; was.y = event.clientY;
  });
  ['pointerup', 'pointercancel'].forEach((type) => addEventListener(type, (event) => fingers.delete((event as PointerEvent).pointerId)));
  addEventListener('wheel', (event) => { if (!photo.on) return; event.preventDefault(); photo.zoom = clamp(photo.zoom * Math.exp(event.deltaY * 0.001), 0.3, 2.4); }, { passive: false });
  addEventListener('touchmove', (event) => { if (photo.on || game.phase !== 'off') event.preventDefault(); }, { passive: false });
  one('photo-shoot')?.addEventListener('click', () => dispatchEvent(new CustomEvent('journey:snap', { detail: (picture: HTMLCanvasElement) => {
    // The picture, with a strip along the bottom saying where it was taken.
    const w = picture.width; const h = picture.height; const strip = Math.round(Math.max(44, h * 0.062)); const sheet = document.createElement('canvas'); sheet.width = w; sheet.height = h + strip; const c = sheet.getContext('2d')!;
    c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.drawImage(picture, 0, 0); c.fillStyle = '#0e1426'; c.fillRect(0, h, w, strip); c.textBaseline = 'middle'; c.fillStyle = '#f3eee4'; c.font = `800 ${Math.round(strip * 0.52)}px ${getComputedStyle(page).getPropertyValue('--display')}`; c.fillText(`Driveway to the Moon, ${stops[scroll.stopAt()].name}`, strip * 0.5, h + strip * 0.54);
    c.textAlign = 'right'; c.fillStyle = '#ffcf85'; c.font = `600 ${Math.round(strip * 0.34)}px ${getComputedStyle(page).getPropertyValue('--sans')}`; c.fillText('ajmalkhidri.com', w - strip * 0.5, h + strip * 0.54);
    canvas.animate([{ filter: 'brightness(3)' }, { filter: 'brightness(1)' }], { duration: 320, easing: 'ease-out' }); sound.play('tick');
    sheet.toBlob((blob) => { if (!blob) return; const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = `driveway-${stops[scroll.stopAt()].id}.png`; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 4000); log.did('photo'); say('Saved to your downloads.'); }, 'image/png');
  } })));

  // ---------- Close-ups ----------
  const hint = one('closeup'); let holding = false;
  closeup.watch((shot) => {
    page.classList.toggle('is-closeup', Boolean(shot));
    if (hint) { hint.toggleAttribute('inert', !shot); if (shot) hint.firstElementChild!.textContent = shot.hint; }
    if (holding !== Boolean(shot?.holds)) { holding = !holding; pause(holding); }
  });
  hint?.querySelector('button')?.addEventListener('click', () => closeup.leave());
  addEventListener('keydown', (event) => {
    const shot = closeup.current;
    if (!shot || event.ctrlKey || event.metaKey || event.altKey || document.querySelector('dialog[open]')) return;
    const key = event.key.toLowerCase();
    if (key === 'escape') closeup.leave();
    else if (!shot.key?.(key)) return;
    event.preventDefault(); event.stopPropagation();
  }, { capture: true });

  // ---------- The launch button's countdown ----------
  const igniter = root.querySelector<HTMLElement>('[data-control="ignite"]'); const asks = igniter?.textContent ?? '';
  addEventListener('journey:count', (event) => {
    const count = (event as CustomEvent<number>).detail;
    if (igniter) igniter.textContent = ['', '3', '2', '1', 'Lift-off'][count] || asks;
    if (count >= 1 && count <= 3) sound.play('beep');
    if (count === 4) { sound.play('ignite'); scroll.goToStop(FLIGHT); setTimeout(() => { if (igniter) igniter.textContent = asks; }, 4000); }
  });

  // ---------- Free roam on the Moon ----------
  const hud = one('explore-hud');
  const readSpeed = one('x-speed'); const readHeight = one('x-height'); const readAir = one('x-air');
  const home = one('x-home'); const rock = one('x-rock');
  const setOut = () => {
    if (explore.active) return;
    explore.enter();
    page.classList.add('is-exploring');
    hud?.removeAttribute('inert');
    pause(true);
    (document.activeElement as HTMLElement | null)?.blur();
    sound.play('radio');
  };
  const goBack = () => {
    if (!explore.active) return;
    explore.leave();
    page.classList.remove('is-exploring');
    hud?.setAttribute('inert', '');
    pause(false);
    canvas.animate([{ filter: 'brightness(0.2)' }, { filter: 'brightness(1)' }], { duration: 420, easing: 'ease-out' });
    sound.play('radio');
  };
  // Flags are shared: yours goes up at once, then joins the wall if the host takes it.
  const wallCount = one('x-wall');
  let mine: Planted | null = null; let busy = false;
  const hang = (wall: Wall | null) => {
    if (!wall) return;
    // Your own newest flag is already standing, so leave its twin out of the crowd.
    const twin = mine ? wall.flags.findLastIndex((flag) => flag.x === mine!.x && flag.z === mine!.z && flag.coat === mine!.coat) : -1;
    director.showFlags(wall.flags.filter((_, i) => i !== twin));
    if (wallCount && wall.total > 0) { wallCount.hidden = false; wallCount.textContent = `${wall.total.toLocaleString('en-CA')} ${wall.total === 1 ? 'flag' : 'flags'} planted by visitors`; }
  };
  const plant = () => {
    if (busy) return;
    busy = true; setTimeout(() => { busy = false; }, 1500);
    mine = { x: Math.round(explore.position.x * 10) / 10, z: Math.round(explore.position.z * 10) / 10, coat: rover.coat };
    director.plantFlag(explore.position, rover.coat); log.did('flag'); keep.set('flag', `${mine.x.toFixed(1)},${mine.z.toFixed(1)},${mine.coat}`); sound.play('cloth');
    say('Flag planted. It will be here when you come back.');
    void flagWall.plant(mine).then((wall) => { if (!wall) return; hang(wall); say(`Flag number ${wall.total.toLocaleString('en-CA')}. Everyone who lands here will see it.`); });
  };
  { const [x, z, coat] = (keep.get('flag') ?? '').split(','); if (coat && Number.isFinite(+x) && Number.isFinite(+z)) { mine = { x: +x, z: +z, coat: coat in paints ? coat : 'red' }; director.plantFlag(new THREE.Vector3(+x, 0, +z), mine.coat); } }
  // Fetched once the page has settled; the Moon is thirteen stops away.
  setTimeout(() => { void flagWall.load().then(hang); }, 4000);
  one('x-flag')?.addEventListener('click', plant);
  document.querySelectorAll('[data-explore]').forEach((button) => button.addEventListener('click', setOut));
  one('x-leave')?.addEventListener('click', goBack);
  const drives = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'];
  addEventListener('keydown', (event) => {
    if (!explore.active || event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === 'escape') { goBack(); return; }
    if (key === 'h' && !event.repeat) honk();
    if (key === 'f' && !event.repeat) plant();
    if (event.key === ' ') { event.preventDefault(); if (!event.repeat) explore.hop(); return; }
    if (drives.includes(key)) { event.preventDefault(); explore.key(key, true); }
  });
  addEventListener('keyup', (event) => explore.key(event.key.toLowerCase(), false));
  addEventListener('blur', () => explore.release());
  // Drag anywhere to look around.
  let look: { id: number; x: number; y: number } | null = null;
  addEventListener('pointerdown', (event) => {
    if (!explore.active || (event.target as Element).closest('button, [data-x-stick]')) return;
    look = { id: event.pointerId, x: event.clientX, y: event.clientY };
    explore.hold(true);
  });
  addEventListener('pointermove', (event) => {
    if (!look || event.pointerId !== look.id) return;
    explore.drag(event.clientX - look.x, event.clientY - look.y);
    look.x = event.clientX; look.y = event.clientY;
  }, { passive: true });
  const letGo = (event: PointerEvent) => { if (look?.id === event.pointerId) { look = null; explore.hold(false); } };
  addEventListener('pointerup', letGo); addEventListener('pointercancel', letGo);
  addEventListener('touchmove', (event) => { if (explore.active) event.preventDefault(); }, { passive: false });
  // Thumbs: a stick on the left, a hop button on the right.
  const pad = one('x-stick');
  const knob = pad?.firstElementChild as HTMLElement | null;
  const push = (event: PointerEvent | null) => {
    if (!pad || !knob) return;
    const box = pad.getBoundingClientRect(); const reach = box.width / 2;
    let x = event ? (event.clientX - box.left - reach) / reach : 0; let y = event ? (event.clientY - box.top - reach) / reach : 0;
    const length = Math.max(1, Math.hypot(x, y)); x /= length; y /= length;
    knob.style.transform = `translate(${x * reach * 0.6}px, ${y * reach * 0.6}px)`;
    explore.stick(x, -y);
  };
  pad?.addEventListener('pointerdown', (event) => { pad.setPointerCapture(event.pointerId); push(event); });
  pad?.addEventListener('pointermove', (event) => { if (pad.hasPointerCapture(event.pointerId)) push(event); });
  ['pointerup', 'pointercancel'].forEach((type) => pad?.addEventListener(type, () => push(null)));
  one('x-hop')?.addEventListener('click', () => explore.hop());

  // A marker that sits on something in the scene, or at the screen's edge pointing to it.
  const spot = new THREE.Vector3();
  const point = (marker: HTMLElement | null, at: THREE.Vector3 | null, name: string) => {
    if (!marker) return;
    marker.hidden = !at;
    if (!at) return;
    const w = innerWidth; const h = innerHeight;
    spot.copy(at).applyMatrix4(camera.matrixWorldInverse);
    const behind = spot.z > 0;
    spot.copy(at).project(camera);
    let x = spot.x; let y = spot.y;
    if (behind) { x = -x; y = -y; }
    const over = Math.max(Math.abs(x) / 0.86, Math.abs(y) / 0.72, behind ? 1.001 : 0);
    const off = over > 1;
    if (off) { const k = 1 / Math.max(0.001, Math.max(Math.abs(x) / 0.86, Math.abs(y) / 0.72)); x *= k; y *= k; }
    marker.style.transform = `translate3d(${((x + 1) / 2) * w}px, ${((1 - y) / 2) * h}px, 0)`;
    (marker.firstElementChild as HTMLElement).style.transform = off ? `rotate(${Math.atan2(-y, x) - Math.PI / 2}rad)` : '';
    marker.lastElementChild!.textContent = `${name} · ${Math.round(at.distanceTo(explore.position))} m`;
  };
  const lander = new THREE.Vector3(0, 27, 0); const goal = new THREE.Vector3();

  const picker = createPicker(root.querySelector<HTMLElement>('[data-spots]')!, camera, pause);
  const presence = (stop: StopId) => director.activity(stop);

  return {
    update(out: Out, arrived: number, dt: number) {
      game.update(dt);
      if (heading) { if (director.activity(heading.stop) > 0.97 && performance.now() - heading.since > 500) { const { id } = heading; heading = null; launch(id); } else if (performance.now() - heading.since > 20000) heading = null; }
      picker.update(presence, explore.active || director.lander.active || photo.on || arrived > 0.2 || Boolean(document.querySelector('dialog[open]')));
      const [ground, , moon] = director.scenes;
      const air = out.scene === ground ? 1 : 0;
      sound.level('wind', air * 0.05 * (1 - clamp(out.flash)));
      sound.level('space', air ? 0 : 0.045);
      sound.level('train', air * out.train * 0.3);
      sound.level('motor', clamp(out.speed / 6) * 0.055 + (explore.active ? 0.012 : 0), out.speed);
      // On the Moon there's no air to carry it: the engine comes through the frame, muffled.
      sound.level('rumble', out.thrust * (out.scene === moon ? 0.35 : air ? 0.9 : 0.4));
      if (!explore.active) return;
      if (readSpeed) readSpeed.textContent = (explore.speed * 3.6).toFixed(0);
      if (readHeight) readHeight.textContent = explore.height.toFixed(1);
      if (readAir) readAir.textContent = explore.bestAir.toFixed(1);
      point(home, explore.position.distanceTo(lander) > 38 ? lander : null, 'Lander');
      let nearest: THREE.Vector3 | null = null; let gap = Infinity;
      director.finds.forEach((find) => { const d = find.at.distanceTo(explore.position); if (!rocks.has(find.id) && d < gap) { gap = d; nearest = find.at; } });
      const gate = director.craters.next; if (gate) nearest = goal.set(gate.x, gate.y + 3, gate.z);
      point(rock, nearest, gate ? 'Next gate' : 'Moon rock');
    }
  };
}
