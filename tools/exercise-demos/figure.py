"""Shows the figure on its own, to check it at the extremes: standing, arms overhead, hanging, a deep
squat and lying down.

    python figure.py                     all poses, into out/figure/ (figure.jpg shows them together)
    python figure.py stand lie           only these
    python figure.py stand --like-design the three standing views, framed like the Muscle balance design"""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from demos.output import INK, PAPER
from demos.rig import SIDES, X, Y, Z, Arm, Leg, Pose, Rig, bend_in_plane, turn, unit
from demos.views import View

HERE = Path(__file__).resolve().parent
SIGN = {"L": 1, "R": -1}


def hand(rig, s, along, palm):
    """The rotation of a hand whose fingers point `along` and whose palm faces `palm`."""
    rest = rig.hand_axes(s)
    along = unit(along)
    palm = unit(np.asarray(palm, float) - along * (np.asarray(palm, float) @ along))
    return np.stack([along, palm, np.cross(along, palm)], 1) @ \
        np.stack([rest["along"], rest["palm"], np.cross(rest["along"], rest["palm"])], 1).T


def relaxed(rig, s, curl):
    """Fingers bent a little, the little finger most."""
    rest = rig.hand_axes(s)
    axis = np.cross(rest["along"], rest["palm"])
    return {f"finger{f}-{k}.{s}": turn(axis, curl * (0.7 + 0.15 * (f - 2)) * (1 if k > 1 else 0.7)) for f in (2, 3, 4, 5) for k in (1, 2, 3)}


def feet(rig, pose, x, y, out, flat=True):
    """Feet on the floor, knees over the toes."""
    a, b = rig.lengths("leg")
    for s in SIDES:
        ahead = turn(Z, SIGN[s] * out) @ -Y
        hip = pose.hips + pose.pelvis @ (rig.joint(f"upperleg01.{s}") - rig.rest_hips)
        ankle = np.array([SIGN[s] * x, y, rig.ankle_height])
        pose.legs[s] = Leg(ankle, rig.flat_foot(s, out), bend_in_plane(hip, ankle, a, b, np.cross(Z, ahead), ahead))


def arms(rig, pose, wrist, along, palm, elbow, curl=14):
    """Both arms, given for the left side and measured from the left shoulder."""
    for s in SIDES:
        m = np.array([SIGN[s], 1, 1])
        shoulder = pose.hips + pose.pelvis @ (rig.joint(f"upperarm01.{s}") - rig.rest_hips)
        pose.arms[s] = Arm(shoulder + np.array(wrist) * m, hand(rig, s, np.array(along, float) * m, np.array(palm, float) * m), np.array(elbow, float) * m)
        pose.fingers[s] = relaxed(rig, s, curl)


def stand(rig):
    a, b = rig.lengths("leg")
    pose = Pose(hips=np.array([0, 0.005, rig.ankle_height + (a + b) * 0.998]))
    feet(rig, pose, 0.115, 0.02, 9)
    pose.shoulder_up = {s: 6.0 for s in SIDES}
    arms(rig, pose, (0.115, -0.040, -0.495), (0.10, -0.12, -1), (-1, 0.35, 0), (0.12, 1, 0))
    return pose


def overhead(rig):
    pose = stand(rig)
    pose.shoulder_up = {s: 30.0 for s in SIDES}
    arms(rig, pose, (0.092, -0.015, 0.660), (0.12, 0, 1), (0, -1, 0), (1, -0.25, 0), 6)
    return pose


def hang(rig):
    """From a bar, grip a little wider than the shoulders."""
    pose = overhead(rig)
    up = np.array([0, 0, 0.35])
    pose.hips = pose.hips + up
    for s in SIDES:
        m = np.array([SIGN[s], 1, 1])
        shoulder = pose.hips + rig.joint(f"upperarm01.{s}") - rig.rest_hips
        pose.arms[s] = Arm(shoulder + np.array([0.155, -0.01, 0.645]) * m, hand(rig, s, np.array([0.12, 0, 1]) * m, -Y), X * m)
        pose.fingers[s] = relaxed(rig, s, 62)
        leg = pose.legs[s]
        pose.legs[s] = Leg(leg.ankle + up + [0, 0.10, 0.03], turn(X, 35) @ leg.foot, leg.knee)
    return pose


