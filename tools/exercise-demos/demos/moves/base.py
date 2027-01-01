"""What the movement templates share. A template turns a definition into a pose for any point between the start
(0) and the end (1) of the movement, together with where the equipment is.

Positions come from the rules a coach would give (bar over the middle of the foot, forearms under the bar)
and from contact with the equipment, so a template fits other grips, stances and depths.

Directions and places are given for the left side; the right one mirrors them."""
from __future__ import annotations

import math
from dataclasses import dataclass, field

import numpy as np
from scipy.interpolate import PchipInterpolator

from ..gear import BAR
from ..grip import GRIPS, Grip
from ..rig import SIDES, X, Y, Z, Arm, Leg, Pose, angle, bend_in_plane, cross, ease, frame, length, turn, unit
from ..rig import between as turning

SIGN = {"L": 1, "R": -1}
AHEAD = 0.011                                        # the thumb takes room, so a hand holds a dumbbell nearer its back end
MIDFOOT = -0.060                                     # the middle of the foot, seen from the ankle
MASS = {"head": .0694, "trunk": .4346, "upper arm": .0271, "forearm": .0162, "hand": .0061, "thigh": .1416, "shin": .0433, "foot": .0137}


def mix(a, b, k):
    return a + (b - a) * k


def sided(v, s):
    """A left-side vector for side `s`."""
    return np.asarray(v, float) * [SIGN[s], 1, 1]


@dataclass
class Hold:
    """What a hand holds: the middle of the grip in the hand, the grip's direction towards the index finger,
    and the piece it belongs to."""
    point: np.ndarray
    way: np.ndarray
    piece: str = "bar"


@dataclass
class Frame:
    """One pose of an exercise."""
    pose: Pose
    solved: object
    gear: dict                                       # moving piece -> (rotation, position)
    holds: dict                                      # hand -> Hold
    form: list = field(default_factory=list)         # (what, value, lowest, highest) from the form cues


