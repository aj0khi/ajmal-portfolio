// The journey's source of truth: every stop, how much scroll it takes, where it sits on the
// road, and how the camera frames it. Tune feel here, not in the scene code.

export type StopId =
  | 'home' | 'chinook' | 'hvac' | 'thread'
  | 'societies' | 'waybionic' | 'blackbox' | 'lounge' | 'soccer' | 'lake'
  | 'garage' | 'mars' | 'launch'
  | 'southpoint' | 'next';

export interface Framing {
  yaw: number; // radians around the rover: 0 behind, PI/2 its right side, PI in front, negative to its left
  pitch: number; // radians above the rover
  distance: number;
  lift: number; // how high above the rover the camera aims
  ahead: number; // how far past the rover, down the road, the camera aims
  toward: number; // how far to the rover's right (negative: left) the camera aims, toward the site
  fov: number; // lens, in degrees of vertical view: wider where something tall has to fit
}

export interface JourneyStop {
  id: StopId;
  name: string; // the trip meter's label
  world: 'earth' | 'moon';
  at: number; // metres along that world's road where the rover parks; negative counts back from the end
  drive: number; // screens of scroll to arrive here from the previous stop
  dwell: number; // screens of scroll parked here, where the stop is live
  glide: number; // seconds one gesture takes to drive here from the previous stop
  framing: Framing;
  /** Changes to `framing` on tall screens (phones, portrait tablets), where the card covers
   *  the bottom of the frame: usually a lower aim, so the rover sits higher in the picture. */
  tall?: Partial<Framing>;
  sky: number; // time of day: 0 blue hour, northern lights, 1 Chinook sunrise, 2 morning, 3 noon, 4 sunset
  /** The bearing the light comes from, in radians, picked the way a photographer picks an hour: over the
   *  camera's shoulder and off to one side, so each site is lit and still has shadows to give it shape.
   *  Turns are kept short from stop to stop, so some run past a full circle. Ground stops only. */
  sun?: number;
}

// Framing rule of thumb: a site on the road's left is seen from the rover's front-right
// (yaw ~2.4); a site on the right from behind-left, looking ahead (yaw ~-0.85). Either way the
// site lands right of the rover on screen, clear of the card on the left, and the camera aims
// part of the way toward it so the scene sliding aside for the card doesn't push it off-screen.
const left = (distance = 15, lift = 2.4, pitch = 0.2, toward = -7): Framing => ({ yaw: 2.4, pitch, distance, lift, ahead: 0, toward, fov: 42 });
const right = (distance = 16, lift = 3, pitch = 0.2, ahead = 6, toward = 7): Framing => ({ yaw: -0.85, pitch, distance, lift, ahead, toward, fov: 42 });

// The end of the paving on tall screens: low and straight behind the rover, which stands right
// under Earth, so both fit in the strip of scene above the text.
const endingTall: Framing = { yaw: 0.05, pitch: -0.05, distance: 18, lift: 6.8, ahead: 4, toward: 0, fov: 56 };

// Stops on the ground, bar the two that need the width (the ten peaks and the pad), are shot on a longer lens from further back: about 40 mm on a full-frame
// camera instead of 32. The subject stays the same size, what is behind it comes closer, and the
// frame loses the stretched look a wide view gives. The numbers below are for the shorter lens.
const LENS = 1.18;
const long = (framing: Framing): Framing => ({ ...framing, distance: framing.distance * LENS, fov: (Math.atan(Math.tan((framing.fov * Math.PI) / 360) / LENS) * 360) / Math.PI });

