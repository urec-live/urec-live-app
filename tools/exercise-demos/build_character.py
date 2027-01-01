"""Builds character.npz: the green mannequin as one clean, closed, rigged figure.

    python build_character.py            (about 3 minutes, only needed when the figure changes)
    python build_character.py --quick    (seconds: reuses the wrapped body of the last full run)

Patching the holes in athletic-mannequin.json isn't enough to animate it: besides the torn crown, the
notch in the neck and the lumpy thighs, its fingers are fused, its toes are torn and its two sides
differ by a few millimetres. So its sculpted surface is moved onto a clean mesh:

1. Take the MakeHuman base mesh, skeleton and skin weights (CC0), the mannequin's own source.
2. Pose that base like the mannequin, then wrap it onto the mannequin's surface. Where the mannequin is
   damaged (hands, toes, outer thighs) the base keeps its own shape.
3. Match its outline to the Muscle balance design's, and smooth the face into a blank mask.
4. Turn the joints back to the rest pose, give the limbs human proportions, taper the arms at the elbow
   and sculpt in the muscles of the Muscle balance design (muscle_relief.py read them off its pictures).
5. Work out how the skin round the shoulders follows a raised arm.
6. Save it with the skeleton, the weights and the cut of its briefs.
"""
import hashlib
import json
import sys
import time
import urllib.request
from collections import defaultdict
from pathlib import Path

import numpy as np
import scipy.sparse as sp
import scipy.sparse.linalg as spl
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import binary_closing, distance_transform_edt, gaussian_filter, map_coordinates
from scipy.optimize import least_squares
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation

from demos.rig import Arm, Leg, Pose, Rig, SIDES, between, frame, normals, turn, unit

HERE = Path(__file__).resolve().parent
CACHE = HERE / "cache"
HEIGHT = 1.80
FLIP = np.array([-1.0, 1, 1])

# Pinned files from makehumancommunity/makehuman. Everything in makehuman/data is CC0.
COMMIT = "a8bc2d54ff0ac92e78ff71431b1023eda42bf482"
SOURCE = f"https://raw.githubusercontent.com/makehumancommunity/makehuman/{COMMIT}/makehuman/data/"
FILES = json.loads((HERE / "character-sources.json").read_text())


# ---------------------------------------------------------------- loading

def fetch(name):
    """One of the CC0 source files, downloaded once and checked against its SHA-256."""
    path = CACHE / Path(name).name
    if not path.exists():
        CACHE.mkdir(exist_ok=True)
        with urllib.request.urlopen(SOURCE + name) as reply:
            path.write_bytes(reply.read())
    found = hashlib.sha256(path.read_bytes()).hexdigest()
    if found != FILES[name]:
        raise SystemExit(f"{path} has SHA-256 {found}, expected {FILES[name]}")
    return path


def source(ending):
    return fetch(next(n for n in FILES if n.endswith(ending)))


def load_mannequin():
    """Vertices in metres (facing -Y, Z up), outward triangles and each triangle's muscle region."""
    d = json.loads((HERE / "athletic-mannequin.json").read_text())
    v, t = np.array(d["vertices"], float) / 100, np.array(d["triangles"], int)
    top, scale = v[:, 1].max(), HEIGHT / np.ptp(v[:, 1])
    # the axis change mirrors the mesh, so the triangles are turned round as well
    return np.stack([v[:, 0], -v[:, 2], top - v[:, 1]], 1) * scale, t[:, [0, 2, 1]], t[:, 3]


def load_base():
    """The base mesh as a young, muscular man: vertices, body quads, skeleton and weights."""
    v, quads, group = [], [], None
    for line in source("base.obj").open():
        if line.startswith("v "):
            v.append([float(x) for x in line.split()[1:4]])
        elif line.startswith("g "):
            group = line.split()[1]
        elif line.startswith("f ") and group == "body":
            quads.append([int(t.split("/")[0]) - 1 for t in line.split()[1:]])
    v, quads = np.array(v), np.array(quads)
    for name in ("caucasian-male-young.target", "universal-male-young-maxmuscle-averageweight.target"):
        for line in source(name).open():
            if line.strip() and not line.startswith("#"):
                i, *move = line.split()
                v[int(i)] += [float(x) for x in move]
    skeleton = json.loads(source("default.mhskel").read_text())
    joints = {k: v[i].mean(0) for k, i in skeleton["joints"].items()}
    used = np.unique(quads)
    low, scale = v[used, 1].min(), HEIGHT / np.ptp(v[used, 1])

    def metres(p):
        return np.stack([p[..., 0], -p[..., 2], p[..., 1] - low], -1) * scale

    bones = Skeleton(skeleton["bones"], {k: metres(p) for k, p in joints.items()})
    w = np.zeros((len(v), len(bones.names)))
    for bone, pairs in json.loads(source("default_weights.mhw").read_text())["weights"].items():
        if bone in bones.ix:
            for i, x in pairs:
                w[i, bones.ix[bone]] += x
    w /= np.maximum(w.sum(1, keepdims=True), 1e-9)
    n = used.max() + 1                                  # the body comes first in the file
    return metres(v)[:n], quads, bones, w[:n]


class Skeleton:
    def __init__(self, bones, joints):
        self.names = []

        def add(b):
            if b not in self.names:
                if bones[b]["parent"]:
                    add(bones[b]["parent"])
                self.names.append(b)
        for b in bones:
            add(b)
        self.ix = {b: i for i, b in enumerate(self.names)}
        self.parent = [self.ix[bones[b]["parent"]] if bones[b]["parent"] else -1 for b in self.names]
        self.head = np.array([joints[bones[b]["head"]] for b in self.names])
        self.tail = np.array([joints[bones[b]["tail"]] for b in self.names])

    def pose(self, turns, stretch, root):
        """Each bone's matrix, offset and plain rotation. `stretch` scales bones along their length."""
        n = len(self.names)
        A, t, G = np.zeros((n, 3, 3)), np.zeros((n, 3)), np.zeros((n, 3, 3))
        for i, b in enumerate(self.names):
            p = self.parent[i]
            G[i] = (G[p] if p >= 0 else np.eye(3)) @ turns.get(b, np.eye(3))
            axis = unit(self.tail[i] - self.head[i])
            A[i] = G[i] @ (np.eye(3) + (stretch.get(b, 1.0) - 1) * np.outer(axis, axis))
            at = A[p] @ self.head[i] + t[p] if p >= 0 else self.head[i] + root
            t[i] = at - A[i] @ self.head[i]
        return A, t, G


# ---------------------------------------------------------------- mesh helpers

def edges_of(quads, tris=np.zeros((0, 3), int)):
    return np.sort(np.vstack([quads[:, [i, (i + 1) % 4]] for i in range(4)] +
                             [tris[:, [i, (i + 1) % 3]] for i in range(3)]), axis=1)


