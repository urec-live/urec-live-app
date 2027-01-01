"""On an adjustable bench, flat, inclined or upright, with free weights."""
from ..gear import EZ, adjustable_bench, dumbbells, ez_barbell
from .base import SIDES, X, Z, Frame, Movement, Pose, between, cross, ease, math, mix, np, sided, turn


HINGE = 0.10                                         # where the pads of the bench meet, behind the hips


class OnBench(Movement):
    """Hips, back and head rest on the bench and the feet stay flat while the arms do the work."""
    rests = ("seat pad", "back pad")
    paced_by = ("lowerarm01",)

    def __init__(self, rig, spec):
        super().__init__(rig, spec)
        self.back = spec["bench"]["back"]
        self.equip()
        self.gear = self.gear + self.pads()
        self._rest()
        self.fit()
        self.steady(*self.paced_by, count=31)

    def pads(self):
        b = self.spec["bench"]
        return adjustable_bench(self.back, b.get("seat", 0), b.get("height", 0.44), HINGE)

    def equip(self):
        self.gear = dumbbells()

    def fit(self):
        """Whatever is built round the figure once it sits or lies."""

    def legs(self, pose, k):
        st = self.spec["stance"]
        self.stand(pose, st["width"] / 2, -st["ahead"], st["toesOut"])

    def resting(self, pose):
        """The arms while the body is let down on the pads."""
        self.arms(pose, 0.0)

    def arms(self, pose, k):
        """Sets the arms and returns what the hands hold."""
        raise NotImplementedError

    def form(self, pose, solved, holds, k):
        return []

    def blade(self, k):
        b = self.spec.get("blades", {})
        return {n: mix(*v, ease(k)) if isinstance(v, list) else v for n, v in b.items()}

    def body(self, k=0.0, place=None):
        y, z, pitch, neck = self.place if place is None else place
        pose = Pose(hips=np.array([0, y, z]), pelvis=turn(X, pitch), spine=tuple(self.spec.get("arch", (0, 0, 0, 0, 0))))
        pose.neck, pose.head = neck * .5, neck * .5
        self.blades(pose, **self.blade(k))
        self.legs(pose, k)
        return pose

    def _rest(self):
        """Lets the body down on the pads."""
        at, b = np.array([0, HINGE, self.spec["bench"].get("height", .44)]), math.radians(self.back)
        tilt = math.radians(self.spec["bench"].get("seat", 0))
        sit, lie = (at, np.array([0, math.sin(tilt), math.cos(tilt)])), (at, np.array([0, -math.sin(b), math.cos(b)]))
        seat = self.skin_of(("root", "pelvis", "upperleg", "spine05"), 0.80, 1.00, +1, 0.16)
        upper = self.skin_of(("spine", "clavicle", "shoulder"), 1.27, 1.45, +1, 0.16)
        skull = self.skin_of(("head",), 1.60, 1.85, +1, 0.16)
        upright, flat = self.back > 40 or "neck" in self.spec, self.back < 8          # `neck` keeps the head off the pad
        contacts = [(seat, sit, .008), (upper, lie, .010)]
        if not flat:
            contacts.append((seat, lie, .003))
        if not upright:
            contacts.append((skull, lie, .003))

        def solved(x):
            place = [0 if flat else x[0], x[1], x[2], x[-1] if not upright else self.spec.get("neck", 0)]
            self.place = place
            pose = self.body()
            self.resting(pose)
            return self.rig.solve(pose)
        start = [0.02, at[2] + .10, self.back - 90, 4.0]
        keep = [i for i in range(4) if not (i == 0 and flat) and not (i == 3 and upright)]
        fill = lambda x: np.array([x[keep.index(i)] if i in keep else start[i] for i in range(4)])            # noqa: E731
        start[0] = HINGE - .11 / max(math.sin(b), .3) if not flat else 0
        found = self.settle(lambda x: solved(fill(x)), [start[i] for i in keep], contacts, [[.01, .01, 1.5, 3.0][i] for i in keep])
        solved(fill(found))

    def frame(self, k):
        k = self.pace(k)
        pose = self.body(k)
        holds = self.arms(pose, k)
        solved = self.rig.solve(pose)
        return Frame(pose, solved, self.load(pose, holds), holds, [
            ("wrist from straight, degrees", solved.angles["wrist_back.L"], -14, 24), *self.form(pose, solved, holds, k)])

    def load(self, pose, holds):
        return self.weights(pose, holds)


class DumbbellPress(OnBench):
    """Dumbbells from beside the chest or shoulders to above the shoulder joints. `low` and `high` say where the upper
    arms (in the trunk's axes) and the forearms (from upright) point at the two ends."""

    def arms(self, pose, k):
        spec, chest = self.spec["arms"], self.chest(pose)
        down = k if self.spec["start"] == "eccentric" else 1 - k
        upper = chest @ between(spec["high"]["upper"], spec["low"]["upper"], down)
        fore = between(spec["high"]["fore"], spec["low"]["fore"], ease(down, 0, .8))
        roll = mix(spec["high"]["roll"], spec["low"]["roll"], ease(down))
        return {s: self.point_arm(pose, s, upper, fore, roll, piece=f"dumbbell {'left' if s == 'L' else 'right'}") for s in SIDES}

    def form(self, pose, solved, holds, k):
        down = k if self.spec["start"] == "eccentric" else 1 - k
        out, side = self.forearm(solved)
        shoulder, hand = self.joint(solved, "upperarm01.L"), holds["L"].point
        u = self.chest(pose).T @ (self.joint(solved, "lowerarm01.L") - shoulder)
        out = [("forearm from upright, seen from the feet, degrees", out, -14, 9), ("forearm from upright, seen from the side, degrees", side, -9, 9)]
        if down < .01:
            out += [("elbow when extended, degrees", solved.angles["elbow.L"], 4, 16), ("hands from above the shoulders, cm", 100 * abs(hand[1] - shoulder[1]), 0, 7)]
        if down > .99:
            out += [("elbow when lowered, degrees", solved.angles["elbow.L"], *self.spec["range"]["elbow"]),
                    ("elbows behind the trunk, cm", 100 * u[1], *self.spec["range"]["behind"]),
                    ("upper arm from the trunk, degrees", math.degrees(math.atan2(u[0], -u[2])), *self.spec["range"]["flare"])]
        return out


