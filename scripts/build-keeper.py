"""Builds public/models/keeper.glb (needs numpy and scipy): an original goalkeeper, for the penalty game.

The body starts from MakeHuman's base mesh, shape targets, skeleton and weights (all CC0). The kit
is cut from the body itself: each garment is a copy of the skin under it, eased outward, relaxed
and creased. He isn't modelled on anyone.

  git clone --depth 1 https://github.com/makehumancommunity/makehuman.git
  python3 scripts/build-keeper.py path/to/makehuman/makehuman/data keeper-raw.glb
  npx @gltf-transform/cli meshopt keeper-raw.glb public/models/keeper.glb --level high --quantize-position 14 --quantize-normal 10
"""
import json, struct, sys
import numpy as np

DATA, OUT = sys.argv[1], sys.argv[2]

# ---------- The body ----------
verts, faces, group = [], [], ''
for line in open(f'{DATA}/3dobjs/base.obj'):
    p = line.split()
    if not p: continue
    if p[0] == 'v': verts.append([float(x) for x in p[1:4]])
    elif p[0] == 'g': group = p[1]
    elif p[0] == 'f': faces.append((group, [int(x.split('/')[0]) - 1 for x in p[1:]]))
V = np.array(verts)
def target(name, amount):
    for line in open(f'{DATA}/targets/macrodetails/{name}.target'):
        p = line.split()
        if len(p) == 4 and p[0].isdigit(): V[int(p[0])] += amount * np.array([float(x) for x in p[1:]])
for name, amount in [('caucasian-male-young', .4), ('african-male-young', .3), ('asian-male-young', .3),
                     ('universal-male-young-maxmuscle-averageweight', .62), ('universal-male-young-averagemuscle-averageweight', .38),
                     ('height/male-young-maxmuscle-averageweight-maxheight', .42), ('proportions/male-young-maxmuscle-averageweight-idealproportions', .8)]:
    target(name, amount)

rig = json.load(open(f'{DATA}/rigs/default.mhskel')); bones = rig['bones']
spot = {name: V[ids].mean(0) for name, ids in rig['joints'].items()}
# The full rig has 163 bones; a keeper in gloves and boots needs these.
KEEP = {'root': None, 'spine03': 'root', 'spine01': 'spine03', 'neck01': 'spine01', 'head': 'neck01'}
for s in 'LR':
    KEEP |= {f'clavicle.{s}': 'spine01', f'upperarm01.{s}': f'clavicle.{s}', f'lowerarm01.{s}': f'upperarm01.{s}', f'wrist.{s}': f'lowerarm01.{s}',
             f'upperleg01.{s}': 'root', f'lowerleg01.{s}': f'upperleg01.{s}', f'foot.{s}': f'lowerleg01.{s}'}
NAMES = list(KEEP)
def home(bone):
    while bone not in KEEP: bone = bones[bone]['parent']
    return NAMES.index(bone)
W = np.zeros((len(V), len(NAMES)))
for bone, pairs in json.load(open(f'{DATA}/rigs/default_weights.mhw'))['weights'].items():
    k = home(bone)
    for i, w in pairs: W[i, k] += w
W[W.sum(1) == 0, 0] = 1
W /= W.sum(1, keepdims=True)
joint = np.array([spot[bones[b]['head']] for b in NAMES])
at = lambda b: joint[NAMES.index(b)]
part = lambda *names: W[:, [NAMES.index(n) for n in names]].sum(1)

body = [f for g, f in faces if g == 'body']
used = np.zeros(len(V), bool); used[np.unique(np.concatenate(body))] = True

def normals(P, F):
    n = np.zeros_like(P); t = np.array([[f[0], f[i], f[i + 1]] for f in F for i in range(1, len(f) - 1)])
    c = np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]])
    for k in range(3): np.add.at(n, t[:, k], c)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)

