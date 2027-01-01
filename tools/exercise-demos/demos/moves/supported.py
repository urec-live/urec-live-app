"""With hands, a knee or the upper back on a support: one-arm row, push-up and hip thrust."""
from ..gear import barbell, dumbbell, low_bench, rod
from .base import NEAR_PLATE, SIDES, X, Y, Z, Frame, Leg, Movement, Pose, between, ease, math, mix, np, sided, smooth, solve_for, turn, unit

STILL = np.eye(3)


class OneArmRow(Movement):
    """The right hand and knee rest on a bench, the left foot on the floor. The left elbow goes back past the ribs."""
    planted = {"L": None}
    palms = {"R": "bench pad"}
    rests = ("bench pad",)
    limits = {"wrist_back.R": (-25, 96), "hip_out.L": (-20, 50)}

    def __init__(self, rig, spec):
        super().__init__(rig, spec)
        b = spec["bench"]
        self.top, self.x = b["height"], -b["beside"]
        self.gear = dumbbell("dumbbell left") + low_bench(self.top, self.x, tuple(b["along"]))
        self.start = None
        self.steady("lowerarm01", count=31)

    def body(self, k):
        spec, st, r = self.spec, self.spec["stance"], self.spec["range"]
        rig, j = self.rig, ease(k)
        arch = spec["arch"]
        pose = Pose(hips=np.array([0, st["hips"][0], st["hips"][1]], float), pelvis=turn(X, r["lean"] - sum(arch)), spine=tuple(arch))
        self.look(pose, .42)
        b = spec["blades"]
        pose.shoulder_up["L"], pose.shoulder_forward["L"] = mix(*b["up"], j), mix(*b["forward"], ease(k, 0, .8))
        pose.shoulder_up["R"], pose.shoulder_forward["R"] = b["support"]
        # the left foot on the floor, out to the side
        self.plant(pose, "L", st["foot"][0], st["foot"][1], st["toesOut"])
        # the right knee and shin on the bench, the foot hanging over its end
        a, c = rig.lengths("leg")
        hip = self.hip(pose, "R")
        knee = np.array([self.x + st["knee"][0], 0, self.top + st["knee"][1]])
        knee[1] = hip[1] - math.sqrt(max(a * a - (hip[0] - knee[0]) ** 2 - (hip[2] - knee[2]) ** 2, 0))
        shin = unit(np.array([0, 1, st["shin"]]))
        pose.legs["R"] = Leg(knee + shin * c, turn(X, 90 + st["point"]) @ rig.flat_foot("R", 0), knee - (hip + knee + shin * c) / 2)
        # the right hand flat on the bench, below its shoulder
        self.lay(pose, "R", [self.x + st["hand"][0], st["hand"][1], self.top], (.10, -1, 0), (0, 0, -1), (-.5, .9, .2))
        return pose

    def _hanging(self):
        """The dumbbell below the shoulder in a long arm."""
        pose, r = self.body(0), self.spec["range"]
        elbow = self.spec["elbows"]["hang"]
        p = np.array([.2, -.3, .4])
        for n in range(9):
            self.take(pose, "L", p, self.way(0), np.array(elbow, float), piece="dumbbell left")
            solved = self.rig.solve(pose)
            shoulder = self.joint(solved, "upperarm01.L")
            if n < 5:
                p = np.array([shoulder[0] + self.spec["path"]["hang"][0], shoulder[1] + self.spec["path"]["hang"][1], 0])
                p[2] = self.hang_below(solved, p[1], p[0], r["elbow"])
            else:
                p[2] -= self.arm_length(r["elbow"]) - self.arm_length(solved.angles["elbow.L"])
        return p

    def way(self, k):
        return between(self.spec["grip"]["way"][0], self.spec["grip"]["way"][1], k)

    def _at(self, k):
        spec = self.spec
        pose = self.body(k)
        if self.start is None:
            self.start = self._hanging()
        end = self.start + np.array(spec["path"]["pull"])
        p = np.array([mix(self.start[0], end[0], k), mix(self.start[1], end[1], k ** spec["path"]["curve"]), mix(self.start[2], end[2], k)])
        elbow = between(spec["elbows"]["hang"], spec["elbows"]["ribs"], ease(k, 0, .6))
        way = self.way(k)
        self.take(pose, "L", p, way, elbow)
        solved = self.rig.solve(pose, "L")
        fore = unit(self.joint(solved, "wrist.L") - self.joint(solved, "lowerarm01.L"))
        holds = {"L": self.take(pose, "L", p, way - fore * (way @ fore) * .9, elbow, piece="dumbbell left")}       # it hangs square to the forearm
        solved = self.rig.solve(pose)
        up = self.upper_arm(pose, solved)
        form = [("trunk lean, degrees", self.lean(solved), 66, 88), ("back rounded or arched, degrees", solved.angles["spine"], -12, 8),
                ("wrist from straight, degrees", solved.angles["wrist_back.L"], -18, 20), ("support arm, elbow in degrees", solved.angles["elbow.R"], 0, 22)]
        if k < .001:
            form.append(("arm long at the start, elbow in degrees", solved.angles["elbow.L"], 2, 14))
        if k > .99:
            form += [("elbow behind the trunk's middle, degrees", -up[0], 4, 38), ("upper arm from the trunk, degrees", up[1], 0, 35)]
        return Frame(pose, solved, self.weights(pose, holds), holds, form)

    def frame(self, k):
        return self._at(self.pace(k))


