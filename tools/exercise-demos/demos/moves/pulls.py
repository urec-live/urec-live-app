"""Pulling something down or towards the body."""
from ..gear import Cable, Pulldown, block, moved, v_handle
from ..machines import strut
from .base import BAR, SIDES, SIGN, X, Y, Z, Frame, Movement, Pose, between, cross, ease, math, mix, np, paced, sided, solve_for, turn, unit


class LatPulldown(Movement):
    """Seated under a high pulley. The shoulder blades start the pull, then the elbows come down and in
    while the trunk leans back a little."""
    rests = ("seat", "roller")

    def __init__(self, rig, spec):
        super().__init__(rig, spec)
        self.hips = np.array([0, 0, spec["seat"] + 0.10])
        self.buttocks = self.skin_of(("root", "pelvis", "upperleg01"), 0.78, 1.02, +1)
        for _ in range(5):
            pose = self._body(0.5)
            low = float(np.sort(rig.skin(self._arms(pose, self.hips + [0, -.15, .9])[0])[self.buttocks, 2])[:40].mean()) - spec["seat"]
            self.hips[2] -= low + 0.008
            if abs(low + 0.008) < 3e-4:
                break
        # the roller rests on both thighs, a hand's width behind the knees
        pose = self._body(0.5)
        v = rig.skin(self._arms(pose, self.hips + [0, -.15, .9])[0])
        thigh = v[rig.weights[:, [rig.ix[f"upperleg0{i}.{s}"] for i in (1, 2) for s in SIDES]].sum(1) > .7]
        y, r = -spec["roller"], 0.050
        near = thigh[np.abs(thigh[:, 1] - y) < r * .98]
        z = float((near[:, 2] + np.sqrt(r ** 2 - (near[:, 1] - y) ** 2)).max()) - 0.008
        self._find_ends()
        self.machine = Pulldown(spec["seat"], (y, z), pulley=(self.pull, self.up[2] + spec["abovePull"]), bar=spec["barLength"] / 2)
        self.gear = self.machine.pieces

    def _body(self, k):
        spec = self.spec
        back = mix(*spec["range"]["leanBack"], ease(k, 0, 0.75))
        pose = Pose(hips=self.hips, pelvis=turn(X, -back), spine=tuple(np.array(spec["arch"], float) * ease(k, 0, .8)))
        bend = back - sum(pose.spine)
        pose.neck, pose.head = bend * .35, bend * .30 - mix(6, 0, ease(k))
        for s in SIDES:
            pose.shoulder_up[s] = mix(*spec["blades"]["up"], ease(k, 0, .40))
            pose.shoulder_forward[s] = mix(*spec["blades"]["forward"], ease(k, 0, .55))
        self.stand(pose, spec["stance"]["width"] / 2, -spec["stance"]["ahead"], spec["stance"]["toesOut"])
        return pose

    def _arms(self, pose, bar, k=0.0):
        """On the way the elbows travel a little in front of the body, not straight out to the sides; at the
        end they are under the bar."""
        a, b = (np.array(self.spec["elbows"][n], float) for n in ("top", "bottom"))
        ahead = np.radians(self.spec["elbows"]["ahead"] * (1 - ease(k, .5, 1)))
        return self.reach(pose, bar, mix(a, b, ease(k, 0, .8)), mix(*self.spec["grip"]["stack"], k),
                          plane=(np.sin(ahead), np.cos(ahead), 0))

    def _find_ends(self):
        """The start: arms straight. The end: the bar in front of the notch between the collarbones."""
        rig, spec = self.rig, self.spec
        front = np.where((np.abs(rig.rest[:, 0]) < 0.012) & (np.abs(rig.rest[:, 2] - spec["notch"]) < 0.012) & (rig.rest[:, 1] < rig.joint("spine01")[1]))[0]
        pose = self._body(1.0)
        solved = self._arms(pose, self.hips + [0, -.2, .55], 1.0)[0]
        self.notch = rig.skin(solved)[front].mean(0)
        self.down = self.notch + np.array([0, -BAR - spec["path"]["gap"], spec["path"]["above"]])
        self.pull = spec["path"]["pulley"]

        def straight(z):
            return self._arms(self._body(0.0), np.array([0, spec["path"]["top"], z]))[0].angles["elbow.L"]
        shoulder = self.hips[2] + 0.50
        self.up = np.array([0, spec["path"]["top"], 0])
        self.up[2] = solve_for(straight, spec["range"]["elbow"][0], shoulder + .50, shoulder + .85, 18)
        self.pace = paced([[f.holds["L"].point, f.solved.at[rig.ix["lowerarm01.L"]]] for f in (self._at(k, k) for k in np.linspace(0, 1, 61))])

    def _at(self, k, path):
        pose = self._body(k)
        bar = np.array([0, mix(self.up[1], self.down[1], ease(path)), mix(self.up[2], self.down[2], path)])
        solved, holds = self._arms(pose, bar, k)
        for h in holds.values():
            h.piece = "pull bar"
        return Frame(pose, solved, {"bar": bar}, holds, self._form(solved, bar, k))

    def frame(self, k):
        f = self._at(k, self.pace(k))
        f.gear = self.machine.placed(f.gear["bar"], self.up)
        return f

    def _form(self, solved, bar, k):
        rig = self.rig
        shoulder, elbow = (solved.at[rig.ix[f"{n}.L"]] for n in ("upperarm01", "lowerarm01"))
        fore, chest = bar + [self.hands, 0, 0] - elbow, solved.turn[rig.ix["spine01"]]
        upper = chest.T @ unit(elbow - shoulder)
        out = [("chest leaning back, degrees", float(np.degrees(np.arctan2(chest[1, 2], chest[2, 2]))), 0, 22),
               ("forearm from upright, seen from the side, degrees", float(np.degrees(np.arctan2(-fore[1], fore[2]))), -10, 28),
               ("forearm from upright, seen from the front, degrees", float(np.degrees(np.arctan2(fore[0], fore[2]))), -25, 25)]
        if k > 0.99:
            out += [("elbow ahead of the trunk, degrees", float(np.degrees(np.arctan2(-upper[1], -upper[2]))), 0, 30),
                    ("bar above the collarbone notch, cm", 100 * (bar[2] - self.notch[2]), -1, 5)]
        return out


