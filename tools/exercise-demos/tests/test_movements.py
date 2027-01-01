"""Every exercise passes its checks, and the checks notice when something is wrong."""
from copy import copy, deepcopy

import numpy as np
import pytest

from demos.checks import Checker
from demos.rig import Y, turn
from demos.timing import positions


def failed(demo, frames=None, skins=None, views=None, schedule=None):
    results = Checker(demo.rig, demo.movement).run(frames or demo.frames, demo.skins if skins is None else skins,
                                                   views or demo.views, schedule or demo.schedule)
    return {r.name for r in results if not r.ok}


def test_every_check_passes(demo):
    assert failed(demo) == set()


def test_each_exercise_has_rules_for_an_end_of_the_movement(demo):
    """Such rules once vanished, because the last pose was at 0.9999999."""
    first, middle, last = ({rule[0] for rule in demo.frames[i].form} for i in (0, 3, 6))
    assert (first | last) - middle


def test_no_joint_twitches_in_a_full_render(demo):
    """With as many poses as are rendered. The squat's knees once jumped outwards near the top."""
    joints = np.array([demo.movement.frame(k).solved.at for k in positions(20)])
    assert np.linalg.norm(np.diff(joints, 2, axis=0), axis=2).max() < 9 / 19 ** 2


ONE_ARM = {"cable-lateral-raise", "one-arm-dumbbell-row"}
ONE_LEG = {"bulgarian-split-squat"}
ONE_FOOT_AHEAD = ONE_LEG | {"cable-fly", "face-pull", "one-arm-dumbbell-row", "overhead-cable-triceps-extension"}


def test_both_sides_move_alike(demo):
    assert ("works" in demo.spec) == (demo.spec["id"] in ONE_ARM | ONE_LEG)          # only that side's muscles are coloured
    bones = () if demo.spec["id"] in ONE_ARM else ("lowerarm01", "wrist")
    bones += () if demo.spec["id"] in ONE_FOOT_AHEAD else ("lowerleg01", "foot")
    for solved in (f.solved for f in demo.frames):
        for bone in bones:
            left, right = (solved.at[demo.rig.ix[f"{bone}.{s}"]] for s in "LR")
            assert np.allclose(left, right * [-1, 1, 1], atol=2e-3), bone


def test_the_body_keeps_its_volume(demo):
    """Skin that caves in at a joint or balloons there shows here first."""
    t = np.vstack([demo.rig.quads[:, [0, 1, 2]], demo.rig.quads[:, [0, 2, 3]], demo.rig.tris])
    rest, *posed = (np.einsum("ij,ij->", v[t[:, 0]], np.cross(v[t[:, 1]], v[t[:, 2]])) for v in (demo.rig.rest, *demo.skins))
    assert .93 < min(posed) / rest and max(posed) / rest < 1.08


def test_equipment_looks_like_what_the_checks_measure(demo):
    """Every piece's surface lies on its own distance function, and its faces look outwards."""
    for p in demo.movement.gear:
        off = p.distance(p.vertices)
        assert off.max() < .0015 and off.min() > -.008, p.name                                 # a plate's face is sunk 7 mm
        volume = sum(np.dot(a, np.cross(b, c)) for f in p.faces for a, b, c in [p.vertices[[f[0], f[i], f[i + 1]]] for i in range(1, len(f) - 1)])
        assert volume > 0, p.name


# ------------------------------------------------------------ broken on purpose, with the squat

def test_notices_a_hand_off_the_bar(squat):
    frames = deepcopy(squat.frames)
    frames[3].holds["L"].point += [0, 0, .01]
    assert "hands off the bar" in failed(squat, frames)


def test_notices_a_bar_that_slides_or_turns_in_the_hands(squat):
    frames = deepcopy(squat.frames)
    r, t = frames[4].gear["bar"]
    frames[4].gear["bar"] = (r, t + [.004, 0, 0])
    frames[5].gear["bar"] = (r @ turn(Y, 2), frames[5].gear["bar"][1])
    assert {"hands sliding along the bar", "hands turned on the bar"} <= failed(squat, frames)


