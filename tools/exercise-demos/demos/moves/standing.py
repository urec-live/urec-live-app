"""On both feet while the arms do the work: curls, raises, extensions and presses."""
from ..gear import Cable, barbell, dumbbells, fixed_barbell, pull_bar, rope, stirrup, stretched
from .base import NEAR_PLATE, SIDES, X, Z, Frame, Movement, Pose, cross, ease, frame, math, mix, np, sided, solve_for, turn, unit

STILL = np.eye(3)


class Standing(Movement):
    """The stance: soft knees, the weight over the middle of the feet, the trunk still."""
    load = 0.15                                      # as a share of body weight, for the balance

    def __init__(self, rig, spec):
        super().__init__(rig, spec)
        self.first, self.hips = {}, 0.0
        self.equip()
        if "hips" in spec["stance"]:
            self.hips = spec["stance"]["hips"]
        else:
            def at(y):
                self.hips = y
                f = self.at(0.5)
                return f.solved, np.mean([h.point for h in f.holds.values()], 0)
            self.hips = self.balanced(at, load=self.load, low=-.15, high=.30)
        self.first = {}
        self.steady("lowerarm01", count=31)

    def equip(self):
        raise NotImplementedError

    def at(self, k) -> Frame:
        raise NotImplementedError

    def frame(self, k):
        return self.at(self.pace(k))

    def body(self, up=0.0, forward=0.0, lean=None):
        st = self.spec["stance"]
        pose = Pose(hips=np.array([0, self.hips, 0]), pelvis=turn(X, st.get("lean", 0) if lean is None else lean))
        self.look(pose, st.get("look", 0.5))
        self.blades(pose, up, forward)
        x, step, out = st["width"] / 2, st.get("step", 0) / 2, st["toesOut"]
        self.on_feet(pose, {"L": (x, -step, out), "R": (x, step, out)}, st["knee"])
        return pose

    def barred(self, pose, p, elbow, stack, piece="bar", plane=None):
        """Both hands on a bar at (y, z) = p."""
        bar = np.array([0, *p])
        solved, holds = self.reach(pose, bar, elbow, stack, plane)
        for h in holds.values():
            h.piece = piece
        return solved, holds, bar

    def hang(self, cable, name, point, axis, far):
        """Places an attachment that starts at `point`: its X along `axis`, its Z towards the pulley; and its cable."""
        r = frame(axis, cable.pulley - point)
        r = np.stack([r[:, 0], -r[:, 2], r[:, 1]], 1)
        end = point + r @ np.array([0, 0, far])
        gear = {p.name: (r, point) for p in self.gear if p.name == name or p.name.startswith(name + " ")}
        return {**gear, **cable.placed(end, self.first.setdefault(cable.name, end))}

    def roped(self, cable, pose, holds, lead, strand=0.20):
        """A rope attachment in both hands: the parts in the hands, the strands, and the ring they run to."""
        gear, ends = {}, {}
        for s, h in holds.items():
            r, t = self.in_hand(pose, h, s)
            gear.update({h.piece: (r, t), h.piece + " knob": (r, t)})
            ends[s] = t + r @ np.array([lead * .050, 0, 0])
        middle, gap = (ends["L"] + ends["R"]) / 2, np.linalg.norm(ends["L"] - ends["R"]) / 2
        ring = middle + unit(cable.pulley - middle) * math.sqrt(max(strand ** 2 - gap ** 2, .03 ** 2))
        for s, h in holds.items():
            gear[h.piece + " strand"] = stretched(ends[s], ring)
        return {**gear, "ring": (STILL, ring), **cable.placed(ring, self.first.setdefault(cable.name, ring))}

    def wrists(self, solved, low=-14, high=16):
        return ("wrist from straight, degrees", solved.angles["wrist_back.L"], low, high)


