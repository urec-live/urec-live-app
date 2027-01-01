"""Every exercise passes its checks, and the checks notice when something is wrong."""
from copy import copy, deepcopy

import numpy as np
import pytest
from conftest import the_rig

from demos.checks import Checker
from demos.timing import positions


def failed(demo, frames=None, skins=None, views=None, schedule=None):
    results = Checker(demo.rig, demo.movement).run(frames or demo.frames, demo.skins if skins is None else skins,
                                                   views or demo.views, schedule or demo.schedule)
    return {r.name for r in results if not r.ok}


def test_every_check_passes(demo):
    assert failed(demo) == set()


@pytest.mark.parametrize("count", [5, 12, 20, 39])
def test_no_form_rule_goes_missing_with_another_number_of_poses(demo, count):
    """Rules for the end of the movement once vanished because the last pose was at 0.9999999."""
    checker = Checker(demo.rig, demo.movement)
    frames = [demo.movement.frame(k) for k in positions(count)]
    assert {r.name for r in checker.form(frames)} == {r.name for r in checker.form(demo.frames)}


def test_each_exercise_has_rules_of_its_own_for_the_end(demo):
    names = {r.name for r in Checker(demo.rig, demo.movement).form(demo.frames)}
    assert {"squat": "form: hip above the knee", "bench press": "form: upper arm from the trunk at the chest",
            "lat pulldown": "form: bar above the collarbone notch"}[demo.spec["movement"]] in names


def test_no_joint_twitches_in_a_full_render(demo):
    """With as many poses as are rendered. The squat's knees once jumped outwards near the top."""
    joints = np.array([demo.movement.frame(k).solved.at for k in positions(20)])
    assert np.linalg.norm(np.diff(joints, 2, axis=0), axis=2).max() < 9 / 19 ** 2


def test_both_sides_move_alike(demo):
    for solved in (f.solved for f in demo.frames):
        for bone in ("lowerarm01", "wrist", "lowerleg01", "foot"):
            left, right = (solved.at[the_rig().ix[f"{bone}.{s}"]] for s in "LR")
            assert np.allclose(left, right * [-1, 1, 1], atol=2e-3)


# ------------------------------------------------------------ broken on purpose, with the squat

def test_notices_a_hand_off_the_bar(squat):
    frames = deepcopy(squat.frames)
    point, way = frames[3].holds["L"]
    frames[3].holds["L"] = (point + [0, 0, .01], way)
    assert "hands off the bar" in failed(squat, frames)


def test_notices_a_sliding_foot_and_a_lifted_heel(squat):
    skins = [v.copy() for v in squat.skins]
    sole = squat.rig.sole["L"]
    skins[2][sole] += [.005, 0, 0]
    skins[4][sole] += [0, 0, .008]
    assert {"left foot sliding", "left heel off the floor"} <= failed(squat, skins=skins)
    assert "right foot sliding" not in failed(squat, skins=skins)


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
