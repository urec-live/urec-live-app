"""The figure's skeleton: posing with IK for hands and feet, and the skin that follows it.

Plain numpy, so a pose can be solved and checked without Blender. Units are metres. The figure faces
-Y, its left side is +X and Z is up. Rotations are 3x3 matrices in world axes that turn a part from
the rest pose (arms out to the sides, legs slightly apart) to where it is now.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path

import numpy as np

CHARACTER = Path(__file__).resolve().parent.parent / "character.npz"
SIDES = ("L", "R")
X, Y, Z = np.eye(3)


# ---------------------------------------------------------------- small maths

def unit(v):
    v = np.asarray(v, float)
    return v / max(np.linalg.norm(v), 1e-12)


def turn(axis, degrees):
    """Rotation about an axis (right-hand rule)."""
    a, r = unit(axis), np.radians(degrees)
    k = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + np.sin(r) * k + (1 - np.cos(r)) * k @ k


def to_rotvec(m):
    q = to_quat(m[None])[0]
    q = -q if q[0] < 0 else q                      # the short way round
    s = np.linalg.norm(q[1:])
    return np.zeros(3) if s < 1e-12 else q[1:] / s * 2 * np.arctan2(s, q[0])


def part(m, share):
    """This share of a rotation, along its own axis."""
    v = to_rotvec(m)
    a = np.linalg.norm(v)
    return np.eye(3) if a < 1e-12 else turn(v / a, np.degrees(a) * share)


def between(a, b):
    """The shortest rotation from direction a to direction b."""
    a, b = unit(a), unit(b)
    c = np.cross(a, b)
    s = np.linalg.norm(c)
    if s < 1e-9:
        return np.eye(3) if a @ b > 0 else turn(np.cross(a, X if abs(a[0]) < 0.9 else Y), 180)
    return turn(c / s, np.degrees(np.arctan2(s, a @ b)))


def frame(main, side):
    """Columns: main direction, the part of side across it, and their cross product."""
    m = unit(main)
    s = unit(np.asarray(side, float) - m * (np.asarray(side, float) @ m))
    return np.stack([m, s, np.cross(m, s)], 1)


def swing_twist(rel, axis):
    """Splits a rotation into a twist about the rest axis, followed by the shortest swing."""
    swing = between(axis, rel @ axis)
    return swing, swing.T @ rel


def angle(a, b):
    a, b = unit(a), unit(b)
    return float(np.degrees(np.arctan2(np.linalg.norm(np.cross(a, b)), a @ b)))


def to_quat(m):
    """Rotation matrices (n, 3, 3) to quaternions (n, 4), w first."""
    m = np.asarray(m, float)
    t = np.stack([1 + m[:, 0, 0] + m[:, 1, 1] + m[:, 2, 2], 1 + m[:, 0, 0] - m[:, 1, 1] - m[:, 2, 2],
                  1 - m[:, 0, 0] + m[:, 1, 1] - m[:, 2, 2], 1 - m[:, 0, 0] - m[:, 1, 1] + m[:, 2, 2]], 1)
    k = t.argmax(1)
    s = 2 * np.sqrt(np.maximum(t[np.arange(len(m)), k], 1e-20))
    yz, xz, xy = m[:, 2, 1] - m[:, 1, 2], m[:, 0, 2] - m[:, 2, 0], m[:, 1, 0] - m[:, 0, 1]
    axy, axz, ayz = m[:, 0, 1] + m[:, 1, 0], m[:, 0, 2] + m[:, 2, 0], m[:, 1, 2] + m[:, 2, 1]
    rows = np.stack([np.stack([s * s / 4, yz, xz, xy], 1), np.stack([yz, s * s / 4, axy, axz], 1),
                     np.stack([xz, axy, s * s / 4, ayz], 1), np.stack([xy, axz, ayz, s * s / 4], 1)], 1)
    q = rows[np.arange(len(m)), k] / s[:, None]
    return q / np.linalg.norm(q, axis=1, keepdims=True)


def quat_mul(a, b):
    w, x, y, z = np.moveaxis(a, -1, 0)
    W, XX, YY, ZZ = np.moveaxis(b, -1, 0)
    return np.stack([w * W - x * XX - y * YY - z * ZZ, w * XX + x * W + y * ZZ - z * YY,
                     w * YY - x * ZZ + y * W + z * XX, w * ZZ + x * YY - y * XX + z * W], -1)


# ---------------------------------------------------------------- poses

@dataclass
class Arm:
    """Where a hand goes. `hand` is the hand's world rotation, `wrist` the wrist joint's position and
    `elbow` the direction the elbow points, seen from the line between shoulder and wrist."""
    wrist: np.ndarray
    hand: np.ndarray
    elbow: np.ndarray


@dataclass
class Leg:
    """Where a foot goes. `foot` is the foot's world rotation, `ankle` the ankle joint's position and
    `knee` the direction the knee points."""
    ankle: np.ndarray
    foot: np.ndarray
    knee: np.ndarray


@dataclass
class Pose:
    """Everything that decides a pose. Angles are in degrees."""
    hips: np.ndarray                                   # middle of the two hip joints
    pelvis: np.ndarray = field(default_factory=lambda: np.eye(3))
    spine: tuple = (0.0, 0.0, 0.0, 0.0, 0.0)           # forward bend of each spine joint, lowest first
    neck: float = 0.0                                  # forward bend of the neck, spread over three joints
    head: float = 0.0                                  # forward nod of the head on the neck
    shoulder_up: dict = field(default_factory=lambda: {"L": 0.0, "R": 0.0})       # shoulder blade up
    shoulder_forward: dict = field(default_factory=lambda: {"L": 0.0, "R": 0.0})  # shoulder blade forward
    arms: dict = field(default_factory=dict)
    legs: dict = field(default_factory=dict)
    fingers: dict = field(default_factory=dict)        # side -> {bone: rotation on its parent, in rest axes}
    toes: dict = field(default_factory=lambda: {"L": 0.0, "R": 0.0})              # toes bent up


@dataclass
class Solved:
    """A pose worked out for every bone: `turn[i]` and `at[i]` (the joint at the bone's start)."""
    turn: np.ndarray
    at: np.ndarray
    angles: dict
    reach: dict                                        # how far each hand and foot missed its target


class Rig:
    SPINE = ("spine05", "spine04", "spine03", "spine02", "spine01")
    NECK = ("neck01", "neck02", "neck03")

    def __init__(self, path=CHARACTER):
        z = np.load(path)
        self.rest, self.quads, self.tris = z["V"].astype(float), z["quads"], z["tris"]
        self.names = [str(n) for n in z["names"]]
        self.ix = {n: i for i, n in enumerate(self.names)}
        self.parent, self.head, self.tail = z["parent"], z["head"].astype(float), z["tail"].astype(float)
        self.weights, self.mirror = z["W"].astype(np.float32), z["mi"]
        self.data = z
        self._measure()
        self._prepare_skin()

    # ------------------------------------------------------------ rest measurements

    def joint(self, name):
        return self.head[self.ix[name]]

    def _measure(self):
        j = self.joint
        self.rest_hips = (j("upperleg01.L") + j("upperleg01.R")) / 2
        self.limb = {}
        for s in SIDES:
            sh, el, wr = j(f"upperarm01.{s}"), j(f"lowerarm01.{s}"), j(f"wrist.{s}")
            hp, kn, an = j(f"upperleg01.{s}"), j(f"lowerleg01.{s}"), j(f"foot.{s}")
            flat = self.data["foot_flat"] if s == "L" else mirrored(self.data["foot_flat"])
            ahead = flat.T @ -Y                                    # where the toes point in the rest pose
            bend = unit(np.cross(el - sh, wr - el))               # the elbow's hinge: the rest arm is bent
            self.limb[s] = dict(
                arm=dict(upper=el - sh, fore=wr - el, hinge=bend),
                leg=dict(upper=kn - hp, fore=an - kn, hinge=unit(np.cross(ahead, kn - hp))), flat=flat)

        # the sole: how high the ankle is when the foot stands flat, and the vertices that touch the floor
        self.sole = {}
        for s in SIDES:
            i = self.ix[f"foot.{s}"]
            foot = self.weights[:, [k for k, n in enumerate(self.names) if n == f"foot.{s}" or (n.startswith("toe") and n.endswith("." + s))]]
            on = np.where(foot.sum(1) > 0.6)[0]
            high = ((self.rest[on] - self.head[i]) @ self.limb[s]["flat"].T)[:, 2]
            self.ankle_height = -float(np.sort(high)[:30].mean())
            self.sole[s] = on[high < -self.ankle_height + 0.006]

    def flat_foot(self, s, out=0.0):
        """The rotation of a foot that stands flat, its toes turned out by so many degrees."""
        return turn(Z, out if s == "L" else -out) @ self.limb[s]["flat"]

    def lengths(self, kind, side="L"):
        limb = self.limb[side][kind]
        return np.linalg.norm(limb["upper"]), np.linalg.norm(limb["fore"])

    # ------------------------------------------------------------ solving

    def solve(self, pose: Pose) -> Solved:
        n = len(self.names)
        G, at, done = np.tile(np.eye(3), (n, 1, 1)), np.zeros((n, 3)), np.zeros(n, bool)
        fixed, angles, reach = {}, {}, {}

        def put(name, rotation, position=None):
            fixed[self.ix[name]] = (rotation, position)

        def place(i):
            """Positions follow from the parent, unless a solver placed the joint itself."""
            if done[i]:
                return
            p = self.parent[i]
            if p >= 0:
                place(p)
            rotation, position = fixed.get(i, (None, None))
            G[i] = rotation if rotation is not None else G[p]
            at[i] = position if position is not None else at[p] + G[p] @ (self.head[i] - self.head[p])
            done[i] = True

        root = self.ix["root"]
        put("root", pose.pelvis, pose.hips + pose.pelvis @ (self.head[root] - self.rest_hips))
        g = pose.pelvis
        for name, bend in zip(self.SPINE, pose.spine):
            g = g @ turn(X, bend)
            put(name, g)
        chest = g
        for name in self.NECK:
            g = g @ turn(X, pose.neck / 3)
            put(name, g)
        put("head", g @ turn(X, pose.head))

        for s in SIDES:
            m = 1 if s == "L" else -1
            # the shoulder blade: up is a turn about the front-back axis, forward about the vertical one
            blade = chest @ turn(Y, -m * pose.shoulder_up[s]) @ turn(Z, -m * pose.shoulder_forward[s])
            put(f"clavicle.{s}", blade)
            place(self.ix[f"clavicle.{s}"])
            if s in pose.arms:
                self._arm(s, pose.arms[s], blade, chest, put, place, at, angles, reach)
            place(root)
            if s in pose.legs:
                self._leg(s, pose.legs[s], pose.pelvis, put, place, at, angles, reach)
                foot = pose.legs[s].foot
                across = foot @ self.limb[s]["flat"].T @ X
                for name in self.names:
                    if name.startswith("toe") and name.endswith(f"-1.{s}"):
                        put(name, turn(across, -pose.toes[s]) @ foot)
        for s, curls in pose.fingers.items():
            for finger in range(1, 6):
                g = pose.arms[s].hand
                for k in (1, 2, 3):
                    g = g @ curls.get(f"finger{finger}-{k}.{s}", np.eye(3))
                    put(f"finger{finger}-{k}.{s}", g)
        for i in range(n):
            place(i)
        angles.update(spine=sum(pose.spine), neck=pose.neck + pose.head)
        for s in SIDES:
            angles[f"shoulder_up.{s}"], angles[f"shoulder_forward.{s}"] = pose.shoulder_up[s], pose.shoulder_forward[s]
        return Solved(G, at, angles, reach)

    def _two_bones(self, start, target, a, b, pole):
        """The middle joint of a two-bone chain, and how far the target was out of reach."""
        d = target - start
        dist = np.linalg.norm(d)
        longest, shortest = (a + b) * 0.9995, abs(a - b) * 1.001
        reach = np.clip(dist, shortest, longest)
        d = unit(d)
        end = start + d * reach
        x = (a * a - b * b + reach * reach) / (2 * reach)
        h = np.sqrt(max(a * a - x * x, 0))
        side = unit(pole - d * (pole @ d))
        return start + d * x + side * h, end, abs(dist - reach), side

    def _arm(self, s, arm, blade, chest, put, place, at, angles, reach):
        limb = self.limb[s]["arm"]
        a, b = self.lengths("arm", s)
        # The shoulder joint rides on a bone that follows the arm part of the way, as the deltoid does.
        # That moves the joint a little, so solve twice.
        cap = blade
        for _ in range(3):
            put(f"shoulder01.{s}", cap)
            i, c = self.ix[f"shoulder01.{s}"], self.ix[f"clavicle.{s}"]
            start = at[c] + blade @ (self.head[i] - self.head[c]) + cap @ (self.joint(f"upperarm01.{s}") - self.head[i])
            elbow, wrist, miss, side = self._two_bones(start, arm.wrist, a, b, arm.elbow)
            upper, fore = elbow - start, wrist - elbow
            hinge = np.cross(upper, fore)
            hinge = unit(hinge) if np.linalg.norm(hinge) > 1e-4 * a * b else unit(np.cross(side, unit(wrist - start)))
            g = frame(upper, hinge) @ frame(limb["upper"], limb["hinge"]).T
            swing, twist = swing_twist(blade.T @ g, unit(limb["upper"]))
            cap = blade @ part(swing, 0.30)
        reach[f"hand.{s}"] = miss
        put(f"upperarm01.{s}", blade @ swing @ part(twist, 0.35), start)
        put(f"upperarm02.{s}", blade @ swing @ part(twist, 0.85), start + g @ (self.joint(f"upperarm02.{s}") - self.joint(f"upperarm01.{s}")))
        f = frame(fore, hinge) @ frame(limb["fore"], limb["hinge"]).T
        wrist_swing, roll = swing_twist(f.T @ arm.hand, unit(limb["fore"]))
        put(f"lowerarm01.{s}", f @ part(roll, 0.22), elbow)
        put(f"lowerarm02.{s}", f @ part(roll, 0.72), elbow + f @ (self.joint(f"lowerarm02.{s}") - self.joint(f"lowerarm01.{s}")))
        put(f"wrist.{s}", arm.hand, wrist)
        # anatomical angles, for the checks
        m = 1 if s == "L" else -1
        u = chest.T @ unit(upper)
        angles[f"elbow.{s}"] = angle(upper, fore)
        angles[f"arm_raise.{s}"] = angle(u, -Z)
        angles[f"arm_out.{s}"] = float(np.degrees(np.arctan2(m * u[0], -u[1])))   # 0 ahead, 90 to the side, over 90 behind
        angles[f"forearm_roll.{s}"] = float(np.degrees(to_rotvec(roll) @ unit(limb["fore"]))) * m
        # the wrist, from how the forearm runs into the hand
        hand = self.hand_axes(s)
        line = arm.hand.T @ unit(fore)
        angles[f"wrist_back.{s}"] = float(np.degrees(np.arctan2(line @ hand["palm"], line @ hand["along"])))   # bent back
        angles[f"wrist_side.{s}"] = float(np.degrees(np.arcsin(np.clip(-line @ hand["across"], -1, 1))))       # towards the thumb

    def _leg(self, s, leg, pelvis, put, place, at, angles, reach):
        limb = self.limb[s]["leg"]
        a, b = self.lengths("leg", s)
        i, r = self.ix[f"upperleg01.{s}"], self.ix["root"]
        start = at[r] + pelvis @ (self.head[i] - self.head[r])
        knee, ankle, miss, side = self._two_bones(start, leg.ankle, a, b, leg.knee)
        reach[f"foot.{s}"] = miss
        upper, fore = knee - start, ankle - knee
        hinge = np.cross(side, unit(ankle - start))
        g = frame(upper, hinge) @ frame(limb["upper"], limb["hinge"]).T
        swing, twist = swing_twist(pelvis.T @ g, unit(limb["upper"]))
        put(f"upperleg01.{s}", pelvis @ swing @ part(twist, 0.45), start)
        put(f"upperleg02.{s}", pelvis @ swing @ part(twist, 0.9), start + g @ (self.joint(f"upperleg02.{s}") - self.joint(f"upperleg01.{s}")))
        f = frame(fore, hinge) @ frame(limb["fore"], limb["hinge"]).T
        _, roll = swing_twist(f.T @ leg.foot, unit(limb["fore"]))
        put(f"lowerleg01.{s}", f @ part(roll, 0.15), knee)
        put(f"lowerleg02.{s}", f @ part(roll, 0.6), knee + f @ (self.joint(f"lowerleg02.{s}") - self.joint(f"lowerleg01.{s}")))
        put(f"foot.{s}", leg.foot, ankle)
        m = 1 if s == "L" else -1
        u = pelvis.T @ unit(upper)
        flat = self.limb[s]["flat"]
        sole_up = leg.foot @ flat.T @ Z
        ahead = leg.foot @ flat.T @ -Y
        angles[f"knee.{s}"] = angle(upper, fore)
        angles[f"hip.{s}"] = float(np.degrees(np.arctan2(-u[1], -u[2])))           # forward bend of the thigh on the pelvis
        angles[f"hip_out.{s}"] = float(np.degrees(np.arcsin(np.clip(m * u[0], -1, 1))))
        shin = -unit(fore)
        angles[f"ankle.{s}"] = float(np.degrees(np.arctan2(shin @ ahead, shin @ sole_up)))   # shin leaning over the foot
        # how far the knee points away from the toes, seen from above; a nearly straight leg has no such direction
        angles[f"knee_over_toes.{s}"] = 0.0
        if angles[f"knee.{s}"] > 35:
            toes, out = unit(ahead * [1, 1, 0]), unit((knee - ankle) * [1, 1, 0])
            angles[f"knee_over_toes.{s}"] = m * float(np.degrees(np.arctan2(np.cross(toes, out) @ Z, toes @ out)))

    # ------------------------------------------------------------ hands

    def hand_axes(self, s):
        """The hand in the rest pose: `along` (wrist to knuckles), `across` (little finger to index
        finger) and `palm` (out of the palm)."""
        if not hasattr(self, "_hands"):
            self._hands = {}
        if s not in self._hands:
            k = [self.joint(f"finger{f}-1.{s}") for f in (2, 3, 4, 5)]
            along, across = unit((k[1] + k[2]) / 2 - self.joint(f"wrist.{s}")), unit(k[0] - k[3])
            across = unit(across - along * (across @ along))
            palm = np.cross(along, across) if s == "L" else np.cross(across, along)
            # towards the side the thumb sits on, where the fingers curl
            self._hands[s] = dict(along=along, across=across, palm=palm, knuckles=np.array(k))
        return self._hands[s]

    # ------------------------------------------------------------ skin

    def _prepare_skin(self):
        import scipy.sparse as sp

        n = len(self.rest)
        q, t = self.quads, self.tris
        e = np.vstack([q[:, [i, (i + 1) % 4]] for i in range(4)] + [t[:, [i, (i + 1) % 3]] for i in range(3)])
        e = np.unique(np.sort(e, 1), axis=0)
        A = sp.coo_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)).tocsr()
        self.edges = e
        self.average = sp.diags(1 / np.asarray(A.sum(1)).ravel()) @ A
        self.neighbour = A.indices[A.indptr[:-1]]
        # Joints fold and crease; bones don't. Smooth where several bones share the skin.
        share = (self.weights ** 2).sum(1)
        mixed = np.clip((1 - share) / 0.45, 0, 1)
        for _ in range(8):
            mixed = np.maximum(mixed, 0.5 * (mixed + self.average @ mixed))
        finger = self.weights[:, [i for i, b in enumerate(self.names) if b.startswith(("finger", "toe", "metacarpal"))]].sum(1)
        self.mush = mixed * (1 - 0.85 * np.clip(finger, 0, 1))
        self._pivot = self.weights.argmax(1)
        base = self._smoothed(self.rest)
        self._delta = np.einsum("nji,nj->ni", self._frames(base), self.rest - base)

    def _smoothed(self, v, rounds=14):
        for _ in range(rounds):
            v = v + 0.5 * (self.average @ v - v)
        return v

    def _frames(self, v):
        normal = normals(v, self.quads, self.tris)
        t = v[self.neighbour] - v
        t -= normal * np.einsum("ij,ij->i", t, normal)[:, None]
        t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-12)
        return np.stack([normal, t, np.cross(normal, t)], 2)

    def skin(self, solved: Solved, volume=0.75):
        """The deformed surface. Dual quaternions keep limbs round at a twist, plain blending keeps
        bent joints from bulging; `volume` mixes the two. Then joints are smoothed while the sculpted
        detail is put back (a delta mush)."""
        G, move = solved.turn, solved.at - np.einsum("bij,bj->bi", solved.turn, self.head)
        W, v = self.weights, self.rest
        plain = np.einsum("vb,bij->vij", W, G, optimize=True)
        linear = np.einsum("vij,vj->vi", plain, v) + W @ move
        q = to_quat(G)
        dual = 0.5 * quat_mul(np.concatenate([np.zeros((len(move), 1)), move], 1), q)
        sign = np.sign(q[self._pivot] @ q.T)
        sign[sign == 0] = 1
        w = W * sign
        real, du = w @ q, w @ dual
        norm = np.linalg.norm(real, axis=1, keepdims=True)
        real, du = real / norm, du / norm
        du -= real * np.einsum("ij,ij->i", real, du)[:, None]
        r, xyz = real[:, :1], real[:, 1:]
        turned = v + 2 * np.cross(xyz, np.cross(xyz, v) + r * v)
        shift = 2 * (r * du[:, 1:] - du[:, :1] * xyz + np.cross(xyz, du[:, 1:]))
        out = volume * (turned + shift) + (1 - volume) * linear
        base = self._smoothed(out)
        mushed = base + np.einsum("nij,nj->ni", self._frames(base), self._delta)
        return out + self.mush[:, None] * (mushed - out)


