// Surface detail drawn on canvases at load, so the world ships no image files of its own:
// the rover's solar cells and gold foil, house siding and shingles, campus brick, asphalt.
// Each returns its own repeating texture (sharing one drawn canvas), so callers can set
// `repeat` to their surface's size without changing anyone else's.
import * as THREE from 'three';
import { seeded } from '../util';

const cache = new Map<string, THREE.CanvasTexture>();

function canvasTexture(key: string, size: [number, number], draw: (c: CanvasRenderingContext2D, w: number, h: number, random: () => number) => void, colour = true) {
  const hit = cache.get(key);
  if (hit) return hit.clone();
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = size;
  draw(canvas.getContext('2d')!, size[0], size[1], seeded(key.length * 97 + size[0]));
  const texture = new THREE.CanvasTexture(canvas);
  // Colour maps are sRGB; height data (bump maps) must be read as plain numbers.
  texture.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  cache.set(key, texture);
  return texture.clone();
}

// Speckle: fine noise that keeps flat colour from reading as plastic.
function speckle(c: CanvasRenderingContext2D, w: number, h: number, random: () => number, amount: number, alpha: number) {
  for (let i = 0; i < amount; i += 1) {
    const shade = random() > 0.5 ? 255 : 0;
    c.fillStyle = `rgba(${shade},${shade},${shade},${random() * alpha})`;
    c.fillRect(random() * w, random() * h, 1 + random() * 2, 1 + random() * 2);
  }
}

// Solar cells: a grid of dark blue cells with silver bus lines.
export const solarCells = () => canvasTexture('solar', [512, 512], (c, w, h, random) => {
  c.fillStyle = '#c9ccd2';
  c.fillRect(0, 0, w, h);
  const cell = w / 8;
  for (let y = 0; y < 8; y += 1) for (let x = 0; x < 8; x += 1) {
    const tone = 22 + random() * 10;
    c.fillStyle = `rgb(${tone},${tone + 12},${tone + 42})`;
    c.fillRect(x * cell + 3, y * cell + 3, cell - 6, cell - 6);
    c.strokeStyle = 'rgba(170,180,200,0.35)';
    c.lineWidth = 1;
    for (let line = 1; line < 4; line += 1) { c.beginPath(); c.moveTo(x * cell + 3, y * cell + (cell * line) / 4); c.lineTo(x * cell + cell - 3, y * cell + (cell * line) / 4); c.stroke(); }
  }
});

// Gold foil: crinkled multilayer insulation, bright and dark creases.
export const foil = () => canvasTexture('foil', [512, 256], (c, w, h, random) => {
  const gradient = c.createLinearGradient(0, 0, w, h);
  gradient.addColorStop(0, '#d9a74a'); gradient.addColorStop(0.5, '#f0c96e'); gradient.addColorStop(1, '#b8862e');
  c.fillStyle = gradient;
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 140; i += 1) {
    const x = random() * w; const y = random() * h; const len = 20 + random() * 70; const a = random() * Math.PI;
    c.strokeStyle = random() > 0.5 ? 'rgba(255,240,190,0.5)' : 'rgba(90,60,15,0.35)';
    c.lineWidth = 1 + random() * 2;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); c.stroke();
  }
});

// Lap siding: horizontal boards with a shadow line under each.
export const siding = (colour: string) => canvasTexture(`siding${colour}`, [256, 256], (c, w, h, random) => {
  c.fillStyle = colour;
  c.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 32) {
    c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(0, y + 28, w, 4);
    c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(0, y, w, 3);
  }
  speckle(c, w, h, random, 1600, 0.05);
});

// Asphalt shingles: staggered tabs in a dark grey with tone variation.
export const shingles = () => canvasTexture('shingles', [256, 256], (c, w, h, random) => {
  c.fillStyle = '#2f3036';
  c.fillRect(0, 0, w, h);
  for (let row = 0; row < 8; row += 1) {
    for (let x = (row % 2) * 16 - 16; x < w; x += 32) {
      const tone = 38 + random() * 22;
      c.fillStyle = `rgb(${tone},${tone},${tone + 6})`;
      c.fillRect(x + 1, row * 32 + 1, 30, 30);
    }
    c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(0, row * 32 + 29, w, 3);
  }
  speckle(c, w, h, random, 2500, 0.12);
});

