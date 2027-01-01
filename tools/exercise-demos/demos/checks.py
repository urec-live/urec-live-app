"""Automatic checks on every pose, run before anything is rendered: hands stay on the grip, planted feet
don't slide, joints stay in range, nothing passes through anything, nothing leaves the picture, and the
loop ends where it starts. Each movement adds its own rules from the catalog's form cues."""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from scipy.spatial import cKDTree

from .rig import SIDES, angle

# Degrees. Comfortable ranges for a healthy adult, a little inside the anatomical limits.
JOINTS = {
    "elbow": (-1, 148), "arm_raise": (0, 180), "forearm_roll": (-85, 85), "wrist_back": (-25, 32), "wrist_side": (-25, 23),
    "knee": (-1, 135), "hip": (-20, 128), "hip_out": (-20, 45), "ankle": (-40, 36), "knee_over_toes": (-8, 8),
    "shoulder_up": (-10, 30), "shoulder_forward": (-20, 20),
}
TRUNK = {"spine": (-25, 30), "neck": (-45, 45)}
RIGID, SKIN = 0.004, 0.015          # metres: how far skin may press into steel, and into other skin
THIN, FAR = 12, 0.06                # every point of the body is within 5 cm of one in twelve of them
STILL = (np.eye(3), np.zeros(3))
LIMBS = {"upper arm": ("upperarm", "upperarm01", "lowerarm01"), "forearm": ("lowerarm", "lowerarm01", "wrist"),
         "thigh": ("upperleg", "upperleg01", "lowerleg01"), "shin": ("lowerleg", "lowerleg01", "foot")}


@dataclass
class Result:
    name: str
    worst: float
    limit: str
    ok: bool
    pose: int
    unit: str = "mm"

    def __str__(self):
        mark = "ok  " if self.ok else "FAIL"
        return f"  {mark} {self.name}: {self.worst:.1f} {self.unit} (allowed {self.limit}), pose {self.pose}"


def over(name, values, limit, unit="mm"):
    """Passes when no value is above the limit."""
    values = np.asarray(values, float)
    i = int(values.argmax())
    return Result(name, float(values[i]), f"up to {limit:g}", bool(values[i] <= limit), i, unit)


def into(place, points):
    """Points in the axes of a piece that stands at `place`."""
    r, t = place
    return (points - t) @ np.linalg.inv(r).T


def within(name, values, low, high, unit="degrees"):
    values = np.asarray(values, float)
    out = np.maximum(low - values, values - high)
    i = int(out.argmax())
    return Result(name, float(values[i]), f"{low:g} to {high:g}", bool(out[i] <= 1e-6), i, unit)


