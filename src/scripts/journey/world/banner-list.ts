// Who the street banners are for. Plain data, so the page can print each one's story too.
export interface BannerSpec {
  name: string;
  colour: string;
  mark: 'arm' | 'rover' | 'lock' | 'orbit' | 'code' | 'controller' | 'drop' | 'hvac';
  logo?: string;
  /** The logo already spells out the name, so the banner gives it the whole face. */
  logoHasName?: boolean;
}

export const banners: BannerSpec[] = [
  { name: 'WayBionic Robotics', colour: '#3b3266', mark: 'arm', logo: '/journey/logos/waybionic.webp' },
  { name: 'Schulich Space Rover Team', colour: '#8f2f24', mark: 'rover', logo: '/journey/logos/ssrt.webp' },
  { name: 'UCalgary Cybersecurity Club', colour: '#3a2d4c', mark: 'lock', logo: '/journey/logos/cybersecurity-club.webp' },
  { name: 'NASA Space Apps Calgary', colour: '#16204a', mark: 'orbit', logo: '/journey/logos/nasa-space-apps.webp', logoHasName: true },
  { name: 'Hack the Change', colour: '#1f5a5c', mark: 'code', logo: '/journey/logos/hack-the-change.webp' },
  { name: 'MRUHacks', colour: '#1d1b2e', mark: 'controller', logo: '/journey/logos/mruhacks.webp' },
  { name: 'Chinook Clean', colour: '#2c5f86', mark: 'drop' },
  { name: 'HVAC Express', colour: '#1f2328', mark: 'hvac', logo: '/journey/logos/hvac-express.webp', logoHasName: true }
];