// Brick: running bond with mortar joints and per-brick colour variation.
export const brick = (base = '#9a4a3a') => canvasTexture(`brick${base}`, [256, 256], (c, w, h, random) => {
  c.fillStyle = '#c9bfae';
  c.fillRect(0, 0, w, h);
  const colour = new THREE.Color(base);
  for (let row = 0; row < 16; row += 1) {
    for (let x = (row % 2) * 16 - 16; x < w; x += 32) {
      const shade = colour.clone().offsetHSL((random() - 0.5) * 0.03, 0, (random() - 0.5) * 0.12);
      c.fillStyle = `#${shade.getHexString()}`;
      c.fillRect(x + 1, row * 16 + 1, 30, 14);
    }
  }
  speckle(c, w, h, random, 2000, 0.1);
});

// Asphalt: dark aggregate with lighter patches and a few cracks.
export const asphalt = () => canvasTexture('asphalt', [512, 512], (c, w, h, random) => {
  c.fillStyle = '#2b2c31';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 14; i += 1) {
    c.fillStyle = `rgba(${random() > 0.5 ? '70,70,76' : '20,20,24'},${0.15 + random() * 0.2})`;
    c.beginPath(); c.ellipse(random() * w, random() * h, 30 + random() * 90, 20 + random() * 60, random() * 3, 0, Math.PI * 2); c.fill();
  }
  speckle(c, w, h, random, 9000, 0.18);
  c.strokeStyle = 'rgba(10,10,12,0.6)';
  for (let i = 0; i < 6; i += 1) {
    let x = random() * w; let y = random() * h;
    c.lineWidth = 1 + random();
    c.beginPath(); c.moveTo(x, y);
    for (let s = 0; s < 8; s += 1) { x += (random() - 0.5) * 40; y += (random() - 0.3) * 30; c.lineTo(x, y); }
    c.stroke();
  }
});

// Concrete: pale with soft blotches and form-panel lines.
export const concrete = () => canvasTexture('concrete', [256, 256], (c, w, h, random) => {
  c.fillStyle = '#a9a49a';
  c.fillRect(0, 0, w, h);
  // Soft stains, feathered so they read as weathering rather than drawn circles.
  for (let i = 0; i < 20; i += 1) {
    const x = random() * w; const y = random() * h; const r = 20 + random() * 60;
    const tone = random() > 0.5 ? '255,255,255' : '0,0,0';
    const stain = c.createRadialGradient(x, y, 0, x, y, r);
    stain.addColorStop(0, `rgba(${tone},${0.03 + random() * 0.05})`);
    stain.addColorStop(1, `rgba(${tone},0)`);
    c.fillStyle = stain;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Panel seams and the form-tie holes cast concrete keeps, two rows of three.
  c.strokeStyle = 'rgba(0,0,0,0.14)';
  c.strokeRect(0.5, 0.5, w - 1, h - 1);
  c.fillStyle = 'rgba(40,38,34,0.45)';
  for (const y of [h * 0.25, h * 0.75]) for (const x of [w / 6, w / 2, (w * 5) / 6]) { c.beginPath(); c.arc(x, y, 3, 0, Math.PI * 2); c.fill(); }
  speckle(c, w, h, random, 2500, 0.08);
});

// River water: long pale streaks along the flow, used as a bump map and slid downstream.
export const ripples = () => canvasTexture('ripples', [512, 256], (c, w, h, random) => {
  c.fillStyle = '#808080';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i += 1) {
    const x = random() * w; const y = random() * h; const len = 30 + random() * 120;
    c.strokeStyle = `rgba(${random() > 0.5 ? '255,255,255' : '0,0,0'},${0.08 + random() * 0.18})`;
    c.lineWidth = 1 + random() * 2.5;
    c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(x + len * 0.3, y - 3, x + len * 0.7, y + 3, x + len, y); c.stroke();
  }
}, false);

// A curtain wall: glass panes between aluminium mullions, the sky reflected in most of them and
// a few lit from inside. Used as both colour and glow, so the lit panes shine before sunrise.
export const curtainWall = () => canvasTexture('curtain', [512, 256], (c, w, h, random) => {
  c.fillStyle = '#aeb5bd';
  c.fillRect(0, 0, w, h);
  const columns = 8; const rows = 3; const pw = w / columns; const ph = h / rows;
  for (let y = 0; y < rows; y += 1) for (let x = 0; x < columns; x += 1) {
    const lit = random() < 0.22;
    const pane = c.createLinearGradient(0, y * ph, 0, (y + 1) * ph);
    if (lit) { pane.addColorStop(0, '#ffe3b0'); pane.addColorStop(1, '#f2b866'); }
    else { pane.addColorStop(0, '#7f9cb8'); pane.addColorStop(0.55, '#2c3f55'); pane.addColorStop(1, '#1b2735'); }
    c.fillStyle = pane;
    c.fillRect(x * pw + 4, y * ph + 4, pw - 8, ph - 8);
    // A diagonal sheen, so the glass reads as glass and not paint.
    if (!lit) { c.fillStyle = 'rgba(255,255,255,0.08)'; c.beginPath(); c.moveTo(x * pw + 4, y * ph + ph * 0.7); c.lineTo(x * pw + pw * 0.55, y * ph + 4); c.lineTo(x * pw + pw * 0.75, y * ph + 4); c.lineTo(x * pw + 4, y * ph + ph - 4); c.fill(); }
  }
  speckle(c, w, h, random, 400, 0.08);
});