class Curl(Standing):
    """The elbows stay by the ribs and bend. With dumbbells, `turnOut` is how far along the way the palms have
    turned up; a hammer grip keeps them facing each other."""
    limits = {f"forearm_roll.{s}": (-101, 85) for s in SIDES}          # a straight bar takes all the turn a forearm has

    def equip(self):
        kind = self.spec["load"]
        if kind == "cable":
            self.cable = Cable(self.spec["pulley"])
            self.gear = self.cable.pieces + pull_bar()
        else:
            self.gear = fixed_barbell() if kind == "barbell" else dumbbells()
        if kind == "barbell":
            self.see_through = NEAR_PLATE

    def at(self, k):
        spec, kind = self.spec, self.spec["load"]
        raised, bend = mix(*spec["range"]["upperArm"], ease(k)), mix(*spec["range"]["elbow"], k)
        pose = self.body()
        if kind == "dumbbells":
            out, turns = math.sin(math.radians(spec["range"]["out"])), spec["grip"].get("turnOut")
            roll = 0 if turns is None else mix(*spec["grip"]["roll"], ease(k, *turns))
            holds = {s: self.swing(pose, s, sided((out, -math.sin(math.radians(raised)), -math.cos(math.radians(raised))), s), bend,
                                   sided(spec["fold"], s), roll, piece=f"dumbbell {'left' if s == 'L' else 'right'}") for s in SIDES}
            solved = self.rig.solve(pose)
            gear = self.weights(pose, holds)
        else:
            p = self.bar_at(pose, raised, bend, spec["elbows"], self.stack)
            solved, holds, bar = self.barred(pose, p, spec["elbows"], self.stack, "pull bar" if kind == "cable" else "bar")
            gear = self.hang(self.cable, "pull bar", bar, X, .070) if kind == "cable" else {p.name: (STILL, bar) for p in self.gear}
        return Frame(pose, solved, gear, holds, self._form(pose, solved, k))

    def _form(self, pose, solved, k):
        raised = self.upper_arm(pose, solved)[0]
        if k < .001:
            self.began = raised
        out = [("upper arm from hanging, degrees", raised, -8, 24), ("upper arm drifting forward, degrees", raised - getattr(self, "began", raised), -3, 9),
               ("trunk lean, degrees", self.lean(solved), -3, 5), self.wrists(solved)]
        if k < .001:
            out.append(("elbow at the start, degrees", solved.angles["elbow.L"], 4, 16))
        if k > .99:
            out.append(("elbow at the top, degrees", solved.angles["elbow.L"], 118, 146))
        return out


class LateralRaise(Standing):
    """The upper arms go out to the side and a little forward, up to shoulder height. With a cable one arm works,
    and the column stands on the other side."""

    def equip(self):
        self.one = self.spec["load"] == "cable"
        if self.one:
            self.cable = Cable(self.spec["pulley"], self.spec["facing"])
            self.gear = self.cable.pieces + stirrup("handle")
        else:
            self.gear = dumbbells()

    def at(self, k):
        spec = self.spec
        pose = self.body(up=0.0)
        rise, ahead = math.radians(mix(*spec["range"]["raise"], k)), math.radians(spec["range"]["ahead"])
        working = ("L",) if self.one else SIDES
        for s in working:
            pose.shoulder_up[s] = mix(*spec["blades"]["up"], ease(k))
        upper = (math.sin(rise) * math.cos(ahead), -math.sin(rise) * math.sin(ahead), -math.cos(rise))
        names = {"L": "handle"} if self.one else {"L": "dumbbell left", "R": "dumbbell right"}
        holds = {s: self.swing(pose, s, sided(upper, s), spec["range"]["elbow"], sided(spec["fold"], s), spec["grip"]["roll"], piece=names[s]) for s in working}
        if self.one:
            self.relax(pose, "R", .03)
        solved = self.rig.solve(pose)
        if self.one:
            gear = self.hang(self.cable, "handle", holds["L"].point, holds["L"].way, .135)
        else:
            gear = self.weights(pose, holds)
        out = [("elbow bend, degrees", solved.angles["elbow.L"], 8, 26), ("trunk lean, degrees", self.lean(solved), -3, 6),
               ("shoulder blade up, degrees", pose.shoulder_up["L"], -2, 15), self.wrists(solved),
               ("thumb side above level, degrees", math.degrees(math.asin(unit(holds["L"].way)[2])), -12, 30)]
        if k > .99:
            forward, side = self.upper_arm(pose, solved)
            out += [("upper arm out to the side at the top, degrees", solved.angles["arm_raise.L"], 78, 93),
                    ("upper arm ahead of the body at the top, degrees", 90 - solved.angles["arm_out.L"], 8, 32)]
        return Frame(pose, solved, gear, holds, out)