rng = np.random.default_rng(8); lattice = rng.random((32, 32, 32))
def noise(p):
    i = np.floor(p).astype(int); f = p - i; f = f * f * (3 - 2 * f); out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = np.where(dx, f[:, 0], 1 - f[:, 0]) * np.where(dy, f[:, 1], 1 - f[:, 1]) * np.where(dz, f[:, 2], 1 - f[:, 2])
                out = out + w * lattice[(i[:, 0] + dx) % 32, (i[:, 1] + dy) % 32, (i[:, 2] + dz) % 32]
    return out * 2 - 1

def subdivide(P, X, F):
    """One Catmull-Clark-like split, carrying the weights X along (positions are relaxed after)."""
    P, X = list(P), list(X); mid = {}; out = []
    def between(a, b):
        k = (min(a, b), max(a, b))
        if k not in mid: mid[k] = len(P); P.append((P[a] + P[b]) / 2); X.append((X[a] + X[b]) / 2)
        return mid[k]
    for f in F:
        c = len(P); P.append(sum(P[i] for i in f) / len(f)); X.append(sum(X[i] for i in f) / len(f)); n = len(f)
        for i in range(n): out.append([f[i], between(f[i], f[(i + 1) % n]), c, between(f[i - 1], f[i])])
    return np.array(P), np.array(X), out

def relax(P, F, rounds, amount=.5, hold=None):
    """Smooths a surface; `hold` (0..1 per vertex) resists. Open edges only slide along themselves."""
    near = {}; edge = {}
    for f in F:
        for i in range(len(f)):
            a, b = f[i], f[(i + 1) % len(f)]; near.setdefault(a, set()).add(b); near.setdefault(b, set()).add(a); k = (min(a, b), max(a, b)); edge[k] = edge.get(k, 0) + 1
    rim = {}
    for (a, b), n in edge.items():
        if n == 1: rim.setdefault(a, set()).add(b); rim.setdefault(b, set()).add(a)
    rows, cols, vals = [], [], []
    for a in range(len(P)):
        around = rim.get(a) or near.get(a) or {a}
        for b in around: rows.append(a); cols.append(b); vals.append(1 / len(around))
    from scipy.sparse import csr_matrix
    M = csr_matrix((vals, (rows, cols)), shape=(len(P), len(P))); k = amount * (1 - (hold if hold is not None else np.zeros(len(P))))[:, None]
    for _ in range(rounds): P = P + (M @ P - P) * k
    return P

parts = []  # (material, positions, normals, weights, faces); colours are painted by the site's shader
def add(material, P, F, X): parts.append((material, P, normals(P, F), X, F))
def cut(choose):
    """The faces whose corners all pass, renumbered."""
    F = [f for f in body if all(choose[i] for i in f)]; ids = np.unique(np.concatenate(F)); new = -np.ones(len(V), int); new[ids] = range(len(ids))
    return ids, [[int(new[i]) for i in f] for f in F]

N = normals(V, body); y = V[:, 1]
arm = part(*[f'{b}.{s}' for b in ('upperarm01', 'lowerarm01', 'wrist') for s in 'LR']); hand = part('wrist.L', 'wrist.R'); leg = part(*[f'{b}.{s}' for b in ('upperleg01', 'lowerleg01', 'foot') for s in 'LR']); skull = part('head')
hip, knee, ankle, neck = at('upperleg01.L')[1], at('lowerleg01.L')[1], at('foot.L')[1], at('neck01')[1]
def along(i, a, b): d = b - a; return (i - a) @ d / (d @ d)
fore = np.where(V[:, 0] > 0, along(V, at('lowerarm01.L'), at('wrist.L')), along(V, at('lowerarm01.R'), at('wrist.R')))
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter
skin_tree = cKDTree(V[used])

def cover(P, gap=.05):
    """Nothing pokes through: push any point that sank back out past the skin."""
    _, k = skin_tree.query(P); near = np.where(used)[0][k]; return P + N[near] * np.maximum(0, gap - ((P - V[near]) * N[near]).sum(1))[:, None]

