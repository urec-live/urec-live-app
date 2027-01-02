"""Under the pads of a machine: hack squat and both calf raises. The pads are fitted to the skin, then move with the body."""
from ..gear import BAR, block, moved, rod
from ..machines import shoulder_rest, strut, weights
from .base import SIDES, X, Y, Z, Frame, Movement, Pose, math, mix, np, sided, smooth, solve_for, turn

NAMES = {"L": "left", "R": "right"}
GIVE = 0.002                                         # the balls of the feet flatten when all the weight is on them


class UnderPads(Movement):
    """Pads on top of the shoulders carry the load. The hands hold the grips in front of them."""
    rests = ("shoulder pad left", "shoulder pad right")

    def __init__(self, rig, spec):
        super().__init__(rig, spec)
        *at, tilt = spec["pads"]["grips"]
        self.grips = {s: sided(at, s) for s in SIDES}
        self.bars = {s: np.array([0, math.sin(math.radians(tilt)), math.cos(math.radians(tilt))]) for s in SIDES}

    def gripping(self, pose):
        """The skin with both hands on the grips, in the axes of the pads."""
        (r, at), _ = self.hold_on(pose)
        return (self.rig.skin(self.rig.solve(pose)) - at) @ r

    def fit_pads(self, pose, back):
        """Makes the pads, in axes that lie at the shoulders and lean with the trunk."""
        v, g = self.gripping(pose), self.spec["pads"]
        top = self.skin_of(("clavicle", "shoulder", "upperarm", "spine", "neck"), 1.38, 1.60)
        w, tilt = v[top], turn(Y, g["slope"])
        near, far = g["at"]
        w = (w - [(near + far) / 2, 0, 0]) @ tilt                     # as the left pad sees it
        under = w[(np.abs(w[:, 0]) < (far - near) / 2) & (w[:, 1] > g["deep"][0]) & (w[:, 1] < g["deep"][1])]
        high = float(np.sort(under[:, 2])[-10:].mean()) - .012
        return shoulder_rest(high, back, g["at"], g["deep"], g["slope"], g["grips"])

    def hold_on(self, pose):
        """Both hands on the grips. Returns where the pads are and what the hands hold."""
        chest = self.chest(pose)
        at = pose.hips + chest @ ((self.rig.joint("upperarm01.L") + self.rig.joint("upperarm01.R")) / 2 - self.rig.rest_hips)
        holds = {s: self.take(pose, s, at + chest @ self.grips[s], chest @ self.bars[s], sided(chest @ np.array(self.spec["elbows"], float), s),
                              piece=f"handle {NAMES[s]}") for s in SIDES}
        return (chest, at), holds


