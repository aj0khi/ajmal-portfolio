// The trip log: which of the things to find along the road have been found.
import { keep } from './keep';

export const finds = { fireworks: 'Set off fireworks', snow: 'Make it snow', banner: 'Read a banner', smash: 'Smash the recorder', balloon: 'Ride a balloon', night: 'See the northern lights', flag: 'Plant a flag on the Moon', photo: 'Take a photo', stars: 'Stay for the stars', blueprint: 'Read the blueprint', ajmalos: 'Boot AjmalOS' } as const;
export type Find = keyof typeof finds;
const done = new Set((keep.get('log') ?? '').split(',').filter((id) => id in finds));
const listeners: ((id: Find | null) => void)[] = [];
export const log = {
  has: (id: Find) => done.has(id),
  get count() { return done.size; },
  did(id: Find) { if (done.has(id)) return; done.add(id); keep.set('log', [...done].join(',')); listeners.forEach((run) => run(id)); },
  watch(run: (id: Find | null) => void) { listeners.push(run); run(null); }
};