def hang(P, mask, axis, flare, top, blend):
    """Cloth falls straight from its widest point instead of hugging what's under it."""
    c = axis(P[:, 1]); d = P[:, [0, 2]] - c; r = np.linalg.norm(d, axis=1); turn = np.arctan2(d[:, 1], d[:, 0]); A, Y = 40, 40; lo, hi = P[mask, 1].min(), top
    grid = np.zeros((Y, A)); iy = np.clip((P[:, 1] - lo) / (hi - lo) * (Y - 1), 0, Y - 1); ia = (turn / (2 * np.pi) + .5) * A
    for j in np.where(mask & (P[:, 1] < top))[0]: grid[int(round(iy[j])), int(ia[j]) % A] = max(grid[int(round(iy[j])), int(ia[j]) % A], r[j])
    for _ in range(12): grid = np.where(grid > 0, grid, np.maximum.reduce([np.roll(grid, 1, 1), np.roll(grid, -1, 1), np.r_[grid[1:], grid[-1:]], np.r_[grid[:1], grid[:-1]]]) * .995)
    for j in range(Y - 2, -1, -1): grid[j] = np.maximum(grid[j], grid[j + 1] * flare)
    grid = gaussian_filter(grid, (2, 1.6), mode=('nearest', 'wrap')); a0 = np.floor(ia - .5).astype(int); fa = ia - .5 - a0; y0 = np.floor(iy).astype(int); y1 = np.minimum(y0 + 1, Y - 1); fy = iy - y0
    out = (grid[y0, a0 % A] * (1 - fa) + grid[y0, (a0 + 1) % A] * fa) * (1 - fy) + (grid[y1, a0 % A] * (1 - fa) + grid[y1, (a0 + 1) % A] * fa) * fy
    k = mask * np.clip((top - P[:, 1]) / blend, 0, 1); new = r + (np.maximum(out, r) - r) * k; Q = P.copy(); Q[:, [0, 2]] = c + d * (new / np.maximum(r, 1e-6))[:, None]; return Q

def finish(P, X, F, creases, split=1, gap=.05):
    for _ in range(split): P, X, F = subdivide(P, X, F); P = relax(P, F, 2, .4)
    P = cover(P + normals(P, F) * creases(P)[:, None], gap); return relax(P, F, 1, .3), X, F
def fold(size, stretch): return lambda P: (noise(P * np.array(stretch) + 5) + .7 * (1 - 2 * np.abs(noise(P * np.array(stretch) * 1.9 + 11))) ** 3) * size

# ---------- The kit ----------
collar = neck + .22
shirt = used & (skull < .3) & (y < collar + .5) & ((y > hip - .35) | (arm > .5)) & (leg < .9) & (hand < .5) & (fore < .97)
ids, F = cut(shirt); X = W[ids]; P = relax(V[ids] + N[ids] * .13, F, 16); P = cover(P, .11); torso = arm[ids] < .25; spine = at('spine03')
P = hang(P, torso, lambda h: np.stack([h * 0, h * 0 + spine[2] + .25], 1), 1.004, at('spine01')[1] + .3, 1.4); P = relax(P, F, 5)
P, X, F = finish(P, X, F, fold(.075, [1.05, .8, 1.0])); add('shirt', P, F, X)
shorts = used & (y < hip + 1.0) & (y > knee + 1.05) & (arm < .3)
ids, F = cut(shorts); X = W[ids]; P = relax(V[ids] + N[ids] * .15, F, 14); P = cover(P, .1)
for s, name in ((1, 'L'), (-1, 'R')):
    a, b = at(f'upperleg01.{name}'), at(f'lowerleg01.{name}'); axis = lambda h: a[[0, 2]] + (b - a)[[0, 2]] * ((a[1] - h) / (a[1] - b[1]))[:, None] + [s * .12, .08]
    P = hang(P, (P[:, 0] * s > .02), axis, 1.007, hip - .2, .7)
