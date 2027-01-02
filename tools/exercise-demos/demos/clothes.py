"""What the figure wears in every demo: a sleeveless top and shorts.

Each is a sheet of cloth over the skin, one point of cloth over every point of skin. It's laid on anew in every
pose: pulled smooth, so it spans grooves the way fabric does, kept a little outside the skin, and pressed in
where a bar, a pad or a hand lies on it. Its edges are measured here, and the material in scene.py cuts the
sheet along them, so they stay crisp at any size."""
from __future__ import annotations

import numpy as np
import scipy.sparse as sp
import scipy.sparse.linalg as spl
from scipy.spatial import cKDTree

from .muscles import inside, standing
from .rig import ease

# The neckline and the armholes, in centimetres from the middle and up from the floor as the figure stands, seen from
# the front and from behind. They start in the middle, go up along the strap and over the shoulder, and come back
# round the arm to the flank.
TOP_FRONT = ((-10, 140.5), (0, 140.5), (2.5, 141), (4.9, 142.6), (6.6, 145), (7.6, 147.6), (8.1, 150.4), (8.4, 154), (8.4, 165),
             (14.2, 165), (14.2, 154), (14, 150), (13.6, 147), (13.3, 144), (13.4, 141), (14, 138), (15.1, 135), (16.6, 132),
             (18.6, 129.8), (22, 128.5), (40, 128), (40, 60), (-10, 60))
TOP_BACK = ((-10, 147.5), (0, 147.5), (3, 148), (5.4, 149.6), (7.1, 152), (8, 154.5), (8.4, 157), (8.4, 165),
            (14.2, 165), (14.2, 154), (13.7, 150), (13.1, 146), (12.8, 142), (13.1, 138.5), (14.1, 135), (15.7, 132),
            (18.1, 129.8), (22, 128.5), (40, 128), (40, 60), (-10, 60))
ARMS = ("upperarm", "lowerarm", "wrist", "finger", "metacarpal")
PRESSING = ("upperarm02",) + ARMS[1:]                                 # the part of an arm that can lie against the clothes
SPARE = 0.045                      # metres: how far a sheet goes on past its edges, so they lie where the cloth is even
HIDDEN = 0.035                     # metres: what lies this far inside the clothes isn't drawn, so it can't show through
SNUG, PULL = 30, 350               # how smooth it is pulled: a little next to the neck and arms, elsewhere across 10 cm
THIN = 0.0015                      # metres: what's left between the skin and something that presses on the cloth


class Sheet:
    """One garment. `upper` and `lower` say how far inside its upper and lower edges each point lies, in metres
    (negative outside), `covered` how far under all the clothes, `off` how far from the skin the garment stays and
    `pull` how smooth it's pulled."""

    def __init__(self, rig, name, upper, lower, covered, off, pull, arms):
        self.rig, self.name, self.upper, self.lower = rig, name, upper, lower
        self.edge = edge = np.minimum(upper, lower)
        self.at = at = np.where((edge > -SPARE) & (arms < .5))[0]
        self.off, self.deep = off[at], ease(covered[at], HIDDEN + .005, HIDDEN + .03)[:, None]
        own = np.full(len(edge), -1)
        own[at] = np.arange(len(at))
        seen = own[rig.quads[(edge[rig.quads] > -.012).any(1)]]
        self.faces = seen[(seen >= 0).all(1)]
        e = rig.edges[(own[rig.edges] >= 0).all(1)]
        (a, b), tight = own[e].T, pull[e].mean(1) / 4
        near = sp.coo_matrix((np.r_[tight, tight], (np.r_[a, b], np.r_[b, a])), (len(at),) * 2).tocsr()
        self._around = sp.diags(1 / np.asarray(near.sum(1)).ravel()) @ near
        self._pull = spl.splu((sp.identity(len(at)) + sp.diags(np.asarray(near.sum(1)).ravel()) - near).tocsc(),
                              permc_spec="MMD_AT_PLUS_A", diag_pivot_thresh=0, options=dict(SymmetricMode=True)).solve

    def lay(self, skin, even, press, clear, under=None, rounds=24):
        """Where the cloth is over a skin in any pose. `even` is the skin without its fine relief. `press` tells how
        deep points are inside something that presses on the cloth, `clear` how far outside what can be seen under it.
        `under` is where what it lies over is, nan where there's nothing."""
        broad = skin.copy()
        broad[self.at] = self._pull(skin[self.at])
        n, off = self.rig.normals(broad)[self.at], self.off           # the way out: across a crease, not into it
        body = skin[self.at]
        ground = body + self.deep * (even[self.at] - body)            # where the skin isn't drawn, without its fine relief
        if under is not None:
            off = np.fmax(off, np.einsum("ij,ij->i", under[self.at] - ground, n) + .006)
        least = ground + n * off[:, None]
        aim = least.copy()
        for _ in range(rounds):                                       # pulled smooth, and out again where that went inside
            cloth = self._pull(aim)
            short = np.einsum("ij,ij->i", least - cloth, n).clip(0)[:, None] * n
            aim += short
        out = cloth + short - body
        far = np.einsum("ij,ij->i", out, n)
        along = out - far[:, None] * n
        rest = body + along - self._pull(along)                       # pulling also draws the whole sheet together: undone
        for _ in range(3):
            far -= np.minimum(self._spread(press(rest + far[:, None] * n), 8), (far - THIN).clip(0))
        k = np.where(self.over & (self.edge[self.at] > -.003))[0]
        for _ in range(2):
            push = np.zeros(len(far))
            push[k] = (THIN - clear(rest[k] + far[k, None] * n[k], n[k], self.home[k])).clip(0, .01)
            far += self._spread(push, 16)
        return rest + far[:, None] * n

    def _spread(self, push, rounds):
        """The cloth around a spot that's pushed comes along."""
        for _ in range(rounds):
            push = np.maximum(push, .5 * (push + self._around @ push))
        return push


