"""The studio: figure, equipment, camera, lights and background. The only module that needs Blender.

The camera and the lights are fixed for a whole loop. The lights hang on the camera, so every view is lit
the same way. Frames are rendered without a background and laid over a drawn one, which keeps it perfectly
still and the files small."""
import math
import tempfile
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector
from PIL import Image

from .views import LENS, SENSOR

FIGURE = "#BECEA9"
SHORTS = "#47705E"
TINT = "#E0A43A"
BACK_LIGHT, BACK_DARK = "#35685A", "#12291F"

# colour, roughness, metallic
MATERIALS = {
    "steel": ("#8B979A", 0.34, 0.85),       # bars and posts that shine a little
    "frame": ("#3A4547", 0.42, 0.55),       # the machine's painted frame
    "dark": ("#23292B", 0.50, 0.20),        # plates, rollers and weight stacks
    "pad": ("#2B3330", 0.62, 0.0),          # upholstery
    "cable": ("#15191A", 0.45, 0.0),
}


def linear(colour):
    c = np.array([int(colour[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return tuple(np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4))


class Scene:
    def __init__(self, size=720, samples=32, tint=TINT):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.scene = s = bpy.context.scene
        self.size, self.tint = size, tint
        s.render.engine = "CYCLES"
        s.cycles.device = "CPU"
        s.cycles.samples = samples
        s.cycles.use_denoising = True
        s.cycles.seed = 7
        s.cycles.use_animated_seed = False
        s.cycles.max_bounces = 4
        s.render.use_persistent_data = True
        s.render.resolution_x = s.render.resolution_y = size
        s.render.resolution_percentage = 100
        s.render.film_transparent = True
        s.render.image_settings.file_format = "PNG"
        s.render.image_settings.color_mode = "RGBA"
        s.render.image_settings.compression = 0
        s.view_settings.view_transform = "Standard"
        world = bpy.data.worlds.new("studio")
        world.use_nodes = True
        sky = world.node_tree.nodes["Background"]
        sky.inputs[0].default_value = (0.56, 0.66, 0.60, 1)
        sky.inputs[1].default_value = 0.34
        s.world = world
        self.materials, self.objects, self.lights = {}, {}, []
        self.camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
        self.camera.data.lens, self.camera.data.sensor_width = LENS, SENSOR
        s.collection.objects.link(self.camera)
        s.camera = self.camera
        self.background = background(size)

    # ------------------------------------------------------------ things in the scene

    def _material(self, name):
        if name in self.materials:
            return self.materials[name]
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        nodes, links = m.node_tree.nodes, m.node_tree.links
        skin = nodes["Principled BSDF"]
        solid, _, ghost = name.partition(":")                     # "dark:0.35" is see-through dark
        if solid in ("figure", "shorts"):
            colour = linear(FIGURE if solid == "figure" else SHORTS)
            skin.inputs["Roughness"].default_value = 0.58 if solid == "figure" else 0.78
            skin.inputs["Specular IOR Level"].default_value = 0.32 if solid == "figure" else 0.15
            mix = nodes.new("ShaderNodeMix")
            mix.data_type = "RGBA"
            amount = nodes.new("ShaderNodeAttribute")
            amount.attribute_name = "tint"
            mix.inputs["A"].default_value = (*colour, 1)
            strong = np.array(linear(self.tint))
            mix.inputs["B"].default_value = (*(strong if solid == "figure" else 0.72 * strong + 0.10 * np.array(colour)), 1)
            links.new(amount.outputs["Fac"], mix.inputs["Factor"])
            links.new(mix.outputs["Result"], skin.inputs["Base Color"])
        else:
            colour, rough, metal = MATERIALS[solid]
            skin.inputs["Base Color"].default_value = (*linear(colour), 1)
            skin.inputs["Roughness"].default_value = rough
            skin.inputs["Metallic"].default_value = metal
            if ghost:
                skin.inputs["Alpha"].default_value = float(ghost)
        self.materials[name] = m
        return m

    def add(self, name, vertices, faces, material, smooth=True, sharp=None):
        """A mesh in the scene. `sharp` keeps edges hard where faces meet at more than that many degrees."""
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(np.asarray(vertices, float).tolist(), [], [list(map(int, f)) for f in faces])
        mesh.update()
        if smooth:
            mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
        if sharp:
            mesh.set_sharp_from_angle(angle=math.radians(sharp))
        mesh.materials.append(self._material(material))
        thing = bpy.data.objects.new(name, mesh)
        self.scene.collection.objects.link(thing)
        self.objects[name] = thing
        return thing

    def move(self, name, vertices):
        mesh = self.objects[name].data
        mesh.vertices.foreach_set("co", np.asarray(vertices, np.float32).ravel())
        mesh.update()

    def place(self, name, rotation, position):
        m = np.eye(4)
        m[:3, :3], m[:3, 3] = rotation, position
        self.objects[name].matrix_world = Matrix(m.tolist())

    def see_through(self, name, alpha):
        """Lets the figure show through a piece, or makes it solid again (None)."""
        mesh = self.objects[name].data
        solid = mesh.materials[0].name.partition(":")[0]
        mesh.materials[0] = self._material(f"{solid}:{alpha}" if alpha else solid)

    def paint(self, name, amount):
        """How strongly each vertex is tinted, from 0 to 1."""
        mesh = self.objects[name].data
        layer = mesh.attributes.get("tint") or mesh.attributes.new("tint", "FLOAT", "POINT")
        layer.data.foreach_set("value", np.asarray(amount, np.float32))

    def floor(self, height=0.0):
        """Not seen itself: it only catches the shadows."""
        s = 12.0
        thing = self.add("floor", [(-s, -s, height), (s, -s, height), (s, s, height), (-s, s, height)], [(0, 1, 2, 3)], "pad", False)
        thing.is_shadow_catcher = True

    # ------------------------------------------------------------ camera and lights

    def look(self, view):
        """Points the camera and hangs the lights on it."""
        eye, axes = view.eye, view.axes
        m = np.eye(4)
        m[:3, :3], m[:3, 3] = axes, eye
        self.camera.matrix_world = Matrix(m.tolist())
        for old in self.lights:
            bpy.data.objects.remove(old)
        self.lights = []
        above = view.elevation > 60
        # camera axes: x to the right, y up, z towards the camera; metres from the middle of the picture
        self._light(view, (-2.2, 2.3, 2.6), 2.2, 205)                                       # key
        self._light(view, (2.9, 0.7, 2.4), 2.6, 62)                                         # fill
        self._light(view, (2.5, 1.9, -0.3) if above else (1.9, 2.2, -2.4), 1.1, 200)        # rim
        self._light(view, (-2.7, -0.6, 0.2) if above else (-2.5, 1.3, -2.2), 1.2, 105)      # rim, other side

    def _light(self, view, offset, size, power):
        at = view.target + view.axes @ np.array(offset, float)
        at[2] = max(at[2], 0.35)
        lamp = bpy.data.lights.new("light", "AREA")
        lamp.shape, lamp.size, lamp.energy = "DISK", size, power
        thing = bpy.data.objects.new("light", lamp)
        thing.location = at
        thing.rotation_euler = (Vector(view.target) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
        thing.visible_camera = False
        self.scene.collection.objects.link(thing)
        self.lights.append(thing)

    # ------------------------------------------------------------ pictures

    def shoot(self):
        """One finished frame as an 8-bit RGB array."""
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "frame.png"
            self.scene.render.filepath = str(path)
            bpy.ops.render.render(write_still=True)
            rgba = np.asarray(Image.open(path).convert("RGBA"), np.float32) / 255
        alpha = rgba[:, :, 3:]
        out = rgba[:, :, :3] * alpha + self.background * (1 - alpha)
        return (out * 255 + 0.5).clip(0, 255).astype(np.uint8)


def background(size):
    """A soft dark-green glow behind the figure, with a grain of a fraction of a shade against banding."""
    y, x = np.mgrid[0:size, 0:size] / (size - 1)
    r = np.hypot((x - 0.5) * 1.05, (y - 0.44) * 0.95) / 0.72
    k = np.clip(r, 0, 1)[:, :, None]
    k = k * k * (3 - 2 * k)
    a, b = (np.array([int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)]) for c in (BACK_LIGHT, BACK_DARK))
    grain = np.random.default_rng(5).uniform(-0.5, 0.5, (size, size, 1)) / 255
    return ((1 - k) * a + k * b + grain).astype(np.float32)