const plan: JourneyStop[] = [
  { id: 'home', name: 'Home', world: 'earth', at: 8, drive: 0, dwell: 1, glide: 0, framing: { yaw: 2.5, pitch: 0.03, distance: 16.5, lift: 5.2, ahead: 0, toward: 0, fov: 50 }, tall: { lift: 4, fov: 56 }, sky: 0, sun: -0.6 },
  { id: 'chinook', name: 'Chinook Clean', world: 'earth', at: 40, drive: 1, dwell: 0.8, glide: 1.5, framing: left(12, 0.6, 0.5, -6), sky: 0.3, sun: 0.45 },
  { id: 'hvac', name: 'HVAC Express', world: 'earth', at: 92, drive: 1.2, dwell: 0.8, glide: 1.7, framing: right(19, 4.5, 0.2, 3, 2), sky: 0.7, sun: 2.1 },
  // Downtown: the road signs with the Calgary Tower behind them, then the Saddledome.
  { id: 'thread', name: 'The thread', world: 'earth', at: 190, drive: 1.4, dwell: 0.8, glide: 2, framing: { yaw: -0.5, pitch: 0.05, distance: 14, lift: 16, ahead: 60, toward: 37, fov: 54 }, tall: { fov: 64, lift: 15, toward: 42 }, sky: 1.05, sun: 1.45 },
  { id: 'soccer', name: 'Soccer Lab', world: 'earth', at: 245, drive: 1.1, dwell: 0.8, glide: 1.6, framing: right(30, 6, 0.3, 14, 26), tall: { lift: 0, ahead: 6, toward: 14, pitch: 0.4 }, sky: 1.8, sun: 1.75 },
  // Campus: the University of Calgary.
  { id: 'societies', name: 'Societies', world: 'earth', at: 305, drive: 1.2, dwell: 0.8, glide: 1.8, framing: { yaw: 0.22, pitch: 0.14, distance: 23, lift: 4, ahead: 12, toward: -3, fov: 42 }, sky: 1.9, sun: 0.15 },
  { id: 'waybionic', name: 'WayBionic', world: 'earth', at: 352, drive: 1.1, dwell: 0.8, glide: 1.6, framing: left(24, 4, 0.2, -12), tall: { lift: 1 }, sky: 2.05, sun: -1.4 },
  { id: 'blackbox', name: 'BlackBox', world: 'earth', at: 390, drive: 1, dwell: 0.8, glide: 1.5, framing: right(14, 1.8, 0.25, 2, 8), sky: 2.15, sun: -3.5 },
  { id: 'lounge', name: 'Arcade', world: 'earth', at: 432, drive: 1, dwell: 0.8, glide: 1.5, framing: left(22, 3, 0.18, -12), tall: { lift: 1 }, sky: 2.3, sun: -1.0 },
  // A detour west, off the clock: the valley in Ajmal's LinkedIn banner.
  { id: 'lake', name: 'Ten Peaks', world: 'earth', at: 487, drive: 1.3, dwell: 1, glide: 1.9, framing: { yaw: -1.3, pitch: 0.06, distance: 21, lift: 9.5, ahead: 1, toward: 18, fov: 52 }, tall: { lift: 7, toward: 22, fov: 60 }, sky: 2.55, sun: -1.85 },
  { id: 'garage', name: 'Rover garage', world: 'earth', at: 560, drive: 1.4, dwell: 0.8, glide: 2, framing: left(20, 2.6, 0.16, -11), sky: 2.9, sun: -0.9 },
  { id: 'mars', name: 'Mars yard', world: 'earth', at: 640, drive: 1.3, dwell: 0.8, glide: 1.9, framing: right(22, 3, 0.26, 4, 14), sky: 3.3, sun: -3.05 },
  { id: 'launch', name: 'Launch pad', world: 'earth', at: -14, drive: 1.5, dwell: 0.9, glide: 2.1, framing: { yaw: 2.2, pitch: 0.1, distance: 75, lift: 16, ahead: 14, toward: 0, fov: 42 }, tall: { ahead: 29, lift: 9 }, sky: 4, sun: -1.9 },
  // The landing is framed by the flight storyboard, not the rover rig. A long drive and a
  // slow glide, so one gesture from the pad plays the whole flight at a watchable pace.
  { id: 'southpoint', name: 'SouthPoint', world: 'moon', at: 0, drive: 7.5, dwell: 1, glide: 8, framing: { yaw: 0, pitch: 0, distance: 0, lift: 0, ahead: 0, toward: 0, fov: 42 }, sky: 4 },
  { id: 'next', name: 'The next wing', world: 'moon', at: 46, drive: 1.3, dwell: 1.2, glide: 2.4, framing: { yaw: 0.55, pitch: 0.1, distance: 17, lift: 5.8, ahead: 24, toward: -4, fov: 42 }, tall: endingTall, sky: 4 }
];

export const stops: JourneyStop[] = plan.map((stop) => (stop.world === 'earth' && stop.id !== 'launch' && stop.id !== 'lake' ? { ...stop, framing: long(stop.framing), tall: stop.tall?.fov ? { ...stop.tall, fov: long({ ...stop.framing, fov: stop.tall.fov }).fov } : stop.tall } : stop));

// The scroll track's height: one screen per unit of drive and dwell, plus the last viewport
// itself. The page sets it in its markup, so the page is already full length before the
// scene loads and nothing below the journey jumps down when it does.
export const trackHeight = `calc(${stops.reduce((sum, stop, i) => sum + (i > 0 ? stop.drive : 0) + stop.dwell, 0) + 1} * 100svh)`;

// The stop the rocket flies to: the drive into it is the launch storyboard.
export const FLIGHT = stops.findIndex((stop) => stop.id === 'southpoint');

// How the camera rides behind the rover between stops: a little to its right, looking ahead.
export const follow: Framing = { yaw: 0.3, pitch: 0.3, distance: 11, lift: 1.2, ahead: 9, toward: 0, fov: 42 };

// Under the page's ending the camera draws back from the last stop, so the parked rover, the
// survey stakes and Earth all fit beside the closing text.
export const ending: { framing: Framing; tall: Framing } = {
  framing: { yaw: 0.42, pitch: 0.2, distance: 17, lift: 3.4, ahead: 14, toward: -1, fov: 44 },
  tall: { ...endingTall, lift: 5.4 }
};

// The launch storyboard (docs/09-JOURNEY-PLAN.md, section 2b), as fractions of the
// launch-to-Moon drive. Every beat is a pure function of this fraction, so scrolling back
// rewinds the whole flight, cuts included.
export const flight = {
  boarded: 0.08, // the rover is inside the rocket
  ignited: 0.15, // full thrust, lift-off
  cloudsIn: 0.4, // whiteout starts building
  toSpace: 0.46, // cut 1, at the whiteout's peak
  cloudsOut: 0.52,
  toMoon: 0.82, // cut 2, matched on the Moon's grey surface
  landed: 0.93,
  ascentHeight: 900, // metres the rocket climbs before the cut
  cloudDeck: 720
};

// The odometer: kilometres per metre of road on the ground, then low orbit, then the Moon.
export const odometer = { perMetre: 0.03, orbit: 420, moon: 384_400 };
