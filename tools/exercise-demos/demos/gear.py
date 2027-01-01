"""Equipment: plain shapes without logos, each with a matching distance function for the collision checks.

Every piece is drawn in its own axes and placed by a rotation and a position. Metres, like the figure."""
from __future__ import annotations

from dataclasses import dataclass, replace
from typing import Callable

import numpy as np

from .rig import X, Z, frame, turn, unit

BAR = 0.014                        # radius of a barbell's or a cable bar's grip


@dataclass
class Piece:
    name: str
    vertices: np.ndarray
    faces: list
    material: str
    distance: Callable             # how far points (in the piece's axes) are outside it; negative inside
    moves: bool = False            # placed anew in every pose
    soft: float = 0.0              # how deep a body may press into it, in metres


def moved(piece, rotation=np.eye(3), position=(0, 0, 0)):
    """The same piece, turned and put somewhere for good."""
    r, t, distance = np.asarray(rotation, float), np.asarray(position, float), piece.distance
    return replace(piece, vertices=piece.vertices @ r.T + t, distance=lambda p: distance((p - t) @ r))


def turned(a, b, profile, sides=48):
    """A shape turned on a lathe round the line from a to b. `profile` has (distance along it, radius)."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = unit(b - a)
    side = frame(d, X if abs(d[0]) < 0.9 else Z)[:, 1:]
    t = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    ring = np.cos(t)[:, None] * side[:, 0] + np.sin(t)[:, None] * side[:, 1]
    v, f = [], []
    for along, radius in profile:
        v.append(a + d * along + ring * max(radius, 1e-5))
    for k in range(len(profile) - 1):
        for i in range(sides):
            j = (i + 1) % sides
            f.append((k * sides + i, k * sides + j, (k + 1) * sides + j, (k + 1) * sides + i))
    f.append(tuple(range(sides))[::-1])
    f.append(tuple(range((len(profile) - 1) * sides, len(profile) * sides)))
    return np.vstack(v), f


def rod_distance(a, b, radius):
    a, b = np.asarray(a, float), np.asarray(b, float)
    d, half = unit(b - a), np.linalg.norm(b - a) / 2

    def distance(p):
        q = p - (a + b) / 2
        t = q @ d
        out = np.stack([np.linalg.norm(q - t[:, None] * d, axis=1) - radius, np.abs(t) - half], 1)
        return np.linalg.norm(np.maximum(out, 0), axis=1) + np.minimum(out.max(1), 0)
    return distance


def rod(name, a, b, radius, material="frame", bevel=0.003, sides=48, **more):
    """A round bar, post, roller or plate from a to b."""
    n = np.linalg.norm(np.asarray(b, float) - a)
    e = min(bevel, radius * 0.9, n / 3)
    v, f = turned(a, b, [(0, radius - e), (e * 0.3, radius - e * 0.3), (e, radius), (n - e, radius),
                         (n - e * 0.3, radius - e * 0.3), (n, radius - e)], sides)
    return Piece(name, v, f, material, rod_distance(a, b, radius), **more)


def block(name, low, high, material="frame", bevel=0.006, steps=3, **more):
    """A box with rounded edges between two corners."""
    low, high = np.asarray(low, float), np.asarray(high, float)
    centre, half = (low + high) / 2, (high - low) / 2
    r = min(bevel, half.min() * 0.95)
    # each side of the box is an eighth of a ball at every corner with a flat face stretched between
    eighth = np.tan(np.linspace(0, np.pi / 4, steps + 1))
    grid = [(-x, -1) for x in eighth[::-1]] + [(x, 1) for x in eighth]
    v, f, seen = [], [], {}

    def add(p):
        key = tuple(np.round(p, 6))
        if key not in seen:
            seen[key] = len(v)
            v.append(p)
        return seen[key]
    for axis in range(3):
        u, w = (axis + 1) % 3, (axis + 2) % 3
        for sign in (-1, 1):
            at = []
            for a, sa in grid:
                for b, sb in grid:
                    d, corner = np.zeros(3), np.zeros(3)
                    d[axis], d[u], d[w] = sign, a, b
                    corner[axis], corner[u], corner[w] = sign, sa, sb
                    at.append(add(centre + corner * (half - r) + unit(d) * r))
            n = len(grid)
            for i in range(n - 1):
                for j in range(n - 1):
                    q = [at[i * n + j], at[(i + 1) * n + j], at[(i + 1) * n + j + 1], at[i * n + j + 1]]
                    if len(set(q)) == 4:
                        f.append(tuple(q if sign > 0 else q[::-1]))

    def distance(p):
        q = np.abs(p - centre) - (half - r)
        return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - r
    return Piece(name, np.array(v), f, material, distance, **more)


def plate(name, x0, x1, radius, material="dark", **more):
    """A weight plate on a bar along X: a rim, a slightly sunk face and a hub."""
    n, r = abs(x1 - x0), radius
    sunk = min(0.007, n * 0.28)
    profile = [(0, .032), (0, .050), (sunk, .056), (sunk, r * .80), (0, r * .86), (0, r - .005), (.0015, r - .0015), (.005, r),
               (n - .005, r), (n - .0015, r - .0015), (n, r - .005), (n, r * .86), (n - sunk, r * .80), (n - sunk, .056),
               (n, .050), (n, .032)]
    a, b = np.array([x0, 0, 0.0]), np.array([x1, 0, 0.0])
    v, f = turned(a, b, profile, 96)
    return Piece(name, v, f, material, rod_distance(a, b, radius), **more)


def barbell(plates=0.225):
    """An Olympic bar along X with one plate a side, in its own axes: 2.2 m long, 28 mm thick in the
    middle, 50 mm at the sleeves."""
    out = [rod("bar", [-.66, 0, 0], [.66, 0, 0], BAR, "steel", moves=True)]
    for m, s in ((1, "left"), (-1, "right")):
        out += [rod(f"sleeve {s}", [m * .668, 0, 0], [m * 1.10, 0, 0], .025, "steel", moves=True),
                rod(f"collar {s}", [m * .655, 0, 0], [m * .685, 0, 0], .037, "steel", moves=True),
                plate(f"plate {s}", m * .686, m * .734, plates, moves=True),
                rod(f"clip {s}", [m * .736, 0, 0], [m * .762, 0, 0], .040, "frame", moves=True)]
    return out


def fixed_barbell(half=0.50, radius=0.095, head=0.10):
    """A short bar with fixed round weights, for curls."""
    out = [rod("bar", [-half, 0, 0], [half, 0, 0], BAR, "steel", moves=True)]
    for m, s in ((1, "left"), (-1, "right")):
        out += [rod(f"collar {s}", [m * (half - .012), 0, 0], [m * (half + .004), 0, 0], .030, "steel", moves=True),
                rod(f"plate {s}", [m * (half + .004), 0, 0], [m * (half + .004 + head), 0, 0], radius, "dark", .010, moves=True)]
    return out


EZ = ((0, 0), (.045, 0), (.155, -.040), (.265, 0), (.40, 0))         # half of a curl bar, from its middle: x and z


def ez_barbell(radius=0.080, head=0.085):
    """A short curl bar with bent grips, in its XZ plane, with fixed round weights."""
    names = ("middle", "bar", "outer", "sleeve")
    out = []
    for m, s in ((1, "left"), (-1, "right")):
        out += [rod(f"{n} {s}", [m * a[0], 0, a[1]], [m * b[0], 0, b[1]], BAR, "steel", 0, moves=True) for n, a, b in zip(names, EZ, EZ[1:])]
        end = m * EZ[-1][0]
        out += [rod(f"collar {s}", [end - m * .016, 0, 0], [end, 0, 0], .028, "steel", moves=True),
                rod(f"plate {s}", [end, 0, 0], [end + m * head, 0, 0], radius, "dark", .010, moves=True)]
    return out


def dumbbell(name, radius=0.060, head=0.056, handle=0.064):
    """A round dumbbell along X. Its front end is the one on the index finger's side."""
    return [rod(name, [-handle, 0, 0], [handle, 0, 0], BAR, "steel", moves=True)] + \
        [rod(f"{name} {end}", [m * handle, 0, 0], [m * (handle + head), 0, 0], radius, "dark", .009, moves=True) for m, end in ((1, "front"), (-1, "back"))]


