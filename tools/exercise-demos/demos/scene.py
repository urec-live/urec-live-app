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

# Measured from the Muscle balance design: the figure and the glow behind it
FIGURE = "#ACC19F"
TINT = "#E0A43A"
BACK_LIGHT, BACK_DARK = "#1F4B3A", "#102D24"

# Where the lights hang, in metres from the middle of the picture: to the right, up, towards the camera. Then
# their size in metres and their power in watts.
LIGHTS = {
    "key": ((-3.0, 4.1, 3.8), 1.9, 365),
    "fill": ((2.6, 0.5, 2.9), 2.6, 25),
    "rim": ((2.2, 2.0, -2.3), 1.1, 70),
    "rim on the other side": ((-2.6, 1.3, -2.2), 1.2, 36),
}
# Seen from above, the floor is where the rim lights would hang, so they move to the edges.
FROM_ABOVE = {"rim": (2.5, 1.9, -0.3), "rim on the other side": (-2.7, -0.6, 0.2)}
SKY = 0.12
# The muscles' fine lines: how deep they are next to the design's, and how dark their creases get
FINE, CREASES = 1.2, 2.6
RELIEF = Path(__file__).resolve().parent.parent / "muscle-relief.npz"

# colour, roughness, metallic
MATERIALS = {
    "steel": ("#8B979A", 0.34, 0.85),       # bars and posts that shine a little
    "frame": ("#3A4547", 0.42, 0.55),       # the machine's painted frame
    "dark": ("#23292B", 0.50, 0.20),        # plates, rollers and weight stacks
    "pad": ("#2B3330", 0.62, 0.0),          # upholstery
    "cable": ("#15191A", 0.45, 0.0),
}
# The clothes: their colour, and how far inside the upper and the lower edge the stitches run, in metres
CLOTHES = {"top": ("#D9DFD3", 0.012, 0.018), "shorts": ("#64756F", 0.034, 0.018)}