class Movement:
    planted = {"L": None, "R": None}                 # feet that stay flat on a piece (None: the floor)
    on_balls = ()                                    # planted feet whose heels may come up
    palms = {}                                       # hands that lie flat on a piece (None: the floor)
    rests = ()                                       # pieces the body lies or sits on
    touches = {}                                     # how deep other pieces may press into the body
    presses = {}                                     # body checks that allow more than usual, in metres
    limits = {}                                      # joints that may bend further than usual here, in degrees
    see_through = {}                                 # view -> pieces in front of the figure, shown faintly
    cropped = ()                                     # pieces that the picture may cut off, so the figure isn't tiny

    def __init__(self, rig, spec):
        self.rig, self.spec, self.gear = rig, spec, []
        self.pace = lambda k: k
        g = spec.get("grip")
        if g:
            self.grip = Grip(rig, BAR, g.get("deep", 0.012), g.get("slant", 0))
            self.stack = g.get("stack", 0.3)
            self.hands = g.get("width", 0) / 2
            self.bars = {s: sided(GRIPS[g["type"]], s) for s in SIDES}

    def frame(self, k) -> Frame:
        raise NotImplementedError

    def steady(self, *bones, count=61):
        """Sets the pace: whatever moves fastest just then, a hand or one of these bones, keeps a steady speed."""
        def places(f):
            return [h.point for h in f.holds.values()] + [f.solved.at[self.rig.ix[b if "." in b else b + ".L"]] for b in bones]
        self.pace = lambda k: k
        self.pace = paced([places(self.frame(k)) for k in np.linspace(0, 1, count)])

    # ------------------------------------------------------------ the body

    def joint(self, solved, name):
        return solved.at[self.rig.ix[name]]

    def chest(self, pose):
        """The rotation of the upper trunk."""
        return pose.pelvis @ turn(X, sum(pose.spine))

    def blades(self, pose, up=0.0, forward=0.0):
        for s in SIDES:
            pose.shoulder_up[s], pose.shoulder_forward[s] = up, forward

    def look(self, pose, share=0.5):
        """Turns the head back this much of the trunk's lean, so the eyes stay on the horizon."""
        lean = math.degrees(math.atan2(-self.chest(pose)[1, 2], self.chest(pose)[2, 2]))
        pose.neck, pose.head = -lean * share * 0.55, -lean * share * 0.45

    def hip(self, pose, s):
        return pose.hips + pose.pelvis @ (self.rig.joint(f"upperleg01.{s}") - self.rig.rest_hips)

    def plant(self, pose, s, x, y, out, ground=None):
        """One foot flat on the floor or on `ground` (rotation, a point on it), the knee over the toes. `x`, `y`
        are the ankle's place on it."""
        rig = self.rig
        r, origin = ground or (np.eye(3), np.zeros(3))
        a, b = rig.lengths("leg")
        ankle = origin + r @ np.array([SIGN[s] * x, y, rig.ankle_height])
        ahead = r @ turn(Z, SIGN[s] * out) @ -Y
        pose.legs[s] = Leg(ankle, r @ rig.flat_foot(s, out), bend_in_plane(self.hip(pose, s), ankle, a, b, cross(r @ Z, ahead), ahead))

    def on_toes(self, pose, s, x, y, out, heel, ground=None, knee=None):
        """A foot on its ball, the heel this many degrees up. `x`, `y` are the place of the joints of the toes."""
        rig = self.rig
        r, origin = ground or (np.eye(3), np.zeros(3))
        way, ball = turn(Z, SIGN[s] * out), rig.ball
        ankle = origin + r @ (np.array([SIGN[s] * x, y, rig.ankle_height + ball[2]]) - way @ turn(X, heel) @ ball)
        pose.toes[s] = heel
        ahead = r @ way @ -Y
        a, b = rig.lengths("leg")
        pole = bend_in_plane(self.hip(pose, s), ankle, a, b, cross(r @ Z, ahead), ahead) if knee is None else np.asarray(knee, float)
        pose.legs[s] = Leg(ankle, r @ way @ turn(X, heel) @ rig.flat_foot(s), pole)

    def stand(self, pose, x, y, out):
        """Both feet flat on the floor, knees over the toes."""
        for s in SIDES:
            self.plant(pose, s, x, y, out)

    def on_feet(self, pose, feet, knee):
        """Sets the hips' height so that the straighter leg bends this much at the knee, then plants the feet.
        `feet` has (x, y, toes out) for each side."""
        a, b = self.rig.lengths("leg")
        far = math.sqrt(a * a + b * b + 2 * a * b * math.cos(math.radians(knee)))
        pose.hips = np.array([pose.hips[0], pose.hips[1], 0.0])
        high = []
        for s, (x, y, _) in feet.items():
            hip = self.hip(pose, s)
            high.append(self.rig.ankle_height + math.sqrt(max(far ** 2 - (hip[0] - SIGN[s] * x) ** 2 - (hip[1] - y) ** 2, 4e-4)) - hip[2])
        pose.hips = pose.hips + [0, 0, min(high)]
        for s, (x, y, out) in feet.items():
            self.plant(pose, s, x, y, out)

    def weight(self, solved, load=0.0, at=None):
        """The centre of gravity of the body with a load, as a share of body weight, held at `at`."""
        j = lambda n: self.joint(solved, n)          # noqa: E731
        parts = [(MASS["trunk"], mix(j("upperleg01.L") + j("upperleg01.R"), 2 * j("neck01"), .55) / 2),
                 (MASS["head"], j("head") + solved.turn[self.rig.ix["head"]] @ np.array([0, -.02, .09]))]
        for s in SIDES:
            parts += [(MASS["thigh"], mix(j(f"upperleg01.{s}"), j(f"lowerleg01.{s}"), .41)), (MASS["shin"], mix(j(f"lowerleg01.{s}"), j(f"foot.{s}"), .44)),
                      (MASS["foot"], j(f"foot.{s}") + solved.turn[self.rig.ix[f"foot.{s}"]] @ self.rig.limb[s]["flat"].T @ np.array([0, -.06, -.04])),
                      (MASS["upper arm"], mix(j(f"upperarm01.{s}"), j(f"lowerarm01.{s}"), .58)), (MASS["forearm"], mix(j(f"lowerarm01.{s}"), j(f"wrist.{s}"), .46)),
                      (MASS["hand"], j(f"wrist.{s}"))]
        if load:
            parts.append((load, np.asarray(at, float)))
        return sum(m * p for m, p in parts) / sum(m for m, _ in parts)

    def balanced(self, pose_at, goal=MIDFOOT, load=0.0, low=-0.15, high=0.55):
        """How far back the hips are (y) when the weight is over the middle of the foot. `pose_at(y)` returns the
        solved pose and where the load is."""
        def over(y):
            solved, at = pose_at(y)
            return float(self.weight(solved, load, at)[1])
        return solve_for(over, goal, low, high, 16)

    def skin_of(self, bones, low, high, side=0, wide=9.0, near=0.0):
        """Skin of some bones between two heights of the rest pose: on the back (+1), on the front (-1) or all
        round, and between `near` and `wide` from the middle."""
        rig = self.rig
        v = rig.rest
        own = rig.weights[:, [i for i, n in enumerate(rig.names) if n.startswith(bones)]].sum(1)
        middle = np.interp(v[:, 2], [0.9, 1.3, 1.5, 1.7], [rig.joint(n)[1] for n in ("root", "spine02", "neck01", "head")])
        return np.where((own > 0.7) & (v[:, 2] > low) & (v[:, 2] < high) & (side * (v[:, 1] - middle) >= 0) &
                        (np.abs(v[:, 0]) < wide) & (np.abs(v[:, 0]) >= near))[0]

    def settle(self, body, start, contacts, steps, rounds=9):
        """Moves the body until it rests on its supports. `body` makes a solved pose from a few numbers, `start` is
        a first guess of them and `steps` how much each is tried out by. `contacts` are (skin, a point on the
        support and the way it faces, how deep)."""
        x, steps = np.array(start, float), np.array(steps, float)

        def miss(x):
            v = self.rig.skin(body(x))
            return np.array([np.sort((v[i] - point) @ up)[:12].mean() + deep for i, (point, up), deep in contacts])
        now = miss(x)
        slope = np.stack([(miss(x + step) - now) / step.sum() for step in np.diag(steps)], 1)
        for _ in range(rounds):
            if np.abs(now).max() < 4e-4:
                break
            move = -np.linalg.lstsq(slope, now, rcond=None)[0]
            move = np.clip(move, -6 * steps, 6 * steps)
            after = miss(x + move)
            slope += np.outer(after - now - slope @ move, move) / (move @ move)          # learns from every step
            x, now = x + move, after
        self.rested = now
        return x

    # ------------------------------------------------------------ the arms

    def reach(self, pose, bar, usual, stack, plane=None, across=X):
        """Both hands on a straight bar whose middle is at `bar`. `usual` is where the left elbow points;
        `plane` keeps the left elbow in the plane through the wrist square to that direction."""
        holds = {s: self.take(pose, s, np.asarray(bar) + across * SIGN[s] * self.hands, self.bars[s], sided(usual, s), stack,
                              None if plane is None else sided(plane, s)) for s in SIDES}
        return self.rig.solve(pose), holds

    def take(self, pose, s, point, way, elbow, stack=None, plane=None, piece="bar"):
        """One hand closed round a grip at `point`, which runs along `way` (towards the index finger)."""
        rig, stack = self.rig, self.stack if stack is None else stack
        solved = self.grip.hold(pose, s, point, way, elbow, stack)
        if plane is not None:
            a, b = rig.lengths("arm")
            for _ in range(3):
                start, wrist = (solved.at[rig.ix[f"{n}.{s}"]] for n in ("upperarm01", "wrist"))
                solved = self.grip.hold(pose, s, point, way, bend_in_plane(start, wrist, a, b, np.asarray(plane, float), elbow), stack)
        return Hold(np.asarray(point, float), unit(way), piece)

    def swing(self, pose, s, upper, bend, fold, roll=0.0, stack=None, piece=None):
        """An arm given by its angles, in world axes and for side `s`: where the upper arm points, how far the
        elbow bends and which way the forearm folds. `roll` turns the hand: 0 has the thumb side leading as the
        elbow bends (a hammer grip), 90 the palm (underhand), -90 the back of the hand (overhand). Whatever the
        hand holds comes along."""
        rig, h = self.rig, self.grip.hand[s]
        a, b = rig.lengths("arm")
        e, r = math.radians(bend), math.radians(roll)
        upper = unit(upper)
        across = unit(np.asarray(fold, float) - upper * (np.asarray(fold, float) @ upper))
        fore, ahead = upper * math.cos(e) + across * math.sin(e), across * math.cos(e) - upper * math.sin(e)
        way = ahead * math.cos(r) + cross(ahead, fore) * SIGN[s] * math.sin(r)
        to = h["centre"] - h["wrist"]
        tilt = math.atan2(to @ h["palm"], to @ h["square"]) * (self.stack if stack is None else stack)
        palm = cross(fore, way) if s == "L" else cross(way, fore)
        hand = frame(way, fore * math.cos(tilt) - palm * math.sin(tilt)) @ frame(h["bar"], h["square"]).T
        pose.fingers[s] = h["curls"]
        start = pose.hips + self.chest(pose) @ (rig.joint(f"upperarm01.{s}") - rig.rest_hips)
        for _ in range(6):
            pose.arms[s] = Arm(start + upper * a + fore * b, hand, -across)
            now = rig.solve(pose, s).at[rig.ix[f"upperarm01.{s}"]]
            if length(now - start) < 1e-5:
                break
            start = now
        return Hold(pose.arms[s].wrist + hand @ to, way, piece or "bar")

    def point_arm(self, pose, s, upper, fore, roll=0.0, stack=None, piece=None):
        """An arm given by where its two halves point, for the left side and in world axes."""
        return self.swing(pose, s, sided(upper, s), max(angle(upper, fore), 0.5), sided(fore, s), roll, stack, piece)

    def weights(self, pose, holds):
        """Where the dumbbells in the hands are."""
        return {p.name: self.in_hand(pose, h, s, AHEAD) for s, h in holds.items() for p in self.gear if p.name.startswith(h.piece)}

    def in_hand(self, pose, hold, s, ahead=0.0):
        """Where a piece is that the hand holds: its X along the grip towards the index finger, its Y towards the
        knuckles. Its middle may lie `ahead` of the hand's."""
        h = self.grip.hand[s]
        return pose.arms[s].hand @ frame(h["bar"], h["square"]), hold.point + hold.way * ahead

    def bar_at(self, pose, raised, bend, elbow, stack):
        """Where a bar held in both hands is, as (y, z), when the upper arms are raised forward this far from the
        trunk and the elbows bend this much. Each round takes the step that would be right for a flat arm."""
        rig, chest = self.rig, self.chest(pose)
        a, b = rig.lengths("arm")
        b += 0.085                                   # from the elbow to the middle of the grip
        far = lambda e: math.hypot(a + b * math.cos(e), b * math.sin(e))             # noqa: E731
        ahead = lambda e: math.atan2(b * math.sin(e), a + b * math.cos(e))           # noqa: E731
        lean, e = math.atan2(-chest[1, 2], chest[2, 2]), math.radians(bend)
        shoulder = (pose.hips + chest @ (rig.joint("upperarm01.L") - rig.rest_hips))[1:]
        way, reach = math.radians(raised) - lean + ahead(e), far(e)
        for _ in range(14):
            p = shoulder - reach * np.array([math.sin(way), math.cos(way)])
            self.take(pose, "L", np.array([self.hands, *p]), self.bars["L"], np.asarray(elbow, float), stack)
            solved = rig.solve(pose, "L")
            u = chest.T @ unit(solved.at[rig.ix["lowerarm01.L"]] - solved.at[rig.ix["upperarm01.L"]])
            now, off = math.radians(solved.angles["elbow.L"]), raised - math.degrees(math.atan2(-u[1], -u[2]))
            off = math.radians((off + 180) % 360 - 180)
            if abs(off) < 3e-4 and abs(now - e) < 3e-4:
                break
            way, reach = way + off + ahead(e) - ahead(now), reach + far(e) - far(now)
        return p

    def arm_length(self, bend):
        """From the shoulder to the middle of the grip with the elbow bent this much."""
        a, b = self.rig.lengths("arm")
        return math.sqrt(a * a + b * b + 2 * a * b * math.cos(math.radians(bend))) + .083

    def hang_below(self, shoulder, y, x, bend):
        """The height of a load at (+-x, y) in arms bent this much. `shoulder` is a place or a solved pose."""
        sx, sy, sz = shoulder if isinstance(shoulder, np.ndarray) else self.joint(shoulder, "upperarm01.L")
        return sz - math.sqrt(max(self.arm_length(bend) ** 2 - (sy - y) ** 2 - (sx - x) ** 2, .01))

    def relax(self, pose, s, out=0.0, curl=16):
        """An arm that hangs by the side with nothing in the hand."""
        rig = self.rig
        shoulder = pose.hips + self.chest(pose) @ (rig.joint(f"upperarm01.{s}") - rig.rest_hips)
        pose.arms[s] = Arm(shoulder + sided((0.115 + out, -0.040, -0.495), s), open_hand(rig, s, sided((0.10, -0.12, -1), s), sided((-1, 0.35, 0), s)),
                           sided((0.12, 1, 0), s))
        pose.fingers[s] = curled(rig, s, curl)

    def lay(self, pose, s, point, along, palm, elbow, curl=0):
        """A hand laid flat: the middle of its palm on `point`, the fingers pointing `along` and the palm facing `palm`."""
        rig, hand = self.rig, open_hand(self.rig, s, along, palm)
        pose.arms[s] = Arm(np.asarray(point, float) - hand @ (rig.palm(s)[1] - rig.joint(f"wrist.{s}")), hand, np.asarray(elbow, float))
        pose.fingers[s] = straight(rig, s, curl)

    # ------------------------------------------------------------ angles for the form rules

    def upper_arm(self, pose, solved, s="L"):
        """The upper arm in the trunk's axes: degrees forward from hanging, and degrees out to the side."""
        u = self.chest(pose).T @ unit(self.joint(solved, f"lowerarm01.{s}") - self.joint(solved, f"upperarm01.{s}"))
        return math.degrees(math.atan2(-u[1], -u[2])), math.degrees(math.asin(max(-1, min(1, SIGN[s] * u[0]))))

    def forearm(self, solved, s="L"):
        """The forearm's lean from upright, in degrees: seen from the front (out) and from the side (forward)."""
        f = self.joint(solved, f"wrist.{s}") - self.joint(solved, f"lowerarm01.{s}")
        return math.degrees(math.atan2(SIGN[s] * f[0], abs(f[2]))), math.degrees(math.atan2(-f[1], abs(f[2])))

    def lean(self, solved):
        """How far the chest leans forward from upright, in degrees."""
        up = solved.turn[self.rig.ix["spine01"]] @ Z
        return math.degrees(math.atan2(-up[1], up[2]))