class PushUp(Movement):
    """Toes on a bench, hands on the floor. The body is one straight line that turns about the toes."""
    on_balls = ("L", "R")
    planted = {"L": "bench pad", "R": "bench pad"}
    palms = {"L": None, "R": None}
    limits = {f"wrist_back.{s}": (-25, 100) for s in SIDES}

    def __init__(self, rig, spec):
        super().__init__(rig, spec)
        st = spec["stance"]
        self.top = spec["bench"]
        self.gear = low_bench(self.top, 0, (-.62, .62), across=True)
        self.front = np.where((rig.rest[:, 2] > 1.0) & (rig.rest[:, 1] < -.05) & (np.abs(rig.rest[:, 0]) < .17))[0]
        self.palm_at = None
        # the trunk's tilt with straight arms, and with the chest just above the floor
        high = solve_for(lambda p: self._height(p), spec["range"]["arms"], 60, 100, 18)
        self.palm_at = np.array([st["hands"] / 2, self._shoulder(high)[1] + spec["path"]["hands"], .001])   # the heel of the hand gives way
        for _ in range(4):
            bend = self._posed(high).solved.angles["elbow.L"]
            high += (self.arm_length(bend) - self.arm_length(spec["range"]["elbow"])) * 40
        low = solve_for(lambda p: -self.rig.skin(self._posed(p).solved)[self.front][:, 2].min(), -spec["range"]["chest"], high, high + 30, 12)
        self.tilts = (high, low)
        self.steady("lowerarm01", "upperarm01", count=31)

    def _line(self, pitch):
        """The body at this tilt, its toes on the bench."""
        rig, spec, st = self.rig, self.spec, self.spec["stance"]
        pose = Pose(hips=np.zeros(3), pelvis=turn(X, pitch))
        pose.neck, pose.head = spec["neck"], spec["neck"]
        self.blades(pose, **{n: mix(*v, self.sunk) if isinstance(v, list) else v for n, v in spec["blades"].items()})
        for s in SIDES:
            self.on_toes(pose, s, st["width"] / 2, st["toes"], 0, pitch - st["ankle"], (STILL, np.array([0, 0, self.top - .004])), (0, -.2, -1))
        ankle = (pose.legs["L"].ankle + pose.legs["R"].ankle) / 2
        a, b = rig.lengths("leg")
        leg = math.sqrt(a * a + b * b + 2 * a * b * math.cos(math.radians(st["knee"])))
        pose.hips = ankle + turn(X, pitch - spec["line"]) @ Z * math.sqrt(leg ** 2 - (rig.joint("upperleg01.L")[0] - st["width"] / 2) ** 2)
        return pose

    sunk = 0.0

    def _shoulder(self, pitch):
        return self.joint(self.rig.solve(self._line(pitch)), "upperarm01.L")

    def _height(self, pitch):
        return -self._shoulder(pitch)[2]

    def _posed(self, pitch):
        pose, spec = self._line(pitch), self.spec
        for s in SIDES:
            self.lay(pose, s, sided(self.palm_at, s), sided(spec["grip"]["along"], s), (0, 0, -1), sided(spec["elbows"], s), 3)
        solved = self.rig.solve(pose)
        form = [("hips out of the line from shoulders to heels, degrees", self._sag(solved), -5, 7), ("neck, degrees", solved.angles["neck"], -24, 12)]
        return Frame(pose, solved, {}, {}, form)

    def _sag(self, solved):
        a, b, c = self.joint(solved, "upperarm01.L"), self.joint(solved, "upperleg01.L"), self.joint(solved, "foot.L")
        one, two = (b - a)[1:], (c - b)[1:]
        return math.degrees(math.atan2(one[0] * two[1] - one[1] * two[0], one @ two))

    def frame(self, k):
        k = self.pace(k)
        self.sunk = ease(k)
        f = self._posed(mix(*self.tilts, k))
        up = self.upper_arm(f.pose, f.solved)
        if k < .001:
            f.form.append(("arms long at the top, elbow in degrees", f.solved.angles["elbow.L"], 3, 14))
        if k > .99:
            low = self.rig.skin(f.solved)[self.front][:, 2].min()
            f.form += [("chest and face above the floor, cm", 100 * low, 2, 9), ("elbow at the bottom, degrees", f.solved.angles["elbow.L"], 80, 130),
                       ("upper arm from the trunk, degrees", up[1], 25, 62)]
        return f


