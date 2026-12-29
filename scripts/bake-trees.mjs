// Photographs the full trees into the flat pictures that stand in for them far from the road
// (public/journey/foliage/<kind>-far.webp). Re-run after changing a tree in world/foliage.ts.
//
//   npm run dev                                   # in another terminal
//   PLAYWRIGHT=/path/to/playwright/index.mjs node scripts/bake-trees.mjs
//
// CHROMIUM may point at a browser executable; sharp comes with Astro (see capture-journey.mjs).
import { fileURLToPath } from 'node:url';

const { default: sharp } = await import(process.env.SHARP ?? 'sharp');
const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
page.on('pageerror', (error) => console.log(error.message));
await page.route('**/bake', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>bake</title>' }));
await page.goto(`${process.env.SITE ?? 'http://localhost:4321/'}bake`);
for (const kind of ['spruce', 'broad']) {
  const data = await page.evaluate(async (name) => {
    const foliage = await import('/src/scripts/journey/world/foliage.ts');
    const THREE = await import('/scripts/three-for-bake.ts');
    const { width, height } = foliage.FAR[name];
    const { leaves, trunk } = name === 'spruce' ? foliage.spruceGeometry(5) : foliage.broadGeometry(3);
    const load = async (path) => { const map = await new THREE.TextureLoader().loadAsync(`/journey/foliage/${path}.webp`); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 8; return map; };
    const scene = new THREE.Scene();
    scene.add(new THREE.Mesh(leaves, new THREE.MeshBasicMaterial({ map: await load(name === 'spruce' ? 'spruce' : 'oak'), vertexColors: true, alphaTest: 0.35, side: THREE.DoubleSide })));
    scene.add(new THREE.Mesh(trunk, new THREE.MeshBasicMaterial({ map: await load(name === 'spruce' ? 'bark-pine' : 'bark-oak'), color: '#888' })));
    const camera = new THREE.OrthographicCamera(-width / 2, width / 2, height, 0, 0.1, 60);
    camera.position.z = 30;
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    renderer.setClearColor(0x000000, 0);
    renderer.setSize(1024, 2048, false);
    renderer.render(scene, camera);
    return renderer.domElement.toDataURL('image/png');
  }, kind);
  // Shrink to size, then bleed the leaf colour outward under the transparent parts, so the
  // edges don't pick up black as the picture is scaled down.
  const { data: px, info } = await sharp(Buffer.from(data.split(',')[1], 'base64')).resize(512, 1024).raw().toBuffer({ resolveWithObject: true });
  // Half-covered pixels come back from the canvas far too pale, which drew a light outline round every
  // distant tree: they take a solid neighbour's colour too.
  for (let i = 0; i < px.length; i += 4) if (px[i + 3] < 247) px[i] = px[i + 1] = px[i + 2] = 0;
  for (let pass = 0; pass < 24; pass += 1) {
    const from = Buffer.from(px);
    for (let y = 0; y < info.height; y += 1) for (let x = 0; x < info.width; x += 1) {
      const i = (y * info.width + x) * 4;
      if (from[i] + from[i + 1] + from[i + 2] > 0) continue;
      const sum = [0, 0, 0]; let n = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const u = x + dx; const v = y + dy; if (u < 0 || v < 0 || u >= info.width || v >= info.height) continue;
        const k = (v * info.width + u) * 4; if (from[k] + from[k + 1] + from[k + 2] === 0) continue;
        sum.forEach((_, c) => { sum[c] += from[k + c]; }); n += 1;
      }
      if (n) sum.forEach((value, c) => { px[i + c] = value / n; });
    }
  }
  const out = fileURLToPath(new URL(`../public/journey/foliage/${kind}-far.webp`, import.meta.url));
  await sharp(px, { raw: info }).webp({ quality: 86, alphaQuality: 95, exact: true }).toFile(out);
  console.log(out);
}
await browser.close();