// Corrugated sheet metal: vertical ribs with light on one flank, a few weathering streaks.
export const corrugated = () => canvasTexture('corrugated', [256, 256], (c, w, h, random) => {
  for (let x = 0; x < w; x += 16) {
    const rib = c.createLinearGradient(x, 0, x + 16, 0);
    rib.addColorStop(0, '#6f747a'); rib.addColorStop(0.35, '#b9bec4'); rib.addColorStop(0.65, '#9298a0'); rib.addColorStop(1, '#5d6268');
    c.fillStyle = rib;
    c.fillRect(x, 0, 16, h);
  }
  for (let i = 0; i < 6; i += 1) {
    const x = random() * w; const streak = c.createLinearGradient(0, 0, 0, h * (0.3 + random() * 0.5));
    streak.addColorStop(0, 'rgba(120,80,50,0.25)'); streak.addColorStop(1, 'rgba(120,80,50,0)');
    c.fillStyle = streak;
    c.fillRect(x, 0, 3 + random() * 5, h);
  }
  speckle(c, w, h, random, 500, 0.12);
});

// Hazard stripes: yellow and black at 45 degrees, scuffed, for the dock's edge bumper.
export const hazardStripes = () => canvasTexture('hazard', [512, 64], (c, w, h, random) => {
  c.fillStyle = '#f2c12e';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#1d1d20';
  for (let x = -h; x < w + h; x += 48) { c.beginPath(); c.moveTo(x, h); c.lineTo(x + 24, h); c.lineTo(x + 24 + h, 0); c.lineTo(x + h, 0); c.fill(); }
  speckle(c, w, h, random, 600, 0.25);
});

// Ground detail: near-white with darker blades and soil flecks, multiplied over the terrain's
// own colours, so up close the grass has grain instead of flat paint. Also its bump map.
export const groundDetail = () => canvasTexture('ground', [256, 256], (c, w, h, random) => {
  c.fillStyle = '#f2f2f2';
  c.fillRect(0, 0, w, h);
  // Soft patches of slightly darker ground.
  for (let i = 0; i < 18; i += 1) {
    const x = random() * w; const y = random() * h; const r = 20 + random() * 50;
    const patch = c.createRadialGradient(x, y, 0, x, y, r);
    patch.addColorStop(0, `rgba(60,50,30,${0.06 + random() * 0.06})`); patch.addColorStop(1, 'rgba(60,50,30,0)');
    c.fillStyle = patch;
    for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) c.fillRect(x - r + dx, y - r + dy, r * 2, r * 2); // wraps, so it tiles
  }
  // Blades: short strokes, mostly upright.
  for (let i = 0; i < 2600; i += 1) {
    const x = random() * w; const y = random() * h; const len = 2 + random() * 5; const lean = (random() - 0.5) * 2;
    c.strokeStyle = random() > 0.35 ? `rgba(20,30,10,${0.12 + random() * 0.2})` : `rgba(255,255,230,${0.15 + random() * 0.2})`;
    c.lineWidth = 1;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + lean, y - len); c.stroke();
  }
  speckle(c, w, h, random, 1200, 0.18);
});

// Gravel for the road's shoulders: grey stones of mixed size on dusty ground.
export const gravel = () => canvasTexture('gravel', [256, 256], (c, w, h, random) => {
  c.fillStyle = '#8c857a';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 1400; i += 1) {
    const shade = 90 + random() * 110; const r = 0.8 + random() ** 2 * 3.5;
    c.fillStyle = `rgb(${shade},${shade - 4},${shade - 10})`;
    c.beginPath(); c.ellipse(random() * w, random() * h, r, r * (0.6 + random() * 0.4), random() * Math.PI, 0, Math.PI * 2); c.fill();
  }
  speckle(c, w, h, random, 800, 0.2);
});

// Draws at every tile edge a shape crosses, so repeating textures have no seams.
function wrapped(w: number, h: number, x: number, y: number, r: number, draw: (x: number, y: number) => void) {
  for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) {
    if (x + dx + r > 0 && x + dx - r < w && y + dy + r > 0 && y + dy - r < h) draw(x + dx, y + dy);
  }
}

