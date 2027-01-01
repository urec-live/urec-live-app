"""Reads the muscles off the Muscle balance design: muscle-relief.npz, which build_character.py sculpts in.

    python muscle_relief.py <screenshot of the design's Front, Side and Back pictures>

The mannequin's mesh has the design's outline but only soft muscles. The design shows them in its shading,
so for each of its three pictures this works out the light, and then how much the surface has to rise or
sink at every pixel to be shaded like the picture (shape from shading). It measures from the body that
build_character.py leaves in cache/, so run that before and after. Only needed when the design changes."""
import sys
from pathlib import Path

import numpy as np
import scipy.sparse as sp
import scipy.sparse.linalg as spl
from PIL import Image
from scipy import ndimage as nd

HERE = Path(__file__).resolve().parent
PER_M = 225.0                                       # pixels per metre of the height maps
WIDE, TALL = 200, 420                               # their size; the figure's middle is at WIDE / 2
# each picture's place in the screenshot, and its own axes: (right, up, towards the camera)
PICTURES = {"front": ((33, 23, 328, 470), ((1, 0, 0), (0, 0, 1), (0, -1, 0))),
            "side": ((20, 700, 318, 1160), ((0, 1, 0), (0, 0, 1), (1, 0, 0))),
            "back": ((400, 700, 697, 1160), ((-1, 0, 0), (0, 0, 1), (0, 1, 0)))}


# The design's arms hang further back than the figure's. By height, where the front and the back of an arm are in the
# side picture: first in the design, then on the figure. Centimetres, as in demos/muscles.py.
ARMS = np.array([
    (152, 0, 9, 0, 9), (150, -.3, 10.4, -2.4, 10.4), (148, -1.8, 11.6, -4.2, 11.7), (146, -2.25, 12.6, -5.9, 11.5), (144, -2.2, 12.9, -6.7, 10.9),
    (142, -1.8, 12.7, -6.7, 10), (140.4, -.8, 12.3, -6, 9.2), (139.4, -.1, 12.5, -2.6, 9.1), (138, .6, 13, -1.9, 9.2), (136, .1, 13.6, -1.8, 9.2),
    (134, .05, 13.6, -2.4, 8.8), (132, .15, 13.5, -3.3, 8.3), (130, .2, 13.1, -4.4, 7.6), (128, .45, 12.4, -5.3, 6.6), (126, .9, 12.05, -5.95, 5.7),
    (124, 1.5, 11.95, -6.2, 4.6), (122, 2.4, 11.7, -5.8, 4.4), (120.2, 3.7, 11.7, -4.9, 5.3), (118, 3, 11.75, -4.4, 5.95), (116, 2.2, 11.4, -4, 6.05),
    (114, 1.9, 11.2, -3.75, 5.95), (112, 1.65, 11, -3.65, 5.6), (110, 1.55, 10.6, -3.7, 5.3), (108, 1.7, 10, -3.85, 4.7), (106, 1.75, 9.3, -4.15, 3.9),
    (104, 1.5, 8.3, -4.5, 2.9), (102, 1.1, 7.4, -4.85, 2.1), (100, .5, 6.6, -5.2, 1.4), (98, .1, 6, -5.3, .6), (94, .1, 6, .1, 6)])[::-1]
HAND = (-.042, .070), (.790, .975)                   # where the design's hand lies on its thigh, in metres


def linear(c):
    c = c / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def on_arm(up, right):
    """For places on the figure in the side picture, in metres: whether an arm is there, and where that spot of the
    arm is in the design."""
    a0, a1, b0, b1 = (np.interp(100 * up, ARMS[:, 0], ARMS[:, k]) / 100 for k in (1, 2, 3, 4))
    arm = (right > b0) & (right < b1) & (up > .94) & (up < 1.52)
    return arm, np.where(arm, a0 + (right - b0) * (a1 - a0) / (b1 - b0), right), np.minimum(np.abs(right - b0), np.abs(right - b1)), a1


def outline(p):
    """The figure's pixels in a picture."""
    m = nd.binary_opening((p[:, :, 0] > 62) & (p[:, :, 1] > 82))
    parts, count = nd.label(m)
    return nd.binary_fill_holes(parts == 1 + int(np.argmax(nd.sum(m, parts, range(1, count + 1)))))


def surface(v, tris, axes, middle):
    """Depth of the body at every pixel of a height map, and where there is any."""
    import bpy  # noqa: F401  (Blender makes mathutils importable)
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree

    p = v @ np.array(axes, float).T
    p[:, 0] -= middle
    tree = BVHTree.FromPolygons(p.tolist(), tris.tolist())
    depth = np.full((TALL, WIDE), np.nan)
    for i in range(TALL):
        for j in range(WIDE):
            hit = tree.ray_cast(Vector(((j + .5 - WIDE / 2) / PER_M, (TALL - i - 8.5) / PER_M, 3)), Vector((0, 0, -1)))[0]
            if hit is not None:
                depth[i, j] = hit.z
    return depth


