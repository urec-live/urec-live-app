"""Timing, cameras and files."""
import io
import json
import re

import numpy as np
import pytest
from conftest import EXERCISES, HERE
from PIL import Image

from demos import output
from demos.muscles import OUTLINES
from demos.timing import positions, schedule
from demos.views import ROWS, View, fit
from render import catalog, catalog_entry, own_names

APP = HERE.parents[1]
TEMPO = {"startingPosition": 1, "eccentric": 3, "bottom": 1, "concentric": 2}


@pytest.mark.parametrize("start, out, back", [("eccentric", 3, 2), ("concentric", 2, 3)])
@pytest.mark.parametrize("count", [7, 20])
def test_the_loop_takes_as_long_as_the_tempo(start, out, back, count):
    loop = schedule(TEMPO, start, count)
    assert [p for p, _ in loop] == list(range(count)) + list(range(count - 2, 0, -1))
    ms = [ms for _, ms in loop]
    assert sum(ms) == 7000
    step_out, step_back = out / (count - 1), back / (count - 1)
    assert ms[1] == pytest.approx(1000 * step_out, abs=1) and ms[-1] == pytest.approx(1000 * step_back, abs=1)
    assert ms[0] == pytest.approx(1000 * (1 + (step_out + step_back) / 2), abs=1)


def test_a_tempo_that_is_not_in_seconds_is_refused():
    with pytest.raises(ValueError, match="bottom"):
        schedule({**TEMPO, "bottom": "hold"}, "eccentric", 7)
    with pytest.raises(ValueError, match="start must be"):
        schedule(TEMPO, "down", 7)


def test_poses_run_from_start_to_end_exactly():
    """The end was once at 0.9999999, which the rules for the end missed."""
    for k in map(positions, range(2, 61)):
        assert (k[0], k[-1]) == (0, 1) and (np.diff(k) > 0).all()


def test_poses_slow_down_at_both_ends():
    step = np.diff(positions(20))
    assert np.allclose(step, step[::-1]) and step[0] < .5 * step.max()


@pytest.mark.parametrize("key", EXERCISES)
def test_each_definition_fits_the_catalog(key):
    spec = json.loads((HERE / "definitions" / f"{key}.json").read_text())
    exercise = catalog_entry(key)
    assert spec["id"] == key and spec["lead"] in [v[0] for v in ROWS[spec["camera"]]]
    own = spec.get("tempo", {})
    assert not any(isinstance(exercise["tempo"][k], (int, float)) for k in own)          # the catalog's seconds count
    tempo = {**exercise["tempo"], **own}
    assert sum(ms for _, ms in schedule(tempo, spec["start"], 20)) == 1000 * sum(tempo[k] for k in TEMPO)
    assert set(exercise["muscles"].get("primary", [])) <= set(OUTLINES)


def test_top_replaces_back_when_lying():
    for row, views in ROWS.items():
        assert [v[1] for v in views] == ["Front", "Side", "Top" if row in ("lying", "prone") else "Back"]
        assert [v[3] for v in views if v[1] == "Top"] in ([], [90])


def test_cameras_look_from_where_they_say():
    """The figure faces -Y with its left side at +X."""
    def spot(azimuth, elevation, point):
        return View("v", azimuth, elevation, (0, 0, 1), 2).project([point])[0]
    assert spot(0, 0, (.5, 0, 1))[0] > .5                      # its left is on the right of the Front picture
    assert spot(180, 0, (.5, 0, 1))[0] < .5                    # and on the left of the Back one
    assert spot(90, 0, (0, -.5, 1))[0] < .5                    # from the side it looks to the left
    assert spot(0, 90, (0, .5, 1))[1] < .5                     # from above its head is at the top
    assert spot(0, 0, (0, 0, 1.5))[1] < .5
    assert spot(0, 0, (0, 0, 1))[:2] == pytest.approx([.5, .5])


@pytest.mark.parametrize("row", list(ROWS))
def test_everything_fits_in_the_picture(row):
    points = np.random.default_rng(1).uniform((-1.1, -.4, 0), (1.1, .3, 1.9), (500, 3))
    for view in fit(row, points):
        xy = view.project(points)[:, :2]
        assert xy.min() > .02 and xy.max() < .98


def pictures(count=5, size=64):
    shades = np.linspace(20, 220, count).astype(np.uint8)
    return {i: np.full((size, size, 3), s, np.uint8) for i, s in enumerate(shades)}


