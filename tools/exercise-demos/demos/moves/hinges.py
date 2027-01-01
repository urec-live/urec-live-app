"""Bending at the hips with a straight back: deadlifts, rows and the reverse fly."""
from ..gear import barbell, dumbbells
from .base import BAR, NEAR_PLATE, SIDES, X, Z, Frame, Movement, Pose, between, cross, ease, math, mix, np, sided, smooth, turn, unit

STILL = np.eye(3)


class Hinge(Movement):
    """The stance and the trunk. `bow` gives the lean and the knees for a point of the movement; the hips go as far
    back as the balance over the middle of the feet asks."""
    load = 0.6

    def body(self, lean, knee, hips, up=0.0, forward=0.0):
        st, arch = self.spec["stance"], self.spec.get("arch", (0, 0, 0, 0, 0))
        pose = Pose(hips=np.array([0, hips, 0]), pelvis=turn(X, lean - sum(arch)), spine=tuple(arch))
        self.look(pose, st.get("look", 0.35))
        self.blades(pose, up, forward)
        self.on_feet(pose, {s: (st["width"] / 2, 0, st["toesOut"]) for s in SIDES}, knee)
        return pose

    def back_form(self, solved, low, high):
        return [("trunk lean, degrees", self.lean(solved), low, high), ("back rounded or arched, degrees", solved.angles["spine"], -12, 8)]