def dumbbells(**size):
    return dumbbell("dumbbell left", **size) + dumbbell("dumbbell right", **size)


def adjustable_bench(back, tilt=0.0, seat=0.44, hinge=0.10, width=0.28, length=0.80, deep=0.065):
    """A bench whose back pad leans `back` degrees from flat. The figure sits at y = 0 and faces -Y; the pads meet
    at y = `hinge`. `tilt` raises the front of the seat."""
    w, at = width / 2, np.array([0, hinge, seat])
    up, down = turn(X, back), turn(X, -tilt)
    top = at + up @ np.array([0, length * .62, -deep - .01])
    out = [moved(block("seat pad", [-w, -.36, -deep], [w, -.012, 0], "pad", .020, 5, soft=.030), down, at),
           moved(block("back pad", [-w, .012, -deep], [w, length, 0], "pad", .020, 5, soft=.030), up, at),
           moved(block("back rail", [-.030, .04, -deep - .045], [.030, length - .08, -deep - .002], "frame"), up, at),
           moved(block("seat rail", [-.030, -.30, -deep - .045], [.030, -.02, -deep - .002], "frame"), down, at),
           block("bench rail", [-.035, hinge - .34, .03], [.035, hinge + .62, .085], "frame"),
           block("bench post", [-.032, hinge - .10, .05], [.032, hinge - .03, seat - deep - .03], "frame"),
           block("bench foot front", [-.20, hinge - .38, 0], [.20, hinge - .31, .05], "frame"),
           block("bench foot back", [-.27, hinge + .58, 0], [.27, hinge + .65, .05], "frame")]
    foot = np.array([0, min(hinge + .55, top[1] + .10), .07])
    return out + [rod("bench strut", foot, top, .020, "steel")]


