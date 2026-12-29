// Every game on the trip, in road order: which stop it's at, and which build it comes from.
import type { StopId } from './journey';
export const games: { id: string; stop: StopId; title: string; from: string; action: string }[] = [
  { id: 'hoop', stop: 'home', title: 'Driveway shootaround', from: 'Off the clock', action: 'Shoot around' },
  { id: 'wash', stop: 'chinook', title: 'Rinse run', from: 'Chinook Clean', action: 'Wash it against the clock' },
  { id: 'comfort', stop: 'hvac', title: 'Hold it at 21', from: 'HVAC Express', action: 'Hold the house at 21°' },
  { id: 'keeper', stop: 'soccer', title: 'He’s reading you', from: 'Soccer Intelligence Lab', action: 'Beat the keeper who studies you' },
  { id: 'steady', stop: 'waybionic', title: 'Steady hands', from: 'WayBionic', action: 'Steer the arm by hand' },
  { id: 'tamper', stop: 'blackbox', title: 'Break in the chain', from: 'Physical AI BlackBox', action: 'Find the tampered block' },
  { id: 'teach', stop: 'lounge', title: 'Teach to Game', from: 'Teach to Game', action: 'Play a learner' },
  { id: 'aircade', stop: 'lounge', title: 'Tilt run', from: 'AIRCADE', action: 'Tilt run' },
  { id: 'proofly', stop: 'lounge', title: 'Proof reader', from: 'Proofly', action: 'Proof reader' },
  { id: 'edge', stop: 'lounge', title: 'Dig deeper', from: 'edge_case', action: 'Dig deeper' },
  { id: 'skip', stop: 'lake', title: 'Skip a stone', from: 'Off the clock', action: 'Skip a stone' },
  { id: 'bus', stop: 'garage', title: 'Right of way', from: 'Rover arm motors', action: 'Direct the CAN bus' },
  { id: 'slice', stop: 'mars', title: 'Rock cutter', from: 'Plasma blade preprint', action: 'Slice rocks with the blade' },
  { id: 'land', stop: 'southpoint', title: 'Land it yourself', from: 'SouthPoint', action: 'Land it yourself' },
  { id: 'craters', stop: 'southpoint', title: 'Crater run', from: 'Rover, low gravity', action: 'Race the craters' }
];
