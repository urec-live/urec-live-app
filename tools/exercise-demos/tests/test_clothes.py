"""The clothes: what they cover, and that they stay over the skin in every exercise."""
import sys
from types import SimpleNamespace

import numpy as np
import pytest
from scipy.spatial import cKDTree

from demos.muscles import standing, tint


def skin_at(rig, clothes, beside, height, front):
    """The point of the standing figure's skin at a height and a distance from the middle, in centimetres, in front or
    behind. Not on an arm."""
    x, y, z = standing(rig).T
    far = np.hypot(np.abs(x) - beside, z - height)
    return np.where((clothes.arms < .5) & ((y < 0) == front), far, 99).argmin()


@pytest.mark.parametrize("garment, front, back", [
    ("top", [(0, 130), (12, 130), (11, 146), (0, 112)], [(0, 140), (12, 125), (11, 150), (0, 112)]),
    ("shorts", [(0, 102), (12, 90), (12, 74)], [(0, 102), (12, 92), (12, 74)]),
])
def test_what_the_clothes_cover(rig, clothes, garment, front, back):
    edge = getattr(clothes, garment).edge
    for spots, before in ((front, True), (back, False)):
        assert min(edge[skin_at(rig, clothes, *spot, before)] for spot in spots) > .01


def test_what_stays_bare(rig, clothes):
    covered = np.maximum(clothes.top.edge, clothes.shorts.edge)
    assert covered[clothes.arms > .5].max() < 0                                 # no sleeves
    spots = [(0, 150, True), (18, 142, True), (18, 142, False), (0, 152, False)] + [(10, z, f) for z in (53, 62) for f in (True, False)]
    assert max(covered[skin_at(rig, clothes, *spot)] for spot in spots) < -.01  # neck, shoulders, knees
    assert clothes.bare[(covered[rig.quads] < 0).any(1)].all()                  # and all of that is drawn


def test_no_skin_shows_between_the_top_and_the_shorts(rig, clothes):
    z = standing(rig)[:, 2]
    middle = (z > 72) & (z < 128) & (clothes.arms < .5)
    assert np.maximum(clothes.top.edge, clothes.shorts.edge)[middle].min() > 0


def sticking_out(points, facing, home, cloth, garment):
    """How far points are outside a garment, in metres, measured from the nearest part of it that is seen, faces the
    same way and is in the same place on the standing figure. So the other leg of the shorts doesn't count, and neither
    does a thigh that lies against the belly."""
    faces = garment.faces[(garment.edge[garment.at][garment.faces] > .001).all(1)]
    a, b, c, d = cloth[faces].transpose(1, 0, 2)
    middle, out = (a + b + c + d) / 4, np.cross(c - a, d - b)
    out /= np.linalg.norm(out, axis=1)[:, None]
    near = cKDTree(middle).query(points, 40)[1]
    there = np.linalg.norm(garment.home[faces].mean(1)[near] - home[:, None], axis=2) < .04
    there &= np.einsum("ijk,ik->ij", out[near], facing) > .3
    nearest = near[np.arange(len(near)), there.argmax(1)]
    return np.where(there.any(1), np.einsum("ij,ij->i", points - middle[nearest], out[nearest]), 0)


def uneven(cloth, garment):
    """How far the points along a garment's edges are from the middle of the points around them, in metres."""
    edge = garment.edge[garment.at]
    return np.linalg.norm(cloth - garment._around @ cloth, axis=1)[(edge > 0) & (edge < .03)]


def test_the_clothes_sit_well(rig, clothes, demo):
    """In every exercise: nothing shows through them, neither the skin nor the shorts under the top (inside a pad it
    doesn't matter), and their edges aren't ragged, not even where the hips fold."""
    top, shorts, drawn = clothes.top, clothes.shorts, clothes.drawn
    under_shorts = drawn[(shorts.edge[drawn] > .004) & (top.edge[drawn] < .002)]
    waist = np.unique(shorts.faces)
    waist = waist[(shorts.edge[shorts.at[waist]] > 0) & (top.edge[shorts.at[waist]] > .004)]
    for skin, frame in list(zip(demo.skins, demo.frames))[::3]:
        worn, out = clothes.lay(skin, demo.movement.gear, frame.gear), rig.normals(skin)
        pressed = clothes._pressed(skin, out, demo.movement.gear, frame.gear)
        assert max(uneven(worn[garment.name], garment).max() for garment in clothes.sheets) < .0035
        for points, of, garment in ((skin, under_shorts, shorts), (skin, drawn[top.edge[drawn] > .004], top), (worn["shorts"], waist, top)):
            points, at = points[of], of if points is skin else shorts.at[of]
            seen = pressed(points) <= 0
            assert sticking_out(points[seen], out[at[seen]], clothes.home[at[seen]], worn[garment.name], garment).max() < .001


def test_a_bar_on_the_back_presses_the_top_in(clothes, squat):
    """Otherwise the cloth would lie over the bar."""
    skin, gear = squat.skins[0], squat.frames[0].gear
    bar = next(p for p in squat.movement.gear if p.name == "bar")
    turned, at = gear["bar"]

    def deep(points):
        return -bar.distance((points - at) @ turned).clip(None, 0)
    loose, worn = (deep(clothes.lay(skin, *given)["top"]) for given in ((), (squat.movement.gear, gear)))
    under, skin = loose > .002, deep(skin[clothes.top.at])
    assert (loose - skin)[under].max() > .006                   # without the bar
    assert (worn - skin)[under].max() < .0035                   # hardly deeper in the bar than the skin itself


def test_every_picture_shows_the_figure_dressed(monkeypatch, rig, squat):
    """Both garments are in the scene, move with each pose and take the muscles' colour."""
    points, painted, shots = {}, {}, []

    class Scene:
        def __init__(self, size, samples):
            pass

        def add(self, name, vertices, faces, material, **_):
            points[name] = vertices

        def paint(self, name, **values):
            painted[name] = values

        def move(self, name, to):
            points[name] = to

        def shoot(self):
            shots.append({name: points[name] for name in ("figure", "top", "shorts")})

        def floor(self):
            pass

        look = place = see_through = lambda *_: None
    monkeypatch.setitem(sys.modules, "demos.scene", SimpleNamespace(Scene=Scene))
    squat.render(64, 1, only=["side"], poses=[0, 6])
    assert len(shots) == 2
    for shot, pose in zip(shots, (0, 6)):
        assert shot["figure"] is squat.skins[pose]
        for name in ("top", "shorts"):
            far = cKDTree(shot["figure"]).query(shot[name])[0]
            assert np.median(far) < .012 and far.max() < .06
    colour = tint(rig, squat.primary())
    assert (painted["figure"]["tint"] == colour).all()
    assert (painted["shorts"]["tint"] > 0).any() and len(painted["top"]["tint"]) == len(shots[0]["top"])