class Extension(Standing):
    """The upper arms stay where they are and the elbows straighten: pushing down beside the ribs, or up overhead
    with the cable coming from behind."""

    def equip(self):
        self.rope = self.spec["attachment"] == "rope"
        self.cable = Cable(self.spec["pulley"], self.spec.get("facing", 0))
        self.gear = self.cable.pieces + (rope("rope left") + rope("rope right") + RING if self.rope else pull_bar())

    def at(self, k):
        spec = self.spec
        raised, bend = mix(*spec["range"]["upperArm"], ease(k)), mix(*spec["range"]["elbow"], k)
        pose = self.body(**spec.get("blades", {}))
        if self.rope:
            chest, lift, out = self.chest(pose), math.radians(raised), math.radians(mix(*spec["range"]["out"], k))
            upper = (math.sin(out), -math.sin(lift) * math.cos(out), -math.cos(lift) * math.cos(out))
            holds = {s: self.swing(pose, s, chest @ sided(upper, s), bend, chest @ sided(spec["fold"], s), spec["grip"]["roll"],
                                   piece=f"rope {'left' if s == 'L' else 'right'}") for s in SIDES}
            solved = self.rig.solve(pose)
            gear = self.roped(self.cable, pose, holds, 1)
        else:
            p = self.bar_at(pose, raised, bend, spec["elbows"], self.stack)
            solved, holds, bar = self.barred(pose, p, spec["elbows"], self.stack, "pull bar")
            gear = self.hang(self.cable, "pull bar", bar, X, .070)
        now = self.upper_arm(pose, solved)[0] % 360
        if k < .001:
            self.began = now
        out = [("upper arm raised from hanging, degrees", now if now < 270 else now - 360, *spec["range"]["allowed"]),
               ("upper arm moving, degrees", (now - getattr(self, "began", now) + 180) % 360 - 180, -9, 9),
               ("trunk lean, degrees", self.lean(solved), 0, 16), self.wrists(solved)]
        if k < .001:
            out.append(("elbow at the start, degrees", solved.angles["elbow.L"], 88, 126))
        if k > .99:
            out.append(("elbow at the end, not locked, degrees", solved.angles["elbow.L"], 4, 16))
        return Frame(pose, solved, gear, holds, out)


class StraightArmPulldown(Standing):
    """Leaning a little forward, the nearly straight arms bring the bar down in an arc to the thighs."""
    load = 0.10

    def equip(self):
        self.cable = Cable(self.spec["pulley"])
        self.gear = self.cable.pieces + pull_bar()

    def at(self, k):
        spec = self.spec
        pose = self.body(up=mix(*spec["blades"]["up"], ease(k, 0, .8)), forward=mix(*spec["blades"]["forward"], ease(k)))
        raised = mix(*spec["range"]["upperArm"], k)
        p = self.bar_at(pose, raised, spec["range"]["elbow"], spec["elbows"], self.stack)
        solved, holds, bar = self.barred(pose, p, spec["elbows"], self.stack, "pull bar")
        gear = self.hang(self.cable, "pull bar", bar, X, .070)
        out = [("elbow bend, degrees", solved.angles["elbow.L"], 8, 22), ("trunk lean, degrees", self.lean(solved), 10, 30), self.wrists(solved)]
        if k < .001:
            out.append(("arms overhead at the start, degrees from the trunk", self.upper_arm(pose, solved)[0], 115, 155))
        if k > .99:
            out.append(("arms from hanging at the end, degrees", self.upper_arm(pose, solved)[0] - self.lean(solved), -5, 20))
        return Frame(pose, solved, gear, holds, out)


