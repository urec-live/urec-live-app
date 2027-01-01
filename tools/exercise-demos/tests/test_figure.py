"""The figure: its file, its skeleton and its muscles."""
from copy import copy

import numpy as np
import pytest
import scipy.sparse as sp
from scipy.sparse.csgraph import connected_components

from demos.muscles import OUTLINES, RELIEF, inside, tint
from demos.rig import SIDES, X, Y, Z, Arm, Leg, Pose, bend_in_plane, turn, unit
from muscle_relief import ARMS


def test_the_mesh_is_closed_and_symmetrical(rig):
    q, t = rig.quads, rig.tris
    edges = np.sort(np.vstack([q[:, [i, (i + 1) % 4]] for i in range(4)] + [t[:, [i, (i + 1) % 3]] for i in range(3)]), axis=1)
    _, faces = np.unique(edges, axis=0, return_counts=True)
    assert (faces == 2).all()
    assert np.abs(rig.rest[rig.mirror] * [-1, 1, 1] - rig.rest).max() < 0.004
    assert np.allclose(rig.weights.sum(1), 1, atol=2e-3)


def test_it_stands_1_80_m_tall(rig):
    assert np.ptp(rig.rest[:, 2]) == pytest.approx(1.80, abs=0.03)


def standing(rig):
    a, b = rig.lengths("leg")
    return Pose(hips=np.array([0, 0, rig.ankle_height + a + b - .01]))


def test_hands_and_feet_reach_their_targets_and_bones_keep_their_length(rig):
    pose = standing(rig)
    for s, m in zip(SIDES, (1, -1)):
        pose.legs[s] = Leg(np.array([m * .2, -.1, rig.ankle_height + .25]), rig.flat_foot(s, 10), -Y)
        pose.arms[s] = Arm(np.array([m * .3, -.35, 1.3]), turn(X, 40), np.array([m, 0, -1.0]))
    solved = rig.solve(pose)
    for s in SIDES:
        at = {n: solved.at[rig.ix[f"{n}.{s}"]] for n in ("upperleg01", "lowerleg01", "foot", "upperarm01", "lowerarm01", "wrist")}
        assert np.allclose(at["foot"], pose.legs[s].ankle, atol=1e-9) and np.allclose(at["wrist"], pose.arms[s].wrist, atol=1e-9)
        for kind, (a, b, c) in {"leg": ("upperleg01", "lowerleg01", "foot"), "arm": ("upperarm01", "lowerarm01", "wrist")}.items():
            bones = np.linalg.norm(at[b] - at[a]), np.linalg.norm(at[c] - at[b])
            assert bones == pytest.approx(rig.lengths(kind, s), abs=1e-6)


def test_a_target_out_of_reach_is_reported(rig):
    pose = standing(rig)
    pose.arms["L"] = Arm(np.array([2.0, 0, 1.4]), np.eye(3), -Z)
    assert rig.solve(pose).reach["hand.L"] > 1


def test_the_rest_pose_leaves_the_skin_alone(rig):
    solved = rig.solve(Pose(hips=rig.rest_hips.copy()))
    assert np.abs(rig.skin(solved) - rig.rest).max() < 1e-3


def raised(rig, degrees):
    """The skin with both arms up sideways, 0 is hanging."""
    pose = standing(rig)
    for s, m in zip(SIDES, (1, -1)):
        shoulder = pose.hips + rig.joint(f"upperarm01.{s}") - rig.rest_hips
        way = turn(Y, -m * degrees) @ -Z
        pose.arms[s] = Arm(shoulder + way * (sum(rig.lengths("arm", s)) - .01), np.eye(3), Y)
    return rig.skin(rig.solve(pose))


def test_the_second_set_of_weights_only_counts_with_an_arm_up(rig):
    assert np.allclose(rig.raised.sum(1), 1, atol=2e-3)
    plain = copy(rig)
    plain._w, plain._volume, plain._mush = ((pair[0], pair[0]) for pair in (rig._w, rig._volume, rig._mush))
    assert np.abs(raised(rig, 20) - raised(plain, 20)).max() < 1e-9
    assert np.abs(raised(rig, 120) - raised(plain, 120)).max() > .01


def test_a_bent_knee_goes_over_the_toes():
    hip, ankle = np.array([.095, .03, .55]), np.array([.22, 0, .08])
    ahead = turn(Z, 24) @ -Y
    pole = bend_in_plane(hip, ankle, .47, .44, np.cross(Z, ahead), ahead)
    down = unit(ankle - hip)
    far = np.linalg.norm(ankle - hip)
    along = (.47 ** 2 - .44 ** 2 + far ** 2) / (2 * far)
    knee = hip + down * along + unit(pole - down * (pole @ down)) * np.sqrt(.47 ** 2 - along ** 2)
    assert abs(np.cross(ahead, unit((knee - ankle) * [1, 1, 0])) @ Z) < .02