def low_bench(top, x=0.0, along=(-.62, .62), width=.28, deep=.070, across=False):
    """A plain flat bench, along Y or across it."""
    a, b = along
    size = lambda u, v, z: [v, u, z] if across else [u, v, z]              # noqa: E731
    w = width / 2

    def box(name, low, high, *rest, **more):
        low, high = np.array(low, float) + [x, 0, 0], np.array(high, float) + [x, 0, 0]
        return block(name, np.minimum(low, high), np.maximum(low, high), *rest, **more)
    out = [box("bench pad", size(-w, a, top - deep), size(w, b, top), "pad", .020, 5, soft=.030),
           box("bench rail", size(-.032, a + .10, top - deep - .055), size(.032, b - .10, top - deep - .002), "frame")]
    for n, at in (("front", a + .16), ("back", b - .16)):
        out += [box(f"bench leg {n}", size(-.032, at - .032, .03), size(.032, at + .032, top - deep - .05), "frame"),
                box(f"bench foot {n}", size(-.20, at - .035, 0), size(.20, at + .035, .045), "frame")]
    return out


def along(a, b):
    """A rotation whose Z points from a to b, for cables and ropes of any length."""
    r = frame(unit(np.asarray(b, float) - a), X if abs(unit(np.asarray(b, float) - a)[0]) < .9 else Z)
    return r[:, [1, 2, 0]]


def stretched(a, b):
    """Where a piece that is 1 m long along Z goes so that it runs from a to b."""
    a = np.asarray(a, float)
    return along(a, b) * [1, 1, np.linalg.norm(np.asarray(b, float) - a)], a


