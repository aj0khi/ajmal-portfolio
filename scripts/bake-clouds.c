// Bakes the sky's clouds: a field of fair-weather cumulus, ray-marched once from the ground and saved as one strip,
// 180 degrees round by 30 degrees up, that wraps. The channels are not a picture but how the cloud takes light:
//   R  lit from the right     G  lit from the left     B  lit by the open sky above     A  how solid it is
// so sky.ts can light the same clouds from wherever the sun is, at any hour.
//   gcc -O3 -march=native -ffast-math -fopenmp scripts/bake-clouds.c -o /tmp/bake-clouds -lm && /tmp/bake-clouds 4096 640 /tmp/clouds.raw
//   node -e "const s=require('sharp');s(require('fs').readFileSync('/tmp/clouds.raw'),{raw:{width:4096,height:640,channels:4}}).webp({quality:82,alphaQuality:88,effort:6}).toFile('public/journey/clouds.webp')"
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define N 128
#define TAU 6.28318530718f
static float worley[N][N][N], billow[N][N][N];
static unsigned seed = 20261229u;
static float rnd(void) { seed ^= seed << 13; seed ^= seed >> 17; seed ^= seed << 5; return (seed & 0xffffff) / 16777216.0f; }
static float clampf(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
static float ease(float a, float b, float x) { float t = clampf((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }

// Tiling cell noise, 1 at a cell's heart and 0 between cells.
static void cells(int g, float weight, float out[N][N][N]) {
  float (*p)[3] = malloc(sizeof(float) * 3 * g * g * g); for (int i = 0; i < g * g * g; i++) for (int k = 0; k < 3; k++) p[i][k] = rnd();
  #pragma omp parallel for
  for (int z = 0; z < N; z++) for (int y = 0; y < N; y++) for (int x = 0; x < N; x++) {
    float fx = (float)x * g / N, fy = (float)y * g / N, fz = (float)z * g / N; int cx = fx, cy = fy, cz = fz; float best = 9;
    for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      int ax = (cx + i + g) % g, ay = (cy + j + g) % g, az = (cz + k + g) % g; float *q = p[(az * g + ay) * g + ax]; float dx = cx + i + q[0] - fx, dy = cy + j + q[1] - fy, dz = cz + k + q[2] - fz; float d = dx * dx + dy * dy + dz * dz; if (d < best) best = d; }
    out[z][y][x] += weight * (1 - clampf(sqrtf(best), 0, 1)); }
  free(p);
}
static float look(float v[N][N][N], float x, float y, float z) {
  x -= floorf(x / N) * N; y -= floorf(y / N) * N; z -= floorf(z / N) * N; int a = x, b = y, c = z; float u = x - a, t = y - b, s = z - c; a &= N - 1; b &= N - 1; c &= N - 1; int a1 = (a + 1) & (N - 1), b1 = (b + 1) & (N - 1), c1 = (c + 1) & (N - 1);
  #define M(p, q, w) ((p) + ((q) - (p)) * (w))
  return M(M(M(v[c][b][a], v[c][b][a1], u), M(v[c][b1][a], v[c][b1][a1], u), t), M(M(v[c1][b][a], v[c1][b][a1], u), M(v[c1][b1][a], v[c1][b1][a1], u), t), s);
}

#define BASE 1150.0f
typedef struct { float x, z, r, reach, tall, cos_, sin_, squash, shift, tx[7], tz[7], th[7], tw[7]; int towers; } Cloud;
static Cloud clouds[1200]; static int nClouds = 0;

static void heap(float bearing, float away, float R, float tall) {
  Cloud *c = &clouds[nClouds++]; c->x = cosf(bearing) * away; c->z = sinf(bearing) * away; c->r = R; c->tall = tall; c->squash = 0.5f + rnd() * 0.35f; c->shift = rnd() * N; float turn = rnd() * TAU; c->cos_ = cosf(turn); c->sin_ = sinf(turn);
  // Several domes, wide and narrow, rise out of one flat-bottomed heap, which is what stops it looking like a loaf.
  c->towers = 4 + (int)(rnd() * 3.9f); for (int k = 0; k < c->towers; k++) { float a = rnd() * TAU, d = k ? 0.18f + rnd() * 0.62f : rnd() * 0.25f; c->tx[k] = cosf(a) * d; c->tz[k] = sinf(a) * d; c->th[k] = (k ? 0.35f + rnd() * 0.55f : 1) * (1 - 0.3f * d); c->tw[k] = 0.24f + rnd() * 0.34f; }
  c->reach = sqrtf(R * R * 1.35f + tall * tall * 0.75f);
}

static float density(const Cloud *c, float x, float y, float z, int fine) {
  float up = y - BASE; if (up < -90 || up > c->tall * 1.5f) return 0; float dx = (x - c->x) / c->r, dz = (z - c->z) / c->r; float u = dx * c->cos_ + dz * c->sin_, v = (dz * c->cos_ - dx * c->sin_) / c->squash; float rho = sqrtf(u * u + v * v); if (rho > 1.15f) return 0;
  // The envelope: how far this spot is below the top of the heap, and in from its rim.
  float top = 0.24f * (1 - 0.6f * rho * rho); for (int k = 0; k < c->towers; k++) { float ex = u - c->tx[k], ez = v - c->tz[k]; float q = 1 - (ex * ex + ez * ez) / (c->tw[k] * c->tw[k]); if (q > 0) { float h = c->th[k] * sqrtf(q); if (h > top) top = h; } }
  float inside = fminf((top * c->tall - up) / (c->tall * 0.42f), (1 - rho) * 2.6f); if (inside < -0.55f) return 0; if (inside > 1.4f) inside = 1.4f;
  // Cauliflower: rounded swellings on swellings, four sizes of them, with creases between.
  float k = N / (c->r * 2.1f), s = c->shift; float n = look(billow, x * k + s, y * k, z * k); float m = look(worley, x * k * 1.35f, y * k * 1.35f + s, z * k * 1.35f); float swell = n * 0.62f + m * 0.38f; if (fine) swell = swell * 0.8f + 0.2f * look(worley, x * k * 4.3f, y * k * 4.3f + 7, z * k * 4.3f + s);
  float d = ease(0.0f, 0.34f, inside + (swell - 0.62f) * 1.7f); float floor_ = -20 + (n - 0.5f) * 110; return d * ease(floor_ - 40, floor_ + 90, up);
}
static float through(const Cloud *c, float x, float y, float z, float lx, float ly, float lz) {
  float sum = 0, t = 0, step = c->r * 0.03f; for (int i = 0; i < 7; i++) { t += step * 0.5f; sum += density(c, x + lx * t, y + ly * t, z + lz * t, i < 3) * step; t += step * 0.5f; step *= 1.62f; } return sum;
}
// Light that has bounced about inside: some goes straight, more finds its way through sideways.
static float glow(float tau) { return 0.56f * expf(-tau) + 0.27f * expf(-tau * 0.26f) + 0.19f * expf(-tau * 0.06f); }

int main(int argc, char **argv) {
  int W = atoi(argv[1]), H = atoi(argv[2]);
  cells(5, 0.55f, billow); cells(11, 0.29f, billow); cells(23, 0.16f, billow); cells(9, 0.5f, worley); cells(20, 0.32f, worley); cells(43, 0.18f, worley);
  for (int k = 0; k < 2; k++) { float (*v)[N][N] = k ? worley : billow; float lo = 9, hi = -9; for (int i = 0; i < N * N * N; i++) { float a = (&v[0][0][0])[i]; if (a < lo) lo = a; if (a > hi) hi = a; } for (int i = 0; i < N * N * N; i++) { float *a = &(&v[0][0][0])[i]; *a = clampf((*a - lo) / (hi - lo) * 1.25f - 0.12f, 0, 1); } }
  // A few big heaps near enough to see into, more in the middle distance, and a long tail of small ones down to the horizon.
  const struct { int n; float near, far, small, big, tall; } ranks[] = { { 4, 5200, 7200, 900, 1500, 0.8f }, { 9, 8200, 13500, 900, 2300, 0.72f }, { 20, 14500, 26000, 1100, 3000, 0.62f }, { 46, 27000, 60000, 1300, 3600, 0.5f } };
  for (int k = 0; k < 4; k++) for (int i = 0; i < ranks[k].n; i++) { float b = (i + 0.15f + rnd() * 0.7f) / ranks[k].n * TAU / 2, d = ranks[k].near + (ranks[k].far - ranks[k].near) * rnd(), R = ranks[k].small + (ranks[k].big - ranks[k].small) * powf(rnd(), 1.4f), h = R * ranks[k].tall * (0.55f + rnd() * 0.75f); unsigned keep = seed; for (int w = -1; w <= 1; w++) { seed = keep; heap(b + w * TAU / 2, d, R, h); } }
  // `heap` draws the same shape each time but not turned with it; a half-turn apart is never in one view.
  unsigned char *out = calloc(W * H, 4); int done = 0;
  #pragma omp parallel for schedule(dynamic, 8)
  for (int px = 0; px < W; px++) {
    float az = (px + 0.5f) / W * TAU / 2; float cx = cosf(az), cz = sinf(az); float rx = -cz, rz = cx; // to the right of someone looking along (cx, cz), with z toward them
    for (int py = 0; py < H; py++) {
      float el = (py + 0.5f) / H * 30 * TAU / 360; float dx = cx * cosf(el), dy = sinf(el), dz = cz * cosf(el); float T = 1, C[3] = { 0, 0, 0 };
      // Which heaps this ray meets, nearest first.
      struct { float a, b; int c; } hit[64]; int n = 0; for (int i = 0; i < nClouds && n < 64; i++) { const Cloud *c = &clouds[i]; float cy = BASE + c->tall * 0.42f, b = c->x * dx + cy * dy + c->z * dz; if (b < 0) continue; float q = c->x * c->x + cy * cy + c->z * c->z - b * b, r2 = c->reach * c->reach; if (q > r2) continue; float s = sqrtf(r2 - q); int j = n++; while (j > 0 && hit[j - 1].a > b - s) { hit[j] = hit[j - 1]; j--; } hit[j].a = b - s; hit[j].b = b + s; hit[j].c = i; }
      for (int h = 0; h < n && T > 0.01f; h++) { const Cloud *c = &clouds[hit[h].c]; float step = c->r * 0.02f; float thick = 17.0f / c->r; float jig = (float)((px * 1973 + py * 9277) % 1024) / 1024;
        for (float t = hit[h].a + step * jig; t < hit[h].b && T > 0.01f; t += step) { float x = dx * t, y = dy * t, z = dz * t; float d = density(c, x, y, z, 1); if (d < 0.004f) continue; float a = 1 - expf(-d * thick * step);
          const float up = 0.5736f, side = 0.8192f; // the sun 35 degrees up
          float R = glow(through(c, x, y, z, rx * side, up, rz * side) * thick * 0.62f), G = glow(through(c, x, y, z, -rx * side, up, -rz * side) * thick * 0.62f), B = glow(through(c, x, y, z, 0, 1, 0) * thick * 0.3f);
          C[0] += T * a * R; C[1] += T * a * G; C[2] += T * a * B; T *= 1 - a; } }
      float A = 1 - T; unsigned char *o = out + ((H - 1 - py) * W + px) * 4; for (int k = 0; k < 3; k++) o[k] = (unsigned char)(clampf(A > 0.003f ? C[k] / A : 0.75f, 0, 1) * 255 + 0.5f); o[3] = (unsigned char)(clampf(A * 1.01f, 0, 1) * 255 + 0.5f);
    }
    #pragma omp critical
    { if (++done % 256 == 0) { fprintf(stderr, "%d/%d ", done, W); } }
  }
  FILE *f = fopen(argv[3], "wb"); fwrite(out, 4, (size_t)W * H, f); fclose(f); fprintf(stderr, "\n"); return 0;
}