def laplacian(n, e):
    a = sp.coo_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)).tocsr()
    return sp.identity(n, format="csr") - sp.diags(1 / np.maximum(np.asarray(a.sum(1)).ravel(), 1)) @ a


def subdivide(n, quads):
    """One Catmull-Clark step, as a matrix that also works for weights, and the new quads."""
    e = np.unique(edges_of(quads), axis=0)
    m, nf, face = len(e), len(quads), np.arange(len(quads))
    number = {tuple(x): i for i, x in enumerate(e.tolist())}
    side = np.array([[number[tuple(sorted((f[i], f[(i + 1) % 4])))] for i in range(4)] for f in quads.tolist()])

    def matrix(value, rows, cols, shape):
        return sp.coo_matrix((np.full(len(rows), value), (rows, cols)), shape=shape).tocsr()
    F = matrix(0.25, np.repeat(face, 4), quads.ravel(), (nf, n))                     # face points
    EF = matrix(1.0, side.ravel(), np.repeat(face, 4), (m, nf))
    EV = matrix(1.0, np.repeat(np.arange(m), 2), e.ravel(), (m, n))
    shared = np.bincount(side.ravel(), minlength=m)
    inner = (shared == 2).astype(float)
    E = sp.diags(np.where(inner > 0, 0.25, 0.5)) @ EV + sp.diags(inner * 0.25) @ (EF @ F)   # edge points
    faces = np.bincount(quads.ravel(), minlength=n).astype(float)
    VF, VE = matrix(1.0, quads.ravel(), np.repeat(face, 4), (n, nf)), EV.T.tocsr()
    still = faces == 0
    still[e[shared != 2].ravel()] = True                                             # open borders stay put
    Q = sp.diags(1 / np.maximum(faces, 1)) @ VF @ F
    R = sp.diags(1 / np.maximum(np.asarray(VE.sum(1)).ravel(), 1)) @ VE @ (EV * 0.5)
    k = np.maximum(faces, 3)
    inside = sp.diags(1 / k) @ Q + sp.diags(2 / k) @ R + sp.diags((k - 3) / k)
    V = sp.diags((~still).astype(float)) @ inside + sp.diags(still.astype(float))
    new = np.vstack([np.stack([quads[:, j], n + side[:, j], n + m + face, n + side[:, j - 1]], 1) for j in range(4)])
    return sp.vstack([V, E, F]).tocsr(), new


def refine(v, quads, tris, w, faces):
    """Splits these quads in four, rounded like the rest. Next to them, a quad with new points on its edges
    becomes triangles, so the mesh stays closed."""
    e = np.unique(edges_of(quads), axis=0)
    n, m = len(v), len(e)
    M, _ = subdivide(n, quads)
    number = {tuple(x): n + i for i, x in enumerate(e.tolist())}
    split = np.zeros(len(quads), bool)
    split[faces] = True
    lone = np.zeros(n, bool)                                                         # corners of quads that stay
    lone[quads[~split].ravel()] = lone[tris.ravel()] = True
    halved = {number[tuple(sorted((f[i], f[(i + 1) % 4])))] for f in quads[split].tolist() for i in range(4)}
    new, small = [], []
    for k, f in enumerate(quads.tolist()):
        mid = [number[tuple(sorted((f[i], f[(i + 1) % 4])))] for i in range(4)]
        if split[k]:
            new += [[f[i], mid[i], n + m + k, mid[i - 1]] for i in range(4)]
        elif halved.isdisjoint(mid):
            new.append(f)
        else:
            ring = [p for i in range(4) for p in ((f[i], mid[i]) if mid[i] in halved else (f[i],))]
            at = next(i for i, p in enumerate(ring) if p >= n)
            ring = ring[at:] + ring[:at]
            small += [[ring[0], a, b] for a, b in zip(ring[1:], ring[2:])]
    at, weight = M @ v, M @ w
    at[:n][lone], weight[:n][lone] = v[lone], w[lone]
    edge = np.array([p for p in sorted(halved) if lone[e[p - n]].all()], int)        # on the border: halfway
    at[edge], weight[edge] = v[e[edge - n]].mean(1), w[e[edge - n]].mean(1)
    new, tris = np.array(new), np.vstack([tris, np.array(small, int).reshape(-1, 3)])
    used = np.unique(np.concatenate([new.ravel(), tris.ravel()]))
    order = np.full(len(at), -1)
    order[used] = np.arange(len(used))
    return at[used], order[new], order[tris], weight[used]


def smoothstep(a, low, high):
    u = np.clip((a - low) / (high - low), 0, 1)
    return u * u * (3 - 2 * u)


def surface_points(v, tris, count, seed):
    """Random points on a surface with smooth normals, and the triangle each one lies on."""
    rng = np.random.default_rng(seed)
    cross = np.cross(v[tris[:, 1]] - v[tris[:, 0]], v[tris[:, 2]] - v[tris[:, 0]])
    area = np.linalg.norm(cross, axis=1)
    f = rng.choice(len(tris), count, p=area / area.sum())
    vn = normals(v, np.zeros((0, 4), int), tris)
    u = rng.random((count, 2))
    u[u.sum(1) > 1] = 1 - u[u.sum(1) > 1]
    w = np.stack([1 - u.sum(1), u[:, 0], u[:, 1]], 1)[:, :, None]
    n = (vn[tris[f]] * w).sum(1)
    return (v[tris[f]] * w).sum(1), n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12), f


# ---------------------------------------------------------------- 2a. pose the base like the mannequin