def test_notices_a_sliding_foot_and_a_lifted_heel(squat):
    skins = [v.copy() for v in squat.skins]
    sole = squat.rig.sole["L"]
    skins[2][sole] += [.005, 0, 0]
    skins[4][sole] += [0, 0, .008]
    assert {"left foot sliding", "left heel off the floor"} <= failed(squat, skins=skins)
    assert "right foot sliding" not in failed(squat, skins=skins)


def test_notices_the_ball_of_a_foot_leaving_the_step(calves):
    skins = [v.copy() for v in calves.skins]
    skins[3][calves.rig.sole["R"]] += [0, 0, .006]
    wrong = failed(calves, skins=skins)
    assert "right ball of the foot off the step" in wrong and "left ball of the foot off the step" not in wrong


def test_notices_a_palm_leaving_the_floor_or_sliding(push_up):
    skins = [v.copy() for v in push_up.skins]
    palm = push_up.rig.palm("L")[0]
    skins[2][palm] += [0, 0, .008]
    skins[4][palm] += [0, .004, 0]
    wrong = failed(push_up, skins=skins)
    assert {"left palm off the floor", "left palm sliding"} <= wrong and "right palm sliding" not in wrong


def test_notices_a_body_hovering_over_its_seat(calves):
    skins = [v + [0, 0, .04] for v in calves.skins]
    assert "gap above the seat pad" in failed(calves, skins=skins)


def test_notices_the_bar_going_through_the_body(squat):
    frames = deepcopy(squat.frames)
    for name, (r, t) in frames[5].gear.items():
        frames[5].gear[name] = (r, t + [0, -.05, 0])
    assert "body into the bar" in failed(squat, frames)


@pytest.mark.parametrize("side", "LR")
@pytest.mark.parametrize("name, inner, outer", [
    ("hand into the body", "hand", "trunk"), ("hand into the body", "hand", "head"), ("hand into the body", "hand", "thigh"),
    ("forearm into the body", "forearm", "trunk"), ("forearm into the body", "forearm", "head"),
    ("upper arm into the trunk", "upper arm", "trunk"), ("forearm into the upper arm", "forearm", "near upper arm"),
    ("thigh into the trunk", "thigh", "trunk"), ("shin into the thigh", "shin", "near thigh"),
    ("leg into the other leg", "shin", "other shin"), ("leg into the other leg", "shin", "other foot"),
])
def test_notices_a_limb_going_through_the_body(squat, name, inner, outer, side):
    """The forearm's check once had no points to look at, and passed."""
    checker, skin = Checker(squat.rig, squat.movement), squat.skins[1].copy()
    far = {"L": "R", "R": "L"}[side]
    onto = outer if outer in checker.part else (outer[6:], far) if outer.startswith("other ") else (outer, side)
    moved, onto = checker.part[inner, side], checker.part[onto]
    skin[moved] += skin[onto].mean(0) - skin[moved].mean(0)
    assert f"{'left' if side == 'L' else 'right'} {name}" in {r.name for r in checker.body([skin]) if not r.ok}


def test_refuses_a_figure_it_cant_check(rig):
    bare = copy(rig)
    bare.weights = np.where([n.startswith("lowerarm") for n in rig.names], 0, rig.weights)
    with pytest.raises(ValueError, match="forearm"):
        Checker(bare, None)


def test_notices_a_joint_bent_too_far(squat):
    frames = deepcopy(squat.frames)
    frames[6].solved.angles["knee.R"] = 150
    assert "knee right" in failed(squat, frames)


def test_notices_a_twitch_and_a_skipped_pose(squat):
    skins = list(squat.skins)
    skins[1] = squat.skins[6]
    assert "sudden jumps" in failed(squat, skins=skins)
    assert "poses skipped, the loop's end included" in failed(squat, schedule=squat.schedule[:-1])


def test_notices_something_leaving_the_picture(squat):
    views = deepcopy(squat.views)
    views[1].aim(views[1].target, views[1].width * .8)
    assert failed(squat, views=views) == {"room at the edge of the side view"}
