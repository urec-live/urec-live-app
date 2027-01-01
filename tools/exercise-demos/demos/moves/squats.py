"""Squats."""
from ..gear import barbell, dumbbell, dumbbells, low_bench, moved
from ..grip import Grip
from .base import BAR, NEAR_PLATE, SIDES, X, Z, Arm, Frame, Hold, Leg, Movement, Pose, angle, bend_in_plane, cross, frame, math, mix, np, sided, smooth, turn


class Squat(Movement):
    """A bar on the upper back. Knees and hips bend together while the bar stays over the middle of the
    foot, which decides how far the hips go back."""
    see_through = NEAR_PLATE
    touches = {"bar": 0.012}

    def __init__(self, rig, spec):
        super().__init__(rig, spec)
        self.gear = barbell()
        self.feet, self.out = spec["stance"]["width"] / 2, spec["stance"]["toesOut"]
        self.knees, self.leans = spec["range"]["knee"], spec["range"]["lean"]
        self.seat = np.array([0, 0.10, spec["barHeight"]])           # the bar on the back, in the rest pose
        self._rest_bar()
        self.steady("lowerleg01", "upperleg01")

    def _rest_bar(self):
        """Lays the bar on the upper back, pressed in a little."""
        rig = self.rig
        back = np.where((np.abs(rig.rest[:, 0]) < 0.24) & (rig.rest[:, 2] > 1.30) & (rig.rest[:, 1] > rig.joint("spine01")[1] - .04))[0]
        arms = [i for i, n in enumerate(rig.names) if n.startswith(("lowerarm", "wrist", "finger", "metacarpal", "upperarm"))]
        back = back[rig.weights[back][:, arms].sum(1) < 0.3]
        for _ in range(4):
            f = self.frame(0.0)
            at, across = f.gear["bar"][1], rig.skin(f.solved)[back]
            pelvis = f.pose.pelvis
            local = (across - at) @ pelvis                           # in the trunk's axes
            room = (self._surface(local) - BAR)
            self.seat = self.seat + [0, -(room + 0.007), 0]
            if abs(room + 0.007) < 2e-4:
                break

    @staticmethod
    def _surface(local):
        """Distance from the bar's axis to the back, straight ahead of the bar (negative y)."""
        near = local[np.abs(local[:, 2]) < BAR * 0.98]
        return float(np.min(-near[:, 1] - np.sqrt(BAR ** 2 - near[:, 2] ** 2)) + BAR)

    def frame(self, k):
        rig, spec = self.rig, self.spec
        k = self.pace(k)
        knee, lean = mix(*self.knees, k), mix(*self.leans, k)
        pose = Pose(hips=np.zeros(3), pelvis=turn(X, lean))
        pose.neck, pose.head = -0.30 * lean, -0.22 * lean            # look ahead and slightly down
        arm = pose.pelvis @ (self.seat - rig.rest_hips)              # from the hips to the bar
        middle = mix(*spec["barOverFoot"], k)
        a, b = rig.lengths("leg")
        far = np.sqrt(a * a + b * b + 2 * a * b * np.cos(np.radians(knee)))
        hip = abs(rig.joint("upperleg01.L")[0])
        y = -middle - arm[1]
        pose.hips = np.array([0, y, rig.ankle_height + np.sqrt(far ** 2 - y ** 2 - (self.feet - hip) ** 2)])
        self.stand(pose, self.feet, 0.0, self.out)
        for s in SIDES:
            pose.shoulder_forward[s], pose.shoulder_up[s] = spec["blades"]["forward"], spec["blades"]["up"]
        bar = pose.hips + arm
        solved, holds = self.reach(pose, bar, pose.pelvis @ np.array(spec["elbows"], float), spec["grip"]["stack"])
        gear = {p.name: (pose.pelvis, bar) for p in self.gear}
        return Frame(pose, solved, gear, holds, self._form(solved, bar, k))

    def _form(self, solved, bar, k):
        rig, g = self.rig, solved.angles
        knee = solved.at[rig.ix["lowerleg01.L"]]
        hip = solved.at[rig.ix["upperleg01.L"]]
        out = [("bar ahead of the ankle, cm", -100 * bar[1], 2.5, 8.0),
               ("shin over the foot, degrees", g["ankle.L"], 0, 36),
               ("trunk lean, degrees", angle(solved.turn[rig.ix["spine01"]] @ Z, Z), 0, 45)]
        if k > 0.99:
            out.append(("hip above the knee, cm", 100 * (hip[2] - knee[2]), -6, 2))
        return out


