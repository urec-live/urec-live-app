"""The whole body goes up and down from a fixed bar: pull-up, chin-up and dip."""
from ..gear import BAR, block, rod
from .base import SIDES, X, Y, Frame, Leg, Movement, Pose, between, ease, math, mix, np, sided, smooth, turn


CHIN = np.array([0, -.10, -.075])                    # from the head's joint


def high_bar(height, wide=.60, back=.66):
    """A pull-up bar held out in front of two posts."""
    out = [rod("bar", [-wide, 0, height], [wide, 0, height], BAR, "steel")]
    for m, s in ((1, "left"), (-1, "right")):
        x = sorted((m * (wide - .03), m * (wide + .03)))
        out += [block(f"post {s}", [x[0], back - .03, .04], [x[1], back + .03, height + .10], "frame"),
                block(f"arm {s}", [x[0], -.03, height - .03], [x[1], back - .03, height + .03], "frame"),
                block(f"foot {s}", [x[0] - .01, -.10, 0], [x[1] + .01, back + .32, .05], "frame")]
    return out + [block("crossbar", [-wide, back - .03, height + .04], [wide, back + .03, height + .10], "frame"),
                  block("base", [-wide, back + .22, 0], [wide, back + .28, .05], "frame")]


def dip_bars(height, apart=.27, wide=.47, back=.76):
    """Two level handles along Y, held out from two posts that stand behind and outside them."""
    out = []
    for m, s in ((1, "left"), (-1, "right")):
        inner, outer = sorted((m * (apart - BAR), m * (wide + .03))), sorted((m * (wide - .03), m * (wide + .03)))
        out += [rod(f"handle {s}", [m * apart, -.20, height], [m * apart, back, height], BAR, "steel"),
                rod(f"handle cap {s}", [m * apart, -.215, height], [m * apart, -.195, height], BAR + .004, "dark"),
                block(f"shoulder {s}", [inner[0], back - .03, height - .03], [inner[1], back + .03, height + .03], "frame"),
                block(f"post {s}", [outer[0], back - .03, .04], [outer[1], back + .03, height], "frame"),
                block(f"foot {s}", [outer[0] - .01, -.28, 0], [outer[1] + .01, back + .20, .05], "frame")]
    return out + [block("crossbar", [-wide, back - .025, .42], [wide, back + .025, .48], "frame")]


class Hanging(Movement):
    """The hands stay and the body moves. Its weight stays below, or above, the hands."""
    planted = {}
    load = 0.0

    def legs(self, pose, k):
        """Legs that hang quietly: a little bend in hips and knees, the toes pointing down."""
        a, b = self.rig.lengths("leg")
        L = self.spec["legs"]
        for s in SIDES:
            hip = self.hip(pose, s)
            thigh = math.radians(L["hip"])
            shin = thigh - math.radians(L["knee"])
            way = lambda t: np.array([0, -math.sin(t), -math.cos(t)])                # noqa: E731
            knee = hip + way(thigh) * a
            ankle = knee + way(shin) * b + sided(X * L.get("apart", 0), s)
            pose.legs[s] = Leg(ankle, turn(X, math.degrees(-shin) + L["point"]) @ self.rig.flat_foot(s, 3), -Y)

    def body(self, k, shoulder_y):
        spec, r = self.spec, self.spec["range"]
        arch = spec.get("arch", (0, 0, 0, 0, 0))
        lean = mix(*r["lean"], ease(k, *r.get("leaning", (0, 1))))
        pose = Pose(hips=np.zeros(3), pelvis=turn(X, lean - sum(arch)), spine=tuple(arch))
        pose.neck = pose.head = mix(*r["neck"], ease(k)) / 2
        b = spec["blades"]
        self.blades(pose, mix(*b["up"], ease(k, *b.get("first", (0, 1)))), mix(*b["forward"], ease(k)))
        for s in SIDES:
            self.relax(pose, s)
        self.legs(pose, k)
        at = self.joint(self.rig.solve(pose), "upperarm01.L")
        pose.hips = np.array([0, shoulder_y, self.shoulder_height(k)]) - at * [0, 1, 1]
        self.legs(pose, k)
        return pose

    def _settle(self):
        """How far in front of or behind the hands the shoulders are, so that the weight hangs straight down."""
        points = np.linspace(0, 1, 7)

        def find(k):
            def at(y):
                pose = self.body(k, y)
                self.arms(pose, k)
                return self.rig.solve(pose), np.zeros(3)
            return self.balanced(at, goal=self.spec["path"].get("over", 0), low=-.30, high=.30)

        for _ in range(3):
            self.shift = smooth(points, [find(k) for k in points])
            self.pace = lambda k: k
            # both ends are where the elbows have the wanted bend
            self.ends = [end + self.arm_length(want) - self.arm_length(self.frame(k).solved.angles["elbow.L"])
                         for k, end, want in zip((0, 1), self.ends, self.spec["range"]["elbow"])]
        self.steady("upperarm01", "lowerarm01", count=31)

    def frame(self, k):
        k = self.pace(k)
        pose = self.body(k, float(self.shift(k)))
        holds = self.arms(pose, k)
        solved = self.rig.solve(pose)
        return Frame(pose, solved, {}, holds, self.form(pose, solved, holds, k))


