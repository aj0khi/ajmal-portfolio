// The flags other visitors planted, from public/api/flags.php. If the host doesn't answer with
// the right kind of list (no PHP, offline, storage full), everything carries on without them.
import { paints } from './paints';

export interface Planted { x: number; z: number; coat: string }
export interface Wall { total: number; flags: Planted[] }
const URL = '/api/flags.php';

const read = async (response: Response): Promise<Wall | null> => {
  if (!response.ok) return null;
  const body = await response.json() as { total?: unknown; flags?: unknown };
  if (typeof body.total !== 'number' || !Array.isArray(body.flags)) return null;
  const flags = body.flags.slice(-240).flatMap((row: unknown): Planted[] => {
    if (!Array.isArray(row)) return [];
    const [x, z, coat] = row as unknown[];
    return typeof x === 'number' && typeof z === 'number' && Math.hypot(x, z) < 200 && typeof coat === 'string' && Object.hasOwn(paints, coat) ? [{ x, z, coat }] : [];
  });
  return { total: body.total, flags };
};

export const flagWall = {
  load: () => fetch(URL, { headers: { accept: 'application/json' }, cache: 'no-store' }).then(read).catch(() => null),
  /** Adds one flag; resolves with the new wall, or null if it couldn't be shared. */
  plant: (flag: Planted) => fetch(URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(flag) }).then(read).catch(() => null)
};