def test_outlines_measure_inside_and_outside():
    square = ((0, 0), (10, 0), (10, 10), (0, 10))
    assert inside(np.array([[5, 5], [5, 1], [-3, 5], [13, 14]]), square) == pytest.approx([5, 1, -3, -5])


# For each muscle: a bone of the left side, how far along it, the way out from there (F front, B back, O outside,
# I inside, in the figure's rest pose) where the skin belongs to the muscle, and the ways where it doesn't.
PLACES = {
    "quad": ("upperleg01", "lowerleg01", .5, "FO", "BI"), "ham": ("upperleg01", "lowerleg01", .5, "B", "FI"),
    "gast": ("lowerleg01", "foot", .25, "B", "FI"), "sol": ("lowerleg01", "foot", .55, "B", "FI"),
    "ad": ("upperarm01", "lowerarm01", .12, "F", "B"), "pd": ("upperarm01", "lowerarm01", .12, "B", "F"),
    "bi": ("upperarm01", "lowerarm01", .6, "F", "B"), "tri": ("upperarm01", "lowerarm01", .6, "B", "F"),
    "pec": ("spine01", "upperarm01", .5, "F", "B"), "pecU": ("clavicle", "upperarm01", .5, "F", "B"),
    "gmax": ("root", "upperleg01", .7, "B", "F"), "lat": ("spine03", "spine02", .5, None, "F"),
}


def skin_at(rig, start, end, share, way):
    """The vertex furthest out from a place on a bone."""
    a, b = (rig.joint(f"{n}.L" if f"{n}.L" in rig.ix else n) for n in (start, end))
    d = {"F": -Y, "B": Y, "O": X, "I": -X}[way]
    v = rig.rest - (a + (b - a) * share)
    far = v @ d
    beside = np.linalg.norm(v - far[:, None] * d, axis=1)
    return np.where((beside < .02) & (far < .25), far, -9).argmax()


@pytest.mark.parametrize("muscle", [m for m, place in PLACES.items() if place[3]])
def test_muscles_lie_where_they_should(rig, muscle):
    *place, mine, others = PLACES[muscle]
    depth = tint(rig, [muscle])
    assert min(depth[skin_at(rig, *place, way)] for way in mine) > .003
    assert max(depth[skin_at(rig, *place, way)] for way in others) < -.003


@pytest.mark.parametrize("muscle", OUTLINES)
def test_a_muscle_is_one_patch_on_each_side(rig, muscle):
    """Spots elsewhere would mean that its outline caught an arm, or a leg behind it."""
    depth = tint(rig, [muscle])
    left = (rig.rest[:, 0] > 0) & (depth > 0)
    edges = np.vstack([rig.quads[:, [i, (i + 1) % 4]] for i in range(4)])
    edges = edges[left[edges].all(1)]
    _, patch = connected_components(sp.coo_matrix((np.ones(len(edges)), edges.T), (len(depth),) * 2), directed=False)
    sizes = np.sort(np.bincount(patch[left]))[::-1]
    assert sizes[0] > 120 and sizes[1:].sum() < .02 * sizes[0]
    assert np.abs(depth - depth[rig.mirror]).max() < .01                        # both sides alike


def test_an_exercise_for_one_side_colours_that_side(rig):
    both, left, right = (tint(rig, ["quad"], side) for side in (None, "L", "R"))
    x = rig.rest[:, 0]
    assert ((left > 0) == (both > 0) & (x > 0)).all() and ((right > 0) == (both > 0) & (x < 0)).all()


def test_arm_and_shoulder_muscles_meet_without_a_gap(rig):
    """The deltoid's three parts cover the whole cap of the shoulder."""
    whole = tint(rig, ["ad", "md", "pd"])
    for way in "FOB":
        assert whole[skin_at(rig, "upperarm01", "lowerarm01", .15, way)] > .003


def test_the_designs_arm_is_laid_onto_the_figures(rig):
    """muscle_relief.py does that by where the arm's edges are in the side picture. After a change of the figure they
    have to be measured again, or the ribs show up on its arm."""
    maps, places = np.load(RELIEF), rig.data["places"].astype(float)
    per_cm, (tall, wide) = float(maps["per_m"]) / 100, maps["front"].shape
    up, right = (places[:, 1] * tall - 8) / per_cm, (places[:, 2] - .5) * wide / per_cm
    arm = rig.weights[:, [i for i, n in enumerate(rig.names) if n.startswith(("upperarm", "lowerarm"))]].sum(1) > .6
    for height, _, _, front, back in ARMS[(ARMS[:, 0] >= 98) & (ARMS[:, 0] <= 136)]:
        here = right[arm & (np.abs(up - height) < .6)]
        assert (here.min(), here.max()) == pytest.approx((front, back), abs=.5)


def test_a_muscle_without_an_outline_is_refused(rig):
    with pytest.raises(ValueError, match="no outline drawn yet for: spleen"):
        tint(rig, ["quad", "spleen"])
    assert OUTLINES["quad"]