class DumbbellFly(OnBench):
    """Arms with a small, steady bend open in a wide arc until they are level with the chest."""

    def arms(self, pose, k):
        spec, chest = self.spec["arms"], self.chest(pose)
        opened = 1 - k if self.spec["start"] == "concentric" else k
        upper = between(spec["closed"], spec["open"], opened)
        fold = chest @ cross(upper, Z)
        return {s: self.swing(pose, s, sided(chest @ upper, s), self.spec["range"]["elbow"], sided(fold, s), spec["roll"],
                              piece=f"dumbbell {'left' if s == 'L' else 'right'}") for s in SIDES}

    def form(self, pose, solved, holds, k):
        opened = 1 - k if self.spec["start"] == "concentric" else k
        u = self.chest(pose).T @ (self.joint(solved, "lowerarm01.L") - self.joint(solved, "upperarm01.L"))
        out = [("elbow bend, degrees", solved.angles["elbow.L"], 14, 30)]
        if opened > .99:
            out += [("elbows behind the trunk, cm", 100 * u[1], -4, 5), ("upper arm from the trunk, degrees", math.degrees(math.atan2(u[0], -u[2])), 62, 92)]
        return out


class SkullCrusher(OnBench):
    """Upper arms tilted a little to the head stay still while the elbows lower a curl bar to the forehead."""
    touches = {"middle left": .010, "middle right": .010}              # the thumbs reach past the bent grips

    def equip(self):
        self.gear = ez_barbell()
        (x0, z0), (x1, z1) = EZ[1:3]
        self.at, self.tilt = np.array([(x0 + x1) / 2, 0, (z0 + z1) / 2]), math.atan2(z0 - z1, x1 - x0)
        self.hands = self.at[0]

    def arms(self, pose, k):
        spec = self.spec
        bent = 1 - k if spec["start"] == "concentric" else k
        raised, bend = mix(*spec["range"]["upperArm"], ease(bent)), mix(*spec["range"]["elbow"], bent)
        turned = math.radians(raised + bend)
        fore = self.chest(pose) @ np.array([0, -math.sin(turned), -math.cos(turned)])
        w = cross(fore, X)                           # the bent grips lie square to the forearms
        self.bars = {s: sided(-X * math.cos(self.tilt), s) + w * math.sin(self.tilt) for s in SIDES}
        p = self.bar_at(pose, raised, bend, spec["elbows"], self.stack)
        turned = np.stack([X, -fore, w], 1)
        self.bar = (turned, np.array([0, *p]) - turned @ (self.at * [0, 1, 1]))
        return {s: self.take(pose, s, np.array([0, *p]) + sided(X * self.hands, s), self.bars[s], sided(spec["elbows"], s),
                             piece=f"bar {'left' if s == 'L' else 'right'}") for s in SIDES}

    def load(self, pose, holds):
        return {p.name: self.bar for p in self.gear if p.moves}

    def form(self, pose, solved, holds, k):
        bent = 1 - k if self.spec["start"] == "concentric" else k
        now = self.upper_arm(pose, solved)[0]
        out = [("upper arm tilted to the head, degrees", now - 90, 2, 24)]
        if bent < .01:
            out.append(("elbow at the top, degrees", solved.angles["elbow.L"], 4, 14))
        if bent > .99:
            head = self.joint(solved, "head")
            out.append(("bar behind the forehead, cm", 100 * (self.bar[1][1] - head[1] - .10), -6, 12))
        return out


class InclineCurl(OnBench):
    """Leaning back on an incline bench, the upper arms hang straight down and stay there."""

    def arms(self, pose, k):
        spec = self.spec
        lift, out = math.radians(mix(*spec["range"]["upperArm"], ease(k))), math.radians(spec["range"]["out"])
        upper = (math.sin(out), -math.sin(lift) * math.cos(out), -math.cos(lift) * math.cos(out))
        return {s: self.swing(pose, s, sided(upper, s), mix(*spec["range"]["elbow"], k), sided(spec["fold"], s), mix(*spec["grip"]["roll"], ease(k, 0, .5)),
                              piece=f"dumbbell {'left' if s == 'L' else 'right'}") for s in SIDES}

    def form(self, pose, solved, holds, k):
        u = self.joint(solved, "lowerarm01.L") - self.joint(solved, "upperarm01.L")
        out = [("upper arm from hanging straight down, degrees", math.degrees(math.atan2(-u[1], -u[2])), -4, 12)]
        if k < .001:
            out.append(("elbow at the start, degrees", solved.angles["elbow.L"], 4, 16))
        if k > .99:
            out.append(("elbow at the top, degrees", solved.angles["elbow.L"], 115, 142))
        return out