def linear(colour):
    c = np.array([int(colour[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return tuple(np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4))


class Scene:
    def __init__(self, size=720, samples=32, tint=TINT):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.scene = s = bpy.context.scene
        self.size, self.tint = size, tint
        s.render.engine = "CYCLES"
        self.device = self._fastest()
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
        sky.inputs[1].default_value = SKY
        s.world = world
        self.materials, self.objects, self.lights = {}, {}, []
        self.camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
        self.camera.data.lens, self.camera.data.sensor_width = LENS, SENSOR
        s.collection.objects.link(self.camera)
        s.camera = self.camera
        self.background = background(size)

    def _fastest(self):
        """Renders on a graphics card when there is one, otherwise on the processor."""
        cycles = bpy.context.preferences.addons["cycles"].preferences
        for kind in ("OPTIX", "CUDA", "HIP", "METAL", "ONEAPI"):
            try:
                cycles.compute_device_type = kind
            except TypeError:                                        # not in this build of Blender
                continue
            cycles.refresh_devices()
            cards = [d for d in cycles.devices if d.type == kind]
            if cards:
                for d in cycles.devices:
                    d.use = d in cards
                self.scene.cycles.device = "GPU"
                self.scene.cycles.denoising_use_gpu = True           # the same picture, in a quarter of the time
                return f"{cards[0].name} ({kind})"
        self.scene.cycles.device = "CPU"
        return "the processor"

    # ------------------------------------------------------------ things in the scene

    def _material(self, name):
        if name in self.materials:
            return self.materials[name]
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        nodes, links = m.node_tree.nodes, m.node_tree.links
        skin = nodes["Principled BSDF"]
        solid, _, ghost = name.partition(":")                     # "dark:0.2" is see-through dark, "dark:0.2:0.19" a ring
        if solid == "figure":
            self._skin(Nodes(nodes, links), skin)
        elif solid in CLOTHES:
            self._cloth(Nodes(nodes, links), skin, *CLOTHES[solid])
        else:
            colour, rough, metal = MATERIALS[solid]
            skin.inputs["Base Color"].default_value = (*linear(colour), 1)
            skin.inputs["Roughness"].default_value = rough
            skin.inputs["Metallic"].default_value = metal
            if ghost:
                self._faint(nodes, links, skin, *map(float, ghost.split(":")))
        self.materials[name] = m
        return m

    def _faint(self, nodes, links, skin, alpha, ring=0.0):
        """See-through, without reflections that would lie over the figure. With `ring`, a turned piece along X
        such as a weight plate keeps only its rim, outside that radius; the rest all but disappears."""
        skin.inputs["Specular IOR Level"].default_value = 0.0
        skin.inputs["Metallic"].default_value = 0.0
        skin.inputs["Roughness"].default_value = 1.0
        skin.inputs["Alpha"].default_value = alpha
        if ring:
            where, flat, radius, rim = (nodes.new(f"ShaderNode{k}") for k in ("TexCoord", "VectorMath", "VectorMath", "MapRange"))
            flat.operation, flat.inputs[1].default_value, radius.operation = "MULTIPLY", (0, 1, 1), "LENGTH"
            links.new(where.outputs["Object"], flat.inputs[0])
            links.new(flat.outputs[0], radius.inputs[0])
            links.new(radius.outputs["Value"], rim.inputs["Value"])
            rim.inputs["From Min"].default_value, rim.inputs["From Max"].default_value = ring - .002, ring + .002
            rim.inputs["To Min"].default_value, rim.inputs["To Max"].default_value = .03, alpha
            links.new(rim.outputs["Result"], skin.inputs["Alpha"])

    def _skin(self, n, skin):
        """Matte sage green, with the muscle lines that are finer than the mesh, from the height maps read off the
        design."""
        maps = np.load(RELIEF)
        fine, crease = 0.0, 0.0
        for view, where in (("front", "across"), ("back", "across"), ("side", "along")):
            place, share = n.attribute(where, "Vector"), n.attribute(view)
            for kind, scale in (("_fine", 1e-5), ("_crease", 1 / 255)):
                image = n.new("TexImage")
                image.image, image.interpolation, image.extension = picture(view + kind, maps[view + kind] * scale), "Cubic", "CLIP"
                n.link(place, image.inputs["Vector"])
                part = n.math("MULTIPLY", image.outputs["Color"], share)
                if kind == "_fine":
                    fine = n.math("ADD", fine, part)
                else:
                    crease = n.math("ADD", crease, part)
        self._colour(n, skin, FIGURE, n.math("MINIMUM", n.math("MULTIPLY", crease, CREASES), 0.55), n.math("MULTIPLY", fine, FINE))
        skin.inputs["Roughness"].default_value = 0.62

    def _cloth(self, n, skin, colour, upper_stitch, lower_stitch):
        """Plain fabric. The sheet is cut along the garment's edges here, and its stitches are drawn beside them."""
        upper, lower = n.attribute("upper"), n.attribute("lower")
        edge = n.math("MINIMUM", upper, lower)
        seam = n.math("MAXIMUM", n.line(upper, upper_stitch, .0022), n.line(lower, lower_stitch, .0022))
        groove = n.math("MAXIMUM", n.math("MULTIPLY", n.line(edge, 0, .004), .40), n.math("MULTIPLY", seam, .30))
        self._colour(n, skin, colour, groove, n.math("MULTIPLY", seam, -.0008))
        n.link(n.step(edge, -.0005, .0005), skin.inputs["Alpha"])
        skin.inputs["Roughness"].default_value = 0.85

    def _colour(self, n, skin, colour, groove, height):
        """Colours the figure or its clothes: amber where a muscle is highlighted, darker in grooves, `height` metres
        of relief."""
        mix = n.new("Mix")
        mix.data_type = "RGBA"
        mix.inputs["A"].default_value = (*linear(colour), 1)
        mix.inputs["B"].default_value = (*linear(self.tint), 1)
        n.link(n.step(n.attribute("tint"), -0.0025, 0.0025), mix.inputs["Factor"])
        dark = n.new("Mix")
        dark.data_type, dark.blend_type = "RGBA", "MULTIPLY"
        n.link(groove, dark.inputs["Factor"])
        n.link(mix.outputs["Result"], dark.inputs["A"])
        dark.inputs["B"].default_value = (0.16, 0.20, 0.17, 1)
        n.link(dark.outputs["Result"], skin.inputs["Base Color"])
        bump = n.new("Bump")
        bump.inputs["Distance"].default_value = 1.0                 # heights are in metres
        n.link(height, bump.inputs["Height"])
        n.link(bump.outputs["Normal"], skin.inputs["Normal"])
        skin.inputs["Specular IOR Level"].default_value = 0.10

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

    def see_through(self, name, alpha, ring=0.0):
        """Lets the figure show through a piece, or makes it solid again (None). `ring`: see _faint."""
        mesh = self.objects[name].data
        solid = mesh.materials[0].name.partition(":")[0]
        mesh.materials[0] = self._material(f"{solid}:{alpha}:{ring}" if alpha else solid)

    def paint(self, name, **values):
        """A value or a 3D vector per vertex, for the figure's material to use."""
        mesh = self.objects[name].data
        for key, value in values.items():
            value = np.asarray(value, np.float32)
            layer = mesh.attributes.get(key) or mesh.attributes.new(key, "FLOAT" if value.ndim == 1 else "FLOAT_VECTOR", "POINT")
            layer.data.foreach_set("value" if value.ndim == 1 else "vector", value.ravel())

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
        for name, (offset, size, power) in LIGHTS.items():
            if view.elevation > 60 and name in FROM_ABOVE:
                offset = FROM_ABOVE[name]
            self._light(view, offset, size, power)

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


class Nodes:
    """Shorthand for building a material out of nodes."""

    def __init__(self, nodes, links):
        self.nodes, self.link = nodes, links.new

    def new(self, kind):
        return self.nodes.new(f"ShaderNode{kind}")

    def attribute(self, name, as_="Fac"):
        node = self.new("Attribute")
        node.attribute_name = name
        return node.outputs[as_]

    def math(self, kind, a, b=0.0):
        node = self.new("Math")
        node.operation = kind
        for socket, value in zip(node.inputs, (a, b)):
            if isinstance(value, (int, float)):
                socket.default_value = value
            else:
                self.link(value, socket)
        return node.outputs[0]

    def step(self, value, low, high):
        node = self.new("MapRange")
        node.interpolation_type = "SMOOTHSTEP"
        self.link(value, node.inputs["Value"])
        node.inputs["From Min"].default_value, node.inputs["From Max"].default_value = low, high
        return node.outputs["Result"]

    def line(self, value, at, half):
        """1 on a line, fading out to both sides."""
        return self.math("SUBTRACT", 1.0, self.step(self.math("ABSOLUTE", self.math("SUBTRACT", value, at)), 0.0, half))


def picture(name, values):
    """A height map as an image that Blender can look up."""
    tall, wide = values.shape
    image = bpy.data.images.new(name, wide, tall, float_buffer=True, is_data=True)
    rgba = np.ones((tall, wide, 4), np.float32)
    rgba[:, :, :3] = values[::-1, :, None]                          # Blender counts from the bottom
    image.pixels.foreach_set(rgba.ravel())
    image.pack()
    return image


def background(size):
    """A soft dark-green glow behind the figure, with a grain of a fraction of a shade against banding."""
    y, x = np.mgrid[0:size, 0:size] / (size - 1)
    r = np.hypot((x - 0.5) * 1.05, (y - 0.44) * 0.95) / 0.72
    k = np.clip(r, 0, 1)[:, :, None]
    k = k * k * (3 - 2 * k)
    a, b = (np.array([int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)]) for c in (BACK_LIGHT, BACK_DARK))
    grain = np.random.default_rng(5).uniform(-0.5, 0.5, (size, size, 1)) / 255
    return ((1 - k) * a + k * b + grain).astype(np.float32)