class HackSquat(UnderPads):
    """The back stays on the pad of a sled that slides down slanted rails. The feet are flat on a platform a little in
    front of the hips."""
    planted = {"L": "platform", "R": "platform"}
    rests = ("back pad", "shoulder pad left", "shoulder pad right")
    see_through = {"side": ("load left plate 1", "load left horn", "rail left")}

    def __init__(self, rig, spec):
        super().__init__(rig, spec)
        self.lean = turn(X, -spec["rail"]["lean"])
        self.ground = turn(X, -spec["platform"]["slope"]), np.array([0, 0, spec["platform"]["height"]])
        self._build()
        self.steady("lowerleg01", "upperleg01", count=31)

    def body(self, k):
        spec, st, (a, b) = self.spec, self.spec["stance"], self.rig.lengths("leg")
        x = st["width"] / 2
        ankle = self.ground[1] + self.ground[0] @ np.array([0, 0, self.rig.ankle_height])
        knee = math.radians(mix(*spec["range"]["knee"], k))
        far = math.sqrt(a * a + b * b + 2 * a * b * math.cos(knee))
        along = math.sqrt(far ** 2 - (x - self.rig.joint("upperleg01.L")[0]) ** 2 - st["ahead"] ** 2)
        pose = Pose(hips=ankle + self.lean @ np.array([0, st["ahead"], along]), pelvis=self.lean)
        pose.neck, pose.head = spec["neck"] * .5, spec["neck"] * .5
        for s in SIDES:
            self.plant(pose, s, x, 0, st["toesOut"], self.ground)
        return pose

    def _build(self):
        yoke = self.fit_pads(self.body(.5), .16)
        own = self.skin_of(("root", "pelvis", "spine", "clavicle", "shoulder", "upperleg"), .78, 1.44, +1, .155)
        low, backs = float((self.rig.rest_hips - self.rig.joint("upperarm01.L"))[2]), []
        for k in (0, .5, 1):                         # the seat of the body comes back a little as the hips bend
            v = self.gripping(self.body(k))[own]
            backs.append(float(np.sort(v[(v[:, 2] > low - .13) & (v[:, 2] < -.03), 1])[-14:].mean()))
        back = max(backs) - .012
        rail = back + .165
        self.sled = yoke + [
            block("back pad", [-.155, back, low - .13], [.155, back + .070, -.03], "pad", .022, 5, moves=True, soft=.030),
            block("back plate", [-.12, back + .072, low - .10], [.12, back + .105, .06], "frame", moves=True),
            block("sled top", [-.27, rail - .070, -.02], [.27, rail - .010, .04], "frame", moves=True),
            block("sled bottom", [-.27, rail - .070, low - .02], [.27, rail - .010, low + .04], "frame", moves=True)]
        for m, s in ((1, "left"), (-1, "right")):
            self.sled += weights(f"load {s}", .33, rail + .02, low + .10, side=m)
        # the rails and what stands on the floor
        first, last = self.body(0).hips, self.body(1).hips
        aside = self.lean @ Y * rail
        a, b = last + aside + self.lean @ Z * -.24, first + aside + self.lean @ Z * (-low + .16)
        a = a + self.lean @ Z * (.06 - a[2]) / (self.lean @ Z)[2] if a[2] < .06 else a
        r, at = self.ground
        fixed = [moved(block("platform", [-.31, -.20, -.030], [.31, .115, 0], "dark", .008), r, at),
                 strut("rail foot", a - X * .30, a + X * .30, .024), strut("rail head", b - X * .30, b + X * .30, .024)]
        for m, s in ((1, "left"), (-1, "right")):
            x = m * .27
            fixed += [strut(f"rail {s}", a + X * x, b + X * x, .022), strut(f"rail post {s}", b + X * x, [x, b[1] + .05, .03], .022),
                      strut(f"rail post {s} low", a + X * x, [x, a[1], .03], .022),
                      block(f"floor rail {s}", [x - .028, -.34, 0], [x + .028, b[1] + .12, .045], "frame"),
                      strut(f"platform post {s}", at + r @ np.array([x, -.17, -.030]), [x, (at + r @ np.array([0, -.17, 0]))[1], .03], .020),
                      strut(f"platform post {s} back", at + r @ np.array([x, .085, -.030]), [x, (at + r @ np.array([0, .085, 0]))[1], .03], .020)]
        fixed += [block("floor front", [-.30, -.37, 0], [.30, -.31, .045], "frame"), block("floor back", [-.30, b[1] + .07, 0], [.30, b[1] + .13, .045], "frame")]
        self.gear = self.sled + fixed

    def frame(self, k):
        k = self.pace(k)
        pose = self.body(k)
        place, holds = self.hold_on(pose)
        solved = self.rig.solve(pose)
        hip, knee = self.joint(solved, "upperleg01.L"), self.joint(solved, "lowerleg01.L")
        form = [("shin over the foot, degrees", solved.angles["ankle.L"], -30, 34)]
        if k < .01:
            form.append(("knee at the top, degrees", solved.angles["knee.L"], 4, 14))
        if k > .99:
            level = self.ground[0].T @ (knee - hip)
            form += [("knee at the bottom, degrees", solved.angles["knee.L"], 95, 118), ("thigh level with the platform, degrees", math.degrees(math.atan2(level[2], -level[1])), -12, 25)]
        return Frame(pose, solved, {p.name: place for p in self.sled}, holds, form)