class Cable:
    """An adjustable cable column. The cable leaves a pulley at `pulley`; `facing` turns the column about its
    upright axis, and at 0 it faces a figure behind it (+Y)."""
    PLATES, EACH, WHEEL = 13, 0.030, 0.042

    def __init__(self, pulley, facing=0.0, name="", lifted=5, top=2.16, share=0.5):
        self.pulley, self.turn, self.name = np.asarray(pulley, float), turn(Z, facing), f"{name} " if name else ""
        self.lifted, self.share = lifted, share
        n, h = self.name, pulley[2]
        put = (self.turn, self.pulley * [1, 1, 0])
        fixed = [rod("pulley", [-.012, 0, h], [.012, 0, h], self.WHEEL, "dark"),
                 block("carriage", [-.030, -.115, h - .055], [.030, -.020, h + .055], "frame"),
                 block("post", [-.034, -.175, .04], [.034, -.110, top - .05], "frame"),
                 block("side left", [.118, -.345, .04], [.158, -.295, top - .05], "frame"),
                 block("side right", [-.158, -.345, .04], [-.118, -.295, top - .05], "frame"),
                 block("head", [-.158, -.360, top - .05], [.158, -.105, top], "frame"),
                 block("foot", [-.235, -.420, 0], [.235, -.060, .045], "frame"),
                 rod("guide left", [.060, -.320, .04], [.060, -.320, top - .05], .008, "steel"),
                 rod("guide right", [-.060, -.320, .04], [-.060, -.320, top - .05], .008, "steel")]
        plates = [block(f"stack {i}", [-.100, -.375, .09 + i * self.EACH], [.100, -.265, .09 + (i + 1) * self.EACH - .004], "dark", .003, 1,
                        moves=i >= self.PLATES - lifted) for i in range(self.PLATES)]
        self.pieces = [replace(moved(p, *put), name=n + p.name) for p in fixed + plates]
        self.pieces.append(rod(n + "cable", [0, 0, 0], [0, 0, 1], .004, "cable", 0, moves=True))

    def start(self, end):
        """Where the cable leaves the wheel on its way to `end`."""
        d = self.turn.T @ unit(np.asarray(end, float) - self.pulley)
        side = np.array([0, -d[2], d[1]])
        return self.pulley + self.turn @ unit(side if side[1] > 0 else -side if side[1] < 0 else Z) * self.WHEEL

    def placed(self, end, first):
        """Where the moving pieces are with the cable's end at `end`; the stack rests when it is at `first`."""
        n = self.name
        rise = self.share * (np.linalg.norm(end - self.pulley) - np.linalg.norm(first - self.pulley))
        out = {n + f"stack {i}": (np.eye(3), np.array([0, 0, rise])) for i in range(self.PLATES - self.lifted, self.PLATES)}
        out[n + "cable"] = stretched(self.start(end), end)
        return out


def pull_bar(half=0.27, name="pull bar"):
    """A straight cable bar along X, its swivel towards Z."""
    return [rod(name, [-half, 0, 0], [half, 0, 0], BAR, "steel", moves=True),
            rod(f"{name} left end", [half, 0, 0], [half + .012, 0, 0], .019, "dark", moves=True),
            rod(f"{name} right end", [-half - .012, 0, 0], [-half, 0, 0], .019, "dark", moves=True),
            rod(f"{name} swivel", [0, 0, .012], [0, 0, .070], .010, "steel", moves=True)]


def stirrup(name, far=0.125):
    """A single cable handle: the grip along X, its straps meeting towards Z."""
    return [rod(name, [-.058, 0, 0], [.058, 0, 0], BAR, "pad", moves=True)] + \
        [rod(f"{name} strap {e}", [m * .060, 0, -.004], [m * .008, 0, far], .005, "cable", 0, moves=True, soft=.006) for m, e in ((1, "front"), (-1, "back"))] + \
        [rod(f"{name} ring", [0, 0, far - .008], [0, 0, far + .025], .011, "steel", moves=True)]


