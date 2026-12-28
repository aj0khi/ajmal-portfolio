export interface Paint { name: string; colour: string; metal?: boolean; swatch: string }
/** The garage's paint shop. Gold has to be earned: see `rocks` in keep.ts. */
export const paints: Record<string, Paint> = {
  bone: { name: 'Factory bone', colour: '', swatch: '#e9e5db' },
  red: { name: 'Signal red', colour: '#c4271f', swatch: '#d8342c' },
  chinook: { name: 'Chinook blue', colour: '#2f7fc0', swatch: '#3d8fd0' },
  violet: { name: 'WayBionic violet', colour: '#5a43b8', swatch: '#6d55cf' },
  lime: { name: 'Hazard lime', colour: '#9bd11f', swatch: '#a8dd2c' },
  black: { name: 'Night black', colour: '#15171c', swatch: '#23262e' },
  gold: { name: 'Solid gold', colour: '#ffb52e', metal: true, swatch: 'linear-gradient(135deg,#ffe9a3,#e09a18 55%,#fff0b8)' }
};