class PoseFit:
    """Joint turns and bone lengths that bring the base onto the mannequin's relaxed stance."""
    LIMBS = (("clavicle", 5), ("shoulder01", 8), ("upperarm01", 11), ("lowerarm01", 14), ("wrist", 17),
             ("upperleg01", 20), ("lowerleg01", 23), ("foot", 26))
    LENGTHS = (("upperarm0", 29), ("lowerarm0", 30), ("upperleg0", 31), ("lowerleg0", 32))

    def __init__(self, bones):
        self.bones = bones

    def unpack(self, x):
        rot = lambda v: Rotation.from_rotvec(v).as_matrix()
        flip = np.diag(FLIP)
        turns = {b: rot([x[i], 0, 0]) for i, b in enumerate(("root", "spine03", "spine01", "neck01", "head"))}
        stretch = {}
        for b, i in self.LIMBS:
            turns[b + ".L"] = rot(x[i:i + 3])
            turns[b + ".R"] = flip @ turns[b + ".L"] @ flip
        for b, i in self.LENGTHS:
            stretch.update({f"{b}{k}.{s}": 1 + x[i] for k in "12" for s in SIDES})
        stretch.update({b: 1 + x[33] for b in ("spine04", "spine03", "spine02")})
        stretch.update({b: 1 + x[34] for b in ("neck01", "neck02", "neck03")})
        return turns, stretch, x[35:38]

    def start(self):
        """Arms down and legs together, from joint positions measured on the mannequin."""
        at = lambda b: self.bones.head[self.bones.ix[b]]
        vec = lambda a, b: Rotation.from_matrix(between(a, b)).as_rotvec()

        def chain(a, b, c, to):
            first = vec(at(b) - at(a), to[1] - to[0])
            r = Rotation.from_rotvec(first).as_matrix()
            return first, Rotation.from_matrix(r.T @ between(r @ (at(c) - at(b)), to[2] - to[1]) @ r).as_rotvec()
        x = np.zeros(38)
        upper, fore = chain("upperarm01.L", "lowerarm01.L", "wrist.L",
                            np.array([[.190, .02, 1.43], [.245, .03, 1.15], [.29, -.02, .93]]))
        thigh, shin = chain("upperleg01.L", "lowerleg01.L", "foot.L",
                            np.array([[.095, .01, .93], [.125, 0, .50], [.135, .035, .085]]))
        x[8:11], x[11:14], x[14:17] = upper * .35, upper * .65, fore
        x[20:23], x[23:26], x[26:29] = thigh, shin, -thigh - shin
        return x

    def run(self, v, quads, w, points, point_normals, tree):
        x0 = x = self.start()
        pick = np.arange(0, len(v), 3)
        pick = pick[v[pick, 2] <= 1.60]                 # not the face
        row = np.arange(len(pick))
        weight = 3 * np.r_[np.full(29, .06), np.full(6, .15), np.full(3, .05)]

        def torn(p):
            return ((p[:, 2] > 1.55) | ((np.abs(p[:, 0]) > .2) & (p[:, 2] < .90)) | ((p[:, 1] < -.10) & (p[:, 2] < .08)))

        def skinned(y, which=slice(None)):
            A, t, _ = self.bones.pose(*self.unpack(y))
            return np.einsum("vb,bij,vj->vi", w[which], A, v[which], optimize=True) + w[which] @ t
        for step in range(14):
            q = skinned(x)
            n = normals(q, quads)[pick]
            d, j = tree.query(q[pick], k=12)
            facing = np.einsum("ij,ikj->ik", n, point_normals[j])
            best = (d + np.where(facing < .5, 1e3, 0)).argmin(1)
            near = j[row, best]
            ok = (facing[row, best] > .5) & (d[row, best] < max(.12 * .75 ** step, .02)) & ~torn(points[near])
            c, cn = points[near], point_normals[near]

            def misses(y):
                e = skinned(y, pick) - c
                return np.r_[np.einsum("ij,ij->i", e, cn)[ok], .25 * e[ok].ravel(), weight * (y - x0)]
            x = least_squares(misses, x, loss="soft_l1", f_scale=.01, max_nfev=6).x
        e = np.einsum("ij,ij->i", skinned(x)[pick] - c, cn)[ok]
        say(f"posed like the mannequin: {1e3 * np.sqrt((e ** 2).mean()):.1f} mm rms before wrapping")
        return x, skinned


# ---------------------------------------------------------------- 2b. wrap it onto the surface

class Wrap:
    """Non-rigid closest-point fit: follow the mannequin's surface, but stay smooth where it's damaged."""

    def __init__(self, points, point_normals, bones):
        self.points, self.normals, self.bones = points, point_normals, bones
        self.tree = cKDTree(points)

    def _areas(self, q, w):
        """The legs, the outer thighs (whose lumps are bridged), and the hands and toes (kept as they are)."""
        x = np.abs(q[:, 0])
        legs = [self.bones.ix[f"{b}.{s}"] for b in ("upperleg01", "upperleg02", "pelvis", "lowerleg01") for s in SIDES]
        leg = w[:, legs + [self.bones.ix["root"], self.bones.ix["spine05"]]].sum(1).clip(0, 1)
        thigh = leg * smoothstep(q[:, 2], .52, .62) * (1 - smoothstep(q[:, 2], .92, 1.0)) * smoothstep(x, .08, .15)
        hand = (x > .2) * (1 - smoothstep(q[:, 2], .945, 1.03))
        toe = (1 - smoothstep(q[:, 1], -.085, -.03)) * (1 - smoothstep(q[:, 2], .05, .10))
        return leg, thigh, .06 * np.maximum(hand, toe)

    @staticmethod
    def _trust(q, n, leg):
        """How far the mannequin's surface is to be believed, from 0 to 1."""
        x, outward = np.abs(q[:, 0]), np.sign(q[:, 0]) * n[:, 0]
        jaw = 1.545 + .10 * q[:, 1]                     # below the jaw, which slopes down to the back
        w = 1 - smoothstep(q[:, 2], jaw - .03, jaw)
        w *= np.where(x > .2, smoothstep(q[:, 2], .985, 1.035), 1)                                  # hands
        w *= 1 - (1 - smoothstep(q[:, 1], -.075, -.045)) * (1 - smoothstep(q[:, 2], .06, .10))      # toes
        w *= 1 - leg * smoothstep(outward, -.05, .35) * smoothstep(q[:, 2], .50, .60) * (1 - smoothstep(q[:, 2], .97, 1.03))
        ribs = (x > .17) & (q[:, 2] > 1.22) & (q[:, 2] < 1.42)
        return w * (1 - .9 * smoothstep(-outward, .5, .9) * ribs)                                   # inner arms

    def run(self, q, quads, w, rounds, neighbours, mirror):
        n, row = len(q), np.arange(len(q))
        leg, thigh, keep = self._areas(q, w)
        L = laplacian(n, np.unique(edges_of(quads), axis=0))
        bend = (L @ L).T @ sp.diags(1 + 60 * thigh) @ (L @ L)
        start, move = q.copy(), np.zeros_like(q)
        for stiffness, far in rounds:
            now = start + move
            vn = normals(now, quads)
            d, j = self.tree.query(now, k=neighbours)
            facing = np.einsum("ij,ikj->ik", vn, self.normals[j])
            best = (d + np.where(facing < .4, 1e3, 0)).argmin(1)
            near = j[row, best]
            trust = self._trust(now, vn, leg) * ((facing[row, best] > .4) & (d[row, best] < far))
            c, cn, T = self.points[near], self.normals[near], sp.diags(trust)
            # distance to the surface plus a little to the point itself, all three axes together
            across = sp.hstack([sp.diags(cn[:, i]) for i in range(3)]).tocsr()
            H = across.T @ T @ across + sp.block_diag([.02 * T + stiffness * bend + sp.diags(keep + 1e-6)] * 3)
            g = across.T @ (trust * np.einsum("ij,ij->i", cn, c - start)) + (.02 * trust[:, None] * (c - start)).T.ravel()
            got, _ = spl.cg(H.tocsr(), g, x0=move.T.ravel(), rtol=1e-4, maxiter=400, M=sp.diags(1 / H.diagonal()))
            now = start + got.reshape(3, n).T
            move = .5 * (now + now[mirror] * FLIP) - start
        e = np.einsum("ij,ij->i", start + move - c, cn)[trust > .5]
        say(f"wrapped {n} vertices: {1e3 * np.sqrt((e ** 2).mean()):.1f} mm rms from the mannequin")
        return start + move


