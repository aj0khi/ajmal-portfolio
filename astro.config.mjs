import { defineConfig, fontProviders } from 'astro/config';

// Fonts are downloaded from Google at build time and served from the site itself, so the first
// paint never waits on a third-party stylesheet. Latin only; just the weights the page uses.
const google = fontProviders.google();
const font = (name, cssVariable, weights, fallbacks, styles = ['normal']) =>
  ({ provider: google, name, cssVariable, weights, styles, subsets: ['latin'], fallbacks });

export default defineConfig({
  output: 'static',
  fonts: [
    font('Big Shoulders', '--font-display', [700, 800], ['Arial Narrow', 'sans-serif']),
    font('Public Sans', '--font-sans', [400, 500, 600], ['system-ui', 'sans-serif'], ['normal', 'italic']),
    font('IBM Plex Mono', '--font-mono', [400, 500], ['ui-monospace', 'monospace'])
  ],
  // The journey used to live at /journey/ and the old desktop at /os; both now land on the homepage.
  redirects: {
    '/journey': '/',
    '/os': '/'
  }
});