class SeatedRow(Movement):
    """Sitting tall with the feet on two plates and soft knees. The shoulder blades start the pull, then the elbows go
    back past the ribs."""
    planted = {"L": "foot plate left", "R": "foot plate right"}
    rests = ("seat",)

    def __init__(self, rig, spec):
        super().__init__(rig, spec)
        self.hips, self.first = np.array([0, 0, spec["seat"] + .10]), None
        self.faced = turn(X, -spec["stance"]["plate"])
        under = self.skin_of(("root", "pelvis", "upperleg01"), .78, 1.02, +1)
        for _ in range(5):
            self._place_feet()
            pose = self.body(.5)
            for s in SIDES:
                self.relax(pose, s)
            low = float(np.sort(rig.skin(rig.solve(pose))[under, 2])[:40].mean()) - spec["seat"]
            self.hips[2] -= low + .010
            if abs(low + .010) < 3e-4:
                break
        self._place_feet()
        self.start = self._long_arms()
        self._build()
        self.steady("lowerarm01", count=31)

    def _place_feet(self):
        """The plates are where the legs reach them with the knees bent this much."""
        st, (a, b) = self.spec["stance"], self.rig.lengths("leg")
        far = math.sqrt(a * a + b * b + 2 * a * b * math.cos(math.radians(self.spec["range"]["knee"])))
        x = st["width"] / 2 - self.rig.joint("upperleg01.L")[0]
        ankle = np.array([0, self.hips[1] - math.sqrt(far ** 2 - x ** 2 - st["below"] ** 2), self.hips[2] - st["below"]])
        self.ground = self.faced, ankle - self.faced @ Z * self.rig.ankle_height

    def body(self, k):
        spec, st = self.spec, self.spec["stance"]
        arch = spec["arch"]
        pose = Pose(hips=self.hips, pelvis=turn(X, mix(*spec["range"]["lean"], ease(k, 0, .8)) - sum(arch)), spine=tuple(arch))
        self.look(pose, .6)
        b = spec["blades"]
        self.blades(pose, mix(*b["up"], ease(k, 0, .5)), mix(*b["forward"], ease(k, 0, .7)))
        for s in SIDES:
            self.plant(pose, s, st["width"] / 2, 0, st["toesOut"], self.ground)
        return pose

    def _long_arms(self):
        """Where the handle is with the arms long."""
        pose, want = self.body(0), self.spec["range"]["elbow"]
        z = self.hips[2] + self.spec["path"]["start"]

        def straight(y):
            self.hold(pose, np.array([0, -y, z]), 0)
            return self.rig.solve(pose).angles["elbow.L"]
        return np.array([0, -solve_for(straight, want, .30, .90, 22), z])

    def hold(self, pose, at, k):
        """Both hands on the handle, its grips square to the forearms. Returns where it is and what the hands hold."""
        e, x = self.spec["elbows"], self.spec["grip"]["apart"] / 2
        elbow, way = between(e["start"], e["end"], ease(k)), unit(np.array([0, -.35, 1]))
        for _ in range(2):
            holds = {s: self.take(pose, s, at + X * SIGN[s] * x, way, sided(elbow, s), piece=f"v grip {'left' if s == 'L' else 'right'}") for s in SIDES}
            solved = self.rig.solve(pose, "L")
            fore = (self.joint(solved, "wrist.L") - self.joint(solved, "lowerarm01.L")) * [0, 1, 1]
            way = cross(X, -unit(fore)) if cross(X, -unit(fore))[2] > 0 else cross(X, unit(fore))
        holds = {s: self.take(pose, s, at + X * SIGN[s] * x, way, sided(elbow, s), piece=f"v grip {'left' if s == 'L' else 'right'}") for s in SIDES}
        return (np.stack([X, cross(way, X), way], 1), at), holds

    def _build(self):
        spec, (r, at) = self.spec, self.ground
        seat, c = spec["seat"], spec["cable"]
        self.cable = Cable((0, c["away"], c["high"]), top=1.50, name="row")
        half = spec["stance"]["width"] / 2
        plates = []
        for m, s in ((1, "left"), (-1, "right")):
            x0, x1 = sorted((m * (half - .065), m * (half + .075)))
            plates += [moved(block(f"foot plate {s}", [x0, -.185, -.020], [x1, .085, 0], "dark", .006), r, at),
                       strut(f"plate arm {s}", at + r @ np.array([m * half, -.05, -.022]), [m * half * .5, at[1] - .16, .05], .020)]
        self.gear = v_handle(spec["grip"]["apart"] / 2) + self.cable.pieces + plates + [
            block("seat", [-.19, -.20, seat - .07], [.19, .34, seat], "pad", .022, 5, soft=.030),
            block("seat rail", [-.030, -.16, seat - .115], [.030, .30, seat - .072], "frame"),
            block("seat post front", [-.032, -.12, .03], [.032, -.06, seat - .10], "frame"),
            block("seat post back", [-.032, .20, .03], [.032, .26, seat - .10], "frame"),
            block("base rail", [-.034, c["away"] - .10, 0], [.034, .30, .050], "frame"),
            block("base foot", [-.22, .24, 0], [.22, .31, .045], "frame")]

    def _at(self, k, path):
        pose = self.body(k)
        end = self.hips + np.array([0, *self.spec["path"]["end"]])
        place, holds = self.hold(pose, mix(self.start, end, path), k)
        solved = self.rig.solve(pose)
        shoulder, elbow, wrist = (self.joint(solved, f"{n}.L") for n in ("upperarm01", "lowerarm01", "wrist"))
        back = self.chest(pose).T @ (elbow - shoulder)
        form = [("trunk lean, degrees", self.lean(solved), -10, 12), ("back rounded or arched, degrees", solved.angles["spine"], -12, 8),
                ("wrist from straight, degrees", solved.angles["wrist_back.L"], -18, 20)]
        if k < .01:
            form.append(("elbow at the start, degrees", solved.angles["elbow.L"], 2, 14))
        if k > .99:
            form += [("elbows behind the trunk, cm", 100 * back[1], 2, 15), ("elbow at the end, degrees", solved.angles["elbow.L"], 85, 125),
                     ("forearm from level, degrees", abs(math.degrees(math.atan2(wrist[2] - elbow[2], elbow[1] - wrist[1]))), 0, 24)]
        return Frame(pose, solved, place, holds, form)

    def frame(self, k):
        f = self._at(k, self.pace(k))
        r, at = place = f.gear
        end = at + r @ -Y * .165
        if self.first is None:
            self.first = end
        f.gear = {**{p.name: place for p in self.gear if p.name.startswith("v ")}, **self.cable.placed(end, self.first)}
        return f
