"""Gym machines in plain shapes: seats, levers, sleds and weight stacks. None is modelled on a maker's.

Pieces are made as in gear.py. The figure sits at y = 0 and faces -Y. A weight stack stands behind its right
shoulder, where it hides nothing from the cameras."""
from __future__ import annotations

import numpy as np

from .gear import BAR, block, moved, plate, rod, stretched
from .rig import X, Y, turn


def strut(name, a, b, radius=0.020, **more):
    return rod(name, a, b, radius, "frame", **more)


def chair(back, tilt=0.0, height=0.46, hinge=0.10, front=0.40, width=0.40, length=0.76, wide=0.30, deep=0.070, base=None):
    """A seat and a back pad that meet at y = `hinge`. `back` is the back pad's angle from flat, `tilt` raises the
    front of the seat. `base` is how far the rail on the floor runs, in y."""
    w, b, at = width / 2, wide / 2, np.array([0, hinge, height])
    up, down = turn(X, back), turn(X, -tilt)
    behind = at + up @ np.array([0, length * .55, -deep - .02])
    y0, y1 = base or (hinge - front * .8, behind[1] + .12)
    lean = np.radians(tilt)
    under = height + .17 * np.tan(lean) - (deep + .03) / np.cos(lean)      # where the post meets the rail under the seat
    return [moved(block("seat pad", [-w, -front, -deep], [w, -.012, 0], "pad", .022, 5, soft=.030), down, at),
            moved(block("back pad", [-b, .012, -deep], [b, length, 0], "pad", .022, 5, soft=.030), up, at),
            moved(block("back rail", [-.030, .06, -deep - .045], [.030, length - .10, -deep - .002], "frame"), up, at),
            moved(block("seat rail", [-.030, -front + .06, -deep - .045], [.030, -.02, -deep - .002], "frame"), down, at),
            block("seat post", [-.034, hinge - .17, .03], [.034, hinge - .10, under], "frame"),
            strut("back post", [0, behind[1] + .06, .04], behind, .024),
            block("base rail", [-.034, y0, 0], [.034, y1, .05], "frame"),
            block("base front", [-.22, y0 - .035, 0], [.22, y0 + .035, .045], "frame")]


class Stack:
    """A weight stack in its frame. `lifted` of its plates go up with the load."""
    PLATES, EACH = 13, 0.030

    def __init__(self, x=-0.42, y=0.60, top=1.22, lifted=5):
        self.lifted, self.top, self.at = lifted, top, np.array([x, y, 0.0])
        fixed = [block("stack post left", [.116, -.028, .04], [.156, .028, top - .05], "frame"),
                 block("stack post right", [-.156, -.028, .04], [-.116, .028, top - .05], "frame"),
                 block("stack head", [-.156, -.040, top - .05], [.156, .040, top], "frame"),
                 block("stack foot", [-.19, -.080, 0], [.19, .080, .045], "frame"),
                 rod("stack guide left", [.060, 0, .04], [.060, 0, top - .05], .008, "steel"),
                 rod("stack guide right", [-.060, 0, .04], [-.060, 0, top - .05], .008, "steel")]
        plates = [block(f"stack {i}", [-.100, -.055, .09 + i * self.EACH], [.100, .055, .09 + (i + 1) * self.EACH - .004], "dark", .003, 1,
                        moves=i >= self.PLATES - lifted) for i in range(self.PLATES)]
        self.pieces = [moved(p, np.eye(3), self.at) for p in fixed + plates]
        self.pieces.append(rod("stack cable", [0, 0, 0], [0, 0, 1], .004, "cable", 0, moves=True))
        if abs(x) > .3:
            a, b = sorted((0.0, x))
            self.pieces.append(block("stack link", [a, y - .030, 0], [b, y + .030, .045], "frame"))

    def placed(self, rise):
        out = {f"stack {i}": (np.eye(3), np.array([0, 0, rise])) for i in range(self.PLATES - self.lifted, self.PLATES)}
        low = .09 + self.PLATES * self.EACH + rise - .006
        out["stack cable"] = stretched(self.at + [0, 0, low], self.at + [0, 0, self.top - .03])
        return out


