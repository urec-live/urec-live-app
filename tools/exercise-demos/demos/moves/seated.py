"""Seated on a machine with a back pad: presses, leg extension, leg curl, hip abduction and leg press. The figure sits
down first, then the moving parts are built round it: pivots at its joints, rollers and pads on its skin."""
from ..gear import block, moved, rod
from ..machines import Stack, chair, press_levers, side_handles, strut, weights
from .bench import HINGE, OnBench
from .base import SIDES, SIGN, X, Y, Z, Leg, between, cross, ease, math, mix, np, sided, solve_for, turn

NAMES = {"L": "left", "R": "right"}


class OnMachine(OnBench):
    """Hips and back rest on the pads; the hands hold the grips beside the seat unless the exercise is theirs."""
    rise = 0.20                                      # how far the weight stack goes up, in metres

    def equip(self):
        self.gear = []

    def body(self, k=0.0, place=None):
        self.done = k                                # the share of the movement that is done
        return super().body(k, place)

    def pads(self):
        return chair(**self.spec["bench"], hinge=HINGE)

    def resting(self, pose):
        for s in SIDES:
            self.relax(pose, s)

    def solved(self, k):
        """The body at `k` with the arms hanging, to build the machine round it."""
        pose = self.body(k)
        self.resting(pose)
        return self.rig.solve(pose)

    def add_handles(self):
        g = self.spec["handles"]
        self.fixed = {s: sided((g["x"], g["y"], g["z"]), s) for s in SIDES}
        self.bars = {s: turn(X, -g.get("tilt", 0)) @ -Y for s in SIDES}
        self.gear = self.gear + side_handles(**g, seat=self.spec["bench"]["height"])

    def arms(self, pose, k):
        return {s: self.take(pose, s, self.fixed[s], self.bars[s], sided(self.spec["elbows"], s), piece=f"handle {NAMES[s]}") for s in SIDES}

    def add_stack(self, **more):
        self.stack_of_plates = Stack(**more)
        self.gear = self.gear + self.stack_of_plates.pieces

    def seat_line(self):
        """A point on the seat and the way it faces."""
        t = math.radians(self.spec["bench"].get("tilt", 0))
        return np.array([0, HINGE, self.spec["bench"]["height"]]), np.array([0, math.sin(t), math.cos(t)])

    def on_seat(self, pose, high):
        """How steeply the thighs rise towards the knees, in radians, with the knees `high` above the plane of the seat."""
        at, up = self.seat_line()
        now = (self.hip(pose, "L") - at) @ up
        return math.atan2(up[1], up[2]) + math.asin((high - now) / self.rig.lengths("leg")[0])

    def outside(self, points, way, radius=0.0, deep=.008):
        """How far along `way` a flat pad, or a roller along X of this radius, lies when it presses this deep into the
        skin. The points start from where it would be at 0."""
        aside = points @ cross(X, way)
        if radius:
            points, aside = points[np.abs(aside) < radius], aside[np.abs(aside) < radius]
        return float(np.sort(points @ way + np.sqrt(radius ** 2 - aside ** 2) if radius else points @ way)[-6:].mean()) - deep


class LeverPress(OnMachine):
    """Two handles on long levers, pushed away from the chest or up over the head. The far end is where the elbows are
    nearly straight."""

    def fit(self):
        spec, lever = self.spec, self.spec["lever"]
        shoulder = self.joint(self.solved(0), "upperarm01.L")
        self.pivot = np.array([0, *lever["pivot"]], float)
        self.grips = np.array([self.hands, shoulder[1] + lever["start"][0] - self.pivot[1], shoulder[2] + lever["start"][1] - self.pivot[2]])
        self.far = 1.0

        def bend(far):
            self.far = lever["way"] * far
            pose = self.body(1)
            self.arms(pose, 1)
            return self.rig.solve(pose).angles["elbow.L"]
        self.far = lever["way"] * solve_for(bend, spec["range"]["elbow"], 0, 70, 24)
        y, z = self.pivot[1:]
        high, x = z > .5, lever["out"] + .050
        self.gear = press_levers(self.grips, lever["out"], high) + self.gear
        if high:                                     # behind the back pad
            self.gear += [block("mast", [-.036, y - .036, .03], [.036, y + .036, z + .05], "frame")]
        else:                                        # on both sides of the feet
            self.gear += [block("stand beam", [-x - .03, -.25, 0], [x + .03, -.19, .045], "frame")]
            for m, n in ((1, "left"), (-1, "right")):
                a, b = sorted((m * (x - .025), m * (x + .025)))
                self.gear += [block(f"stand rail {n}", [a, y - .04, 0], [b, -.20, .045], "frame"), block(f"stand {n}", [a, y - .04, .02], [b, y + .04, z + .045], "frame")]
        self.add_stack(**spec.get("stack", {}))

    def arms(self, pose, k):
        spec, chest = self.spec["elbows"], self.chest(pose)
        self.turned = turn(X, self.far * k)
        elbow = chest @ between(spec["start"], spec["end"], ease(k))
        place = self.pivot + self.turned @ (self.grips * [0, 1, 1])
        return {s: self.take(pose, s, place + sided(X * self.hands, s), self.bars[s], sided(elbow, s), piece=f"handle {NAMES[s]}") for s in SIDES}

    def load(self, pose, holds):
        lever = {p.name: (self.turned, self.pivot) for p in self.gear if p.moves and p.name.startswith(("lever", "handle"))}
        return {**lever, **self.stack_of_plates.placed(self.rise * self.done)}

    def form(self, pose, solved, holds, k):
        raised, out = self.upper_arm(pose, solved)
        rules = self.spec["form"]
        found = []
        if k < .01:
            found += [("elbow at the start, degrees", solved.angles["elbow.L"], *rules["elbow"]), ("upper arm out from the trunk at the start, degrees", out, *rules["out"]),
                      ("upper arm ahead of the trunk at the start, degrees", raised, *rules["ahead"])]
        if k > .99:
            hand, shoulder = holds["L"].point, self.joint(solved, "upperarm01.L")
            found += [("elbow at the end, degrees", solved.angles["elbow.L"], 4, 14), ("hands ahead of the shoulders at the end, cm", 100 * (shoulder[1] - hand[1]), *rules["end"])]
        return found