def test_the_loop_file_plays_endlessly_with_the_right_timing():
    loop = schedule(TEMPO, "eccentric", 5)
    image = Image.open(io.BytesIO(output.loop(pictures(), loop)))
    assert (image.format, image.n_frames, image.info["loop"], image.size) == ("WEBP", len(loop), 0, (64, 64))
    times = []
    for i in range(image.n_frames):
        image.seek(i)
        image.load()
        times.append(image.info["duration"])
    assert times == [ms for _, ms in loop]


def test_every_frame_of_a_loop_is_stored_whole():
    """Storing only what changed left a grid on the skin."""
    frames = [np.full((64, 64, 3), 30, np.uint8) for _ in range(3)]
    for i, f in enumerate(frames):
        f[10:20, 10 + 8 * i:20 + 8 * i] = 200
    data = output.loop(frames, [(0, 100), (1, 100), (2, 100), (1, 100)])
    chunks = [m.start() + 8 for m in re.finditer(b"ANMF", data)]
    number = lambda at: int.from_bytes(data[at:at + 3], "little")
    assert [[number(c + k) for k in (0, 3, 6, 9)] for c in chunks] == [[0, 0, 63, 63]] * 4      # left, top, size - 1


def test_file_names_change_with_their_content(tmp_path):
    first = output.keep(tmp_path, "side.webp", b"one")
    poster = output.keep(tmp_path, "side-poster.webp", b"still")
    second = output.keep(tmp_path, "side.webp", b"two")
    assert re.fullmatch(r"side-[0-9a-f]{8}\.webp", first.name) and first.name != second.name
    assert sorted(p.name for p in tmp_path.iterdir()) == sorted([second.name, poster.name])      # no old versions


def test_the_manifest_keeps_other_exercises(tmp_path):
    path = tmp_path / "manifest.json"
    output.write_manifest(path, [{"key": "b", "loopMs": 1}, {"key": "a", "loopMs": 1}])
    output.write_manifest(path, [{"key": "b", "loopMs": 2}])
    assert json.loads(path.read_text()) == {"demos": [{"key": "a", "loopMs": 1}, {"key": "b", "loopMs": 2}]}


def test_names_that_two_exercises_share_are_left_out():
    assert own_names("barbell-back-squat") == ["Barbell Back Squat", "Back Squat", "Barbell Squat", "Squat"]
    shared = {"single-leg-romanian-deadlift": "Single Leg Romanian Deadlift", "cable-single-leg-romanian-deadlift": "Single-Leg Romanian Deadlift"}
    for key, name in shared.items():                                # the same to the backend, which skips the hyphen
        entry = catalog_entry(key)
        assert name in [entry["name"], *entry["aliases"]] and name not in own_names(key)
    assert all(own_names(e["id"]) for e in catalog()["exercises"])


def test_the_pilot_manifest_names_exactly_its_files():
    pilot = HERE / "pilot"
    manifest = json.loads((pilot / "manifest.json").read_text())
    named = {v[k] for d in manifest["demos"] for v in d["views"] for k in ("file", "poster")}
    assert sorted(d["key"] for d in manifest["demos"]) == ["barbell-back-squat", "barbell-bench-press", "lat-pulldown"]
    assert all(d["names"] == own_names(d["key"]) for d in manifest["demos"])
    for name in named:
        data = (pilot / name).read_bytes()
        assert name.split("-")[-1].split(".")[0] in output.hashlib.sha256(data).hexdigest()[:8]
    extra = {p.relative_to(pilot).as_posix() for d in manifest["demos"] for p in (pilot / d["key"]).glob("*.webp")}
    assert extra == named


def test_the_app_never_imports_from_tools():
    found = []
    for folder in ("app", "components", "constants", "contexts", "hooks", "services", "utils"):
        for path in (APP / folder).rglob("*.ts*"):
            if re.search(r"""(?:from|import|require)\s*\(?\s*["'][^"']*\btools/""", path.read_text(encoding="utf-8")):
                found.append(path.relative_to(APP).as_posix())
    assert found == []


def test_kept_frames_come_back_unchanged(tmp_path):
    frames = {i: np.random.default_rng(i).integers(0, 256, (24, 24, 3), np.uint8) for i in range(3)}
    output.write_frames(tmp_path, {"side": frames, "back": {0: frames[0]}})
    back = output.read_frames(tmp_path, ["front", "side", "back"], 3)
    assert list(back) == ["side"]                                   # only views that have every pose
    assert all((back["side"][i] == frames[i]).all() for i in range(3))
    assert output.read_frames(tmp_path, ["side"], 2) == {}          # the end of the movement would be missing