P[:, 0] = np.where((P[:, 1] < hip - .55) & (np.abs(P[:, 0]) < .1), np.sign(P[:, 0]) * .1, P[:, 0])
P = relax(P, F, 6); P, X, F = finish(P, X, F, fold(.075, [1.3, .55, 1.3])); add('shorts', P, F, X)
sock = used & (y < knee + .1) & (y > ankle - .1) & (arm < .3)
ids, F = cut(sock); P, X, F = finish(relax(V[ids] + N[ids] * .07, F, 3), W[ids], F, fold(.016, [2, 5, 2]), 0); add('sock', P, F, X)

# Boots: a last lofted along each foot, with a flat sole and studs.
sole = V[used][:, 1].min() - .1
for s in 'LR':
    foot = V[used & (y < ankle + .05) & (part(f'foot.{s}') > .3)]; flat = foot[:, [0, 2]]; mid = flat.mean(0); _, _, vt = np.linalg.svd(flat - mid); ahead = vt[0] * np.sign(vt[0][1]); right = np.array([ahead[1], -ahead[0]])
    u = (flat - mid) @ ahead; back, tip = u.min() - .1, u.max() + .14; key = [0, .06, .16, .3, .45, .62, .78, .9, .97, 1]
    tall = [.35, .9, 1.12, 1.16, .98, .74, .56, .46, .34, .12]; P, F = [], []; rings, around = 26, 22
    for i in range(rings):
        t = .5 - .5 * np.cos(np.pi * i / (rings - 1)); near = foot[np.abs(u - (back + (tip - back) * np.clip(t, .08, .9))) < .22]; side = (near[:, [0, 2]] - mid) @ right; lo, hi = side.min() - .07, side.max() + .07
        round_off = np.sqrt(np.clip(1 - (np.maximum(0, t - .78) / .22) ** 2.2, .02, 1)) * np.sqrt(np.clip(1 - (np.maximum(0, .14 - t) / .14) ** 2, .02, 1)); c, w = (lo + hi) / 2, (hi - lo) / 2 * round_off; h = np.interp(t, key, tall)
        for j in range(around):
            a = 2 * np.pi * j / around; x, v = np.cos(a), np.sin(a); spread = np.sign(x) * np.abs(x) ** (.55 if v < 0 else 1.05); level = .13 - .13 * np.abs(v) ** .35 if v < 0 else .13 + (h - .13) * v ** .9
            q = mid + ahead * (back + (tip - back) * t) + right * (c + w * spread); P.append([q[0], sole + level + .1 * max(0, t - .7) ** 1.5 * 3, q[1]])
    for i in range(rings - 1):
        for j in range(around): F.append([i * around + j, i * around + (j + 1) % around, (i + 1) * around + (j + 1) % around, (i + 1) * around + j])
    F += [list(range(around))[::-1], [(rings - 1) * around + j for j in range(around)]]
    P = np.array(P); centre = P.mean(0); n = normals(P, F)
    if ((P - centre) * n).sum() < 0: F = [f[::-1] for f in F]
    for t, k in ((.1, -.5), (.1, .5), (.55, -.62), (.55, .62), (.72, -.55), (.72, .55), (.86, 0)):
        q = mid + ahead * (back + (tip - back) * t) + right * (k * .42); base = len(P); ring = [[q[0] + r * np.cos(a), sole + h, q[1] + r * np.sin(a)] for h, r in ((.02, .1), (-.1, .06)) for a in np.arange(6) * np.pi / 3]; P = np.r_[P, ring]
        F += [[base + j, base + (j + 1) % 6, base + 6 + (j + 1) % 6, base + 6 + j] for j in range(6)] + [[base + 6 + j for j in range(6)]]
    X = np.zeros((len(P), len(NAMES))); X[:, NAMES.index(f'foot.{s}')] = 1; add('boot', P, F, X)

