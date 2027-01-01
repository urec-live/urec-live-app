"""Movement templates. Each one turns a definition into a pose for any point between the start (0) and the
end (1) of the movement, together with where the equipment is.

Positions come from the rules a coach would give (bar over the middle of the foot, forearms under the bar)
and from contact with the equipment, so a template fits other grips, stances and depths."""
from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np
from scipy.interpolate import PchipInterpolator

from .gear import BAR, Pulldown, barbell, flat_bench
from .grip import GRIPS, Grip
from .rig import SIDES, X, Y, Z, Leg, Pose, angle, bend_in_plane, turn, unit

SIGN = {"L": 1, "R": -1}


def ease(a, low=0.0, high=1.0):
    """From 0 to 1 between low and high, starting and stopping gently."""
    u = np.clip((a - low) / (high - low), 0, 1)
    return u * u * (3 - 2 * u)


def mix(a, b, k):
    return a + (b - a) * k


@dataclass
class Frame:
    """One pose of an exercise."""
    pose: Pose
    solved: object
    gear: dict                                       # moving piece -> (rotation, position)
    holds: dict                                      # hand -> (point on the bar, the bar's direction)
    form: list = field(default_factory=list)         # (what, value, lowest, highest) from the form cues


class Movement:
    planted = SIDES                                  # feet that stay where they are
    rests = ()                                       # pieces the body lies or sits on
    touches = {}                                     # how deep other pieces may press into the body
    see_through = {}                                 # view -> pieces in front of the figure, shown faintly

    def __init__(self, rig, spec):
        self.rig, self.spec, self.gear = rig, spec, []
        self.grip = Grip(rig, BAR, spec["grip"].get("deep", 0.012), spec["grip"].get("slant", 0))
        self.hands = spec["grip"]["width"] / 2
        self.bars = {s: GRIPS[spec["grip"]["type"]] * [SIGN[s], 1, 1] for s in SIDES}

    def frame(self, k) -> Frame:
        raise NotImplementedError

    # ------------------------------------------------------------ shared parts

    def point(self, p, *at):
        """Where a place on a bone in the rest pose is now."""
        bone, rest = at
        i = self.rig.ix[bone]
        return p.at[i] + p.turn[i] @ (np.asarray(rest, float) - self.rig.head[i])

    def stand(self, pose, x, y, out):
        """Both feet flat on the floor, knees over the toes."""
        rig = self.rig
        a, b = rig.lengths("leg")
        for s in SIDES:
            ahead = turn(Z, SIGN[s] * out) @ -Y
            hip = pose.hips + pose.pelvis @ (rig.joint(f"upperleg01.{s}") - rig.rest_hips)
            ankle = np.array([SIGN[s] * x, y, rig.ankle_height])
            pose.legs[s] = Leg(ankle, rig.flat_foot(s, out), bend_in_plane(hip, ankle, a, b, np.cross(Z, ahead), ahead))

    def reach(self, pose, bar, usual, stack, plane=None, across=X):
        """Both hands on a straight bar whose middle is at `bar`. `usual` is where the left elbow points;
        `plane` keeps the left elbow in the plane through the wrist square to that direction."""
        rig, holds = self.rig, {}
        a, b = rig.lengths("arm")
        for s in SIDES:
            flip = np.array([SIGN[s], 1, 1])
            point, way = np.asarray(bar) + across * SIGN[s] * self.hands, self.bars[s]
            elbow = np.asarray(usual, float) * flip
            solved = self.grip.hold(pose, s, point, way, elbow, stack)
            if plane is not None:
                for _ in range(3):
                    start, wrist = (solved.at[rig.ix[f"{n}.{s}"]] for n in ("upperarm01", "wrist"))
                    bend = bend_in_plane(start, wrist, a, b, np.asarray(plane, float) * flip, elbow)
                    solved = self.grip.hold(pose, s, point, way, bend, stack)
            holds[s] = (point, way)
        return solved, holds

    def places(self, frame, *bones):
        """Where the bar and the left ends of some bones are."""
        return [frame.holds["L"][0]] + [frame.solved.at[self.rig.ix[f"{b}.L"]] for b in bones]


