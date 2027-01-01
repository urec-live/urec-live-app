"""Which part of the figure a muscle of the catalog is, for the tinted version."""
import numpy as np

# The mannequin's own regions: 1 shoulders, 2 chest, 3 biceps, 4 forearms, 5 core, 6 quads, 7 back,
# 8 triceps, 9 glutes, 10 hamstrings, 11 calves.
REGIONS = {"quad": 6, "gmax": 9, "pec": 2, "lat": 7, "teres": 7}


def tint(rig, muscles, rounds=10):
    """How strongly each vertex is coloured for these muscles, with soft edges."""
    unknown = [m for m in muscles if m not in REGIONS]
    if unknown:
        raise ValueError(f"no region on the figure yet for: {', '.join(unknown)}")
    amount = rig.regions[:, sorted({REGIONS[m] for m in muscles})].sum(1).clip(0, 1).astype(float)
    for _ in range(rounds):
        amount = 0.5 * amount + 0.5 * (rig.average @ amount)
    u = np.clip((amount - 0.15) / 0.7, 0, 1)
    return u * u * (3 - 2 * u)