def v_handle(half=0.062, far=0.15, name="v"):
    """Two upright grips (along Z) joined in front by a V, whose ring takes the cable towards -Y."""
    out = []
    for m, s in ((1, "left"), (-1, "right")):
        out.append(rod(f"{name} grip {s}", [m * half, 0, -.064], [m * half, 0, .064], BAR, "pad", moves=True))
        out += [rod(f"{name} arm {s} {e}", [m * half, -.002, h * .062], [m * .010, -far, h * .008], .007, "steel", 0, moves=True, soft=.007) for h, e in ((1, "top"), (-1, "bottom"))]
    return out + [rod(f"{name} ring", [0, -far + .010, 0], [0, -far - .020, 0], .013, "steel", moves=True)]


def rope(name, lead=1):
    """One end of a rope attachment: the part in the hand along X with its knob, and the strand that leads to the
    cable from the index finger's side (`lead` 1) or the little finger's (-1)."""
    a, b = (-.080, -.052) if lead > 0 else (.068, .096)          # the thumb takes a little more room
    return [rod(name, [min(a, -.052), 0, 0], [max(b, .052), 0, 0], BAR, "pad", .010, moves=True),
            rod(f"{name} knob", [a, 0, 0], [b, 0, 0], .023, "dark", .008, moves=True, soft=.006),
            rod(f"{name} strand", [0, 0, 0], [0, 0, 1], BAR * .9, "pad", 0, moves=True, soft=.016)]


def flat_bench(top=0.44, width=0.29, foot=-0.24, head=0.98, rack=0.0, hooks=0.94):
    """An Olympic flat bench along Y, head end at +Y, with the uprights that hold the bar."""
    deep = 0.075
    out = [block("bench pad", [-width / 2, foot, top - deep], [width / 2, head, top], "pad", 0.022, 5, soft=0.030),
           block("bench rail", [-.035, foot + .07, top - deep - .065], [.035, head + .02, top - deep - .002], "frame"),
           block("bench leg front", [-.035, foot + .10, 0.03], [.035, foot + .17, top - deep - .06], "frame"),
           block("bench foot front", [-.17, foot + .09, 0], [.17, foot + .18, .045], "frame")]
    if rack:
        y = head + 0.02 if rack is True else rack
        out += [block("bench foot back", [-.60, y - .05, 0], [.60, y + .05, .05], "frame"),
                block("bench leg back", [-.035, y - .10, 0.03], [.035, y - .03, top - deep - .06], "frame")]
        for m, s in ((1, "left"), (-1, "right")):
            x = sorted((m * .535, m * .595))
            out += [block(f"upright {s}", [x[0], y - .035, .04], [x[1], y + .035, hooks + .05], "frame"),
                    block(f"hook {s}", [x[0] - .004, y - .085, hooks - .045], [x[1] + .004, y - .03, hooks - .015], "steel", .004),
                    block(f"hook lip {s}", [x[0] - .004, y - .100, hooks - .045], [x[1] + .004, y - .085, hooks + .010], "steel", .004)]
    return out