def side_handles(x, y, z, seat, tilt=0.0):
    """Two grips beside a seat at the height `seat`, along Y with their front ends `tilt` degrees up, each on a bracket
    that comes from under it."""
    out, low, d = [], seat - .100, turn(X, -tilt) @ np.array([0, 1.0, 0])
    for m, s in ((1, "left"), (-1, "right")):
        p = np.array([m * x, y, z])
        back = p + d * .088
        under = np.array([m * x, back[1], low])
        out += [rod(f"handle {s}", p - d * .068, p + d * .094, BAR, "dark", .006), strut(f"bracket {s} under the seat", under, [0, under[1], low], .012)]
        if back[2] - low > .03:
            out.append(strut(f"bracket {s}", back, under, .012))
    return out


def press_levers(grips, out, shaft=True, tube=0.021):
    """Two levers that turn about the same line along X, in axes that turn with them: `grips` is the middle of the left
    grip, `out` how far out the levers are. One `shaft` joins them unless legs are in its way."""
    x, y, z = grips
    parts = [rod("lever shaft", [-out - .02, 0, 0], [out + .02, 0, 0], .026, "frame", moves=True)] if shaft else []
    for m, s in ((1, "left"), (-1, "right")):
        parts += [rod(f"handle {s}", [m * (x - .070), y, z], [m * out, y, z], BAR, "dark", .006, moves=True),
                  strut(f"lever {s}", [m * out, 0, 0], [m * out, y, z], tube, moves=True),
                  rod(f"lever {s} cap", [m * (out - .022), y, z], [m * (out + .024), y, z], tube * 1.15, "frame", moves=True)]
    return parts


def weights(name, x, y, z, radius=0.225, count=1, thick=0.045, side=1):
    """Plates on a horn along X, from `x` outwards, at (y, z)."""
    out = []
    for n in range(count):
        a = side * (x + n * (thick + .004))
        p = plate(f"{name} plate {n + 1}", a, a + side * thick, radius, moves=True)
        out.append(moved(p, np.eye(3), (0, y, z)))
    end = side * (x + count * (thick + .004) + .035)
    return out + [rod(f"{name} horn", [side * (x - .10), y, z], [end, y, z], .022, "steel", moves=True)]


def shoulder_rest(z, back, pads, deep, slope, grips, thick=0.060):
    """Pads on top of the shoulders with a grip in front of each, in axes with the shoulder joints at y = 0 and z = 0.
    The pads reach from `pads[0]` to `pads[1]` sideways and over `deep` in y, and slope down to the outside. `z` is the
    underside in their middle. Arms run from them back to y = `back`. A grip is at `grips`, its upper end tilted
    `grips[3]` degrees towards the body."""
    out, half = [], (pads[1] - pads[0]) / 2
    for m, s in ((1, "left"), (-1, "right")):
        x = m * (pads[0] + half)
        pad = block(f"shoulder pad {s}", [-half, deep[0], z], [half, deep[1], z + thick], "pad", .024, 5, moves=True, soft=.030)
        top = z + thick + .012
        p, d = np.array([m * grips[0], grips[1], grips[2]]), np.array([0, np.sin(np.radians(grips[3])), np.cos(np.radians(grips[3]))])
        end, front = p + d * .085, np.array([x, deep[0] + .03, top])
        out += [moved(pad, turn(Y, m * slope), (x, 0, 0)),
                strut(f"yoke arm {s}", [x, deep[0] + .02, top], [x, back, top], .018, moves=True),
                rod(f"handle {s}", p - d * .062, end + d * .004, BAR, "dark", .006, moves=True),
                strut(f"grip arm {s}", end, front, .011, moves=True)]
    return out