class Deadlift(Hinge):
    """The load hangs from straight arms and stays close to the legs while the hips go back and forth."""
    limits = {f"hip.{s}": (-20, 131) for s in SIDES}                   # with the knees out there is room for a little more
    presses = {f"{side} thigh into the trunk": .022 for side in ("left", "right")}

    def __init__(self, rig, spec):
        super().__init__(rig, spec)
        self.bar = spec["load"] == "barbell"
        self.gear = barbell() if self.bar else dumbbells()
        if self.bar:
            self.see_through = NEAR_PLATE
        else:
            self.hands = spec["grip"]["width"] / 2
        at = spec["range"]["at"]
        self.leans, self.knees = smooth(at, spec["range"]["lean"]), smooth(at, spec["range"]["knee"])
        legs = rig.weights[:, [i for i, n in enumerate(rig.names) if n.startswith(("upperleg", "lowerleg", "foot", "pelvis", "root", "spine05"))]].sum(1)
        self.shins = np.where((legs > .6) & (rig.rest[:, 1] < rig.rest_hips[1] + .03))[0]
        points = np.linspace(0, 1, 9)
        self.found = [self._balance(k) for k in points]
        self.hips, self.fronts = (smooth(points, [f[i] for f in self.found]) for i in (0, 1))
        self.pace = lambda k: k
        self.steady("upperarm01", count=31)

    def _front(self, pose, z):
        """How far forward a load at height z has to be to pass the legs."""
        v = self.rig.skin(self.rig.solve(pose))[self.shins]
        half, wide = (BAR, 1.0) if self.bar else (.062, self.hands + .14)
        near = v[(np.abs(v[:, 2] - z) < half) & (np.abs(v[:, 0]) < wide)]
        if not len(near):
            return pose.hips[1]
        return float((near[:, 1] - np.sqrt(half ** 2 - (near[:, 2] - z) ** 2)).min()) - self.spec["path"]["clear"]

    def _balance(self, k):
        """The hips' place and the load's, found together: the load close to the legs, the weight over the feet."""
        lean, knee, bend, y = float(self.leans(k)), float(self.knees(k)), self.spec["range"]["elbow"], .05
        over = self.spec["path"].get("over", -.06)

        def hang(y, ahead):
            pose = self.body(lean, knee, y, **self._blades(k))
            for s in SIDES:
                self.relax(pose, s)
            solved = self.rig.solve(pose)
            return pose, solved, self.hang_below(solved, y + ahead, self.hands, bend)
        ahead = -.15                                 # of the load, seen from the hips
        for _ in range(4):
            pose, _, z = hang(y, ahead)
            for _ in range(2):
                ahead = self._front(pose, z) - y
                pose, _, z = hang(y, ahead)

            def at(y):
                _, solved, z = hang(y, ahead)
                return solved, np.array([0, y + ahead, z])
            before, y = y, self.balanced(at, load=self.load, goal=over, low=-.10, high=.40)
            if abs(y - before) < 5e-4:
                break
        return y, y + ahead

    def _blades(self, k):
        b = self.spec["blades"]
        return {n: mix(*v, ease(k)) if isinstance(v, list) else v for n, v in b.items()}

    def frame(self, k):
        k, spec = self.pace(k), self.spec
        pose = self.body(float(self.leans(k)), float(self.knees(k)), float(self.hips(k)), **self._blades(k))
        for s in SIDES:
            self.relax(pose, s)
        front = float(self.fronts(k))
        z = self.hang_below(self.rig.solve(pose), front, self.hands, spec["range"]["elbow"])
        for _ in range(4):                           # the arms take the load at exactly the wanted bend
            solved, holds, gear = self._grasp(pose, front, z)
            z -= self.arm_length(spec["range"]["elbow"]) - self.arm_length(solved.angles["elbow.L"])
        return Frame(pose, solved, gear, holds, self._form(pose, solved, front, z, k))

    def _grasp(self, pose, front, z):
        if self.bar:
            bar = np.array([0, front, z])
            solved, holds = self.reach(pose, bar, self.spec["elbows"], self.stack)
            return solved, holds, {p.name: (STILL, bar) for p in self.gear}
        way = unit(np.array(self.spec["grip"]["way"], float))
        holds = {s: self.take(pose, s, sided((self.hands, front, z), s), sided(way, s), sided(self.spec["elbows"], s),
                              piece=f"dumbbell {'left' if s == 'L' else 'right'}") for s in SIDES}
        return self.rig.solve(pose), holds, self.weights(pose, holds)

    def _form(self, pose, solved, front, z, k):
        low = k if self.spec["start"] == "eccentric" else 1 - k
        out = [*self.back_form(solved, -2, 85), ("arms straight, elbow in degrees", solved.angles["elbow.L"], 0, 12), self.wrists(solved)]
        if low < .01:
            out += [("standing tall, trunk lean in degrees", self.lean(solved), -2, 7), ("knees when standing, degrees", solved.angles["knee.L"], 3, 18)]
        if low > .99:
            out += [("trunk lean at the bottom, degrees", self.lean(solved), *self.spec["range"]["bottom"]["lean"]),
                    ("knees at the bottom, degrees", solved.angles["knee.L"], *self.spec["range"]["bottom"]["knee"]),
                    ("load's height at the bottom, cm", 100 * z, *self.spec["range"]["bottom"]["height"])]
        return out

    def wrists(self, solved, low=-16, high=18):
        return ("wrist from straight, degrees", solved.angles["wrist_back.L"], low, high)