glove = used & (hand > .02) & (fore > .8)
ids, F = cut(glove); X = W[ids]; P = V[ids] + N[ids] * (.1 + .06 * np.clip(hand[ids], 0, 1))[:, None]; P = relax(P, F, 4, .5); add('glove', P, F, X)

# ---------- Skin, hair and eyes ----------
bare = used & ((skull > .02) | (y > neck - .7) & (arm < .4) | (y < knee + 1.95) & (y > knee - .8) & (arm < .3))
ids, F = cut(bare); add('skin', V[ids], F, W[ids])
eye = [V[np.unique(np.concatenate([f for g, f in faces if g == f'helper-{s}-eye']))].mean(0) for s in 'lr']; brow = eye[0][1]; ear = at('head')[2]
# A close crop: a cap over the scalp, trimmed to the hairline per pixel in the shader.
scalp = used & (skull > .6) & (y > brow - 1.0 + 1.35 * np.clip((V[:, 2] - ear + .1) / .5, 0, 1)) & ~((np.abs(V[:, 0]) > .74) & (y < brow + .12))
ids, F = cut(scalp); X = W[ids]; P = V[ids]; lift = np.clip((P[:, 1] - brow - .35) / .7, 0, 1); lift = lift * lift * (3 - 2 * lift); P = P + N[ids] * (.025 + .17 * lift)[:, None]; P = relax(P, F, 2, .4); P, X, F = subdivide(P, X, F)
n = normals(P, F); lift = np.clip((P[:, 1] - brow - .35) / .7, 0, 1); P = P + n * ((np.abs(noise(P * [6, 5, 6.5])) * .08 + np.abs(noise(P * [12, 9, 13] + 4)) * .04) * (.12 + .88 * lift))[:, None]; add('hair', P, F, X)
for e, s in zip(eye, 'lr'):
    ball = np.unique(np.concatenate([f for g, f in faces if g == f'helper-{s}-eye'])); r = np.linalg.norm(V[ball] - e, axis=1).max() * .97; rows, cols = 12, 18; P = []; F = []
    for i in range(rows + 1):
        for j in range(cols): a, b = np.pi * i / rows, 2 * np.pi * j / cols; P.append([np.sin(a) * np.cos(b), np.sin(a) * np.sin(b), np.cos(a)])
    for i in range(rows):
        for j in range(cols): F.append([i * cols + j, (i + 1) * cols + j, (i + 1) * cols + (j + 1) % cols, i * cols + (j + 1) % cols])
    P = np.array(P); X = np.zeros((len(P), len(NAMES))); X[:, NAMES.index('head')] = 1; add('eye', P * r + e, F, X)
# Which way the left palm faces: fingers curl towards it.
mark = lambda name: spot[f'{name}____head']; knuckle, tip = mark('finger3-1.L'), spot['finger3-3.L____tail']; palm = np.cross(mark('finger2-1.L') - mark('finger5-1.L'), knuckle - at('wrist.L')); palm /= np.linalg.norm(palm); palm *= np.sign(palm @ (tip - knuckle))

# ---------- Out ----------
SCALE = .1; floor = min(p[1][:, 1].min() for p in parts); shift = np.array([0, -floor, 0]); joint = (joint + shift) * SCALE
LOOK = {'shirt': .82, 'shorts': .82, 'sock': .85, 'boot': .32, 'glove': .6, 'skin': .56, 'hair': .7, 'eye': .12}
# Landmarks the shader paints from, in metres above the pitch.
high = lambda h: round(float((h - floor) * SCALE), 4); marks = {'collar': high(collar), 'hem': high(hip - .35), 'cuff': high(knee + 1.05), 'knee': high(knee), 'brow': high(brow), 'eye': [round(float(v), 4) for v in (eye[0] + shift) * SCALE], 'ear': round(float(ear * SCALE), 4), 'sole': high(sole), 'palm': [round(float(v), 3) for v in palm],
    **{n: [round(float(v), 4) for v in joint[NAMES.index(b)]] for n, b in (('shoulder', 'upperarm01.L'), ('elbow', 'lowerarm01.L'), ('wrist', 'wrist.L'))}}