// Weathered sandstone: thin bedding lines, blotches and grit, multiplied over the rock's colour.
export const sandstone = () => canvasTexture('sandstone', [512, 512], (c, w, h, random) => {
  c.fillStyle = '#ebe7e1';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 46; i += 1) {
    const x = random() * w; const y = random() * h; const r = 30 + random() * 90; const tone = random() > 0.55 ? '255,250,240' : '70,40,25';
    wrapped(w, h, x, y, r, (px, py) => {
      const blot = c.createRadialGradient(px, py, 0, px, py, r);
      blot.addColorStop(0, `rgba(${tone},0.13)`); blot.addColorStop(1, `rgba(${tone},0)`);
      c.fillStyle = blot;
      c.fillRect(px - r, py - r, r * 2, r * 2);
    });
  }
  // Bedding: broken, slightly wandering lines, with a lit lip under some of them.
  for (let i = 0; i < 120; i += 1) {
    const x = random() * w; const y = random() * h; const len = 30 + random() * 130; const sag = (random() - 0.5) * 8; const dark = 0.08 + random() * 0.2;
    c.lineWidth = 0.8 + random() * 2;
    wrapped(w, h, x + len / 2, y, len, (px, py) => {
      const left = px - len / 2;
      c.strokeStyle = `rgba(60,32,20,${dark})`;
      c.beginPath(); c.moveTo(left, py); c.quadraticCurveTo(px, py + sag, left + len, py); c.stroke();
      c.strokeStyle = 'rgba(255,246,230,0.16)';
      c.beginPath(); c.moveTo(left, py + 2); c.quadraticCurveTo(px, py + sag + 2, left + len, py + 2); c.stroke();
    });
  }
  speckle(c, w, h, random, 9000, 0.13);
});

// The badlands' rock layers from the ground up (36 m a tile): many thin sandstone beds that
// drift between ochre, rust and cream, with a few dark seams. Edges are soft, like worn rock.
export const strata = () => canvasTexture('strata', [4, 512], (c, w, h, random) => {
  const from = new THREE.Color('#b0704a'); const cream = new THREE.Color('#d8b48c'); const rust = new THREE.Color('#96523a'); const bed = new THREE.Color();
  let y = 0;
  while (y < h) {
    const thick = 5 + random() ** 2 * 34; const lean = random();
    bed.copy(from).lerp(lean > 0.5 ? cream : rust, Math.abs(lean - 0.5) * 1.5).offsetHSL(0, 0, (random() - 0.5) * 0.05);
    c.fillStyle = `#${bed.getHexString()}`;
    c.fillRect(0, y, w, thick + 1);
    if (random() < 0.16) { c.fillStyle = 'rgba(82,50,42,0.6)'; c.fillRect(0, y, w, 2 + random() * 3); }
    y += thick;
  }
  c.filter = 'blur(1.5px)';
  c.drawImage(c.canvas, 0, 0);
  c.filter = 'none';
});

// Lunar regolith's colour: nearly even grey dust with soft mottling and fine grit. The small
// craters are relief, not paint: see regolithRelief.
export const regolith = () => canvasTexture('regolith', [512, 512], (c, w, h, random) => {
  c.fillStyle = '#dedcd8';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i += 1) {
    const x = random() * w; const y = random() * h; const r = 30 + random() * 80; const tone = random() > 0.5 ? '255,255,255' : '40,38,36';
    wrapped(w, h, x, y, r, (px, py) => {
      const blot = c.createRadialGradient(px, py, 0, px, py, r);
      blot.addColorStop(0, `rgba(${tone},0.1)`); blot.addColorStop(1, `rgba(${tone},0)`);
      c.fillStyle = blot;
      c.fillRect(px - r, py - r, r * 2, r * 2);
    });
  }
  speckle(c, w, h, random, 14000, 0.16);
});

// The regolith's height, for a bump map: overlapping small craters, each a bowl inside a raised
// rim, so the low sun lights one wall and shades the other whichever way it swings.
export const regolithRelief = () => canvasTexture('regolith-relief', [512, 512], (c, w, h, random) => {
  c.fillStyle = '#808080';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 230; i += 1) {
    const x = random() * w; const y = random() * h; const r = 3 + random() ** 4 * 38; const deep = 0.25 + random() * 0.45;
    wrapped(w, h, x, y, r * 1.5, (px, py) => {
      const bowl = c.createRadialGradient(px, py, 0, px, py, r * 1.5);
      bowl.addColorStop(0, `rgba(0,0,0,${deep})`); bowl.addColorStop(0.35, `rgba(0,0,0,${deep * 0.75})`); bowl.addColorStop(0.6, 'rgba(128,128,128,0)');
      bowl.addColorStop(0.68, `rgba(255,255,255,${deep * 0.5})`); bowl.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = bowl;
      c.beginPath(); c.arc(px, py, r * 1.5, 0, Math.PI * 2); c.fill();
    });
  }
  speckle(c, w, h, random, 5000, 0.12);
}, false);

