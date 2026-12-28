// What the visitor's browser remembers between visits: the rover's paint and the moon rocks
// they've found. Storage can be blocked or full; then it only lasts for this visit.
const memory = new Map<string, string>();
export const keep = {
  get(key: string) { try { return localStorage.getItem(`ak:${key}`) ?? memory.get(key) ?? null; } catch { return memory.get(key) ?? null; } },
  set(key: string, value: string) { memory.set(key, value); try { localStorage.setItem(`ak:${key}`, value); } catch { /* this visit only */ } }
};

/** The ten hidden moon rocks. Find them all and the rover can be painted gold. */
export const ROCKS = 10;
const found = new Set<number>((keep.get('rocks') ?? '').split(',').filter(Boolean).map(Number).filter((n) => n >= 0 && n < ROCKS));
const listeners: ((count: number, fresh: boolean) => void)[] = [];
export const rocks = {
  has: (id: number) => found.has(id),
  get count() { return found.size; },
  take(id: number) { if (found.has(id)) return; found.add(id); keep.set('rocks', [...found].join(',')); listeners.forEach((run) => run(found.size, true)); },
  watch(run: (count: number, fresh: boolean) => void) { listeners.push(run); run(found.size, false); }
};