class BentRow(Hinge):
    """Bent over and still. The elbows go back past the ribs and the bar comes to the lower ribs."""
    see_through = NEAR_PLATE
    touches = {"bar": 0.008}

    def __init__(self, rig, spec):
        super().__init__(rig, spec)
        self.gear, self.start = barbell(), None
        self.hips = 0.1

        def at(y):
            self.hips = y
            f = self._at(0.3)
            return f.solved, f.gear["bar"][1]
        self.hips = self.balanced(at, load=self.load, low=0, high=.35)
        self.steady("lowerarm01", count=31)

    def _hanging(self, pose):
        """The bar below the shoulders in long arms."""
        r, elbow = self.spec["range"], self.spec["elbows"]["hang"]
        bar = np.array([0, pose.hips[1] - .3, .6])
        for _ in range(6):
            solved, _ = self.reach(pose, bar, elbow, self.stack)
            bar[1] = self.joint(solved, "upperarm01.L")[1] + self.spec["path"]["hang"]
            bar[2] = self.hang_below(solved, bar[1], self.hands, r["elbow"])
        for _ in range(4):
            solved, _ = self.reach(pose, bar, elbow, self.stack)
            bar[2] -= self.arm_length(r["elbow"]) - self.arm_length(solved.angles["elbow.L"])
        return bar

    def _at(self, k):
        spec, j = self.spec, ease(k)
        r, b = spec["range"], spec["blades"]
        pose = self.body(r["lean"], r["knee"], self.hips, mix(*b["up"], j), mix(*b["forward"], ease(k, 0, .8)))
        shoulder = pose.hips + self.chest(pose) @ (self.rig.joint("upperarm01.L") - self.rig.rest_hips)
        ribs = shoulder + np.array([0, *spec["path"]["ribs"]])
        if self.start is None:
            first = self.body(r["lean"], r["knee"], self.hips, b["up"][0], b["forward"][0])
            self.start = self._hanging(first) - first.hips
        a = pose.hips + self.start
        bar = np.array([0, mix(a[1], ribs[1], k ** spec["path"]["curve"]), mix(a[2], ribs[2], k)])
        elbow = unit(mix(*(np.array(v, float) for v in (spec["elbows"]["hang"], spec["elbows"]["ribs"])), ease(k, 0, .6)))
        solved, holds = self.reach(pose, bar, elbow, self.stack)
        up = self.upper_arm(pose, solved)
        form = [*self.back_form(solved, 40, 62), ("wrist from straight, degrees", solved.angles["wrist_back.L"], -18, 20)]
        if k < .001:
            form.append(("arms long at the start, elbow in degrees", solved.angles["elbow.L"], 2, 16))
        if k > .99:
            form += [("elbow behind the trunk's middle, degrees", -up[0], 2, 40), ("upper arm from the trunk, degrees", up[1], 15, 52)]
        return Frame(pose, solved, {p.name: (STILL, bar) for p in self.gear}, holds, form)

    def frame(self, k):
        return self._at(self.pace(k))


class ReverseFly(Hinge):
    """Bent over and still. Nearly straight arms open from below the shoulders to the line of the trunk."""
    load = 0.1

    def __init__(self, rig, spec):
        super().__init__(rig, spec)
        self.gear, self.hips = dumbbells(), 0.1

        def at(y):
            self.hips = y
            f = self._at(0.5)
            return f.solved, np.mean([h.point for h in f.holds.values()], 0)
        self.hips = self.balanced(at, load=self.load, low=0, high=.35)
        self.steady("lowerarm01", count=31)

    def _at(self, k):
        spec, j = self.spec, ease(k)
        r, b = spec["range"], spec["blades"]
        pose = self.body(r["lean"], r["knee"], self.hips, mix(*b["up"], j), mix(*b["forward"], j))
        chest = self.chest(pose)
        down = unit(chest.T @ -Z * [0, 1, 1])
        upper = between(unit(down + X * spec["arms"]["hang"]), np.array(spec["arms"]["open"], float), k)
        fold = chest @ cross(cross(X, down), upper)                  # as in a hug: inwards, then down
        holds = {s: self.swing(pose, s, sided(chest @ upper, s), r["elbow"], sided(fold, s), spec["arms"]["roll"],
                               piece=f"dumbbell {'left' if s == 'L' else 'right'}") for s in SIDES}
        solved = self.rig.solve(pose)
        form = [*self.back_form(solved, 55, 78), ("elbow bend, degrees", solved.angles["elbow.L"], 8, 28), ("wrist from straight, degrees", solved.angles["wrist_back.L"], -14, 16)]
        if k > .99:
            u = chest.T @ unit(self.joint(solved, "lowerarm01.L") - self.joint(solved, "upperarm01.L"))
            form += [("arms below the line of the trunk at the end, degrees", -math.degrees(math.asin(u[1])), -6, 12),
                     ("upper arm from the trunk at the end, degrees", math.degrees(math.atan2(u[0], -u[2])), 70, 105)]
        return Frame(pose, solved, self.weights(pose, holds), holds, form)

    def frame(self, k):
        return self._at(self.pace(k))