def outside(surface, out, home=None, near=.03):
    """Tells how far points are outside a surface, given the way out at each of its points. `home` is where the surface
    is on the standing figure, for points that are clothes: with their own way out and home, only what belongs under
    them counts. That's neither the other leg nor a thigh folded against the belly."""
    tree = cKDTree(surface)

    def measure(points, facing=None, theirs=None):
        d, j = tree.query(points, distance_upper_bound=near)
        on = np.isfinite(d)
        if facing is not None:
            on[on] = (np.einsum("ij,ij->i", out[j[on]], facing[on]) > .3) & (np.linalg.norm(home[j[on]] - theirs[on], axis=1) < .04)
        far = np.full(len(points), near)
        far[on] = np.einsum("ij,ij->i", points[on] - surface[j[on]], out[j[on]])
        return far
    return measure


class Clothes:
    def __init__(self, rig):
        self.rig, self.home = rig, standing(rig) / 100
        x, y, z = standing(rig).T
        at, back = np.stack([np.abs(x), z], 1), ease(y, -3, 6)
        self.arms, pressing = (rig.weights[:, [i for i, b in enumerate(rig.names) if b.startswith(bones)]].sum(1) for bones in (ARMS, PRESSING))
        self.pressing = np.where(pressing > .5)[0]

        def edge(field, rounds=4):
            """Evens out a distance in centimetres and turns it into metres. The arms are always outside."""
            field = field.clip(-8, 30) / 100
            for _ in range(rounds):
                field = field + .5 * (rig.average @ field - field)
            return np.where(self.arms > .5, -.08, field)
        neck = edge((1 - back) * inside(at, TOP_FRONT) + back * inside(at, TOP_BACK))
        hem, waist, leg = edge(z - 100.5 + 1.5 * back), edge(104.8 + 2 * back - z), edge(z - 70)
        # one can look up the legs of the shorts, but not into their waist, which is under the top
        covered = np.maximum(np.minimum(neck, hem), np.minimum(waist + .07, leg - .07))
        self.top = Sheet(rig, "top", neck, hem, covered, .003 + .002 * ease(125 - z, 0, 15), SNUG + (PULL - SNUG) * ease(neck, .01, .07), self.arms)
        self.shorts = Sheet(rig, "shorts", waist, leg, covered, .004 + .006 * ease(96 - z, 0, 20), np.full(len(z), PULL), self.arms)
        self.sheets = self.shorts, self.top                           # the top hangs over the shorts
        under = (self.top.edge[self.shorts.at][self.shorts.faces] > HIDDEN).all(1)
        self.shorts.faces = self.shorts.faces[~under]
        self.bare = ~(covered[rig.quads] > HIDDEN).all(1)             # the skin's faces that can be seen
        self.drawn = np.unique(rig.quads[self.bare])
        beneath = self.drawn, np.r_[self.drawn, self.shorts.at[np.unique(self.shorts.faces)]]
        for sheet, seen in zip(self.sheets, beneath):                 # which of its points have something drawn under them
            sheet.home, sheet.over = self.home[sheet.at], np.isin(sheet.at, seen)

    def lay(self, skin, pieces=(), places=None):
        """The garments over a skin in any pose, as {name: points}. `pieces` of equipment stand at `places`."""
        even = self.rig.smoothed(skin, 60)
        out = self.rig.normals(skin)
        press = self._pressed(skin, out, pieces, places or {})
        bare = outside(skin[self.drawn], out[self.drawn], self.home[self.drawn])
        shorts = self.shorts.lay(skin, even, press, bare)
        # the top over them
        on, over = self.shorts.edge[self.shorts.at] > -.006, skin.copy()
        over[self.shorts.at] = shorts
        seen = self.shorts.at[np.unique(self.shorts.faces)]
        worn = outside(over[seen], self.rig.normals(over)[seen], self.home[seen])
        under = np.full_like(skin, np.nan)
        under[self.shorts.at[on]] = shorts[on]
        return {"shorts": shorts, "top": self.top.lay(skin, even, press, lambda *p: np.minimum(bare(*p), worn(*p)), under)}

    def _pressed(self, skin, out, pieces, places):
        """How deep points are inside the equipment or an arm. It's told a little deeper for equipment: cloth right at
        its surface would flicker through it."""
        arm, solid = outside(skin[self.pressing], out[self.pressing], near=.025), []
        for p in pieces:
            r, t = places.get(p.name, (np.eye(3), np.zeros(3)))
            v = p.vertices @ np.asarray(r).T + t
            solid.append((p.distance, np.linalg.inv(r).T, t, v.min(0), v.max(0)))

        def deep(points):
            most = np.zeros(len(points))
            for distance, back, t, low, high in solid:
                near = np.where(((points > low) & (points < high)).all(1))[0]
                if len(near):
                    most[near] = np.maximum(most[near], .0015 - distance((points[near] - t) @ back))
            return np.maximum(most, -arm(points))
        return deep