class GobletSquat(Movement):
    """A dumbbell upright at the chest. It lets the trunk stay more upright and the elbows come down between the knees."""
    touches = {"dumbbell front": .010, "dumbbell back": .006}
    limits = {f"{n}.{s}": r for n, r in {"wrist_back": (-25, 68), "wrist_side": (-32, 32)}.items() for s in SIDES}
    load = 0.25

    def __init__(self, rig, spec):
        super().__init__(rig, spec)
        self.size = dict(radius=.072, head=.066, handle=.060)
        self.gear = dumbbell("dumbbell", **self.size)
        g = spec["grip"]
        self.grip = Grip(rig, self.size["radius"] + .002, g["deep"], g["slant"])
        self.front = self.skin_of(("spine", "clavicle", "shoulder"), 1.10, 1.46, -1, 0.10)
        points = np.linspace(0, 1, 7)
        self.away = smooth(points, [self._against_chest(k) for k in points])
        self.hips = smooth(points, [self._balance(k) for k in points])
        self.steady("lowerleg01", "upperleg01", count=31)

    def body(self, k, y):
        st, r, arch = self.spec["stance"], self.spec["range"], self.spec.get("arch", (0, 0, 0, 0, 0))
        pose = Pose(hips=np.array([0, y, 0]), pelvis=turn(X, mix(*r["lean"], k) - sum(arch)), spine=tuple(arch))
        self.look(pose, .6)
        self.blades(pose, **self.spec["blades"])
        self.on_feet(pose, {s: (st["width"] / 2, 0, st["toesOut"]) for s in SIDES}, mix(*r["knee"], k))
        return pose

    def _balance(self, k):
        def at(y):
            pose = self.body(k, y)
            (_, middle), _ = self.arms(pose, self.away(k))
            return self.rig.solve(pose), middle
        return self.balanced(at, load=self.load, low=-.10, high=.45)

    def _against_chest(self, k):
        """How far in front of the shoulders the dumbbell is when its upper end just touches the chest."""
        away = .16
        for _ in range(4):
            pose = self.body(k, .1 * k)
            place, _ = self.arms(pose, away)
            v = self.rig.skin(self.rig.solve(pose))[self.front]
            away -= min(p.distance((v - place[1]) @ place[0]).min() for p in self.gear) - .0015
        return away

    def arms(self, pose, away):
        """Both hands close round the upper end from the sides, the fingers running up and forward. Returns where the
        dumbbell is and what the hands hold."""
        spec, chest = self.spec, self.chest(pose)
        up = turn(X, spec["dumbbell"]["tilt"]) @ chest @ Z
        shoulder = pose.hips + chest @ (self.rig.joint("upperarm01.L") - self.rig.rest_hips)
        middle = shoulder * [0, 1, 1] + chest @ np.array([0, -away, spec["dumbbell"]["below"]])
        top = middle + up * (self.size["handle"] + self.size["head"] / 2)
        ahead, holds, turned = cross(X, up), {}, math.radians(spec["grip"]["round"])
        for s in SIDES:                              # the palms at its sides, a little towards the front
            h = self.grip.hand[s]
            hand = frame(up, ahead * math.cos(turned) - sided(X, s) * math.sin(turned)) @ frame(h["bar"], h["square"]).T
            pose.arms[s] = Arm(top - hand @ (h["centre"] - h["wrist"]), hand, sided(chest @ np.array(spec["elbows"], float), s))
            pose.fingers[s] = h["curls"]
            holds[s] = Hold(top, up, "dumbbell front")
        return (frame(up, ahead), middle), holds

    def frame(self, k):
        k = self.pace(k)
        pose = self.body(k, float(self.hips(k)))
        place, holds = self.arms(pose, self.away(k))
        solved = self.rig.solve(pose)
        knee, elbow = self.joint(solved, "lowerleg01.L"), self.joint(solved, "lowerarm01.L")
        form = [("trunk lean, degrees", self.lean(solved), -3, 34), ("back rounded or arched, degrees", solved.angles["spine"], -12, 8)]
        if k > .99:
            hip = self.joint(solved, "upperleg01.L")
            form += [("hip crease below the knee, cm", 100 * (knee[2] + .05 - hip[2]), 0, 14), ("elbows inside the knees, cm", 100 * (knee[0] - elbow[0]), 3, 30)]
        return Frame(pose, solved, {p.name: place for p in self.gear}, holds, form)


