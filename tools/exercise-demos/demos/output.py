"""Writes the finished files: loops, posters, a contact sheet for the review and the manifest entry."""
import hashlib
import io
import json

import numpy as np
from PIL import Image, ImageDraw, ImageFont

QUALITY = 80
INK, PALE, PAPER = "#F4F7F3", "#BECEA9", "#12291F"


def loop(frames, schedule):
    """An endless animated WebP; each frame stays as long as the schedule says. Every frame is stored whole:
    storing only what changed is hardly smaller, and left a grid on the skin."""
    pictures = [Image.fromarray(frames[pose]) for pose, _ in schedule]
    out = io.BytesIO()
    pictures[0].save(out, "WEBP", save_all=True, append_images=pictures[1:], duration=[ms for _, ms in schedule],
                     loop=0, quality=QUALITY, method=4, kmin=0, kmax=1)
    return out.getvalue()


def poster(frame):
    out = io.BytesIO()
    Image.fromarray(frame).save(out, "WEBP", quality=82, method=6)
    return out.getvalue()


def write_frames(folder, pictures):
    """Keeps the rendered frames without loss, so they can be packed again without rendering."""
    folder.mkdir(parents=True, exist_ok=True)
    for view, frames in pictures.items():
        for old in folder.glob(f"{view}-??.png"):
            old.unlink()
        for i, frame in frames.items():
            Image.fromarray(frame).save(folder / f"{view}-{i:02d}.png", compress_level=3)


def read_frames(folder, views, count):
    """The frames kept by write_frames, for each view that has exactly this many."""
    paths = {v: sorted(folder.glob(f"{v}-??.png")) for v in views}
    return {v: {i: np.asarray(Image.open(p).convert("RGB")) for i, p in enumerate(ps)} for v, ps in paths.items() if len(ps) == count}


def keep(folder, name, data):
    """Saves a file under a name with a hash of its content, and removes an older version of it."""
    folder.mkdir(parents=True, exist_ok=True)
    stem, ending = name.rsplit(".", 1)
    for old in folder.glob(f"{stem}-????????.{ending}"):
        old.unlink()
    path = folder / f"{stem}-{hashlib.sha256(data).hexdigest()[:8]}.{ending}"
    path.write_bytes(data)
    return path


def sheet(title, lines, views, frames, columns=7, cell=300):
    """One picture with every view in a row, from the start of the movement to its end."""
    count = len(frames[views[0].name])
    picks = np.linspace(0, count - 1, min(columns, count)).round().astype(int)
    big, small = ImageFont.load_default(26), ImageFont.load_default(15)
    gap, side = 6, 74
    top = 54 + 21 * len(lines) + 26
    page = Image.new("RGB", (side + (cell + gap) * len(picks) + gap, top + (cell + gap) * len(views) + gap), PAPER)
    draw = ImageDraw.Draw(page)
    draw.text((16, 12), title, INK, big)
    for i, line in enumerate(lines):
        draw.text((16, 50 + 21 * i), line, PALE, small)
    for c, pose in enumerate(picks):
        word = "start" if c == 0 else "end" if c == len(picks) - 1 else ""
        draw.text((side + c * (cell + gap) + 4, top - 22), f"pose {pose + 1} of {count}  {word}", PALE, small)
    for r, view in enumerate(views):
        draw.text((16, top + r * (cell + gap) + cell / 2 - 8), view.label, INK, small)
        for c, pose in enumerate(picks):
            tile = Image.fromarray(frames[view.name][pose]).resize((cell, cell), Image.LANCZOS)
            page.paste(tile, (side + c * (cell + gap), top + r * (cell + gap)))
    out = io.BytesIO()
    page.save(out, "JPEG", quality=88)
    return out.getvalue()


def entry(spec, names, schedule, files):
    """What the app and the backend need to know about a demo."""
    key = spec["id"]
    return {"key": key, "names": names, "lead": spec["lead"], "loopMs": sum(ms for _, ms in schedule), "views": [
        {"view": v.name, "label": v.label, "file": f"{key}/{a.name}", "poster": f"{key}/{b.name}"} for v, a, b in files]}


def write_manifest(path, entries):
    """Adds or replaces entries in a manifest."""
    known = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {"demos": []}
    demos = {d["key"]: d for d in known["demos"]}
    demos.update({e["key"]: e for e in entries})
    path.write_text(json.dumps({"demos": [demos[k] for k in sorted(demos)]}, indent=2, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
