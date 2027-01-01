"""Lying on a bench."""
from ..gear import barbell, flat_bench
from .base import BAR, NEAR_PLATE, X, Y, Frame, Movement, Pose, angle, mix, np, solve_for, turn


class BenchPress(Movement):
    """Flat on a bench. The bar goes from above the shoulders down to the lower chest and back, with the
    forearms upright under it."""
    see_through = NEAR_PLATE
    rests = ("bench pad",)

    def __init__(self, rig, spec):
        super().__init__(rig, spec)
        top = spec["bench"]
        self.top = top
        self.gear = barbell() + flat_bench(top, rack=spec.get("rack", True))
        self.pitch, self.height, self.neck = -90.0, top + 0.10, 8.0
        self.back = self.skin_of(("spine", "clavicle", "shoulder"), 1.27, 1.45, +1, 0.16)
        self.seat = self.skin_of(("root", "pelvis", "upperleg", "spine05"), 0.84, 1.00, +1, 0.16)
        self.skull = self.skin_of(("head",), 1.60, 1.85, +1, 0.16)
        self.chest = self.skin_of(("spine", "clavicle", "shoulder"), 1.18, 1.44, -1, 0.16)
        self._lie_down()
        self._find_ends()

    def _body(self):
        spec = self.spec
        pose = Pose(hips=np.array([0, 0, self.height]), pelvis=turn(X, self.pitch), spine=tuple(spec["arch"]))
        pose.neck, pose.head = self.neck * 0.5, self.neck * 0.5
        self.blades(pose, **spec["blades"])
        self.stand(pose, spec["stance"]["width"] / 2, -spec["stance"]["ahead"], spec["stance"]["toesOut"])
        return pose

    def _lie_down(self):
        """Buttocks, upper back and head all rest on the pad, pressed in a little."""
        rig = self.rig
        for _ in range(7):
            pose = self._body()
            shoulder = pose.hips + np.array([0, 0.5, 0])
            solved, _ = self.reach(pose, shoulder + [0, -.03, .55], (.8, -.5, -.4), 1.0)
            v = rig.skin(solved)
            low = [float(np.sort(v[part, 2])[:12].mean()) - self.top for part in (self.seat, self.back, self.skull)]
            miss = [low[0] + 0.004, low[1] + 0.012, low[2] + 0.004]
            self.height -= miss[0]
            apart = v[self.back, 1].mean() - pose.hips[1]
            self.pitch -= np.degrees((miss[1] - miss[0]) / apart)
            self.neck -= np.degrees((miss[2] - miss[1]) / 0.25)
            if max(map(abs, miss)) < 5e-4:
                break
        self.rested = miss

    def _shoulder(self):
        pose = self._body()
        solved, _ = self.reach(pose, pose.hips + [0, .45, .55], (.8, -.5, -.4), 1.0)
        return solved.at[self.rig.ix["upperarm01.L"]]

    def _find_ends(self):
        """The top: arms straight above the shoulders. The bottom: the bar just touches the chest."""
        rig, spec = self.rig, self.spec
        shoulder = self._shoulder()
        self.up = np.array([0, shoulder[1] - spec["path"]["top"], 0])
        self.down = np.array([0, shoulder[1] - spec["path"]["chest"], 0])

        def straight(z):
            pose = self._body()
            return self.reach(pose, [0, self.up[1], z], (.8, -.5, -.4), 1.0)[0].angles["elbow.L"]
        self.up[2] = solve_for(straight, spec["range"]["elbow"][0], shoulder[2] + .45, shoulder[2] + .70, 18)
        self.down[2] = shoulder[2] + 0.12
        for _ in range(4):
            v = rig.skin(self.frame(1.0).solved)[self.chest]
            near = v[np.abs(v[:, 1] - self.down[1]) < BAR * 0.98]
            touch = float((near[:, 2] + np.sqrt(BAR ** 2 - (near[:, 1] - self.down[1]) ** 2)).max())
            change = touch - 0.002 - self.down[2]
            self.down[2] += change
            if abs(change) < 3e-4:
                break
        self.steady("lowerarm01")

    def frame(self, k):
        pose = self._body()
        k = self.pace(k)
        bar = np.array([0, mix(self.up[1], self.down[1], k ** self.spec["path"]["curve"]), mix(self.up[2], self.down[2], k)])
        solved, holds = self.reach(pose, bar, self.spec["elbows"], self.spec["grip"]["stack"], plane=Y)
        gear = {p.name: (np.eye(3), bar) for p in self.gear if p.moves}
        return Frame(pose, solved, gear, holds, self._form(solved, bar, k))

    def _form(self, solved, bar, k):
        rig = self.rig
        shoulder, elbow, wrist = (solved.at[rig.ix[f"{n}.L"]] for n in ("upperarm01", "lowerarm01", "wrist"))
        fore, upper = bar + [self.hands, 0, 0] - elbow, elbow - shoulder
        tuck = angle(upper * [1, 1, 0], -Y)
        out = [("bar over the elbow, seen from the side, degrees", float(np.degrees(np.arctan2(fore[1], fore[2]))), -8, 8),
               ("wrist bent back, degrees", solved.angles["wrist_back.L"], -5, 28)]
        flare = float(np.degrees(np.arctan2(fore[0], fore[2])))
        if k > 0.95:
            out += [("forearm from upright at the chest, degrees", flare, -8, 8), ("upper arm from the trunk at the chest, degrees", tuck, 42, 62)]
        elif k > 0.4:
            out += [("forearm from upright halfway, degrees", flare, -16, 16), ("upper arm from the trunk halfway, degrees", tuck, 42, 80)]
        return out