class KneeMachine(OnMachine):
    """The knees sit at the pivot of a lever, whose roller lies in front of the shins (leg extension) or behind the
    ankles (leg curl, `roller.side` +1). A pad on the thighs keeps them down in the curl."""
    paced_by = ("foot",)
    planted = {}
    rests = ("seat pad", "back pad", "roller")

    def legs(self, pose, k):
        spec, (a, c) = self.spec, self.rig.lengths("leg")
        bend = mix(*spec["range"]["knee"], k)
        rise = self.on_seat(pose, spec["knee"])
        forward = rise - math.radians(bend)
        self.swung = turn(X, -math.degrees(forward) - 90)                       # the lever: at rest it hangs straight down
        for s in SIDES:
            hip = self.hip(pose, s)
            knee = hip + a * np.array([0, -math.cos(rise), math.sin(rise)])
            ankle = knee + self.swung @ np.array([0, 0, -c])
            up = np.array([0, math.sin(rise), math.cos(rise)])
            pose.legs[s] = Leg(ankle, self.swung @ turn(X, spec["foot"]) @ self.rig.flat_foot(s, 0), knee - (hip + ankle) / 2 + .02 * up)
            if s == "L":
                self.pivot = knee * [0, 1, 1]

    def fit(self):
        spec, c = self.spec, self.rig.lengths("leg")[1]
        g, half = spec["roller"], .20
        solved = self.solved(.5)
        v = self.rig.skin(solved)
        shins = self.skin_of(("lowerleg", "foot"), .06, .40)
        near = (v[shins] - self.pivot) @ self.swung
        at = np.array([0, 0, g["up"] - c])
        off = Y * g["side"] * self.outside(near - at, Y * g["side"], g["radius"])
        x = -half - .075                             # the lever runs along the right leg, away from the side camera
        self.lever = [rod("roller", at + off - X * half, at + off + X * half, g["radius"], "pad", .014, moves=True, soft=.018),
                      rod("roller axle", at + off + X * (x - .012), at + off - X * (half - .01), .013, "steel", moves=True),
                      strut("lever", [x, 0, 0], at + off + X * x, .021, moves=True),
                      rod("lever wheel", [x - .050, 0, 0], [x - .022, 0, 0], .100, "dark", .006, moves=True)]
        y, z = self.pivot[1:]
        low = spec["bench"]["height"] - .135
        self.gear = self.lever + self.gear + [strut("pivot bar", [x - .075, y, z], [x - .075, y + .30, low], .020),
                                              rod("pivot pin", [x - .095, y, z], [x - .040, y, z], .026, "frame"),
                                              strut("pivot beam", [x - .095, y + .30, low], [0, y + .30, low], .022)]
        if "thighPad" in spec:
            t = spec["thighPad"]
            thigh = v[self.skin_of(("upperleg",), .45, .95)]
            at = np.array([0, y + t["behind"], z])
            at = at + Z * self.outside(thigh - at, Z, t["radius"])
            side = at - X * (half + .045)
            self.gear += [rod("thigh pad", at - X * half, at + X * half, t["radius"], "pad", .014, soft=.018),
                          rod("thigh pad axle", side - X * .012, at - X * (half - .01), .013, "steel"),
                          strut("thigh pad arm", side, [side[0], y + .30, low], .018)]
        self.add_handles()
        self.add_stack(**spec.get("stack", {}))

    def load(self, pose, holds):
        return {**{p.name: (self.swung, self.pivot) for p in self.lever}, **self.stack_of_plates.placed(self.rise * self.done)}

    def form(self, pose, solved, holds, k):
        knee, hip, rules = self.joint(solved, "lowerleg01.L"), self.joint(solved, "upperleg01.L"), self.spec["form"]
        out = [("knee away from the pivot, cm", 100 * float(np.linalg.norm((knee - self.pivot)[1:])), 0, .5),
               ("thigh rising to the knee, degrees", math.degrees(math.atan2(knee[2] - hip[2], hip[1] - knee[1])), -4, 12)]
        if k < .01:
            out.append(("knee at the start, degrees", solved.angles["knee.L"], *rules["start"]))
        if k > .99:
            out.append(("knee at the end, degrees", solved.angles["knee.L"], *rules["end"]))
        return out