# ---------------------------------------------------------------- 3. a featureless head

class Mesh:
    """Walks over a quad mesh."""

    def __init__(self, quads):
        self.quads, self.faces, self.near = quads, defaultdict(list), defaultdict(set)
        for i, f in enumerate(quads.tolist()):
            for k in range(4):
                a, b = f[k], f[(k + 1) % 4]
                self.faces[self.key(a, b)].append(i)
                self.near[a].add(b)
                self.near[b].add(a)

    @staticmethod
    def key(a, b):
        return (a, b) if a < b else (b, a)

    def loop(self, a, b):
        """The edge loop that starts from a to b, back round to a."""
        out = [a, b]
        while True:
            u, v = out[-2:]
            here = set(self.faces[self.key(u, v)])
            ahead = [w for w in self.near[v] if w != u and not here & set(self.faces[self.key(v, w)])]
            if len(self.near[v]) != 4 or len(ahead) != 1 or len(out) > 500:
                return None
            if ahead[0] == a:
                return out
            out.append(ahead[0])

    def flood(self, start, walls=()):
        """The faces reached from one face without crossing these edges."""
        walls, seen, todo = {self.key(*w) for w in walls}, {start}, [start]
        while todo:
            f = self.quads[todo.pop()].tolist()
            for k in range(4):
                e = self.key(f[k], f[(k + 1) % 4])
                for g in () if e in walls else self.faces[e]:
                    if g not in seen:
                        seen.add(g)
                        todo.append(g)
        return sorted(seen)


def own_neck(q, plain):
    """The mannequin's neck is torn and as wide as its head, so from the collarbones up the base keeps its own."""
    t = smoothstep(q[:, 2] - .25 * np.clip(q[:, 1] - .02, 0, .1), 1.455, 1.525) * (np.abs(q[:, 0]) < .16)
    return q + t[:, None] * (plain - q)


# Where the mannequin's outline differs from the Muscle balance design's, by height in metres: how far the
# outside and the inside of the legs move away from the middle, in millimetres.
OUTSIDE = ((.48, .55, .60, .65, .70, .75, .80, .85, .90, .95, 1.00, 1.05), (0, -3, -6, 1, 11, 7, 0, -11, -13.5, -9, -2, 0))
INSIDE = ((.48, .55, .60, .65, .70, .75, .80, .85, .90, 1.05), (0, -2, -4, -5, -3, -4, -3.5, -2, 0, 0))


def like_design(q, arms):
    """The hips, thighs, buttocks and skull of the design, where the mannequin's own are off."""
    x, y, z = np.abs(q[:, 0]), q[:, 1], q[:, 2]
    side, body = np.sign(q[:, 0]), 1 - smoothstep(arms, .2, .6)
    # the legs' outline: each slice is stretched between its inner and its outer side
    at, rows = np.arange(.48, 1.06, .01), []
    for height in at:
        slice_ = x[(np.abs(z - height) < .008) & (arms < .2)]
        rows.append((slice_.min() if height < .88 else 0, slice_.max()))
    inner, outer = gaussian_filter(np.array(rows), (2, 0)).T
    a, b = np.interp(z, at, inner), np.interp(z, at, outer)
    u = np.clip((x - a) / (b - a), 0, 1)
    move = (u * PchipInterpolator(*OUTSIDE)(z.clip(.48, 1.05)) + (1 - u) * PchipInterpolator(*INSIDE)(z.clip(.48, 1.05))) / 1000
    x = x + move * body
    # the buttocks are round down to a clean fold; the mannequin's run into the thigh
    middle, size = np.array([.078, .057, .965]), np.array([.070, .063, .087])
    out = np.stack([x, y, z], 1) - middle
    far = np.linalg.norm(out / size, axis=1)
    push = np.linalg.norm(out, axis=1) * (1 / np.maximum(far, .2) - 1)              # to the ball's surface
    push = .5 * (push + np.sqrt(push ** 2 + .004 ** 2)) - .002 * (far < 1.6)         # without a hard edge
    push *= smoothstep(y, .0, .03) * (1 - smoothstep(far, 1.15, 1.6)) * body
    step = out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-9) * np.clip(push, 0, None)[:, None]
    x, y, z = x + step[:, 0], y + step[:, 1], z + step[:, 2]
    # the skull is a little narrower, and not as deep
    skull = smoothstep(z, 1.53, 1.64) * body
    y = y - .14 * skull * (y + .085)
    return np.stack([side * x * (1 - .05 * skull), y, z], 1)


