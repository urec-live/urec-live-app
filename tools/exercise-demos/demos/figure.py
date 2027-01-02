"""The figure in the scene, in its clothes, moved from pose to pose."""
import numpy as np

from .clothes import Clothes


class Figure:
    def __init__(self, rig, scene, tint=None):
        self.rig, self.scene, self.clothes = rig, scene, Clothes(rig)
        tint = np.full(len(rig.rest), -1.0) if tint is None else tint
        places, share = rig.data["places"], rig.data["share"]
        flat = np.zeros((len(rig.rest), 1))
        # skin under the clothes is left out, so it can't show through them
        scene.add("figure", rig.rest, rig.quads[self.clothes.bare].tolist() + rig.tris.tolist(), "figure")
        scene.paint("figure", tint=tint, across=np.hstack([places[:, :2], flat]), along=np.hstack([places[:, 2:], flat]),
                    front=share[:, 0], back=share[:, 1], side=share[:, 2])
        for c in self.clothes.sheets:
            scene.add(c.name, rig.rest[c.at], c.faces.tolist(), c.name)
            scene.paint(c.name, tint=tint[c.at], upper=c.upper[c.at], lower=c.lower[c.at])

    def pose(self, solved):
        skin = self.rig.skin(solved)
        self.show(skin, self.clothes.lay(skin))
        return skin

    def show(self, skin, clothes):
        self.scene.move("figure", skin)
        for name, cloth in clothes.items():
            self.scene.move(name, cloth)