class StandingCalf(UnderPads):
    """On the balls of the feet on a step, the knees almost straight. The heels sink below the step, then rise."""
    planted = {"L": "step", "R": "step"}
    on_balls = SIDES

    def __init__(self, rig, spec):
        super().__init__(rig, spec)
        self.height = spec["step"]
        self.back = 0.0

        def at(y):
            self.back = y
            pose = self.body(.5)
            (_, load), _ = self.hold_on(pose)
            return self.rig.solve(pose), load
        self.back = self.balanced(at, goal=.005, load=.8, low=-.10, high=.25)
        self._build()
        self.steady("foot", count=31)

    def body(self, k):
        spec, st = self.spec, self.spec["stance"]
        ground, heel, x = (np.eye(3), np.array([0, 0, self.height - GIVE * k])), mix(*spec["range"]["heel"], k), st["width"] / 2
        pose = Pose(hips=np.array([0, self.back, 0]))
        a, b = self.rig.lengths("leg")
        far = math.sqrt(a * a + b * b + 2 * a * b * math.cos(math.radians(spec["range"]["knee"])))
        self.on_toes(pose, "L", x, 0, st["toesOut"], heel, ground)
        ankle, hip = pose.legs["L"].ankle, self.hip(pose, "L")
        pose.hips[2] = ankle[2] + math.sqrt(far ** 2 - (hip[0] - ankle[0]) ** 2 - (hip[1] - ankle[1]) ** 2)
        for s in SIDES:
            self.on_toes(pose, s, x, 0, st["toesOut"], heel, ground)
        return pose

    def _build(self):
        g, h = self.spec["frame"], self.height
        pose = self.body(.5)
        y, x, high = g["back"], g["wide"], .115
        reach = y - self.hold_on(pose)[0][1][1]
        yoke = self.fit_pads(pose, reach)
        self.yoke = yoke + [strut("yoke bar", [-x, reach, high], [x, reach, high], .024, moves=True)]
        for m, s in ((1, "left"), (-1, "right")):
            self.yoke += [block(f"slide {s}", np.minimum([m * (x - .045), reach - .045, high - .13], [m * (x + .045), reach + .045, high + .03]),
                                np.maximum([m * (x - .045), reach - .045, high - .13], [m * (x + .045), reach + .045, high + .03]), "frame", moves=True)]
            self.yoke += weights(f"load {s}", x + .060, reach, high - .05, radius=.20, side=m)
        fixed = [block("step", [-.30, -.25, 0], [.30, g["edge"], h], "dark", .012), block("floor back", [-x - .03, y - .03, 0], [x + .03, y + .03, .045], "frame")]
        for m, s in ((1, "left"), (-1, "right")):
            fixed += [block(f"upright {s}", np.minimum([m * (x - .026), y - .026, 0], [m * (x + .026), y + .026, 1.86]),
                            np.maximum([m * (x - .026), y - .026, 0], [m * (x + .026), y + .026, 1.86]), "frame"),
                      block(f"floor rail {s}", np.minimum([m * (x - .030), -.25, 0], [m * (x + .030), y + .22, .045]), np.maximum([m * (x - .030), -.25, 0], [m * (x + .030), y + .22, .045]), "frame")]
        fixed.append(block("frame head", [-x - .026, y - .026, 1.86], [x + .026, y + .026, 1.91], "frame"))
        self.gear = self.yoke + fixed

    def frame(self, k):
        k = self.pace(k)
        pose = self.body(k)
        place, holds = self.hold_on(pose)
        solved = self.rig.solve(pose)
        heel = solved.at[self.rig.ix["foot.L"]][2] - self.rig.ankle_height - self.height
        form = [("knee, degrees", solved.angles["knee.L"], 2, 9), ("trunk lean, degrees", self.lean(solved), -4, 4)]
        if k < .01:
            form.append(("ankle below the step at the bottom, cm", -100 * heel, 2, 7))
        if k > .99:
            form.append(("heels up at the top, cm", 100 * heel, 6, 13))
        return Frame(pose, solved, {p.name: place for p in self.yoke}, holds, form)