def paced(places):
    """How far along its path the movement is at each point in time, so that whatever moves fastest just then
    (the bar, an elbow or a knee) keeps a steady pace. Steps of equal height would snap a nearly straight
    joint open. `places` holds the position of each of those parts at even steps of the path."""
    p = np.asarray(places, float)
    gone = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=2).max(1))])
    along = PchipInterpolator(gone / gone[-1], np.linspace(0, 1, len(p)))
    return lambda k: float(along(np.clip(k, 0, 1)))


def solve_for(f, goal, low, high, rounds=40):
    """The value between low and high where a steadily changing function reaches its goal."""
    up = f(high) > f(low)
    for _ in range(rounds):
        middle = (low + high) / 2
        if (f(middle) < goal) == up:
            low = middle
        else:
            high = middle
        if high - low < 1e-6:
            break
    return (low + high) / 2


# From the side, the near end of a barbell would hide the head, the shoulders and the hands.
NEAR_PLATE = {"side": ("plate left", "clip left", "sleeve left", "collar left")}


# ---------------------------------------------------------------- squat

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
        self.pace = lambda k: k
        self._rest_bar()
        self.pace = paced([self.places(self.frame(k), "lowerleg01", "upperleg01") for k in np.linspace(0, 1, 25)])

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
        if k == 1:
            out.append(("hip above the knee, cm", 100 * (hip[2] - knee[2]), -6, 2))
        return out


# ---------------------------------------------------------------- bench press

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
        self.pitch, self.height, self.neck, self.pace = -90.0, top + 0.10, 8.0, lambda k: k
        self.back = self._part(1.27, 1.45, ("spine", "clavicle", "shoulder"), +1)
        self.seat = self._part(0.84, 1.00, ("root", "pelvis", "upperleg", "spine05"), +1)
        self.skull = self._part(1.60, 1.85, ("head",), +1)
        self.chest = self._part(1.18, 1.44, ("spine", "clavicle", "shoulder"), -1)
        self._lie_down()
        self._find_ends()

    def _part(self, low, high, bones, side):
        """Skin of some bones between two heights of the rest pose, on the back (+1) or the front (-1)."""
        rig = self.rig
        own = rig.weights[:, [i for i, n in enumerate(rig.names) if n.startswith(bones)]].sum(1)
        v = rig.rest
        middle = np.interp(v[:, 2], [0.9, 1.3, 1.5, 1.7], [rig.joint(n)[1] for n in ("root", "spine02", "neck01", "head")])
        return np.where((own > 0.7) & (v[:, 2] > low) & (v[:, 2] < high) & (side * (v[:, 1] - middle) > 0) & (np.abs(v[:, 0]) < 0.16))[0]

    def _body(self):
        rig, spec = self.rig, self.spec
        pose = Pose(hips=np.array([0, 0, self.height]), pelvis=turn(X, self.pitch), spine=tuple(spec["arch"]))
        pose.neck, pose.head = self.neck * 0.5, self.neck * 0.5
        for s in SIDES:
            pose.shoulder_forward[s], pose.shoulder_up[s] = spec["blades"]["forward"], spec["blades"]["up"]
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
        self.pace = paced([self.places(self.frame(k), "lowerarm01") for k in np.linspace(0, 1, 25)])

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


# ---------------------------------------------------------------- pulldown

class LatPulldown(Movement):
    """Seated under a high pulley. The shoulder blades start the pull, then the elbows come down and in
    while the trunk leans back a little."""
    rests = ("seat", "roller")

    def __init__(self, rig, spec):
        super().__init__(rig, spec)
        self.hips = np.array([0, 0, spec["seat"] + 0.10])
        self.buttocks = np.where((rig.rest[:, 2] < 1.02) & (rig.rest[:, 2] > 0.78) & (rig.rest[:, 1] > rig.rest_hips[1]) &
                                 (rig.weights[:, [i for i, n in enumerate(rig.names) if n.startswith(("root", "pelvis", "upperleg01"))]].sum(1) > .7))[0]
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
        self.pace = paced([self.places(self._at(k, k), "lowerarm01") for k in np.linspace(0, 1, 25)])

    def _at(self, k, path):
        pose = self._body(k)
        bar = np.array([0, mix(self.up[1], self.down[1], ease(path)), mix(self.up[2], self.down[2], path)])
        solved, holds = self._arms(pose, bar, k)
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


MOVEMENTS = {"squat": Squat, "bench press": BenchPress, "lat pulldown": LatPulldown}