def open_hand(rig, s, along, palm):
    """The rotation of a hand whose fingers point `along` and whose palm faces `palm`."""
    rest = rig.hand_axes(s)
    return frame(along, palm) @ frame(rest["along"], rest["palm"]).T


def curled(rig, s, curl):
    """Fingers bent a little, the little finger most."""
    rest = rig.hand_axes(s)
    axis = np.cross(rest["along"], rest["palm"])
    return {f"finger{f}-{k}.{s}": turn(axis, curl * (0.7 + 0.15 * (f - 2)) * (1 if k > 1 else 0.7)) for f in (2, 3, 4, 5) for k in (1, 2, 3)}


def straight(rig, s, curl=0.0):
    """Fingers stretched out flat, in line with the palm."""
    rest, out = rig.hand_axes(s), {}
    axis = np.cross(rest["along"], rest["palm"])
    for f in (2, 3, 4, 5):
        bones = [rig.joint(f"finger{f}-{k}.{s}") for k in (1, 2, 3)]
        ways = [bones[1] - bones[0], bones[2] - bones[1], bones[2] - bones[1]]
        down = [math.degrees(math.atan2(w @ rest["palm"], w @ rest["along"])) for w in ways]
        for k, turned in enumerate(np.diff([0] + down)):
            out[f"finger{f}-{k + 1}.{s}"] = turn(axis, curl - turned)
    bones, before = [rig.joint(f"finger1-{k}.{s}") for k in (1, 2, 3)], np.eye(3)
    for k, way in enumerate((bones[1] - bones[0], bones[2] - bones[1], bones[2] - bones[1])):
        level = way - rest["palm"] * (way @ rest["palm"]) * .95          # the thumb beside the palm
        out[f"finger1-{k + 1}.{s}"] = turning(way, before.T @ level)
        before = before @ out[f"finger1-{k + 1}.{s}"]
    return out


