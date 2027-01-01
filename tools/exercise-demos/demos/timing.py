"""When each pose is shown. The poses run from the start to the end of the movement; a loop plays them out
and back, and the catalog's tempo decides how long each one stays."""
import numpy as np


def positions(count, soft=0.22):
    """How far along the movement each pose is, from 0 to 1: a steady pace that starts and stops gently.
    `soft` is the share of the time spent speeding up, and again slowing down."""
    t = np.linspace(0, 1, count)
    speed = 1 / (1 - soft)
    early, late = t < soft, t > 1 - soft
    out = speed * (t - soft / 2)
    out[early] = speed * t[early] ** 2 / (2 * soft)
    out[late] = 1 - speed * (1 - t[late]) ** 2 / (2 * soft)
    return out


def schedule(tempo, start, count):
    """The loop as (pose, milliseconds), for `count` poses. `start` is the phase the exercise begins with:
    a squat is lowered first (eccentric), a pulldown is pulled first (concentric)."""
    if start not in ("eccentric", "concentric"):
        raise ValueError(f"start must be eccentric or concentric, not {start!r}")
    missing = [k for k in ("startingPosition", "eccentric", "bottom", "concentric") if not isinstance(tempo.get(k), (int, float))]
    if missing:
        raise ValueError(f"this tempo isn't in seconds: {', '.join(missing)}")
    back = "concentric" if start == "eccentric" else "eccentric"
    out_step, back_step = (1000 * tempo[phase] / (count - 1) for phase in (start, back))
    ends = (out_step + back_step) / 2
    exact = [1000 * tempo["startingPosition"] + ends] + [out_step] * (count - 2) + \
            [1000 * tempo["bottom"] + ends] + [back_step] * (count - 2)
    poses = list(range(count)) + list(range(count - 2, 0, -1))
    # whole milliseconds that still add up to the tempo
    edges = np.round(np.cumsum([0] + exact)).astype(int)
    return list(zip(poses, np.diff(edges).tolist()))
