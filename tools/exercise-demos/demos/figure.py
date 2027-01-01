"""The figure in the scene, moved from pose to pose."""
import numpy as np


class Figure:
    def __init__(self, rig, scene, tint=None):
        self.rig, self.scene = rig, scene
        scene.add("figure", rig.rest, rig.quads.tolist() + rig.tris.tolist(), "figure")
        worn, places, share = (rig.data[k] for k in ("briefs", "places", "share"))
        flat = np.zeros((len(rig.rest), 1))
        scene.paint("figure", tint=np.full(len(rig.rest), -1.0) if tint is None else tint, waist=worn[:, 0], leg=worn[:, 1],
                    across=np.hstack([places[:, :2], flat]), along=np.hstack([places[:, 2:], flat]),
                    front=share[:, 0], back=share[:, 1], side=share[:, 2])

    def pose(self, solved):
        skin = self.rig.skin(solved)
        self.scene.move("figure", skin)
        return skin
