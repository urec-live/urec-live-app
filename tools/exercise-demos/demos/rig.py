"""The figure's skeleton: posing with IK for hands and feet, and the skin that follows it.

Plain numpy, so a pose can be solved and checked without Blender. Units are metres. The figure faces
-Y, its left side is +X and Z is up. Rotations are 3x3 matrices in world axes that turn a part from
the rest pose (arms out to the sides, legs slightly apart) to where it is now.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field
from functools import cached_property
from pathlib import Path

import numpy as np
import scipy.sparse as sp

CHARACTER = Path(__file__).resolve().parent.parent / "character.npz"
SIDES = ("L", "R")
X, Y, Z = np.eye(3)


# ---------------------------------------------------------------- small maths

# A pose takes thousands of these, so they're written out for single vectors: numpy's general ones are ten times slower.

def length(v):
    return math.sqrt(v @ v)


def unit(v):
    v = np.asarray(v, float)
    return v / max(length(v), 1e-12)


def cross(a, b):
    (ax, ay, az), (bx, by, bz) = a.tolist(), b.tolist()
    return np.array([ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx])


def turn(axis, degrees):
    """Rotation about an axis (right-hand rule)."""
    (x, y, z), r = unit(axis).tolist(), math.radians(degrees)
    c, s = math.cos(r), math.sin(r)
    t = 1 - c
    return np.array([[c + x * x * t, x * y * t - z * s, x * z * t + y * s],
                     [y * x * t + z * s, c + y * y * t, y * z * t - x * s],
                     [z * x * t - y * s, z * y * t + x * s, c + z * z * t]])


def to_rotvec(m):
    (a, b, c), (d, e, f), (g, h, i) = m.tolist()
    t = (1 + a + e + i, 1 + a - e - i, 1 - a + e - i, 1 - a - e + i)
    k = t.index(max(t))
    q = ((t[0], h - f, c - g, d - b), (h - f, t[1], b + d, c + g), (c - g, b + d, t[2], f + h), (d - b, c + g, f + h, t[3]))[k]
    v = np.array(q[1:]) * (-1 if q[0] < 0 else 1)                   # the short way round
    s = length(v)
    return np.zeros(3) if s < 1e-12 * max(t) else v / s * 2 * math.atan2(s, abs(q[0]))


def part(m, share):
    """This share of a rotation, along its own axis."""
    v = to_rotvec(m)
    a = length(v)
    return np.eye(3) if a < 1e-12 else turn(v / a, math.degrees(a) * share)


def between(a, b):
    """The shortest rotation from direction a to direction b."""
    a, b = unit(a), unit(b)
    c = cross(a, b)
    s = length(c)
    if s < 1e-9:
        return np.eye(3) if a @ b > 0 else turn(cross(a, X if abs(a[0]) < 0.9 else Y), 180)
    return turn(c / s, math.degrees(math.atan2(s, a @ b)))


def frame(main, side):
    """Columns: main direction, the part of side across it, and their cross product."""
    m, side = unit(main), np.asarray(side, float)
    s = unit(side - m * (side @ m))
    return np.array([m, s, cross(m, s)]).T


def swing_twist(rel, axis):
    """Splits a rotation into a twist about the rest axis, followed by the shortest swing."""
    swing = between(axis, rel @ axis)
    return swing, swing.T @ rel


def ease(a, low=0.0, high=1.0):
    """From 0 to 1 between low and high, starting and stopping gently."""
    u = np.clip((a - low) / (high - low), 0, 1)
    return u * u * (3 - 2 * u)


def angle(a, b):
    a, b = unit(a), unit(b)
    return math.degrees(math.atan2(length(cross(a, b)), a @ b))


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
    # The flesh that bunches up beside the neck as an arm goes overhead. For each lump: how far it moves, how
    # far that reaches along and across the arm, its middle seen from the shoulder joint (along the arm, towards
    # the neck) and which way it moves (towards the neck, along the arm). Metres.
    BUNCH = ((.055, .085, .050, .055, -.005, 1, 0), (.040, .045, .040, -.010, .040, .25, 1))

    def __init__(self, path=CHARACTER):
        z = np.load(path)
        self.rest, self.quads, self.tris = z["V"].astype(float), z["quads"], z["tris"]
        self.names = [str(n) for n in z["names"]]
        self.ix = {n: i for i, n in enumerate(self.names)}
        self.parent, self.head, self.tail = z["parent"], z["head"].astype(float), z["tail"].astype(float)
        self.weights, self.mirror = z["W"].astype(np.float32), z["mi"]
        self.raised = self.weights.copy()                  # the weights with the arms up
        if "raised" in z:                                  # not yet, while the figure is being built
            self.raised[z["raised_at"]] = z["raised"]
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
        self.sole, self._palms = {}, {}
        for s in SIDES:
            i = self.ix[f"foot.{s}"]
            foot = self.weights[:, [k for k, n in enumerate(self.names) if n == f"foot.{s}" or (n.startswith("toe") and n.endswith("." + s))]]
            on = np.where(foot.sum(1) > 0.6)[0]
            high = ((self.rest[on] - self.head[i]) @ self.limb[s]["flat"].T)[:, 2]
            self.ankle_height = -float(np.sort(high)[:30].mean())
            self.sole[s] = on[high < -self.ankle_height + 0.006]

    @cached_property
    def ball(self):
        """The joints of the toes, seen from the ankle of a flat foot."""
        flat = self.limb["L"]["flat"]
        return np.mean([flat @ (self.joint(f"toe{n}-1.L") - self.joint("foot.L")) for n in (1, 2, 3)], 0) * [0, 1, 1]

    def palm(self, s):
        """The skin that a flat hand rests on, and the middle of it, in the rest pose."""
        if s not in self._palms:
            axes = self.hand_axes(s)
            middle = axes["knuckles"].mean(0) - axes["along"] * .025
            v = self.rest - middle
            near = np.where((np.abs(v @ axes["across"]) < .028) & (np.abs(v @ axes["along"]) < .024) & (np.abs(v @ axes["palm"]) < .05))[0]
            deep = v[near] @ axes["palm"]
            level = np.percentile(deep, 97)
            self._palms[s] = near[deep > level - .004], middle + axes["palm"] * level
        return self._palms[s]

    def flat_foot(self, s, out=0.0):
        """The rotation of a foot that stands flat, its toes turned out by so many degrees."""
        return turn(Z, out if s == "L" else -out) @ self.limb[s]["flat"]

    def lengths(self, kind, side="L"):
        limb = self.limb[side][kind]
        return np.linalg.norm(limb["upper"]), np.linalg.norm(limb["fore"])

    # ------------------------------------------------------------ solving

    def solve(self, pose: Pose, only=None) -> Solved:
        """Works out every bone. With `only` a side, just the trunk and that arm: quicker, for finding a hand's place."""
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
            if only and s != only:
                continue
            if s in pose.arms:
                self._arm(s, pose.arms[s], blade, chest, put, place, at, angles, reach)
            if only:
                place(self.ix[f"wrist.{s}"])
                return Solved(G, at, angles, reach)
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
        dist = length(d)
        longest, shortest = (a + b) * 0.9995, abs(a - b) * 1.001
        reach = min(max(dist, shortest), longest)
        d = unit(d)
        end = start + d * reach
        x = (a * a - b * b + reach * reach) / (2 * reach)
        h = math.sqrt(max(a * a - x * x, 0))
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
            hinge = cross(upper, fore)
            hinge = unit(hinge) if length(hinge) > 1e-4 * a * b else unit(cross(side, unit(wrist - start)))
            g = frame(upper, hinge) @ frame(limb["upper"], limb["hinge"]).T
            swing, twist = swing_twist(blade.T @ g, unit(limb["upper"]))
            cap = blade @ part(swing, 0.30)
        reach[f"hand.{s}"] = miss
        u = chest.T @ unit(upper)
        high = angle(u, -Z)
        # overhead, the arm's turn about itself would drag the chest round the shoulder
        put(f"upperarm01.{s}", blade @ swing @ part(twist, 0.35 - 0.30 * ease(high, 95, 160)), start)
        put(f"upperarm02.{s}", blade @ swing @ part(twist, 0.85), start + g @ (self.joint(f"upperarm02.{s}") - self.joint(f"upperarm01.{s}")))
        f = frame(fore, hinge) @ frame(limb["fore"], limb["hinge"]).T
        wrist_swing, roll = swing_twist(f.T @ arm.hand, unit(limb["fore"]))
        put(f"lowerarm01.{s}", f @ part(roll, 0.22), elbow)
        put(f"lowerarm02.{s}", f @ part(roll, 0.72), elbow + f @ (self.joint(f"lowerarm02.{s}") - self.joint(f"lowerarm01.{s}")))
        put(f"wrist.{s}", arm.hand, wrist)
        # anatomical angles, for the checks
        m = 1 if s == "L" else -1
        angles[f"elbow.{s}"] = angle(upper, fore)
        angles[f"arm_raise.{s}"] = high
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
        hinge = cross(side, unit(ankle - start))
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
        # how far the knee points away from the toes, looking down on the sole; a nearly straight leg has no such
        # direction, and over an upright shin a knee a little to the side says little
        angles[f"knee_over_toes.{s}"] = 0.0
        if angles[f"knee.{s}"] > 35:
            out = knee - ankle
            angles[f"knee_over_toes.{s}"] = m * math.degrees(math.atan2(cross(ahead, out) @ sole_up, max(abs(ahead @ out), 0.12)))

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
        n = len(self.rest)
        q, t = self.quads, self.tris
        e = np.vstack([q[:, [i, (i + 1) % 4]] for i in range(4)] + [t[:, [i, (i + 1) % 3]] for i in range(3)])
        e = np.unique(np.sort(e, 1), axis=0)
        A = sp.coo_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)).tocsr()
        self.edges = e
        self.average = sp.diags(1 / np.asarray(A.sum(1)).ravel()) @ A
        self.neighbour = A.indices[A.indptr[:-1]]
        # Joints fold and crease; bones don't. Smooth where several bones share the skin.
        finger = self.weights[:, [i for i, b in enumerate(self.names) if b.startswith(("finger", "toe", "metacarpal"))]].sum(1)

        def folds(weights):
            mixed = np.clip((1 - (weights ** 2).sum(1)) / 0.45, 0, 1)
            for _ in range(8):
                mixed = np.maximum(mixed, 0.5 * (mixed + self.average @ mixed))
            return mixed * (1 - 0.85 * np.clip(finger, 0, 1))
        self._mush = folds(self.weights), folds(self.raised)
        # Dual quaternions keep limbs round at a twist, plain blending keeps bent joints from bulging. This is how
        # much of the first is used; less of it round a raised shoulder.
        girdle = self.raised[:, [i for i, b in enumerate(self.names) if b.startswith(("clavicle", "shoulder"))]].sum(1)
        self._volume = np.full(n, 0.75), 0.75 - 0.45 * np.clip(girdle / 0.6, 0, 1)
        # few bones move any one point, so both sets of weights are kept as sparse ones with the same pattern
        pattern = sp.csr_matrix((self.weights > 0) | (self.raised > 0))
        self._of, self._bones, self._starts = np.repeat(np.arange(n), np.diff(pattern.indptr)), pattern.indices, pattern.indptr
        self._w = self.weights[self._of, self._bones].astype(float), self.raised[self._of, self._bones].astype(float)
        self._pivot = self.weights.argmax(1)
        corners = np.concatenate([q.T.ravel(), t.T.ravel()])
        face = np.concatenate([np.tile(np.arange(len(q)), 4), np.tile(len(q) + np.arange(len(t)), 3)])
        self._faces = sp.csr_matrix((np.ones(len(corners)), (corners, face)), shape=(n, len(q) + len(t)))
        base = self.smoothed(self.rest)
        self._delta = np.einsum("nji,nj->ni", self._frames(base), self.rest - base)

    def smoothed(self, v, rounds=14):
        for _ in range(rounds):
            v = v + 0.5 * (self.average @ v - v)
        return v

    def normals(self, v):
        q, t = self.quads, self.tris
        across = np.vstack([cross_rows(v[q[:, 2]] - v[q[:, 0]], v[q[:, 3]] - v[q[:, 1]]), cross_rows(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])])
        out = self._faces @ across
        return out / np.maximum(np.sqrt(np.einsum("ij,ij->i", out, out)), 1e-12)[:, None]

    def _frames(self, v):
        normal = self.normals(v)
        t = v[self.neighbour] - v
        t -= normal * np.einsum("ij,ij->i", t, normal)[:, None]
        t /= np.maximum(np.sqrt(np.einsum("ij,ij->i", t, t)), 1e-12)[:, None]
        return np.stack([normal, t, cross_rows(normal, t)], 2)

    def skin(self, solved: Solved):
        """The deformed surface: every point follows its bones, then joints are smoothed while the sculpted
        detail is put back (a delta mush). As an arm goes up, its turn is spread over the collarbone and the
        shoulder blade too."""
        left, right = (ease(solved.angles.get(f"arm_raise.{s}", 0.0), 25, 85) for s in SIDES)
        v, up = self.rest, np.where(self.rest[:, 0] > 0, left, right)
        (volume, mush), (w0, w1) = (a + up * (b - a) for a, b in (self._volume, self._mush)), self._w
        w, volume, size = w0 + up[self._of] * (w1 - w0), volume[:, None], (len(v), len(self.names))
        G, move = solved.turn, solved.at - np.einsum("bij,bj->bi", solved.turn, self.head)
        plain = sp.csr_matrix((w, self._bones, self._starts), size) @ np.hstack([G.reshape(-1, 9), move])
        linear = np.einsum("vij,vj->vi", plain[:, :9].reshape(-1, 3, 3), v) + plain[:, 9:]
        q = to_quat(G)
        dual = 0.5 * quat_mul(np.concatenate([np.zeros((len(move), 1)), move], 1), q)
        sign = np.where(q @ q.T < 0, -1.0, 1.0)[self._pivot[self._of], self._bones]
        both = sp.csr_matrix((w * sign, self._bones, self._starts), size) @ np.hstack([q, dual])
        both /= np.sqrt(np.einsum("ij,ij->i", both[:, :4], both[:, :4]))[:, None]
        real, du = both[:, :4], both[:, 4:]
        du = du - real * np.einsum("ij,ij->i", real, du)[:, None]
        r, xyz = real[:, :1], real[:, 1:]
        turned = v + 2 * cross_rows(xyz, cross_rows(xyz, v) + r * v)
        shift = 2 * (r * du[:, 1:] - du[:, :1] * xyz + cross_rows(xyz, du[:, 1:]))
        out = volume * (turned + shift) + (1 - volume) * linear
        base = self.smoothed(out)
        mushed = base + np.einsum("nij,nj->ni", self._frames(base), self._delta)
        return self._bunch(solved, out + mush[:, None] * (mushed - out))

    def _bunch(self, solved, v):
        for s, m in zip(SIDES, (1, -1)):
            high = ease(solved.angles.get(f"arm_raise.{s}", 0.0), 95, 170)
            if high < 1e-3:
                continue
            joint, elbow, low, neck = (solved.at[self.ix[b]] for b in (f"upperarm01.{s}", f"lowerarm01.{s}", "neck01", "neck03"))
            along = unit(elbow - joint)
            to = frame(along, neck - joint)                            # along the arm, towards the neck, and across both
            near = np.where(np.linalg.norm(v - joint, axis=1) < 0.30)[0]
            at = (v[near] - joint) @ to
            beside = high * ease(m * ((v[near] - low) @ solved.turn[self.ix["spine01"]][:, 0]), .03, .10)
            move = np.zeros((len(near), 3))
            for far, long, wide, x, y, towards, up in self.BUNCH:
                lump = np.exp(-(((at - [x, y, 0]) / [long, wide, 1.3 * wide]) ** 2).sum(1) / 2)
                move += (far * beside * lump)[:, None] * unit([up, towards, 0])
            v = v.copy()
            v[near] += move @ to.T
        return v


def bend_in_plane(start, end, a, b, normal, usual):
    """The direction a knee or elbow points so that it stays in the plane through `end` square to `normal`:
    the knee over the toes, or the forearm under the bar. Close to straight, where that plane says little,
    it goes back to the usual direction."""
    d = end - start
    far = min(max(length(d), abs(a - b) * 1.001), (a + b) * 0.9995)
    d = unit(d)
    x = (a * a - b * b + far * far) / (2 * far)
    h = np.sqrt(max(a * a - x * x, 1e-10))
    u = unit(usual - d * (usual @ d))
    v = cross(d, u)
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


def cross_rows(a, b):
    """Cross products of two lists of vectors."""
    (ax, ay, az), (bx, by, bz) = a.T, b.T
    return np.stack([ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx], 1)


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
