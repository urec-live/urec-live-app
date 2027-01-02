"""Renders exercise demos: three loops, three posters, a contact sheet and a manifest entry.

    python render.py barbell-back-squat           everything, into out/
    python render.py lat-pulldown --check         only the automatic checks (seconds)
    python render.py lat-pulldown --draft         small, rough and fast, to judge the movement
    python render.py barbell-back-squat --plain   without the colour on the primary muscles

Nothing is rendered while a check fails, unless you add --anyway."""
import argparse
import json
import re
import sys
import time
from pathlib import Path

import numpy as np

from demos import output
from demos.checks import Checker
from demos.moves import MOVEMENTS
from demos.muscles import tint
from demos.rig import Rig
from demos.timing import positions, schedule
from demos.views import fit

HERE = Path(__file__).resolve().parent
CATALOG = HERE.parents[1] / "assets" / "catalog" / "urec-exercise-catalog.json"


def catalog():
    return json.loads(CATALOG.read_text(encoding="utf-8"))


def catalog_entry(key):
    return next(e for e in catalog()["exercises"] if e["id"] == key)


def own_names(key):
    """The exercise's name and aliases that no other exercise has. The backend goes by them in a database without
    catalog ids, and compares them the same way: small letters and digits only."""
    def plain(name):
        return re.sub("[^a-z0-9]+", " ", name.lower()).strip()
    names = {e["id"]: [e["name"], *e["aliases"]] for e in catalog()["exercises"]}
    taken = {plain(n) for other, theirs in names.items() if other != key for n in theirs}
    return [n for n in names[key] if plain(n) not in taken]


class Demo:
    """One exercise, posed and ready to check or render."""

    def __init__(self, key, rig, count):
        self.spec = json.loads((HERE / "definitions" / f"{key}.json").read_text())
        self.exercise = catalog_entry(key)
        self.rig = rig
        self.movement = MOVEMENTS[self.spec["movement"]](rig, self.spec)
        # a definition may put a number where the catalog's tempo only has words
        self.tempo = {**self.exercise["tempo"], **self.spec.get("tempo", {})}
        self.schedule = schedule(self.tempo, self.spec["start"], count)
        self.frames = [self.movement.frame(k) for k in positions(count)]
        self.skins = [rig.skin(f.solved) for f in self.frames]
        self.views = fit(self.spec["camera"], self.everything())

    def everything(self):
        """Every point that has to stay in the picture."""
        points = [v[::7] for v in self.skins]
        for p in self.movement.gear:
            if p.name in self.movement.cropped:
                continue
            places = [f.gear[p.name] for f in self.frames] if p.moves else [(np.eye(3), np.zeros(3))]
            points += [p.vertices @ np.asarray(r).T + t for r, t in places]
        return np.vstack(points)

    def check(self):
        return Checker(self.rig, self.movement).run(self.frames, self.skins, self.views, self.schedule)

    def primary(self):
        """The muscles to colour. Stretches have none."""
        return self.exercise["muscles"].get("primary", [])

    def render(self, size, samples, tinted=True, only=None, poses=None):
        """The pictures of every view, as {view: {pose: picture}}."""
        from demos.figure import Figure
        from demos.scene import Scene

        scene = Scene(size, samples)
        # an exercise for one arm or leg at a time works one side
        figure = Figure(self.rig, scene, tint(self.rig, self.primary(), self.spec.get("works")) if tinted and self.primary() else None)
        scene.floor()
        for p in self.movement.gear:
            scene.add(p.name, p.vertices, p.faces, p.material, sharp=35)
        poses = range(len(self.frames)) if poses is None else poses
        clothes = {i: figure.clothes.lay(self.skins[i], self.movement.gear, self.frames[i].gear) for i in poses}
        pictures = {}
        for view in self.views:
            if only and view.name not in only:
                continue
            scene.look(view)
            faint = self.movement.see_through.get(view.name, ())
            for p in self.movement.gear:
                scene.see_through(p.name, 0.32 if p.name in faint else None, 0.955 * np.abs(p.vertices[:, 1]).max() if "plate" in p.name else 0)
            pictures[view.name] = {}
            for i in poses:
                figure.show(self.skins[i], clothes[i])
                for name, (rotation, position) in self.frames[i].gear.items():
                    scene.place(name, rotation, position)
                pictures[view.name][i] = scene.shoot()
        return pictures