def paced(places):
    """How far along its path the movement is at each point in time, so that whatever moves fastest just then
    (the bar, an elbow or a knee) keeps a steady pace. Steps of equal height would snap a nearly straight
    joint open. `places` holds the position of each of those parts at even steps of the path."""
    p = np.asarray(places, float)
    gone = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=2).max(1))])
    along = PchipInterpolator(gone / gone[-1], np.linspace(0, 1, len(p)))
    return lambda k: float(along(np.clip(k, 0, 1)))


def between(a, b, k):
    """The direction a share `k` of the way from one direction to another, along the arc."""
    a, b = unit(a), unit(b)
    whole = math.acos(max(-1.0, min(1.0, float(a @ b))))
    return a if whole < 1e-6 else unit(a * math.sin((1 - k) * whole) + b * math.sin(k * whole))


def smooth(points, values):
    """A curve through values at some points, without overshooting."""
    return PchipInterpolator(np.asarray(points, float), np.asarray(values, float))


def solve_for(f, goal, low, high, rounds=40):
    """The value between low and high where a steadily changing function reaches its goal."""
    low, high = min(low, high), max(low, high)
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

__all__ = ["AHEAD", "BAR", "MIDFOOT", "NEAR_PLATE", "SIDES", "SIGN", "X", "Y", "Z", "Arm", "Frame", "Hold", "Leg", "Movement", "Pose", "angle",
           "bend_in_plane", "between", "cross", "curled", "ease", "frame", "length", "math", "mix", "np", "open_hand", "paced", "sided", "smooth", "solve_for", "turn", "unit"]