class Checker:
    def __init__(self, rig, movement):
        self.rig, self.movement = rig, movement
        part = {"trunk": self._moved_by(("root", "pelvis", "spine", "neck", "clavicle")), "head": self._moved_by(("head",))}
        for s in SIDES:
            part["hand", s] = self._moved_by(("wrist", "finger", "metacarpal"), s)
            part["foot", s] = self._moved_by(("foot", "toe"), s)
            for name, (bones, start, end) in LIMBS.items():
                a, b = rig.joint(f"{start}.{s}"), rig.joint(f"{end}.{s}")
                i = self._moved_by((bones,), s)
                along = (rig.rest[i] - a) @ (b - a) / ((b - a) @ (b - a))
                part[name, s], part[f"near {name}", s] = i[along > 0.45], i[along < 0.7]
        empty = [k for k, i in part.items() if len(i) < 500]
        if empty:
            raise ValueError(f"the checks would miss these parts, the figure has too few points there: {empty}")
        self.part, self.pieces = part, {p.name: p for p in movement.gear} if movement else {}
        self.hand = {s: np.where(rig.weights[:, [i for i, n in enumerate(rig.names) if n.startswith(("wrist", "finger", "metacarpal")) and
                                                 n.endswith("." + s)]].sum(1) > 0.05)[0] for s in SIDES}
        self.sole = {}
        for s in SIDES:                 # along the foot, from the heel (0) to the tips of the toes (1)
            i = rig.sole[s]
            along = -((rig.rest[i] - rig.joint(f"foot.{s}")) @ rig.limb[s]["flat"].T)[:, 1]
            self.sole[s] = i, (along - along.min()) / np.ptp(along)

    def _moved_by(self, bones, side=""):
        own = [i for i, n in enumerate(self.rig.names) if n.startswith(bones) and n.endswith("." + side if side else "")]
        return np.where(self.rig.weights[:, own].sum(1) > 0.75)[0]

    # ------------------------------------------------------------ the checks

    def run(self, frames, skins, views, schedule):
        out = self.grips(frames) + self.feet(frames, skins) + self.joints(frames) + self.form(frames)
        out += self.equipment(frames, skins) + self.body(skins)
        out += self.picture(frames, skins, views) + self.loop(skins, schedule)
        return out

    def grips(self, frames):
        out, missed = [], [1000 * max(f.solved.reach.values()) for f in frames]
        if frames[0].holds:
            off, turned, slid, first = [], [], [], {}
            for f in frames:
                o, t, d = [], [], []
                for s, hold in f.holds.items():
                    held, way = self.movement.grip.held_at(f.solved, s)
                    o.append(1000 * np.linalg.norm(held - hold.point))
                    place = f.gear.get(hold.piece, STILL)
                    on = into(place, held), np.linalg.inv(place[0]) @ way      # the same spot of the piece in every pose
                    start = first.setdefault(s, on)
                    d.append(1000 * np.linalg.norm(on[0] - start[0]))
                    t.append(max(angle(way, hold.way), angle(on[1], start[1])))
                off.append(max(o))
                turned.append(max(t))
                slid.append(max(d))
            out = [over("hands off the bar", off, 2), over("hands sliding along the bar", slid, 1), over("hands turned on the bar", turned, 0.5, "degrees")]
        return out + [over("hands and feet short of their place", missed, 1)]

    def feet(self, frames, skins):
        """Planted feet stay flat on the same spot of the floor or the platform. On the balls of the feet, only the
        toes and the balls do."""
        out = []
        for s, ground in self.movement.planted.items():
            i, along = self.sole[s]
            side, ball = {"L": "left", "R": "right"}[s], s in self.movement.on_balls
            i, along, name = (i[along > 0.68], along[along > 0.68], ground or "floor") if ball else (i, along, ground or "floor")
            sole = np.array([into(f.gear.get(ground, STILL), v[i]) for f, v in zip(frames, skins)])
            still = sole[:, along > 0.84] if ball else sole                 # behind the toes, the skin rolls off the ground
            out.append(over(f"{side} foot sliding", 1000 * np.linalg.norm(still - still[0], axis=2).max(1), 2.5 if ball else 1))
            low = sole if ball else sole[:, along < 0.2]
            high = [(self.pieces[ground].distance(q) if ground else q[:, 2]).min() for q in low]
            out.append(over(f"{side} {'ball of the foot' if ball else 'heel'} off the {name}", 1000 * np.abs(high), 4 if ball else 3))
        for s, ground in self.movement.palms.items():
            side, name = {"L": "left", "R": "right"}[s], ground or "floor"
            palm = np.array([into(f.gear.get(ground, STILL), v[self.rig.palm(s)[0]]) for f, v in zip(frames, skins)])
            out.append(over(f"{side} palm sliding", 1000 * np.linalg.norm(palm - palm[0], axis=2).max(1), 1.5))
            out.append(over(f"{side} palm off the {name}", [1000 * (self.pieces[ground].distance(q) if ground else q[:, 2]).max() for q in palm], 6))
        out.append(over("body through the floor", [-1000 * v[:, 2].min() for v in skins], 4))
        return out

    def joints(self, frames):
        out = []
        for name, (low, high) in {**{f"{n}.{s}": r for n, r in JOINTS.items() for s in SIDES}, **TRUNK, **self.movement.limits}.items():
            values = [f.solved.angles.get(name, 0.0) for f in frames]
            out.append(within(name.replace("_", " ").replace(".L", " left").replace(".R", " right"), values, low, high))
        return out

    def form(self, frames):
        rules = {}
        for i, f in enumerate(frames):
            for name, value, low, high in f.form:
                rules.setdefault((name, low, high), []).append((i, value))
        out = []
        for (name, low, high), seen in rules.items():
            r = within(f"form: {name.rsplit(', ', 1)[0]}", [v for _, v in seen], low, high, name.rsplit(", ", 1)[1])
            r.pose = seen[r.pose][0]
            out.append(r)
        return out

    def equipment(self, frames, skins):
        """Nothing passes through the equipment. Hands press into the bar they hold, and a body into pads."""
        out, room = [], {}
        for p in self.movement.gear:
            by = [s for s, h in frames[0].holds.items() if h.piece == p.name]
            body = np.setdiff1d(np.arange(len(skins[0])), np.concatenate([self.hand[s] for s in by])) if by else slice(None)
            allowed = max(p.soft, self.movement.touches.get(p.name, RIGID))
            deep = []
            for f, v in zip(frames, skins):
                place = f.gear.get(p.name, STILL)
                near = p.distance(into(place, v[body][::THIN])).min()
                deep.append(-1000 * (near if near > FAR else p.distance(into(place, v[body])).min()))
            room[p.name] = -np.array(deep)
            out.append(over(f"body into the {p.name}", deep, 1000 * allowed))
            for s in by:
                tight = [-1000 * p.distance(into(f.gear.get(p.name, STILL), v[self.hand[s]])).min() for f, v in zip(frames, skins)]
                out.append(within(f"{'left' if s == 'L' else 'right'} fingers pressed onto the {p.name}", tight, 0, 9, "mm"))
        # what should carry the body does
        return out + [over(f"gap above the {name}", room[name], 0) for name in self.movement.rests]

    def body(self, skins):
        """Limbs don't pass through the trunk, the head or each other. Skin may press into skin a little. Next to
        a bent knee or elbow it always touches, so a limb counts from halfway to its far end. Below zero is the
        room left, measured up to 8 cm."""
        pairs = []
        for s, other in (("L", "R"), ("R", "L")):
            side = {"L": "left", "R": "right"}[s]
            pairs += [(f"{side} hand into the body", ("hand", s), ("trunk", "head", ("thigh", s), ("thigh", other)), RIGID),
                      (f"{side} forearm into the body", ("forearm", s), ("trunk", "head", ("thigh", s)), SKIN),
                      (f"{side} upper arm into the trunk", ("upper arm", s), ("trunk", "head"), SKIN),
                      (f"{side} forearm into the upper arm", ("forearm", s), (("near upper arm", s),), SKIN),
                      (f"{side} thigh into the trunk", ("thigh", s), ("trunk",), SKIN),
                      (f"{side} shin into the thigh", ("shin", s), (("near thigh", s),), SKIN),
                      (f"{side} leg into the other leg", ("shin", s), (("shin", other), ("thigh", other), ("foot", other)), RIGID)]
        worst = {name: [] for name, *_ in pairs}
        for v in skins:
            n = self.rig.normals(v)
            trees = {}
            for name, inner, outers, _ in pairs:
                deep = -0.08
                for outer in outers:
                    if outer not in trees:
                        trees[outer] = cKDTree(v[self.part[outer]])
                    a, tree, o = v[self.part[inner]], trees[outer], self.part[outer]
                    d, j = tree.query(a, distance_upper_bound=0.08)
                    near = np.isfinite(d)
                    if near.any():
                        gap = np.einsum("ij,ij->i", a[near] - v[o[j[near]]], n[o[j[near]]])
                        deep = max(deep, -float(gap.min()))
                worst[name].append(1000 * deep)
        return [over(name, worst[name], 1000 * self.movement.presses.get(name, limit)) for name, *_, limit in pairs]

    def picture(self, frames, skins, views):
        """Nothing leaves the picture, in any view."""
        out = []
        for view in views:
            edge = []
            for f, v in zip(frames, skins):
                points = [v]
                for p in self.movement.gear:
                    if p.name not in self.movement.cropped:
                        r, t = f.gear.get(p.name, STILL)
                        points.append(p.vertices @ np.asarray(r).T + t)
                xy = view.project(np.vstack(points))[:, :2]
                edge.append(100 * min(xy.min(), 1 - xy.max()))
            out.append(within(f"room at the edge of the {view.name} view", edge, 1.5, 50, "% of the picture"))
        return out

    def loop(self, skins, schedule):
        """The movement is smooth and the loop's last pose leads back to its first."""
        v = np.array(skins)
        step = np.linalg.norm(np.diff(v, axis=0), axis=2).max(1) * 1000
        jerk = np.linalg.norm(np.diff(v, 2, axis=0), axis=2).max(1) * 1000
        order = [p for p, _ in schedule]
        hops = [abs(a - b) for a, b in zip(order, order[1:] + order[:1])]
        count = len(skins)
        return [over("largest step between two poses", step, 2200 / (count - 1)),
                over("sudden jumps", jerk, max(4, 9000 / (count - 1) ** 2)),
                over("poses skipped, the loop's end included", hops, 1, "")]