blob = bytearray(); views, access = [], []
def put(array, kind, component, target=None, bounds=False, normalized=False):
    while len(blob) % 4: blob.append(0)
    views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': array.nbytes, **({'target': target} if target else {})}); blob.extend(array.tobytes())
    access.append({'bufferView': len(views) - 1, 'componentType': component, 'count': len(array), 'type': kind, **({'min': array.min(0).tolist(), 'max': array.max(0).tolist()} if bounds else {}), **({'normalized': True} if normalized else {})}); return len(access) - 1
prims = []; total = {}
for m, material in enumerate(LOOK):
    P, Nn, X, T, base = [], [], [], [], 0
    for name, p, n, x, f in parts:
        if name != material: continue
        P.append((p + shift) * SCALE); Nn.append(n); X.append(x); T += [[base + q[0], base + q[i], base + q[i + 1]] for q in f for i in range(1, len(q) - 1)]; base += len(p)
    P, Nn, X = [np.concatenate(a) for a in (P, Nn, X)]; order = np.argsort(-X, 1)[:, :4]; w = np.take_along_axis(X, order, 1); w /= w.sum(1, keepdims=True); wb = np.round(w * 255).astype(int); wb[:, 0] += 255 - wb.sum(1); order = np.where(wb > 0, order, 0); total[material] = len(T)
    prims.append({'attributes': {'POSITION': put(P.astype('<f4'), 'VEC3', 5126, 34962, True), 'NORMAL': put(Nn.astype('<f4'), 'VEC3', 5126, 34962), 'JOINTS_0': put(order.astype('u1'), 'VEC4', 5121, 34962), 'WEIGHTS_0': put(wb.astype('u1'), 'VEC4', 5121, 34962, False, True)}, 'indices': put(np.array(T, '<u4').reshape(-1), 'SCALAR', 5125, 34963), 'material': m})
inverse = np.tile(np.eye(4), (len(NAMES), 1, 1)); inverse[:, 3, :3] = -joint
ibm = put(inverse.astype('<f4').reshape(-1, 16), 'MAT4', 5126); nodes = []
for i, b in enumerate(NAMES):
    parent = KEEP[b]; nodes.append({'name': b.replace('.', '_'), 'translation': (joint[i] - (joint[NAMES.index(parent)] if parent else 0)).tolist(), 'children': [k for k, c in enumerate(NAMES) if KEEP[c] == b]}); nodes[-1]['children'] or nodes[-1].pop('children')
nodes += [{'name': 'keeper', 'mesh': 0, 'skin': 0}]
doc = {'asset': {'version': '2.0', 'generator': 'scripts/build-keeper.py', 'copyright': 'Body from MakeHuman (CC0); kit and character original'}, 'scene': 0, 'scenes': [{'nodes': [0, len(NAMES)], 'extras': marks}], 'nodes': nodes, 'meshes': [{'primitives': prims}], 'skins': [{'joints': list(range(len(NAMES))), 'inverseBindMatrices': ibm, 'skeleton': 0}],
       'materials': [{'name': k, 'pbrMetallicRoughness': {'roughnessFactor': r, 'metallicFactor': 0}} for k, r in LOOK.items()], 'accessors': access, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
text = json.dumps(doc, separators=(',', ':')).encode(); text += b' ' * (-len(text) % 4); blob += b'\0' * (-len(blob) % 4)
open(OUT, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(text) + len(blob)) + struct.pack('<II', len(text), 0x4E4F534A) + text + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob))
print('triangles', sum(total.values()), total, 'height', round(max(((p[1] + shift) * SCALE)[:, 1].max() for p in parts), 2), 'bytes', len(blob)); print(marks)