/** The mural on the loading dock's end wall: the drive in five flat colours, sun, peaks, foothills and the road up to them. */
export const muralTexture = () => canvasTexture('mural', [1280, 880], (c, w, h, random) => {
  const fill = (colour: string, points: [number, number][]) => { c.fillStyle = colour; c.beginPath(); points.forEach(([x, y], i) => (i ? c.lineTo(x * w, y * h) : c.moveTo(x * w, y * h))); c.closePath(); c.fill(); };
  ['#1d3566', '#28508a', '#3f7ea6', '#7fb3bd', '#efd5a0'].forEach((colour, i) => { c.fillStyle = colour; c.fillRect(0, h * [0, 0.13, 0.25, 0.37, 0.48][i], w, h); });
  c.fillStyle = '#f0a24a'; c.beginPath(); c.arc(w * 0.68, h * 0.44, h * 0.21, 0, 7); c.fill(); c.fillStyle = '#f6c778'; c.beginPath(); c.arc(w * 0.68, h * 0.44, h * 0.15, 0, 7); c.fill();
  // Each peak: a lit face, a shaded face, and snow on both.
  ([[0.16, 0.2, 0.24], [0.5, 0.27, 0.2], [0.86, 0.24, 0.23], [0.33, 0.12, 0.25]] as const).forEach(([x, top, half]) => {
    fill('#e9dcc4', [[x, top], [x - half, 0.74], [x + half * 0.12, 0.74], [x + half * 0.2, 0.5], [x - 0.02, 0.36]]); fill('#40597f', [[x, top], [x - 0.02, 0.36], [x + half * 0.2, 0.5], [x + half * 0.12, 0.74], [x + half, 0.74]]);
    fill('#fdf9ef', [[x, top], [x - half * 0.36, top + 0.2], [x - half * 0.2, top + 0.17], [x - half * 0.12, top + 0.23], [x - 0.012, top + 0.15]]); fill('#a9c2d8', [[x, top], [x - 0.012, top + 0.15], [x + half * 0.13, top + 0.21], [x + half * 0.2, top + 0.15], [x + half * 0.34, top + 0.19]]);
  });
  const hill = (colour: string, at: number, size: number, shift: number) => { c.fillStyle = colour; c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 8) c.lineTo(x, h * (at - size * Math.sin((x / w) * 5.2 + shift))); c.lineTo(w, h); c.fill(); };
  hill('#2f6f63', 0.7, 0.045, 0.4); hill('#5d9a5c', 0.78, 0.05, 2.2); hill('#d9743f', 0.89, 0.045, 4);
  // The road, narrowing as it goes.
  c.fillStyle = '#26304a'; c.beginPath(); const mid = (t: number) => 0.44 + Math.sin(t * 5.4 + 0.4) * 0.17 * (1 - t * 0.85); for (let t = 0; t <= 1; t += 0.02) c.lineTo((mid(t) - 0.085 * (1 - t) ** 1.4 - 0.003) * w, h * (1 - t * 0.29)); for (let t = 1; t >= 0; t -= 0.02) c.lineTo((mid(t) + 0.085 * (1 - t) ** 1.4 + 0.003) * w, h * (1 - t * 0.29)); c.fill();
  c.strokeStyle = '#f6c778'; for (let t = 0.02; t < 0.9; t += 0.09) { c.lineWidth = 9 * (1 - t) + 1; c.beginPath(); c.moveTo(mid(t) * w, h * (1 - t * 0.29)); c.lineTo(mid(t + 0.04) * w, h * (1 - (t + 0.04) * 0.29)); c.stroke(); }
  // It has been up a few winters: the concrete shows through in specks, and the joints are there.
  for (let i = 0; i < 2600; i += 1) { c.fillStyle = `rgba(214,208,196,${0.12 + random() * 0.4})`; const r = random() ** 5 * 5 + 0.6; c.fillRect(random() * w, random() * h, r, r); }
  c.fillStyle = 'rgba(20,26,40,0.28)'; [0.25, 0.5, 0.75].forEach((x) => c.fillRect(x * w - 1.5, 0, 3, h)); c.fillRect(0, h * 0.5 - 1.5, w, 3);
});