class FacePull(Standing):
    """The rope comes to the face while the elbows go out to shoulder height; the hands end beside the face."""
    load = -0.10                                     # the cable pulls forward, so the body sits back against it

    def equip(self):
        self.cable = Cable(self.spec["pulley"])
        self.gear = self.cable.pieces + rope("rope left", -1) + rope("rope right", -1) + RING

    def at(self, k):
        spec, j = self.spec, ease(k)
        pose = self.body(up=mix(*spec["blades"]["up"], j), forward=mix(*spec["blades"]["forward"], ease(k, 0, .7)))
        chest = pose.hips + self.chest(pose) @ (self.rig.joint("head") - self.rig.rest_hips)
        holds = {}
        for s in SIDES:
            a, b = (np.array(spec["path"][n], float) for n in ("start", "end"))
            point = np.array([mix(a[0], b[0], ease(k, .05, 1)), mix(a[1], b[1], k), mix(a[2], b[2], ease(k))])
            way, elbow = (unit(mix(*(np.array(spec[name][n], float) for n in ("start", "end")), j)) for name in ("thumbs", "elbows"))
            holds[s] = self.take(pose, s, chest + sided(point, s), sided(way, s), sided(elbow, s), piece=f"rope {'left' if s == 'L' else 'right'}")
        solved = self.rig.solve(pose)
        out = [("trunk lean, degrees", self.lean(solved), -5, 6), self.wrists(solved, -24, 24)]
        if k > .99:
            hand, elbow, shoulder = (self.joint(solved, f"{n}.L") for n in ("wrist", "lowerarm01", "upperarm01"))
            head = self.joint(solved, "head")
            out += [("elbow below the shoulder, cm", 100 * (shoulder[2] - elbow[2]), -4, 9), ("hands beside the face, cm in front of the ears", 100 * (head[1] - hand[1]), 0, 18),
                    ("hands above the chin, cm", 100 * (hand[2] - head[2]), -4, 14), ("upper arm ahead of the body, degrees", 90 - solved.angles["arm_out.L"], -12, 20)]
        return Frame(pose, solved, self.roped(self.cable, pose, holds, -1, spec["strand"]), holds, out)


class CableFly(Standing):
    """Between two columns. The slightly bent arms close in a wide arc in front of the chest."""
    load = 0.05

    def equip(self):
        x, y, z = self.spec["pulley"]
        self.cables = {"L": Cable((x, y, z), 90, "left"), "R": Cable((-x, y, z), -90, "right")}
        self.gear = self.cables["L"].pieces + self.cables["R"].pieces + stirrup("handle left") + stirrup("handle right")
        self.see_through = {"side": tuple(p.name for p in self.cables["L"].pieces)}
        self.cropped = tuple(p.name for c in self.cables.values() for p in c.pieces if not p.name.endswith(("pulley", "carriage", "cable")))

    def at(self, k):
        spec = self.spec
        pose = self.body(up=spec["blades"]["up"], forward=mix(*spec["blades"]["forward"], ease(k)))
        chest = self.chest(pose)
        across, low = math.radians(mix(*spec["range"]["across"], k)), math.radians(mix(*spec["range"]["below"], k))
        upper = np.array([math.cos(across) * math.cos(low), -math.sin(across) * math.cos(low), -math.sin(low)])
        fold = cross(Z, upper)                         # in towards the middle, level
        names = {"L": "handle left", "R": "handle right"}
        holds = {s: self.swing(pose, s, chest @ sided(upper, s), spec["range"]["elbow"], chest @ sided(fold * -1, s), spec["grip"]["roll"], piece=names[s]) for s in SIDES}
        solved = self.rig.solve(pose)
        gear = {}
        for s in SIDES:
            gear.update(self.hang(self.cables[s], names[s], holds[s].point, holds[s].way, .135))
        out = [("elbow bend, degrees", solved.angles["elbow.L"], 14, 32), ("trunk lean, degrees", self.lean(solved), 0, 16), self.wrists(solved)]
        ahead = 90 - solved.angles["arm_out.L"]
        if k < .001:
            out.append(("upper arm behind the body when open, degrees", -ahead, -20, 2))
        if k > .99:
            out.append(("gap between the handles, cm", 200 * holds["L"].point[0], 5, 16))
        return Frame(pose, solved, gear, holds, out)