def bend_in_plane(start, end, a, b, normal, usual):
    """The direction a knee or elbow points so that it stays in the plane through `end` square to `normal`:
    the knee over the toes, or the forearm under the bar. Close to straight, where that plane says little,
    it goes back to the usual direction."""
    d = end - start
    far = np.clip(np.linalg.norm(d), abs(a - b) * 1.001, (a + b) * 0.9995)
    d = unit(d)
    x = (a * a - b * b + far * far) / (2 * far)
    h = np.sqrt(max(a * a - x * x, 1e-10))
    u = unit(usual - d * (usual @ d))
    v = np.cross(d, u)
    along, across, goal = h * (normal @ u), h * (normal @ v), normal @ (end - start - d * x)
    size = max(np.hypot(along, across), 1e-9)
    middle, half = np.arctan2(across, along), np.arccos(np.clip(goal / size, -1, 1))
    angles = [(middle + k * half + np.pi) % (2 * np.pi) - np.pi for k in (-1, 1)]
    best = min(angles, key=abs)
    sure = np.clip((h / (a + b) - 0.03) / 0.19, 0, 1)                  # all the way at a bend of about 50 degrees
    best *= sure * sure * (3 - 2 * sure)
    return np.cos(best) * u + np.sin(best) * v


def mirrored(m):
    """The same rotation on the other side of the body."""
    f = np.diag([-1.0, 1, 1])
    return f @ m @ f


def normals(v, quads, tris=None):
    out = np.zeros_like(v)
    c = np.cross(v[quads[:, 2]] - v[quads[:, 0]], v[quads[:, 3]] - v[quads[:, 1]])
    for i in range(4):
        np.add.at(out, quads[:, i], c)
    if tris is not None and len(tris):
        c = np.cross(v[tris[:, 1]] - v[tris[:, 0]], v[tris[:, 2]] - v[tris[:, 0]])
        for i in range(3):
            np.add.at(out, tris[:, i], c)
    return out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-12)