def harmonics(n):
    x, y, z = np.moveaxis(n, -1, 0)
    return np.stack([np.ones_like(x), x, y, z, x * y, x * z, y * z, x * x - y * y, 3 * z * z - 1], -1)


def harmonics_slope(n, c):
    """How the shade changes with the normal."""
    x, y, z = np.moveaxis(n, -1, 0)
    return np.stack([c[1] + c[4] * y + c[5] * z + 2 * c[7] * x, c[2] + c[4] * x + c[6] * z - 2 * c[7] * y,
                     c[3] + c[5] * x + c[6] * y + 6 * c[8] * z], -1)


def spread(a, known, sigma):
    """A blur that only takes known pixels into account."""
    w = nd.gaussian_filter(known.astype(float), sigma)
    return nd.gaussian_filter(np.where(known, a, 0), sigma) / np.maximum(w, 1e-6)


def relief(light, depth, mask, rounds=6, steady=0.010, near=0.0015, trust=0.035, slow=12, bend=5.0):
    """Heights in metres that make the body look like the picture. `light` is the picture's linear
    brightness. Slow changes of light are left out: only the muscles' own shading counts."""
    step = 1 / PER_M
    h, w = mask.shape
    number = np.full(mask.shape, -1)
    number[mask] = np.arange(mask.sum())
    n = int(mask.sum())

    def differences(axis):
        """Pairs of neighbouring pixels on the same part of the body."""
        a = number[:, :-1] if axis else number[1:]
        b = number[:, 1:] if axis else number[:-1]
        da, db = (depth[:, :-1], depth[:, 1:]) if axis else (depth[1:], depth[:-1])
        ok = (a >= 0) & (b >= 0)
        ok &= np.abs(np.where(ok, da - db, 1)) < 0.022
        return a[ok], b[ok]
    D = []
    for axis in (1, 0):                              # to the right, then up
        a, b = differences(axis)
        m = sp.coo_matrix((np.r_[-np.ones(len(a)), np.ones(len(a))] / step, (np.r_[a, a], np.r_[a, b])), shape=(n, n)).tocsr()
        back = sp.coo_matrix((np.r_[-np.ones(len(a)), np.ones(len(a))] / step, (np.r_[b, b], np.r_[a, b])), shape=(n, n)).tocsr()
        count = np.bincount(a, minlength=n) + np.bincount(b, minlength=n)
        D.append(sp.diags(1 / np.maximum(count, 1)) @ (m + back))             # central differences where possible
    a, b = np.concatenate([np.stack(differences(k)) for k in (0, 1)], 1)
    links = sp.coo_matrix((np.r_[-np.ones(len(a)), np.ones(len(a))], (np.r_[np.arange(len(a)), np.arange(len(a))], np.r_[a, b])), shape=(len(a), n)).tocsr()
    curve = links.T @ links / step                 # how much the surface bends
    base = spread(depth, mask, 1.2)[mask]
    shade = light[mask]
    dark = np.log(np.maximum(spread(light, mask, .7), 1e-3)) - np.log(np.maximum(spread(light, mask, 5), 1e-3))
    deep = (near / 0.15) * np.clip(dark, -.5, .5)[mask]
    rise = np.zeros(n)
    for k in range(rounds):
        p, q = D[0] @ (base + rise), D[1] @ (base + rise)
        size = np.sqrt(1 + p * p + q * q)
        normal = np.stack([-p, -q, np.ones(n)], 1) / size[:, None]
        facing = np.clip((normal[:, 2] - .28) / .25, 0, 1)
        H = harmonics(normal)
        if k < 2:                                    # the picture's light, from the body's own soft shape
            good = facing > .5
            c = np.linalg.lstsq(H[good], shade[good], rcond=None)[0]
        fit = np.maximum(H @ c, .02)
        ratio = np.zeros(mask.shape)
        ratio[mask] = np.clip(shade / fit, .3, 2.5)
        fit_slow = spread(ratio, mask, slow)[mask]
        miss = shade - fit * fit_slow
        g = harmonics_slope(normal, c) * fit_slow[:, None]
        g -= normal * np.einsum("ij,ij->i", g, normal)[:, None]
        # d normal / d p = -(x axis) / size, without the part along the normal (already taken out of g)
        J = sp.diags(-g[:, 0] / size) @ D[0] + sp.diags(-g[:, 1] / size) @ D[1]
        W = sp.diags(facing ** 2)
        A = J.T @ W @ J + steady * links.T @ links / step ** 2 * 1e-1 + bend * 1e-3 * curve.T @ curve + sp.identity(n) * (trust / 1e-2) ** 2
        rhs = J.T @ (W @ (miss + J @ rise)) + (trust / 1e-2) ** 2 * deep
        new = spl.spsolve(A.tocsc(), rhs)
        rise = rise + .7 * (new - rise)
    out = np.full(mask.shape, 0.0)
    out[mask] = rise
    good = np.zeros(mask.shape)
    good[mask] = facing
    return out, good, 1 - np.var(miss * facing) / np.var((shade - fit_slow.mean() * shade.mean()) * facing)