class Pulldown:
    """A high-pulley tower with a seat, thigh rollers, a straight bar and a weight stack. The figure sits at
    y = 0 and faces the tower (-Y)."""
    PLATES, EACH = 13, 0.030

    def __init__(self, seat=0.50, thigh=(-0.33, 0.68), tower=-1.22, pulley=(-0.20, 2.10), bar=0.60, lifted=5):
        self.seat, self.tower, self.pulley, self.lifted = seat, tower, pulley, lifted
        y, top = pulley
        self.wheel = 0.045
        ry, rz = thigh
        self.roller = np.array([0, ry, rz])
        w = .115                                               # half the tower's width: slim, to keep the view free
        self.pieces = [
            block("seat", [-.20, -.19, seat - .07], [.20, .17, seat], "pad", .022, 5, soft=0.030),
            block("seat post", [-.032, -.05, .04], [.032, .03, seat - .065], "frame"),
            block("base rail", [-.032, tower + .05, 0], [.032, .16, .05], "frame"),
            block("base foot", [-.24, .10, 0], [.24, .17, .05], "frame"),
            block("base tower", [-.24, tower - .07, 0], [.24, tower + .07, .05], "frame"),
            block("roller post", [-.026, ry - .027, .04], [.026, ry + .027, rz + .02], "frame"),
            rod("roller", [-.34, ry, rz], [.34, ry, rz], .050, "pad", .012, soft=0.016),
            block("tower left", [w - .025, tower - .03, .04], [w + .025, tower + .03, top + .03], "frame"),
            block("tower right", [-w - .025, tower - .03, .04], [-w + .025, tower + .03, top + .03], "frame"),
            block("boom", [-.030, tower - .03, top + .03], [.030, y + .07, top + .09], "frame"),
            block("tower head", [-w - .025, tower - .03, top + .03], [w + .025, tower + .03, top + .09], "frame"),
            rod("guide left", [.055, tower, .05], [.055, tower, top + .03], .008, "steel"),
            rod("guide right", [-.055, tower, .05], [-.055, tower, top + .03], .008, "steel"),
            rod("pulley front", [-.014, y + self.wheel, top - .03], [.014, y + self.wheel, top - .03], self.wheel, "dark"),
            rod("pulley back", [-.014, tower + self.wheel + .002, top - .03], [.014, tower + self.wheel + .002, top - .03], self.wheel, "dark"),
            rod("cable top", [0, tower + self.wheel, top + .015], [0, y + self.wheel, top + .015], .004, "cable"),
        ]
        # the stack's plates that stay down, and the ones that go up with the bar
        for i in range(self.PLATES):
            z = .09 + i * self.EACH
            up = i >= self.PLATES - lifted
            self.pieces.append(block(f"stack {i}", [-w + .030, tower - .055, z], [w - .030, tower + .055, z + self.EACH - .004],
                                     "dark", .003, 1, moves=up))
        self.pieces.append(rod("pull bar", [-bar, 0, 0], [bar, 0, 0], BAR, "steel", moves=True))
        for m, s in ((1, "left"), (-1, "right")):
            self.pieces.append(rod(f"bar end {s}", [m * bar, 0, 0], [m * (bar + .012), 0, 0], .019, "dark", moves=True))
        self.pieces.append(rod("swivel", [0, 0, .012], [0, 0, .075], .011, "steel", moves=True))
        self.pieces.append(rod("cable front", [0, 0, 0], [0, 0, 1], .004, "cable", 0, moves=True))
        self.pieces.append(rod("cable back", [0, 0, 0], [0, 0, 1], .004, "cable", 0, moves=True))

    def placed(self, bar, start):
        """Where the moving pieces are for a bar position: the stack rises by what the cable gives."""
        bar, start = np.asarray(bar, float), np.asarray(start, float)
        y, top = self.pulley
        wheel = np.array([0, y, top - .03])                    # where the cable leaves the front pulley
        rise = np.linalg.norm(wheel - bar) - np.linalg.norm(wheel - start)
        out, still = {}, np.eye(3)
        line = frame(unit(wheel - bar), X)[:, [1, 2, 0]]       # Z along the cable
        if np.linalg.det(line) < 0:
            line = line * [1, -1, 1]
        for p in self.pieces:
            if p.name.startswith("stack") and p.moves:
                out[p.name] = (still, np.array([0, 0, rise]))
            elif p.name in ("pull bar", "bar end left", "bar end right"):
                out[p.name] = (still, bar)
            elif p.name == "swivel":
                out[p.name] = (line, bar)
            elif p.name == "cable front":
                a = bar + line[:, 2] * .07
                out[p.name] = (line * [1, 1, np.linalg.norm(wheel - a)], a)
            elif p.name == "cable back":
                low = .09 + self.PLATES * self.EACH + rise - .006
                out[p.name] = (still * [1, 1, top - .03 - low], np.array([0, self.tower, low]))
        return out