class HipAbduction(OnMachine):
    """Both legs swing out round the hip joints, the knees against pads and the feet on rests that come along."""
    paced_by = ("lowerleg01",)
    rests = ("seat pad", "back pad", "knee pad left", "knee pad right")
    planted = {"L": "foot rest left", "R": "foot rest right"}

    def legs(self, pose, k):
        spec, rig, (a, c) = self.spec, self.rig, self.rig.lengths("leg")
        rise, up = self.on_seat(pose, spec["knee"]), self.seat_line()[1]
        forward = rise - math.radians(spec["range"]["knee"])
        self.opened, self.hips_at = {}, {}
        for s in SIDES:
            r = turn(up, SIGN[s] * mix(*spec["range"]["open"], k))
            hip = self.hip(pose, s)
            knee = hip + r @ (a * np.array([0, -math.cos(rise), math.sin(rise)]))
            ankle = knee + r @ (c * np.array([0, -math.cos(forward), math.sin(forward)]))
            level = turn(X, -spec["bench"].get("tilt", 0))
            pose.legs[s] = Leg(ankle, r @ level @ rig.flat_foot(s, 0), knee - (hip + ankle) / 2)
            self.opened[s], self.hips_at[s] = r, hip

    def fit(self):
        spec, rig = self.spec, self.rig
        solved = self.solved(.5)
        v, up = rig.skin(solved), self.seat_line()[1]
        r, hip = self.opened["L"], self.hips_at["L"]
        level = turn(X, -spec["bench"].get("tilt", 0))
        own = lambda p: (p - hip) @ r @ level        # noqa: E731    as the leg sees it, pointing straight ahead on a level seat
        k, foot = own(self.joint(solved, "lowerleg01.L")), own(self.joint(solved, "foot.L"))
        leg = own(v[self.skin_of(("upperleg", "lowerleg"), .30, .75)])
        low, high = np.array([-9, k[1] - .035, k[2] - .070]), np.array([9, k[1] + .165, k[2] + .060])        # the pad, seen from the side
        off = self.outside(leg[((leg > low) & (leg < high)).all(1)], X)
        foot, sole = foot[1], foot[2] - rig.ankle_height
        self.levers = []
        x, under = off + .085, -.205
        for s, m in (("left", 1), ("right", -1)):
            def at(px, py, pz):
                return np.array([m * px, py, pz])

            def box(name, a, b, *rest, **more):
                return block(f"{name} {s}", np.minimum(at(*a), at(*b)), np.maximum(at(*a), at(*b)), *rest, moves=True, **more)
            parts = [box("knee pad", (off, *low[1:]), (off + .055, *high[1:]), "pad", .020, 5, soft=.018),
                     box("foot rest", (-.055, foot - .175, sole - .022), (.060, foot + .065, sole), "dark", .006),
                     strut(f"swing arm {s}", at(0, 0, under), at(x, k[1] + .10, under), .020, moves=True),
                     strut(f"pad post {s}", at(x, k[1] + .10, under - .01), at(x, k[1] + .065, k[2]), .018, moves=True),
                     strut(f"foot arm {s}", at(x, k[1] + .10, under), at(x - .02, foot - .02, sole - .012), .016, moves=True),
                     strut(f"foot arm {s} end", at(x - .02, foot - .02, sole - .012), at(.03, foot - .02, sole - .012), .016, moves=True)]
            self.levers += [moved(p, level) for p in parts]
        beam = up * (under - .030)
        self.gear = self.levers + self.gear + [strut("swing beam", self.hips_at["L"] + beam, self.hips_at["R"] + beam, .026)]
        self.add_handles()
        self.add_stack(**spec.get("stack", {}))

    def load(self, pose, holds):
        out = {p.name: (self.opened[s], self.hips_at[s]) for s in SIDES for p in self.levers if NAMES[s] in p.name}
        return {**out, **self.stack_of_plates.placed(self.rise * self.done)}

    def form(self, pose, solved, holds, k):
        out = [("trunk leaning back, degrees", -self.lean(solved), 8, 36)]
        knees = self.joint(solved, "lowerleg01.L")[0] - self.joint(solved, "lowerleg01.R")[0]
        if k < .01:
            out.append(("distance between the knees at the start, cm", 100 * knees, 10, 24))
        if k > .99:
            out.append(("thigh turned out at the end, degrees", self.spec["range"]["open"][1], 25, 42))
        return out