def main():
    picture = np.asarray(Image.open(sys.argv[1]).convert("RGB"), float)
    body = np.load(HERE / "cache" / "body.npz")
    v, quads = body["v"], body["quads"]
    tris = np.vstack([quads[:, [0, 1, 2]], quads[:, [0, 2, 3]]])
    out = {}
    for name, ((x0, y0, x1, y1), axes) in PICTURES.items():
        p = picture[y0:y1, x0:x1]
        body = outline(p)
        ys, xs = np.where(body)
        top, bottom = ys.min(), ys.max() + 1
        scale = (bottom - top) / 1.80
        u = v @ np.array(axes[0], float)
        middle = (u.min() + u.max()) / 2 if name == "side" else 0.0
        centre = (xs.min() + xs.max() + 1) / 2
        # the picture, resampled to the height map's pixels
        i, j = np.mgrid[0:TALL, 0:WIDE]
        up, right, sound = (TALL - i - 8.5) / PER_M, (j + .5 - WIDE / 2) / PER_M, 1
        if name == "side":
            arm, right, seam, back = on_arm(up, right)
            # beside an arm the two don't match to the pixel, and behind the figure's comes what is left of the design's
            beside = np.clip((seam - .004) / .016, 0, 1) * np.where(arm | (right < 0), 1, np.clip((right - back - .005) / .02, 0, 1))
            sound = np.where((up > .94) & (up < 1.50), beside, 1)
            off = np.hypot(*(np.maximum(0, np.maximum(low - q, q - high)) for (low, high), q in zip(HAND, (right, up))))
            sound = np.where(arm, sound, sound * np.clip(off / .015, 0, 1))
        at = [bottom - .5 - up * scale, centre - .5 + right * scale]
        light = nd.map_coordinates(linear(p) @ [.2126, .7152, .0722], at, order=1, mode="nearest")
        seen = nd.map_coordinates(body.astype(float), at, order=1) > .5
        depth = surface(v, tris, axes, middle)
        if name == "side":                                     # its middle is where the two outlines match best, feet and head aside
            rows = slice(TALL - 8 - int(1.45 * PER_M), TALL - 8 - int(.15 * PER_M))
            ours = np.isfinite(depth)[rows]
            shift = min(range(-12, 13), key=lambda k: (np.roll(ours, k, 1) ^ seen[rows]).sum())
            middle -= shift / PER_M
            depth = surface(v, tris, axes, middle)
        mask = seen & np.isfinite(depth)
        rise, good, explained = relief(light, np.where(np.isfinite(depth), depth, 0), mask)
        # the creases between muscles are darker than their slopes explain, since little light gets in
        soft = spread(light, mask, .6) / np.maximum(spread(light, mask, 2.6), 1e-3)          # only thin lines, not shaded sides
        crease = np.where(mask, np.clip(1 - soft, 0, .6), 0)
        # nothing is certain next to an outline, where the picture and the body don't match to the pixel
        step = np.maximum(*[np.abs(np.nan_to_num(np.gradient(np.where(np.isfinite(depth), depth, 9), axis=k), nan=9)) for k in (0, 1)])
        sure = good * np.clip((nd.distance_transform_edt(mask & (step < .014)) - 2) / 5, 0, 1) * sound
        print(f"{name}: {mask.sum()} pixels, heights {(1000 * np.percentile(rise[mask], [2, 50, 98])).round(1)} mm, shading explained {explained:.2f}")
        fade = np.minimum(1, sure * 2)
        rise = (rise - spread(rise, mask, 16)) * mask                      # the three pictures agree on the average
        broad = spread(rise * fade, mask, 2.2) * mask                       # what the mesh can show
        out[name], out[name + "_fine"] = broad, (rise - broad) * fade       # and what the material adds
        out[name + "_crease"], out[name + "_sure"] = crease * fade, sure
        out[name + "_depth"], out[name + "_middle"] = depth, middle
    metres = lambda a: np.round(a * 1e5).astype(np.int16)
    kinds = {"": metres, "_fine": metres, "_crease": lambda a: np.round(a * 255).astype(np.uint8),
             "_sure": lambda a: np.round(a * 255).astype(np.uint8), "_depth": lambda a: a.astype(np.float32), "_middle": float}
    np.savez_compressed(HERE / "muscle-relief.npz", per_m=PER_M, **{n + k: f(out[n + k]) for n in PICTURES for k, f in kinds.items()})


if __name__ == "__main__":
    main()
