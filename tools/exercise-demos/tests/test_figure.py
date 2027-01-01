"""The figure: its file, its skeleton and its muscles."""
import numpy as np
import pytest

from demos.muscles import OUTLINES, inside, tint
from demos.rig import SIDES, X, Y, Z, Arm, Leg, Pose, bend_in_plane, turn, unit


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


def test_muscles_lie_where_they_should(rig):
    quad, glute = (tint(rig, [m]) for m in ("quad", "gmax"))
    at = lambda *p: np.linalg.norm(rig.rest - p, axis=1).argmin()
    knee, hip = rig.joint("lowerleg01.L"), rig.joint("upperleg01.L")
    thigh = (knee + hip) / 2
    assert quad[at(thigh[0], thigh[1] - .12, thigh[2])] > .01                   # the front of the thigh
    assert quad[at(thigh[0], thigh[1] + .12, thigh[2])] < -.01                  # not the hamstrings
    assert glute[at(.075, .12, hip[2] + .03)] > .01                             # the buttock
    assert glute[at(.075, -.12, hip[2] + .03)] < -.01                           # not the front of the hip
    for depth in (quad, glute):
        assert np.abs(depth - depth[rig.mirror]).max() < .01                    # both sides alike
        assert (depth[rig.rest[:, 2] > 1.25] < 0).all()                         # nothing on the chest, arms or head


def test_a_muscle_without_an_outline_is_refused(rig):
    with pytest.raises(ValueError, match="no outline drawn yet for: spleen"):
        tint(rig, ["quad", "spleen"])
    assert OUTLINES["quad"]