class LegPress(OnMachine):
    """Lying back on the seat of a sled that runs on slanted rails. The feet stay flat on its plate, the lower back on
    the pad."""
    planted = {"L": "foot plate", "R": "foot plate"}
    paced_by = ("foot", "lowerleg01")
    see_through = {"side": ("load left plate 1", "load left horn", "rail left")}

    def legs(self, pose, k):
        st, slope = self.spec["stance"], math.radians(self.spec["rail"]["slope"])
        self.up = np.array([0, -math.cos(slope), math.sin(slope)])              # the way the sled goes
        self.faced = turn(X, -90 - self.spec["rail"]["slope"] + st.get("plate", 0))        # the plate's axes: Z towards the figure, -Y up along it
        above = np.array([0, math.sin(slope), math.cos(slope)])
        a, b = self.rig.lengths("leg")
        knee = math.radians(mix(*self.spec["range"]["knee"], k))
        far = math.sqrt(a * a + b * b + 2 * a * b * math.cos(knee))
        hip = self.hip(pose, "L")
        across = st["width"] / 2 - hip[0]
        high = st["high"]                            # the ankles' place above the line through the hips along the rails
        ankle = hip * [0, 1, 1] + self.up * math.sqrt(far ** 2 - across ** 2 - high ** 2) + above * high
        self.sled = ankle - self.faced @ Z * self.rig.ankle_height
        for s in SIDES:
            self.plant(pose, s, st["width"] / 2, 0, st["toesOut"], (self.faced, self.sled))

    def fit(self):
        g = self.spec["rail"]
        self.solved(0)
        far = self.sled.copy()
        self.solved(1)
        near = self.sled.copy()
        self.near, self.far = near, far
        half, low = .30, g["below"]
        self.moving = [block("foot plate", [-half, -.24, -.022], [half, .17, 0], "dark", .008, moves=True),
                       block("sled back", [-.20, -.18, -.085], [.20, .22, -.022], "frame", moves=True),
                       block("sled foot", [-half - .01, low - .035, -.30], [half + .01, low + .035, -.030], "frame", moves=True),
                       strut("sled brace left", [.18, -.14, -.08], [.18, low, -.28], .018, moves=True),
                       strut("sled brace right", [-.18, -.14, -.08], [-.18, low, -.28], .018, moves=True)] + \
            weights("load left", .33, g["load"][0], g["load"][1]) + weights("load right", .33, g["load"][0], g["load"][1], side=-1)
        down = self.faced @ Y
        rails = []
        a, b = near + down * (low + .05) + self.up * -.10, far + down * (low + .05) + self.up * .42
        for m, s in ((1, "left"), (-1, "right")):
            rails += [strut(f"rail {s}", a + X * m * .27, b + X * m * .27, .024), strut(f"rail post {s}", b + X * m * .27 - self.up * .04, [m * .27, b[1] + .02, .03], .024),
                      strut(f"rail post {s} low", a + X * m * .27 + self.up * .03, [m * .27, a[1], .03], .022),
                      block(f"rail base {s}", [m * .27 - .03, b[1] - .06, 0], [m * .27 + .03, .30, .045], "frame")]
        rails += [strut("rail foot", [-.30, b[1] + .0, .03], [.30, b[1], .03], .026), strut("rail head", b - X * .27 - self.up * .04, b + X * .27 - self.up * .04, .022),
                  strut("rail start", a - X * .27 + self.up * .03, a + X * .27 + self.up * .03, .022)]
        self.gear = self.moving + self.gear + rails
        self.add_handles()

    def load(self, pose, holds):
        return {p.name: (self.faced, self.sled) for p in self.moving}

    def form(self, pose, solved, holds, k):
        out = [("knees in line with the toes, degrees", solved.angles["knee_over_toes.L"], -8, 8)]
        if k < .01:
            out.append(("knee at the top, degrees", solved.angles["knee.L"], 8, 20))
        if k > .99:
            out += [("knee at the bottom, degrees", solved.angles["knee.L"], 88, 108), ("hip bent at the bottom, degrees", solved.angles["hip.L"], 95, 126)]
        return out