def squat(rig):
    pose = Pose(hips=np.array([0, 0.235, 0.475]), pelvis=turn(X, 34))
    pose.neck, pose.head = -10, -8
    feet(rig, pose, 0.20, 0, 20)
    arms(rig, pose, (-0.02, -0.50, 0.02), (0, -1, 0.05), (-1, 0, 0), (0.4, 0, -1), 10)
    return pose


def lie(rig):
    pose = Pose(hips=np.array([0, 0, 0.092]), pelvis=turn(X, -90))
    pose.neck, pose.head = -22, 8                                # the back of the head rests on the floor too
    a, b = rig.lengths("leg")
    for s in SIDES:
        pose.legs[s] = Leg(np.array([SIGN[s] * 0.13, -(a + b) * 0.998, 0.084]), turn(Z, SIGN[s] * 14) @ turn(X, -78) @ rig.flat_foot(s, 0), Z)
    arms(rig, pose, (0.17, -0.50, -0.035), (0.1, -1, 0), (-0.35, 0, -1), (1, 0, 0.1))
    return pose


POSES = {"stand": stand, "overhead": overhead, "hang": hang, "squat": squat, "lie": lie}
LOOK = {"stand": ((0, 0), (90, 0), (180, 0)), "overhead": ((0, 0), (90, 0), (180, 0)), "hang": ((0, 0), (90, 0), (180, 0)),
        "squat": ((25, 5), (90, 0), (155, 5)), "lie": ((0, 25), (90, 5), (0, 90))}


NAMES = {"stand": "Standing", "overhead": "Arms overhead", "hang": "Hanging", "squat": "Deep squat", "lie": "Lying"}


def sheet(folder, cell=420, side=150, gap=6):
    """Every pose rendered so far in one picture."""
    rows = [(NAMES[n], Image.open(folder / f"{n}.png")) for n in POSES if (folder / f"{n}.png").exists()]
    page = Image.new("RGB", (side + 3 * cell + gap, len(rows) * (cell + gap) + gap), PAPER)
    for i, (name, picture) in enumerate(rows):
        y = gap + i * (cell + gap)
        page.paste(picture.convert("RGB").resize((3 * cell, cell), Image.LANCZOS), (side, y))
        ImageDraw.Draw(page).text((16, y + cell / 2 - 10), name, INK, ImageFont.load_default(17))
    page.save(folder / "figure.jpg", quality=90)


def main():
    ask = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ask.add_argument("poses", nargs="*", default=list(POSES))
    ask.add_argument("--size", type=int, default=540)
    ask.add_argument("--samples", type=int, default=32)
    ask.add_argument("--like-design", action="store_true")
    ask.add_argument("--out", type=Path, default=HERE / "out" / "figure")
    a = ask.parse_args()
    from demos.figure import Figure
    from demos.scene import Scene

    rig, scene = Rig(), Scene(a.size, a.samples)
    figure = Figure(rig, scene)
    scene.floor()
    a.out.mkdir(parents=True, exist_ok=True)
    print(f"rendering on {scene.device}")
    for name in a.poses:
        solved = rig.solve(POSES[name](rig))
        skin = figure.pose(solved)
        row = []
        for azimuth, elevation in LOOK[name]:
            low, high = skin.min(0), skin.max(0)
            view = View("look", azimuth, elevation, (low + high) / 2, 1.16 * (high - low).max())
            if a.like_design:
                view.aim(np.array([0, 0, 0.885]), 1.98)
            scene.look(view)
            row.append(scene.shoot())
        Image.fromarray(np.hstack(row)).save(a.out / f"{name}.png")
        bend = {k: round(v) for k, v in solved.angles.items() if k in ("elbow.L", "knee.L")}
        print(f"  {name}: {bend}, hands and feet short of their place by {1000 * max(solved.reach.values()):.1f} mm")
    sheet(a.out)


if __name__ == "__main__":
    main()