INSTEP = np.array([0, -.135, -.030])                 # the top of the foot over the joints of the toes, from the ankle


class SplitSquat(Movement):
    """The front foot flat, the other foot's instep on a bench behind. The hips go straight down between them."""
    planted = {"L": None}
    rests = ("bench pad",)

    def __init__(self, rig, spec):
        super().__init__(rig, spec)
        b = spec["bench"]
        self.gear = dumbbells() + [moved(p, np.eye(3), (0, b["away"], 0)) for p in low_bench(b["height"], 0, (-.56, .56), across=True)]
        self.steady("lowerleg01", "upperleg01", count=31)

    def body(self, k):
        st, r, b = self.spec["stance"], self.spec["range"], self.spec["bench"]
        pose = Pose(hips=np.array([0, mix(*r["hips"], k), 0]), pelvis=turn(X, mix(*r["lean"], k)))
        self.look(pose, .6)
        self.blades(pose)
        self.on_feet(pose, {"L": (st["front"][0], st["front"][1], st["toesOut"])}, mix(*r["knee"], k))
        # the back foot, sole up: the joints of its toes stay on the bench while the ankle rolls down to the pad
        toes = np.array([-st["back"][0], b["away"] - .14 + st["back"][1], b["height"] + .0065])
        pitch, (a, c) = mix(*st["rolled"], k), self.rig.lengths("leg")
        for _ in range(3):                           # as flat as the ankle allows
            rolled = turn(X, pitch)
            ankle = toes - rolled @ INSTEP
            pose.legs["R"] = Leg(ankle, rolled @ self.rig.flat_foot("R", 0), bend_in_plane(self.hip(pose, "R"), ankle, a, c, X, np.array([0, -1, -.3])))
            pose.toes["R"] = -.6 * (180 - pitch)     # the toes lie along the pad
            shin = ankle - self.joint(self.rig.solve(pose), "lowerleg01.R")
            pitch = min(mix(*st["rolled"], k), math.degrees(math.atan2(shin[1], -shin[2])) + 34)
        return pose

    def frame(self, k):
        k, spec = self.pace(k), self.spec
        pose, holds = self.body(k), {}
        for s in SIDES:                              # long arms, the dumbbells beside the hips
            out = math.radians(spec["arms"]["out"])
            holds[s] = self.swing(pose, s, sided((math.sin(out), spec["arms"]["back"], -math.cos(out)), s), 8, sided((0, -1, 0), s), 0,
                                  piece=f"dumbbell {'left' if s == 'L' else 'right'}")
        solved = self.rig.solve(pose)
        knee, ankle, hip, other = (self.joint(solved, n) for n in ("lowerleg01.L", "foot.L", "upperleg01.L", "lowerleg01.R"))
        form = [("trunk lean, degrees", self.lean(solved), 2, 24),
                ("knee over the front foot, degrees sideways", math.degrees(math.atan2(knee[0] - ankle[0], knee[2] - ankle[2])), -6, 8)]
        if k > .99:
            form += [("front thigh level, degrees", math.degrees(math.atan2(knee[2] - hip[2], hip[1] - knee[1])), -16, 16), ("back knee above the floor, cm", 100 * other[2], 7, 20),
                     ("front shin from upright, degrees", math.degrees(math.atan2(ankle[1] - knee[1], knee[2] - ankle[2])), -6, 26)]
        return Frame(pose, solved, self.weights(pose, holds), holds, form)