class PullUp(Hanging):
    """From a long hang until the chin is over the bar, the elbows going down to the ribs."""
    limits = {f"forearm_roll.{s}": (-101, 85) for s in SIDES}

    def __init__(self, rig, spec):
        super().__init__(rig, spec)
        self.top = spec["bar"]
        self.gear, self.ends = high_bar(self.top), list(spec["path"]["below"])
        self._settle()

    def shoulder_height(self, k):
        return self.top - mix(*self.ends, k)

    def arms(self, pose, k):
        e = self.spec["elbows"]
        elbow = between(e["hang"], e["top"], ease(k, 0, .8))
        stack = mix(*self.stack, ease(k)) if isinstance(self.stack, list) else self.stack
        _, holds = self.reach(pose, [0, 0, self.top], elbow, stack)
        return holds

    def form(self, pose, solved, holds, k):
        out = [("trunk leaning back, degrees", -self.lean(solved), -4, 24), ("wrist from straight, degrees", solved.angles["wrist_back.L"], -22, 26)]
        up = self.upper_arm(pose, solved)
        if k < .001:
            out.append(("arms long in the hang, elbow in degrees", solved.angles["elbow.L"], 2, 16))
        if k > .99:
            chin = (self.joint(solved, "head") + solved.turn[self.rig.ix["head"]] @ CHIN)[2]
            out += [("chin above the bar, cm", 100 * (chin - self.top), -1, 12), ("elbows down by the ribs, degrees from the trunk", up[1], 2, 48)]
        return out


class Dip(Hanging):
    """Between two handles. The elbows bend straight back and the trunk leans a little forward."""

    def __init__(self, rig, spec):
        super().__init__(rig, spec)
        self.top = spec["bar"]
        self.gear, self.ends = dip_bars(self.top, self.hands), list(spec["path"]["above"])
        self._settle()

    def shoulder_height(self, k):
        return self.top + mix(*self.ends, k)

    def arms(self, pose, k):
        e = self.spec["elbows"]
        return {s: self.take(pose, s, sided((self.hands, 0, self.top), s), self.bars[s], sided(e, s), piece=f"handle {'left' if s == 'L' else 'right'}") for s in SIDES}

    def form(self, pose, solved, holds, k):
        out, side = self.forearm(solved)
        form = [("trunk lean, degrees", self.lean(solved), 2, 28), ("forearm from upright, seen from the side, degrees", side, -24, 28), ("forearm from upright, seen from the front, degrees", out, -16, 16),
                ("wrist from straight, degrees", solved.angles["wrist_back.L"], -20, 30)]
        if k < .01:
            form.append(("elbow at the top, degrees", solved.angles["elbow.L"], 3, 14))
        if k > .99:
            form += [("elbow at the bottom, degrees", solved.angles["elbow.L"], 84, 108), ("shoulder above the elbow, cm", 100 * (self.joint(solved, "upperarm01.L")[2] - self.joint(solved, "lowerarm01.L")[2]), -5, 10)]
        return form