class SeatedCalf(Movement):
    """Seated with the shins upright and the balls of the feet on a step. A pad on the thighs, close to the knees,
    carries the load."""
    planted = {"L": "step", "R": "step"}
    on_balls = SIDES
    rests = ("seat pad", "knee pad")

    def __init__(self, rig, spec):
        super().__init__(rig, spec)
        self.hips = np.array([0, 0, spec["seat"] + .10])
        under = self.skin_of(("root", "pelvis", "upperleg01"), .78, 1.02, +1)
        for _ in range(5):
            low = float(np.sort(rig.skin(self._sitting(.5))[under, 2])[:40].mean()) - spec["seat"]
            self.hips[2] -= low + .010
            if abs(low + .010) < 3e-4:
                break
        self._build()
        self.steady("lowerleg01", "foot", count=31)

    def _sitting(self, k):
        pose = self.body(k)
        for s in SIDES:
            self.relax(pose, s)
        return self.rig.solve(pose)

    def body(self, k):
        spec, st = self.spec, self.spec["stance"]
        pose = Pose(hips=self.hips.copy(), pelvis=turn(X, spec["lean"]))
        self.look(pose, .6)
        ground = np.eye(3), np.array([0, -st["ahead"], spec["step"] - GIVE * k])
        for s in SIDES:
            self.on_toes(pose, s, st["width"] / 2, 0, st["toesOut"], mix(*spec["range"]["heel"], k), ground, knee=(0, -.4, 1))
        return pose

    def _build(self):
        rig, spec, g = self.rig, self.spec, self.spec["lever"]
        self.pivot, radius = np.array([0, *g["pivot"]]), g["radius"]
        thigh = self.skin_of(("upperleg",), .45, .95)
        knee = self.joint(self._sitting(.5), "lowerleg01.L")
        start = np.array([0, knee[1] + g["behind"], knee[2] + .11])
        self.arm = start - self.pivot

        def angle_at(k):
            """How far the lever is turned when its pad lies on the thighs."""
            v = rig.skin(self._sitting(k))[thigh]

            def gap(t):
                p = self.pivot + turn(X, t) @ self.arm
                return float(np.sort(np.hypot(v[:, 1] - p[1], v[:, 2] - p[2]))[:10].mean()) - radius + .010
            return solve_for(gap, 0, 12, -14, 24)
        points = np.linspace(0, 1, 6)
        self.turned = smooth(points, [angle_at(k) for k in points])
        a, h = self.arm, self.arm + np.array([0, g["handle"][0], g["handle"][1]])
        self.at = h
        self.hands = spec["grip"]["width"] / 2
        self.lever = [rod("knee pad", a - X * .235, a + X * .235, radius, "pad", .016, moves=True, soft=.020),
                      rod("handle", h - X * .250, h + X * .250, BAR, "dark", .006, moves=True)]
        middle = a * [0, .50, .50] + np.array([0, 0, .03])
        for m, s in ((1, "left"), (-1, "right")):
            x = X * m * .255
            self.lever += [rod(f"pad axle {s}", a + X * m * .225, a + x + X * m * .015, .013, "steel", moves=True), strut(f"lever {s}", x, a + x, .019, moves=True),
                           strut(f"handle arm {s}", h + X * m * .242, a * [0, .93, .93] + x, .011, moves=True)]
            self.lever += weights(f"load {s}", .285, middle[1], middle[2], radius=.19, side=m)
        y, z = self.pivot[1:]
        seat, step = spec["seat"], spec["step"]
        edge = -spec["stance"]["ahead"] + g["edge"]
        self.gear = self.lever + [
            block("seat pad", [-.19, -.20, seat - .07], [.19, .20, seat], "pad", .022, 5, soft=.030),
            block("seat post", [-.034, -.01, .03], [.034, .06, seat - .068], "frame"),
            block("step", [-.27, edge - .22, step - .035], [.27, edge, step], "dark", .010),
            strut("step post left", [.20, edge - .11, .03], [.20, edge - .11, step - .034], .020), strut("step post right", [-.20, edge - .11, .03], [-.20, edge - .11, step - .034], .020),
            block("step base", [-.24, edge - .14, 0], [.24, edge - .08, .045], "frame"),
            block("base rail", [-.034, y - .05, 0], [.034, .28, .050], "frame"), block("base foot back", [-.22, .22, 0], [.22, .29, .045], "frame"),
            block("base foot front", [-.30, y - .05, 0], [.30, y + .03, .045], "frame"),
            strut("pivot post left", [.285, y, .03], [.285, y, z], .020), strut("pivot post right", [-.285, y, .03], [-.285, y, z], .020),
            rod("pivot shaft", [-.30, y, z], [.30, y, z], .016, "steel")]

    def frame(self, k):
        k = self.pace(k)
        pose, r = self.body(k), turn(X, float(self.turned(k)))
        holds = {s: self.take(pose, s, self.pivot + r @ self.at + sided(X * self.hands, s), self.bars[s], sided(self.spec["elbows"], s), piece="handle") for s in SIDES}
        solved = self.rig.solve(pose)
        knee, ankle = self.joint(solved, "lowerleg01.L"), self.joint(solved, "foot.L")
        heel = ankle[2] - self.rig.ankle_height - self.spec["step"]
        form = [("shin from upright, degrees", math.degrees(math.atan2(ankle[1] - knee[1], knee[2] - ankle[2])), -10, 12), ("knee, degrees", solved.angles["knee.L"], 78, 108)]
        if k < .01:
            form.append(("ankle below the step at the bottom, cm", -100 * heel, 2, 7))
        if k > .99:
            form.append(("heels up at the top, cm", 100 * heel, 5, 13))
        return Frame(pose, solved, {p.name: (r, self.pivot) for p in self.lever}, holds, form)