def main():
    ask = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ask.add_argument("exercises", nargs="+", help="catalog ids")
    ask.add_argument("--check", action="store_true", help="only run the checks")
    ask.add_argument("--draft", action="store_true", help="7 poses at 360 px")
    ask.add_argument("--plain", action="store_true", help="without the colour on the primary muscles")
    ask.add_argument("--anyway", action="store_true", help="render even when a check fails")
    ask.add_argument("--views", help="only these, such as side,front")
    ask.add_argument("--pack", action="store_true", help="make the files again from the frames of the last render")
    ask.add_argument("--poses", type=int, default=20)
    ask.add_argument("--size", type=int, default=720)
    ask.add_argument("--samples", type=int, default=64)
    ask.add_argument("--out", type=Path, default=HERE / "out")
    a = ask.parse_args()
    if a.draft:
        a.poses, a.size, a.samples = 7, 360, 10
    rig, failed = Rig(), []
    for key in a.exercises:
        started = time.time()
        demo = Demo(key, rig, a.poses)
        results = demo.check()
        bad = [r for r in results if not r.ok]
        print(f"{demo.exercise['name']}: {len(results) - len(bad)} of {len(results)} checks passed")
        for r in results if a.check else bad:
            print(r)
        if bad:
            failed.append(key)
        if a.check or (bad and not a.anyway):
            continue
        folder = key + ("-plain" if a.plain else "") + ("-draft" if a.draft else "")
        if a.pack:
            pictures = output.read_frames(a.out / folder / "frames", [v.name for v in demo.views], a.poses)
        else:
            pictures = demo.render(a.size, a.samples, not a.plain, a.views and a.views.split(","))
            output.write_frames(a.out / folder / "frames", pictures)
        if not pictures:
            sys.exit(f"{folder} has no frames of {a.poses} poses to pack, render it first")
        views = [v for v in demo.views if v.name in pictures]
        files = []
        for v in views:
            files.append((v, output.keep(a.out / folder, f"{v.name}.webp", output.loop(pictures[v.name], demo.schedule)),
                          output.keep(a.out / folder, f"{v.name}-poster.webp", output.poster(pictures[v.name][0]))))
        tempo, ours = demo.tempo, demo.spec.get("tempo", {})
        phases = ("eccentric", "concentric") if demo.spec["start"] == "eccentric" else ("concentric", "eccentric")
        lines = [f"Tempo from the catalog: {tempo['startingPosition']} s start, {tempo[phases[0]]} s {phases[0]}, "
                 f"{tempo['bottom']} s at the end, {tempo[phases[1]]} s {phases[1]} back. {len(demo.frames)} poses, "
                 f"{sum(ms for _, ms in demo.schedule) / 1000:g} s per loop."
                 + "".join(f" The {tempo[k]} s {'at the end' if k == 'bottom' else k} are ours: the catalog has words there." for k in ours)]
        if demo.primary() and not a.plain:
            named = [catalog()["muscleDefinitions"][m] for m in demo.primary()]
            lines.append("Coloured: " + "; ".join(f"{m['muscle']} ({', '.join(m['regionsOrHeads'])})" if m["regionsOrHeads"] else m["muscle"] for m in named) + ".")
        sheet = output.sheet(demo.exercise["name"], lines, views, pictures)
        (a.out / folder / "contact-sheet.jpg").write_bytes(sheet)
        if not a.plain and not a.draft and len(views) == len(demo.views):
            output.write_manifest(a.out / "manifest.json", [output.entry(demo.spec, own_names(key), demo.schedule, files)])
        for _, file, still in files:
            print(f"  {file.relative_to(a.out)}  {file.stat().st_size / 1024:.0f} KB, poster {still.stat().st_size / 1024:.0f} KB")
        print(f"  done in {time.time() - started:.0f} s")
    if failed:
        sys.exit(f"Checks failed for: {', '.join(failed)}")


if __name__ == "__main__":
    main()