class HipThrust(Movement):
    """The upper back turns on the edge of a bench while the hips lift a padded bar from just above the floor until
    trunk and thighs are in line."""
    see_through = NEAR_PLATE
    rests = ("bench pad",)
    touches = {"bar pad": .022, "bar": .012}

    def __init__(self, rig, spec):
        super().__init__(rig, spec)
        b = spec["bench"]
        self.edge = np.array([0, -.13, b["height"]])
        self.gear = barbell() + [rod("bar pad", [-.20, 0, 0], [.20, 0, 0], .042, "pad", .012, moves=True)] + \
            low_bench(b["height"], 0, (-.62, .62), across=True)
        self.back = self.skin_of(("spine", "clavicle", "shoulder"), 1.12, 1.46, +1, 0.14)
        self.lap = self.skin_of(("root", "pelvis", "upperleg", "spine"), .70, 1.30, -1, 0.19)
        points = np.linspace(0, 1, 7)
        self.away, self.path = None, None
        fit = [self._rest(k) for k in points]
        self.away = [smooth(points, [f[0][i] for f in fit]) for i in (0, 1)]
        self.path = [smooth(points, [f[1][i] for f in fit]) for i in (1, 2)]
        self.steady("upperleg01", count=31)

    def _body(self, k, away):
        """The trunk leaning back over the edge, the knees bent and the feet flat."""
        spec, st, r = self.spec, self.spec["stance"], self.spec["range"]
        pitch = mix(*r["trunk"], k)
        pose = Pose(hips=np.zeros(3), pelvis=turn(X, pitch + mix(*r["tuck"], k)), spine=(0, 0, 0, 0, 0))
        pose.spine = tuple(-mix(*r["tuck"], k) * np.array([.4, .3, .3, 0, 0]))
        pose.neck = pose.head = mix(*r["neck"], k) / 2
        self.blades(pose, **spec["blades"])
        # the spot of the back that lies on the edge
        on = turn(X, pitch) @ np.array([0, spec["back"][0], spec["back"][1]])
        pose.hips = self.edge - on + np.array([0, *away])
        self.stand(pose, st["width"] / 2, st["feet"], st["toesOut"])
        return pose

    def _rest(self, k):
        """The back just pressed into the edge of the bench, and the bar in the crease of the hips."""
        away = np.zeros(2)
        pitch = math.radians(mix(*self.spec["range"]["trunk"], k))
        out = np.array([-math.cos(pitch), -math.sin(pitch)])           # away from the back, as (y, z)
        for _ in range(7):
            pose = self._body(k, away)
            for s in SIDES:
                self.relax(pose, s)
            v = self.rig.skin(self.rig.solve(pose))
            # from the edge of the bench, as if the pad went on for ever behind and below it
            q = np.stack([-v[self.back][:, 1] - .14, v[self.back][:, 2] - self.edge[2]], 1) + .020
            deep = np.sort(np.minimum(q.max(1), 0) + np.linalg.norm(np.maximum(q, 0), axis=1) - .020)[:12].mean()
            away = away + out * (-.010 - deep)
            if abs(deep + .010) < 4e-4:
                break
        solved = self.rig.solve(pose)
        hip = self.joint(solved, "upperleg01.L") * [0, 1, 1]
        lap, crease = v[self.lap] - hip, pose.pelvis @ np.array([0, 0, self.spec["path"]["crease"]])
        thigh = unit((self.joint(solved, "lowerleg01.L") - self.joint(solved, "upperleg01.L")) * [0, 1, 1])
        front = unit(pose.pelvis @ -Y + np.array([0, -thigh[2], thigh[1]]) * (1 if thigh[1] > 0 else -1))           # halfway between belly and thighs
        along = np.array([0, -front[2], front[1]])
        aside, high, round_ = (lap - crease) @ along, lap @ front, .042 - .016            # the pad gives way by 16 mm
        high = (high + np.sqrt(np.maximum(round_ ** 2 - aside ** 2, 0)))[np.abs(aside) < round_].max()
        bar = hip + crease + front * (high - crease @ front)
        return away, bar

    def frame(self, k):
        k, spec = self.pace(k), self.spec
        pose = self._body(k, [float(f(k)) for f in self.away])
        bar = np.array([0, *(float(f(k)) for f in self.path)])
        solved, holds = self.reach(pose, bar, spec["elbows"], self.stack)
        gear = {p.name: (STILL, bar) for p in self.gear if p.moves}
        thigh = self.joint(solved, "lowerleg01.L") - self.joint(solved, "upperleg01.L")
        shin = self.joint(solved, "lowerleg01.L") - self.joint(solved, "foot.L")
        form = [("wrist from straight, degrees", solved.angles["wrist_back.L"], -20, 26), ("knees over the feet, cm apart", 100 * (self.joint(solved, "lowerleg01.L")[0] - self.joint(solved, "foot.L")[0]), -5, 5)]
        if k < .001:
            form.append(("hips low at the start, cm", 100 * self.joint(solved, "upperleg01.L")[2], 12, 30))
        if k > .99:
            form += [("thighs level at the top, degrees", math.degrees(math.atan2(thigh[2], -thigh[1])), -12, 12), ("shins upright at the top, degrees", math.degrees(math.atan2(-shin[1], shin[2])), -12, 12),
                     ("hips open at the top, degrees", solved.angles["hip.L"], -14, 14), ("trunk level at the top, degrees", 90 + self.lean(solved), -8, 14)]
        return Frame(pose, solved, gear, holds, form)
