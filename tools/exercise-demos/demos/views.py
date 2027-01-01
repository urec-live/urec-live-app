"""Where the cameras stand. Each loop has one camera that never moves."""
import math

import numpy as np

LENS, SENSOR = 120.0, 36.0             # millimetres; a long lens, so both ends of a bar look nearly the same size
MARGIN = 0.03                          # of the picture, kept free all round
CLOSER = 1.25                          # how much closer one view may be than another

# name, button label, azimuth, elevation. The turned views turn towards the side that Side shows.
ROWS = {
    "standing": (("front", "Front", 0, 0), ("side", "Side", 90, 0), ("back", "Back", 180, 0)),
    "seated": (("front", "Front", 30, 0), ("side", "Side", 90, 0), ("back", "Back", 150, 0)),
    "facing": (("front", "Front", 0, 0), ("side", "Side", 90, 0), ("back", "Back", 150, 0)),
    "sled": (("front", "Front", 48, 8), ("side", "Side", 90, 0), ("back", "Back", 150, 22)),
    "lying": (("front", "Front", 0, 25), ("side", "Side", 90, 0), ("top", "Top", 0, 90)),
    "prone": (("front", "Front", 0, 18), ("side", "Side", 90, 0), ("top", "Top", 180, 90)),
}


class View:
    """Azimuth 0 looks at the figure's front (from -Y), 90 at its left side; elevation 90 looks straight
    down, +Y at the top of the picture (-Y when turned by 180). `width` is the picture's width in metres at the target."""

    def __init__(self, name, azimuth, elevation, target=(0, 0, 1), width=2.4, label=None):
        self.name, self.label = name, label or name.title()
        self.azimuth, self.elevation = azimuth, elevation
        a, e = math.radians(azimuth), math.radians(elevation)
        back = np.array([math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)])
        up = np.array([-math.sin(a), math.cos(a), 0]) if elevation > 89 else np.array([0, 0, 1.0])
        right = np.cross(up, back)
        right /= np.linalg.norm(right)
        self.axes = np.stack([right, np.cross(back, right), back], 1)       # right, up, towards the camera
        self.aim(np.asarray(target, float), width)

    def aim(self, target, width):
        self.target, self.width = target, width
        self.eye = target + self.axes[:, 2] * width * LENS / SENSOR

    def project(self, points):
        """Where points land in the picture: x and y from 0 to 1 (y downwards), and their depth."""
        p = (np.asarray(points, float) - self.eye) @ self.axes
        scale = LENS / SENSOR / -p[:, 2]
        return np.stack([0.5 + p[:, 0] * scale, 0.5 - p[:, 1] * scale, -p[:, 2]], 1)


def fit(row, points):
    """The three views of a camera row, each as close as the whole movement and its equipment allow."""
    views = [View(name, azimuth, elevation, label=label) for name, label, azimuth, elevation in ROWS[row]]

    def centre(view, width=None):
        for _ in range(25):
            xy = view.project(points)[:, :2]
            low, high = xy.min(0), xy.max(0)
            off = ((low + high) / 2 - 0.5) * view.width
            needed = view.width * (high - low).max() / (1 - 2 * MARGIN)
            view.aim(view.target + view.axes[:, 0] * off[0] - view.axes[:, 1] * off[1], width or needed)
    for view in views:
        centre(view)
    widest = max(v.width for v in views)
    for view in views:
        if view.width < widest / CLOSER:
            centre(view, widest / CLOSER)
    return views