def smooth_head(q, quads, w):
    """Cuts the head off at a ring round the neck and builds one with the same skull, jaw and ears, but with
    a blank face."""
    import bpy  # noqa: F401  (Blender makes mathutils importable)
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree

    mesh, middle, rows = Mesh(quads), np.array([0, .018, 1.690]), 44
    back = next(i for i in range(len(q)) if abs(q[i, 0]) < 1e-4 and q[i, 1] > .02 and 1.57 < q[i, 2] < 1.58)
    ring = mesh.loop(back, next(i for i in mesh.near[back] if q[i, 0] > 1e-4))
    top = int(q[:, 2].argmax())
    face = mesh.flood(next(i for i, f in enumerate(quads) if top in f), zip(ring, ring[1:] + ring[:1]))
    gone = set(face)
    below = Mesh(quads[[i for i in range(len(quads)) if i not in gone]])        # also drops eyes and mouth
    body = below.quads[below.flood(next(i for i, f in enumerate(below.quads) if back in f))]
    ring, m = np.array(ring), len(ring)

    # how far the old head reaches in every direction from its middle
    tall, wide = 121, 240
    lon, lat = np.arange(wide) / wide * 2 * np.pi, np.linspace(-np.pi / 2, np.pi / 2, tall)
    old = quads[face]
    rays = BVHTree.FromPolygons([Vector(p) for p in q], np.vstack([old[:, [0, 1, 2]], old[:, [0, 2, 3]]]).tolist())
    reach = np.full((tall, wide), np.nan)
    for i, a in enumerate(lat):
        for j, b in enumerate(lon):
            d = np.array([np.cos(a) * np.sin(b), -np.cos(a) * np.cos(b), np.sin(a)])
            hit = rays.ray_cast(Vector(middle + d * .45), Vector(-d), .45)[0]
            if hit is not None:
                reach[i, j] = np.linalg.norm(np.array(hit) - middle)
    LAT, LON = np.meshgrid(np.degrees(lat), (np.degrees(lon) + 180) % 360 - 180, indexing="ij")
    p = q[ring] - middle
    lon0, lat0, far0 = np.arctan2(p[:, 0], -p[:, 1]), np.arctan2(p[:, 2], np.hypot(p[:, 0], p[:, 1])), np.linalg.norm(p, axis=1)
    o = np.argsort(lon0)
    on_ring = lambda what: np.interp(LON.ravel(), np.degrees(lon0)[o], what[o], period=360).reshape(LON.shape)
    reach = np.where(LAT < on_ring(np.degrees(lat0)) + 1.5, on_ring(far0), reach)
    ears = (((np.abs(LON) - 97) / 27) ** 2 + ((LAT + 6) / 30) ** 2) < 1
    face_holes = (np.abs(LON) < 52) & (((LON / 52) ** 2 + ((LAT + 9) / 35) ** 2) < 1)     # eyes, nose and mouth
    hole = np.isnan(reach) | ears | face_holes

    # bridged like a thin, slightly stretched sheet
    at = np.arange(tall * wide).reshape(tall, wide)
    pairs = np.vstack([np.stack([at, np.roll(at, -1, 1)], 2).reshape(-1, 2), np.stack([at[:-1], at[1:]], 2).reshape(-1, 2)])
    G = laplacian(at.size, pairs)
    sheet, hole = (G.T @ G + .01 * G).tocsr(), hole.ravel()
    flat = np.where(hole, 0, np.nan_to_num(reach.ravel()))
    flat[hole] = spl.spsolve(sheet[hole][:, hole].tocsc(), -(sheet[hole] @ flat))
    reach = flat.reshape(tall, wide)

    def blur(r, degrees):
        """Blur on a sphere: wider along the circles of latitude towards the poles."""
        s, half = degrees / 1.5, wide // 2
        r = np.vstack([np.roll(r[1:60][::-1], half, 1), r, np.roll(r[-60:-1][::-1], half, 1)])
        r = gaussian_filter(r, [s, 0], mode="nearest")[59:59 + tall]
        return np.array([gaussian_filter(line, min(s / max(np.cos(a), .04), wide / 3), mode="wrap") for line, a in zip(r, lat)])
    features = np.exp(-(np.abs(LON) / 50) ** 4) * np.exp(-((LAT + 9) / 38) ** 4)
    reach = features * blur(reach, 6) + (1 - features) * blur(reach, 2.2)
    reach = .5 * (reach + np.roll(reach[:, ::-1], 1, 1))

    def radius(a, b):
        i, j = (a + np.pi / 2) / np.pi * (tall - 1), (b % (2 * np.pi)) / (2 * np.pi) * wide
        i0, j0 = np.clip(np.floor(i).astype(int), 0, tall - 2), np.floor(j).astype(int)
        u, v, j0, j1 = i - i0, j - j0, j0 % wide, (j0 + 1) % wide
        return (1 - u) * ((1 - v) * reach[i0, j0] + v * reach[i0, j1]) + u * ((1 - v) * reach[i0 + 1, j0] + v * reach[i0 + 1, j1])

    new = []
    for k in range(1, rows + 1):
        a = lat0 + (np.pi / 2 - lat0) * (k / (rows + .35)) ** .92
        far = radius(a, lon0) + (far0 - radius(lat0, lon0)) * np.exp(-(k / 5) ** 2)
        new.append(middle + far[:, None] * np.stack([np.cos(a) * np.sin(lon0), -np.cos(a) * np.cos(lon0), np.sin(a)], 1))
    crown = new[-1].mean(0)
    crown[2] = new[-1][:, 2].max() + .0004

    used = np.unique(body)
    number = np.full(len(q), -1)
    number[used] = np.arange(len(used))
    v = np.vstack([q[used], *new, crown])
    rings = np.vstack([number[ring], len(used) + np.arange(rows * m).reshape(rows, m)])
    strips = np.vstack([np.stack([a, np.roll(a, -1), np.roll(b, -1), b], 1) for a, b in zip(rings, rings[1:])])
    cap = np.stack([rings[-1], np.roll(rings[-1], -1), np.full(m, len(v) - 1)], 1)
    facing = np.cross(v[strips[:, 2]] - v[strips[:, 0]], v[strips[:, 3]] - v[strips[:, 1]])
    if np.einsum("ij,ij->i", facing, v[strips].mean(1) - middle).sum() < 0:
        strips, cap = strips[:, ::-1], cap[:, ::-1]
    quads = np.vstack([number[body], strips])
    L = laplacian(len(v), np.unique(edges_of(quads, cap), axis=0))
    soft = np.zeros(len(v))                             # no crease where neck and head meet
    soft[rings[:10].ravel()] = np.repeat(np.exp(-((np.arange(10) - 2) / 3.5) ** 2), m)
    for _ in range(25):
        v = v - .5 * soft[:, None] * (L @ v)

    # the head moves with the old skin nearest to it
    skin = np.array(sorted(set(old.ravel().tolist()) | set(ring.tolist())))
    d, j = cKDTree(q[skin]).query(v[len(used):], k=8)
    share = 1 / (d + 1e-4) ** 2
    share /= share.sum(1, keepdims=True)
    w = np.vstack([w[used], np.einsum("ij,ijk->ik", share, w[skin][j])])
    for _ in range(12):
        w[rings.ravel()] = (w - .5 * (L @ w))[rings.ravel()]

    # the ears: what stood out from the old head there, closed on the inside
    p = q - middle
    far, lat1, lon1 = np.linalg.norm(p, axis=1), np.arctan2(p[:, 2], np.hypot(p[:, 0], p[:, 1])), np.arctan2(p[:, 0], -p[:, 1])
    near = (np.abs(np.abs(np.degrees(lon1)) - 97) < 32) & (np.abs(np.degrees(lat1) + 6) < 34) & (far < .13)
    out = near & (far > radius(lat1, lon1) + .0015)
    ear = old[out[old].any(1)]
    skull = radius(lat1, lon1)
    flatter = np.where(out, (skull + .7 * (far - skull)) / far, 1)
    q = middle + p * flatter[:, None]
    used = np.unique(ear)
    number = np.full(len(q), -1)
    number[used] = len(v) + np.arange(len(used))
    edges, count = np.unique(edges_of(ear), axis=0, return_counts=True)
    rim = edges[count == 1]
    fans = []
    for side in (1, -1):
        mine = rim[q[rim[:, 0], 0] * side > 0]
        inside = len(v) + len(used) + len(fans)
        tip = q[mine].mean((0, 1)) * [.8, 1, 1]
        fans.append((np.column_stack([number[mine], np.full(len(mine), inside)]), tip))
    head = w[len(w) - rows * m // 2]
    v = np.vstack([v, q[used], [tip for _, tip in fans]])
    w = np.vstack([w, np.tile(head, (len(used) + 2, 1))])
    return v, np.vstack([quads, number[ear]]), np.vstack([cap] + [f for f, _ in fans]), w / w.sum(1, keepdims=True)


# ---------------------------------------------------------------- 4. rest pose, elbows

FACE_BONES = ("breast", "eye", "jaw", "levator", "oculi", "oris", "orbicularis", "risorius", "special", "temporalis", "tongue")


def to_rest(v, w, bones, x, fit):
    """Merges the face bones into the head and turns every joint back to the base's pose, keeping the
    mannequin's proportions."""
    turns, stretch, root = fit.unpack(x)
    A, t, _ = bones.pose(turns, stretch, root)
    _, _, G = bones.pose(turns, {}, root)
    now, end = (np.einsum("bij,bj->bi", A, p) + t for p in (bones.head, bones.tail))
    head, tail = np.zeros_like(now), np.zeros_like(now)
    for i, p in enumerate(bones.parent):
        if p >= 0:
            head[i] = head[p] + G[p].T @ (now[i] - now[p])
        tail[i] = head[i] + G[i].T @ (end[i] - now[i])
    keep = [b for b in bones.names if not b.startswith(FACE_BONES)]

    def home(b):
        while b not in keep:
            b = bones.names[bones.parent[bones.ix[b]]]
        return keep.index(b)
    merged = np.zeros((len(v), len(keep)))
    for i, b in enumerate(bones.names):
        merged[:, home(b)] += w[:, i]
    k = [bones.ix[b] for b in keep]
    G, now, head, tail = G[k], now[k], head[k], tail[k]
    move = now - np.einsum("bij,bj->bi", G, head)
    rest = np.linalg.solve(np.einsum("vb,bij->vij", merged, G), (v - merged @ move)[:, :, None])[:, :, 0]
    floor = np.array([0, 0, rest[:, 2].min()])
    rest, head, tail = rest - floor, head - floor, tail - floor
    off, mirror = cKDTree(rest).query(rest * FLIP)
    rest = .5 * (rest + rest[mirror] * FLIP)
    parent = [home(bones.names[bones.parent[i]]) if bones.parent[i] >= 0 else -1 for i in k]
    return dict(V=rest, W=merged, names=np.array(keep), parent=np.array(parent), head=head, tail=tail, mi=mirror,
                foot_flat=flat_foot(v, merged, keep, now, G))


def flat_foot(v, w, names, joints, G):
    """The turn that stands the rest pose's left foot flat on the floor, toes straight ahead."""
    ix = {b: i for i, b in enumerate(names)}
    sole = v[w[:, [i for b, i in ix.items() if b == "foot.L" or (b.startswith("toe") and b.endswith(".L"))]].sum(1) > .6]
    ankle = joints[ix["foot.L"]]
    ahead = unit((joints[ix["toe2-1.L"]] - ankle) * [1, 1, 0])
    along, across = (sole - ankle) @ ahead, (sole - ankle) @ np.array([-ahead[1], ahead[0], 0])
    ball = (along > .08) & (along < .14)
    inner = across > np.median(across[ball])

    def lowest(which):
        return sole[which][np.argsort(sole[which][:, 2])[:12]].mean(0)
    heel, a, b = lowest(along < 0), lowest(ball & inner), lowest(ball & ~inner)
    up = np.cross(a - heel, b - heel)
    level = between(up * np.sign(up[2]), [0, 0, 1])
    ahead = level @ ahead
    return turn([0, 0, 1], -np.degrees(np.arctan2(ahead[0], -ahead[1]))) @ level @ G[ix["foot.L"]]


# The mannequin's shins are longer than its thighs (48 cm to 42) and its forearms longer than its upper
# arms (28 cm to 26). No lift looks right on such limbs, so the knees and elbows move down about 3 cm.
# Lengths in metres; each limb as a whole keeps its length.
LIMBS = {("upperarm01", "upperarm02", "lowerarm01"): 0.290, ("lowerarm01", "lowerarm02", "wrist"): 0.251,
         ("upperleg01", "upperleg02", "lowerleg01"): 0.450, ("lowerleg01", "lowerleg02", "foot"): 0.450}


def human_proportions(figure):
    """Stretches the rest pose along its limbs to those lengths."""
    names, head, tail, w = [str(n) for n in figure["names"]], figure["head"], figure["tail"], figure["W"]
    ix, scale = {n: i for i, n in enumerate(names)}, np.tile(np.eye(3), (len(names), 1, 1))
    for (first, second, end), length in LIMBS.items():
        for s in SIDES:
            bone = head[ix[f"{end}.{s}"]] - head[ix[f"{first}.{s}"]]
            along = np.outer(unit(bone), unit(bone))
            for b in (first, second):
                scale[ix[f"{b}.{s}"]] += (length / np.linalg.norm(bone) - 1) * along
    at = head.copy()
    for i, p in enumerate(figure["parent"]):
        if p >= 0:
            at[i] = at[p] + scale[p] @ (head[i] - head[p])
    tail = at + np.einsum("bij,bj->bi", scale, tail - head)
    move = at - np.einsum("bij,bj->bi", scale, head)
    v = np.einsum("vb,bij,vj->vi", w, scale, figure["V"], optimize=True) + w @ move
    floor = np.array([0, 0, v[:, 2].min()])
    figure.update(V=v - floor, head=at - floor, tail=tail - floor)


def taper_elbows(rig, reach=.11, along=.022, around=9.0):
    """The mannequin was sculpted with bent arms, so on a straight arm its biceps ended in a step. Smooths
    the arm's outline along its length, as seen on a straight arm, and returns the new rest shape."""
    rest, pose = rig.rest.copy(), Pose(hips=rig.rest_hips)
    for s in SIDES:
        sh, el, wr = (rig.joint(f"{b}.{s}") for b in ("upperarm01", "lowerarm01", "wrist"))
        d = unit(wr - sh)
        pose.arms[s] = Arm(sh + d * 2, between(wr - el, d), unit((el - sh) - d * ((el - sh) @ d)))
        pose.legs[s] = Leg(rig.joint(f"foot.{s}"), np.eye(3), rig.joint(f"lowerleg01.{s}") - rig.rest_hips)
    solved = rig.solve(pose)
    A = np.einsum("vb,bij->vij", rig.weights, solved.turn)
    b = rig.weights @ (solved.at - np.einsum("bij,bj->bi", solved.turn, rig.head))
    straight = np.einsum("vij,vj->vi", A, rest) + b
    for s in SIDES:
        arm = rig.weights[:, [i for i, n in enumerate(rig.names) if n in {f"{p}arm0{k}.{s}" for p in ("upper", "lower") for k in (1, 2)}]].sum(1)
        elbow, wrist = solved.at[rig.ix[f"lowerarm01.{s}"]], solved.at[rig.ix[f"wrist.{s}"]]
        axes = frame(wrist - elbow, [0, 1, 0])
        p = (straight - elbow) @ axes
        near = np.where((arm > .6) & (np.abs(p[:, 0]) < reach + 2.5 * along))[0]
        t, far, angle = p[near, 0], np.hypot(p[near, 1], p[near, 2]), np.degrees(np.arctan2(p[near, 2], p[near, 1]))
        apart = (angle[:, None] - angle + 180) % 360 - 180
        k = np.exp(-.5 * ((t[:, None] - t) / along) ** 2 - .5 * (apart / around) ** 2)
        even = (k @ far) / k.sum(1)
        new = far + (1 - smoothstep(np.abs(t), .6 * reach, reach)) * (even - far)
        p[near, 1:] *= (new / far)[:, None]
        straight[near] = p[near] @ axes.T + elbow
    rest = np.linalg.solve(A, (straight - b)[:, :, None])[:, :, 0]
    return .5 * (rest + rest[rig.mirror] * FLIP)


# ----------------------------------------------------------------

# How the turn of a raised arm spreads over the skin, along a field that runs from the trunk (0) to the arm (1):
# where the collarbone, the shoulder blade and the arm take over
GIRDLE = ((.04, .50), (.22, .74), (.42, .98))


def raised_weights(rig):
    """The weights round the shoulders with the arms up, and the vertices they're for. The base mesh's own ones
    leave the chest and the back behind, so a raised arm blew up the armpit and pinched the shoulder."""
    v, w, ix, e = rig.rest, rig.weights.astype(float), rig.ix, rig.edges
    near = 1 / np.maximum(np.linalg.norm(v[e[:, 0]] - v[e[:, 1]], axis=1), 1e-4)
    a = sp.coo_matrix((np.r_[near, near], (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(len(v), len(v))).tocsr()
    lap = (sp.diags(np.asarray(a.sum(1)).ravel()) - a).tocsr()

    def smoothest(known, values):
        """Carries values on over the rest of the skin, as evenly as possible."""
        free, out = np.where(~known)[0], np.array(values, float)
        rest = lap[free]
        out[free] = spl.splu((rest[:, free] + 1e-9 * sp.identity(len(free))).tocsc()).solve(np.asarray(-(rest[:, known] @ out[known])))
        return out

    def split(bones):
        """How skin on any of these bones divides over them."""
        whole = w[:, bones].sum(1)
        part = smoothest(whole > .35, w[:, bones] / np.maximum(whole, 1e-9)[:, None])
        return part / np.maximum(part.sum(1, keepdims=True), 1e-9)
    out, changed = w.copy(), np.zeros(len(v), bool)
    neck = w[:, [i for i, b in enumerate(rig.names) if b.startswith(("neck", "head"))]].sum(1)
    trunk = [ix[b] for b in rig.SPINE]
    for s, m in zip(SIDES, (1, -1)):
        joint = rig.joint(f"upperarm01.{s}")
        along = (v - joint) @ unit(rig.joint(f"lowerarm01.{s}") - joint)
        arm, blade = ([ix[f"{b}.{s}"] for b in bones] for bones in (("upperarm01", "upperarm02"), ("clavicle", "shoulder01")))
        limb = w[:, [i for i, b in enumerate(rig.names) if b.endswith("." + s) and b.startswith(("upperarm", "lowerarm", "wrist", "finger", "metacarpal"))]].sum(1)
        one = (limb > .5) & (along > .10)
        nil = ~one & ((m * v[:, 0] < .045) | (v[:, 2] < 1.17) | (neck > .5))
        field = smoothest(one | nil, one)
        on = np.where((field > 1e-3) & (m * v[:, 0] > 0) & (along < .25))[0]
        first, second, third = (smoothstep(field[on], *k) for k in GIRDLE)
        whole = w[on][:, trunk + blade + arm].sum(1)
        out[np.ix_(on, trunk)] = ((1 - first) * whole)[:, None] * split(trunk)[on]
        out[np.ix_(on, blade)] = (np.array([first - second, second - third]) * whole).T
        out[np.ix_(on, arm)] = (third * whole)[:, None] * split(arm)[on]
        changed[on] = True
    at = np.where(changed)[0].astype(np.int32)
    return at, (out[at] / out[at].sum(1, keepdims=True)).round(4)


def say(text, started=time.time()):
    print(f"[{time.time() - started:5.0f} s] {text}", flush=True)


# The briefs' edges in the design, as (distance from the middle, height) in metres
LEG_FRONT = ((0, .020, .030, .040, .065, .095, .155, .25), (.872, .880, .905, .930, .964, .992, 1.022, 1.030))
LEG_BACK = ((0, .020, .030, .050, .075, .110, .150, .25), (.868, .874, .892, .918, .948, .988, 1.022, 1.030))


def briefs(posed, L, arms):
    """How far inside the briefs each vertex lies, in metres (negative outside): below the waistband's upper
    edge, and above the leg openings. The figure's material draws the edges where these are 0."""
    x, y, z = np.abs(posed[:, 0]), posed[:, 1], posed[:, 2]
    back = smoothstep(y, -.03, .06)
    top = (1 - back) * (1.054 + .034 * np.clip(x / .145, 0, 1.1) ** 2) + back * (1.081 + .006 * np.clip(x / .145, 0, 1.1) ** 2)

    def edge(points):
        line = PchipInterpolator(*points)
        at = line(np.clip(x, 0, .25))
        return (z - at) / np.sqrt(1 + line(np.clip(x, 0, .25), 1) ** 2)
    out = np.stack([top - z, (1 - back) * edge(LEG_FRONT) + back * edge(LEG_BACK)], 1).clip(-.08, .08)
    for _ in range(2):
        out -= .5 * (L @ out)
    return np.where(arms[:, None] > .3, -.08, out)


def sculpt(posed, quads, tris, w, names):
    """The muscles of the Muscle balance design, laid over the body. muscle_relief.py read them off the
    design's three pictures; of each, the half that faces the light serves both sides of the body.

    Returns how far every vertex moves out or in (metres), its place in the front and back pictures and in
    the side one (0 to 1), and how much it takes from front, back and side. The figure's material uses the
    last two to draw the lines that are finer than the mesh."""
    maps, n = np.load(HERE / "muscle-relief.npz"), normals(posed, quads, tris)
    per_m, (tall, wide) = float(maps["per_m"]), maps["front"].shape
    x, y, z = posed.T
    up = (8 + z * per_m) / tall
    places = {"front": (-np.abs(x), -y, -n[:, 1]), "back": (-np.abs(x), y, n[:, 1]),
              "side": (y - float(maps["side_middle"]), np.abs(x), n[:, 0] * np.sign(x))}
    limb = w[:, [i for i, b in enumerate(names) if b.startswith(("upperarm", "lowerarm", "wrist", "finger", "metacarpal"))]].sum(1)
    at, high, share = {}, [], []
    for view, (right, towards, facing) in places.items():
        at[view] = np.stack([(right * per_m + wide / 2) / wide, up], 1)
        i, j = (1 - up) * tall - .5, at[view][:, 0] * wide - .5
        i0, j0 = np.clip(i.round().astype(int), 0, tall - 1), np.clip(j.round().astype(int), 0, wide - 1)
        seen = np.abs(np.nan_to_num(maps[view + "_depth"][i0, j0], nan=9) - towards) < .014
        facing = np.clip(facing, 0, 1)
        if view == "side":                     # the arm hides the hip and the flank, and its edge isn't quite where ours is
            cover = np.zeros((tall, wide), bool)
            cover[i0[limb > .5], j0[limb > .5]] = True
            clear = distance_transform_edt(~binary_closing(cover, iterations=3)) / per_m
            facing = facing * np.maximum(limb > .5, smoothstep(map_coordinates(clear, [i, j], order=1, mode="nearest"), .02, .07)) ** .25
        share.append(seen * map_coordinates(maps[view + "_sure"] / 255, [i, j], order=1) * facing ** 4)
        high.append(map_coordinates(maps[view] * 1e-5, [i, j], order=1) * facing)
    share, high = np.array(share).T, np.array(high).T
    L = laplacian(len(posed), np.unique(edges_of(quads, tris), axis=0))
    for _ in range(14):
        share -= .5 * (L @ share)
    total = share.sum(1)
    bare = [i for i, b in enumerate(names) if b.startswith(("wrist", "finger", "metacarpal", "foot", "toe", "head") + FACE_BONES)]
    share *= (smoothstep(total, .02, .22) * (1 - smoothstep(w[:, bare].sum(1), .1, .6)) / np.maximum(total, 1e-6))[:, None]
    # the side picture has most of its body behind the arm, so it counts for less, and so do the arms themselves
    arm = w[:, [i for i, b in enumerate(names) if b.startswith(("upperarm", "lowerarm"))]].sum(1)
    share *= np.array([1, 1, .65]) * (1 - .35 * arm)[:, None]
    return (share * high).sum(1), np.hstack([at["front"], at["side"]]), share


def wrapped_body(points, point_normals, bones, base, quads, w):
    """Steps 2a and 2b: the base in the mannequin's pose and wrapped onto it. They take most of the time, so
    the result is kept in cache/ for `--quick`."""
    fit, kept = PoseFit(bones), CACHE / "wrapped.npz"
    if "--quick" in sys.argv and kept.exists():
        z = np.load(kept)
        return z["v"], z["plain"], z["quads"], z["w"], z["x"], fit, float(z["middle"])
    tree = cKDTree(points)
    x, skinned = fit.run(base, quads, w, points, point_normals, tree)

    # the mannequin's middle isn't quite at 0, so centre it: the figure is made symmetrical
    sub = points[(points[:, 2] > 1.0) & (points[:, 2] < 1.45)][::40]
    middle = min(np.linspace(-.01, .01, 41), key=lambda c: np.median(tree.query(sub * FLIP + [2 * c, 0, 0])[0]))
    points[:, 0] -= middle
    x[35] = 0
    mirror = cKDTree(base).query(base * FLIP)[1]
    q = skinned(x)
    wrap = Wrap(points, point_normals, bones)
    coarse = [(30, .03), (10, .03), (3, .03), (1, .025), (.3, .02), (.1, .02), (.05, .02)]
    q = wrap.run(.5 * (q + q[mirror] * FLIP), quads, w, coarse, 16, mirror)
    M, quads = subdivide(len(q), quads)
    q, w, plain = M @ q, M @ w, M @ skinned(x)
    mirror = cKDTree(q).query(q * FLIP)[1]
    q = wrap.run(q, quads, w, [(3, .015), (1, .012), (.4, .010)], 12, mirror)
    CACHE.mkdir(exist_ok=True)
    np.savez(kept, v=q, plain=plain, quads=quads, w=w, x=x, middle=middle)
    return q, plain, quads, w, x, fit, middle


def main():
    v, tris, region = load_mannequin()
    points, point_normals, _ = surface_points(v, tris, 500000, 1)
    base, quads, bones, w = load_base()
    q, plain, quads, w, x, fit, middle = wrapped_body(points, point_normals, bones, base, quads, w)
    limb = w[:, [i for i, b in enumerate(bones.names) if b.startswith(("upperarm", "lowerarm", "wrist", "finger", "metacarpal", "shoulder"))]].sum(1)
    q = like_design(own_neck(q, plain), limb)
    np.savez(CACHE / "body.npz", v=q, quads=quads)      # muscle_relief.py measures from this
    q, quads, cap, w = smooth_head(q, quads, w)
    say("made the head")
    # the hands, feet and head have points enough; the rest needs more of them to show its muscles
    fine = w[:, [i for i, b in enumerate(bones.names) if b.startswith(("wrist", "finger", "metacarpal", "foot", "toe", "head"))]].sum(1)
    fine = np.maximum(fine, fine[cKDTree(q).query(q * FLIP)[1]])
    q, quads, cap, w = refine(q, quads, cap, w, np.where(fine[quads].max(1) < .5)[0])
    arms = w[:, [i for i, b in enumerate(bones.names) if b.startswith(("upperarm", "lowerarm", "wrist", "finger", "metacarpal", "shoulder"))]].sum(1)
    worn = briefs(q, laplacian(len(q), np.unique(edges_of(quads, cap), axis=0)), arms)
    muscles, places, share = sculpt(q, quads, cap, w, bones.names)
    share *= (1 - smoothstep(worn.min(1), -.004, .008))[:, None]
    muscles *= 1 - smoothstep(worn.min(1), -.004, .008)
    figure = to_rest(q, w, bones, x, fit)
    figure.update(quads=quads, tris=cap, briefs=.5 * (worn + worn[figure["mi"]]), places=places, share=.5 * (share + share[figure["mi"]]))
    human_proportions(figure)
    save(CACHE / "before-elbows.npz", figure)
    plain = taper_elbows(Rig(CACHE / "before-elbows.npz"))
    figure["V"] = plain + normals(plain, quads, cap) * (.5 * (muscles + muscles[figure["mi"]]))[:, None]
    save(CACHE / "before-shoulders.npz", figure)
    figure["raised_at"], figure["raised"] = raised_weights(Rig(CACHE / "before-shoulders.npz"))
    save(HERE / "character.npz", figure)

    _, faces = np.unique(edges_of(quads, cap), axis=0, return_counts=True)
    size = (HERE / "character.npz").stat().st_size / 1e6
    say(f"character.npz: {len(q)} vertices, {(faces != 2).sum()} open or odd edges, {len(figure['names'])} bones, {size:.1f} MB")


def save(path, figure):
    """Single precision, with the tiniest weights dropped, so the file stays small."""
    w = np.where(figure["W"] < 1e-3, 0, figure["W"])
    small = {k: a.astype(np.float32) if a.dtype.kind == "f" else a for k, a in figure.items()}
    small["W"] = (w / w.sum(1, keepdims=True)).round(4).astype(np.float32)
    for k in ("quads", "tris", "mi", "parent"):
        small[k] = figure[k].astype(np.int32)
    np.savez_compressed(path, **small)


if __name__ == "__main__":
    main()