class OverheadPress(Standing):
    """From the front of the shoulders straight up past the face, then over the middle of the foot."""
    load = 0.5
    see_through = NEAR_PLATE

    def equip(self):
        self.gear, self.found = barbell(), {}

    def _ends(self):
        """The bar on the front of the shoulders, and over the shoulders with straight arms."""
        if self.hips in self.found:
            return self.found[self.hips]
        spec = self.spec
        pose = self.body(lean=spec["range"]["lean"][0])
        shoulder = pose.hips + self.chest(pose) @ (self.rig.joint("upperarm01.L") - self.rig.rest_hips)
        top = self.body(up=spec["blades"]["up"][1])

        def straight(z):
            return self.barred(top, (shoulder[1] - spec["path"]["top"], z), spec["elbows"]["top"], self.stack)[0].angles["elbow.L"]
        z = solve_for(straight, spec["range"]["elbow"], shoulder[2] + .45, shoulder[2] + .82, 18)
        self.found[self.hips] = np.array([[shoulder[1] - spec["path"]["front"], shoulder[2] + spec["path"]["start"]], [shoulder[1] - spec["path"]["top"], z]])
        return self.found[self.hips]

    def at(self, k):
        spec = self.spec
        pose = self.body(up=mix(*spec["blades"]["up"], ease(k, .1, 1)), lean=mix(*spec["range"]["lean"], ease(k, .2, .8)))
        back = spec["path"]["headBack"] * (ease(k, 0, .15) - ease(k, .45, .85))           # the chin makes room for the bar
        pose.neck, pose.head = pose.neck - back * .7, pose.head - back * .3
        (y0, z0), (y1, z1) = self._ends()
        p = (mix(y0, y1, ease(k, *spec["path"]["over"])), mix(z0, z1, k))
        elbow = mix(*(np.array(spec["elbows"][n], float) for n in ("start", "top")), ease(k, *spec["elbows"]["flare"]))
        solved, holds, bar = self.barred(pose, p, elbow, self.stack)
        out, side = self.forearm(solved)
        shoulder = self.joint(solved, "upperarm01.L")
        form = [("trunk leaning back, degrees", -self.lean(solved), -3, 6), ("forearm from upright, seen from the side, degrees", side, -32, 14),
                ("forearm from upright, seen from the front, degrees", out, -34, 14), self.wrists(solved, -5, 28)]
        if k < .001:
            form += [("bar above the shoulder joints at the start, cm", 100 * (bar[2] - shoulder[2]), -2, 9),
                     ("forearm from upright at the start, degrees", max(abs(out), abs(side)), 0, 14)]
        if k > .99:
            form += [("bar in front of the shoulders at the top, cm", 100 * (shoulder[1] - bar[1]), -3, 6), ("elbow at the top, degrees", solved.angles["elbow.L"], 3, 14)]
        return Frame(pose, solved, {p.name: (STILL, bar) for p in self.gear}, holds, form)


def _ring():
    from ..gear import rod
    return [rod("ring", [0, -.012, 0], [0, .012, 0], .016, "steel", moves=True)]


RING = _ring()
