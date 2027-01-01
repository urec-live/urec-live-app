"""Which part of the figure a muscle of the catalog is, for the tinted version."""
from pathlib import Path

import numpy as np

from .rig import normals

RELIEF = Path(__file__).resolve().parent.parent / "muscle-relief.npz"

# Each muscle's outline, traced along the lines of the Muscle balance design: centimetres from the middle of its
# Front, Side and Back pictures and up from the floor. Front and back are drawn on the left half of the picture
# (distances count as positive); in the side view the figure looks to the left. An outline runs past the edge of
# the body where the muscle carries on round it.
OUTLINES = {
    "quad": {
        "front": ((12, 97.5), (10.3, 95), (9, 91), (8.1, 87), (7.7, 84), (7.5, 81), (6.6, 77), (5.3, 73), (4.3, 69), (4.2, 65.5),
                  (4.9, 62), (6, 59.2), (7.5, 57.8), (9.2, 58.5), (10.6, 60.8), (11.6, 63.2), (12.2, 66), (12.7, 67.5), (13.3, 65),
                  (14.3, 63.4), (15.4, 63.8), (16.6, 66.5), (18.5, 71), (25, 76), (25, 92), (17, 96), (14, 98)),
        "side": ((-16, 97), (-6, 97.5), (-3, 96), (0, 93), (2.5, 89), (3.9, 84.5), (4.2, 80), (4, 76), (3.5, 72), (2.9, 68),
                 (2.1, 64.8), (.6, 63.8), (-1.5, 64.4), (-3.6, 65.6), (-5, 66.2), (-6.5, 64.5), (-8, 62), (-16, 58)),
    },
    "gmax": {
        "back": ((.5, 91.5), (.7, 98), (2, 104), (4, 106.5), (7, 105.5), (10, 103), (12.6, 99.5), (13.9, 96), (13.8, 93), (12.3, 90.8),
                 (10, 89.2), (7, 88), (4, 88.2), (2, 89.8)),
        "side": ((18, 108), (10, 107), (8.8, 104.5), (8, 101), (7.3, 97), (6.8, 93), (7, 90), (8, 88.2), (10, 88), (18, 88.5)),
    },
    "pec": {
        "front": ((.3, 146.6), (1.6, 148.4), (4, 149), (8, 149), (11, 148.8), (12.8, 148), (14.4, 146), (15.9, 143.6), (16.9, 141.2),
                  (17.4, 139), (17.2, 137.2), (16.2, 134.8), (14.4, 132.8), (12.4, 131.6), (10, 131.2), (7.4, 131.5), (5, 132.3),
                  (3, 133), (1.5, 133.9), (.6, 135.2), (.3, 138)),
        "side": ((-18, 149), (-6, 149.8), (-4, 149.4), (-2.6, 147.5), (-2.4, 145), (-2.3, 143), (-1.6, 141), (-.4, 139.2), (.3, 138.2),
                 (-1.4, 136.2), (-4, 134.1), (-6.4, 132.9), (-8.5, 132.5), (-10.6, 133.2), (-12, 134.2), (-18, 134.5)),
    },
    "lat": {
        "back": ((.6, 131), (1.5, 128), (3, 124.8), (5, 121.8), (7, 119.6), (9.4, 117.5), (11.2, 118.4), (13, 120.4), (14.6, 123.5),
                 (24, 124), (24, 136.4), (17.2, 136), (15.5, 135.1), (13, 134.6), (10.6, 135.1), (9.4, 136), (7.6, 136.3), (5.8, 137.6),
                 (4.4, 135.4), (2.6, 132.8)),
        "side": ((.6, 138), (.8, 133), (1.6, 128.5), (2.8, 124.5), (4.6, 121), (6.8, 118.4), (9.5, 116.8), (20, 117), (20, 138)),
    },
    "teres": {
        "back": ((17.8, 138.8), (17, 140.5), (15.4, 141.7), (13.4, 142), (11.8, 141), (10.4, 139.2), (9.4, 137.2), (9.6, 135.9),
                 (10.8, 135.1), (13, 134.6), (15.5, 135.1), (17.2, 136)),
    },
}


def inside(points, outline):
    """How far each point lies inside an outline (negative outside)."""
    a = np.asarray(outline, float)
    b = np.roll(a, -1, 0)
    to, along = points[:, None] - a, b - a
    t = np.clip((to * along).sum(2) / (along ** 2).sum(1), 0, 1)
    far = np.linalg.norm(to - t[:, :, None] * along, axis=2).min(1)
    up = (a[:, 1] > points[:, None, 1]) != (b[:, 1] > points[:, None, 1])
    with np.errstate(divide="ignore", invalid="ignore"):
        cross = a[:, 0] + (points[:, None, 1] - a[:, 1]) * along[:, 0] / along[:, 1]
    return np.where((up & (points[:, None, 0] < cross)).sum(1) % 2, far, -far)


def tint(rig, muscles, edge=0.03, rounds=6):
    """How far inside these muscles each vertex lies, in metres (negative outside), for the material to colour."""
    missing = [m for m in muscles if m not in OUTLINES]
    if missing:
        raise ValueError(f"no outline drawn yet for: {', '.join(missing)}")
    maps = np.load(RELIEF)
    per_m, (tall, wide) = float(maps["per_m"]), maps["front"].shape
    places = rig.data["places"].astype(float)
    up = 100 * (places[:, 1] * tall - 8) / per_m
    at = {view: np.stack([100 * sign * (places[:, k] - .5) * wide / per_m, up], 1) for view, k, sign in (("front", 0, -1), ("back", 0, -1), ("side", 2, 1))}
    n = normals(rig.rest, rig.quads, rig.tris)
    facing = {"front": -n[:, 1], "back": n[:, 1], "side": n[:, 0] * np.sign(rig.rest[:, 0])}
    weight = {view: np.clip(f, 0, 1) ** 2 + 1e-3 for view, f in facing.items()}
    depth = []
    for muscle in muscles:
        seen = OUTLINES[muscle]
        parts = {view: inside(at[view], seen[view]).clip(-100 * edge, 100 * edge) / 100 if view in seen else -edge for view in weight}
        depth.append(sum(weight[v] * parts[v] for v in weight) / sum(weight.values()))
    depth = np.max(depth, 0)
    limbs = rig.weights[:, [i for i, b in enumerate(rig.names) if b.startswith(("upperarm", "lowerarm", "wrist", "finger", "metacarpal"))]].sum(1)
    if not {"biceps", "triceps", "forearm"} & set(muscles):        # the arms hang in front of the thighs in the pictures
        depth = np.where(limbs > .2, -edge, depth)
    for _ in range(rounds):
        depth = depth + .5 * (rig.average @ depth - depth)
    return depth
