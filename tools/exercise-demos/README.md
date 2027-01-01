# Exercise demos

Renders each exercise once, done by the green mannequin, from three angles: Front, Side and Back (Top when
lying). The results are small looping WebP pictures. The app only plays those files: **nothing in the app may
import from this folder**. The full plan is in `docs/EXERCISE_DEMO_VIEWS_PLAN.md`.

## Set up

You need Python 3.13. Blender comes with the packages (`bpy`), so you don't install it separately.

```bash
cd tools/exercise-demos
py -3.13 -m venv .venv            # macOS and Linux: python3.13 -m venv .venv
source .venv/Scripts/activate     # macOS and Linux: source .venv/bin/activate
pip install -r requirements.txt
```

It renders on a graphics card if it finds one, otherwise on the processor.

## Use it

```bash
python render.py barbell-back-squat --check    # only the automatic checks
python render.py barbell-back-squat --draft    # 7 small poses, to judge the movement
python render.py barbell-back-squat            # the real thing: 20 poses, 720 x 720
python render.py barbell-back-squat --tint     # with the primary muscles coloured
python render.py barbell-back-squat --pack     # make the files again from the last render's frames
python figure.py                               # the figure alone, in five poses
python -m pytest tests                         # about 3 minutes
```

Files go to `out/` (not in Git): three loops, three still posters, a contact sheet, the separate frames and a
manifest entry. File names contain a hash of their content. `pilot/` holds the three pilot exercises, committed
for review. An exercise takes about 2 minutes on a graphics card. Don't run more than two at a time with 16 GB of
memory.

Nothing is rendered while a check fails. The checks say what is wrong, by how much and in which pose. They
can't tell whether the exercise is done *well*, so look at the frames too. **The owner approves the form of
every exercise before it goes into the app.**

## Add an exercise

1. Write `definitions/<catalog id>.json`: the movement, the grip, the stance, how far the joints bend, the
   camera row, the view to open on (`lead`) and whether it starts by lowering (`eccentric`) or lifting
   (`concentric`). Follow the catalog's `formCues`, including `avoid`. The tempo comes from the catalog.
2. If no movement in `demos/moves.py` fits, add one. Give it rules from the form cues (`_form`), so the checks
   can guard them.
3. Run `--check`, then `--draft`, and look at the contact sheet. Then render it in full.
4. To tint a muscle that has no outline yet, trace it in `demos/muscles.py`.

## What is where

| File | What it does |
| --- | --- |
| `render.py` | Poses, checks, renders and saves an exercise |
| `definitions/` | One file per exercise |
| `demos/moves.py` | The movements, and the form rules each has to keep |
| `demos/checks.py` | The automatic checks |
| `demos/rig.py`, `demos/grip.py` | The skeleton, the skin and hands that close round a bar |
| `demos/gear.py` | Equipment, each piece with its own collision shape |
| `demos/scene.py` | Lights, materials and rendering. The only file here that needs Blender |
| `demos/views.py`, `demos/timing.py` | Cameras, and how long each pose stays |
| `demos/muscles.py` | The muscles' outlines, for the tint |
| `build_character.py` | Makes the figure, `character.npz`. Only needed when the figure changes |
| `muscle_relief.py` | Reads the muscles off the Muscle balance design, into `muscle-relief.npz` |

## Change the figure

`character.npz` is the mannequin's shape on a clean mesh with a skeleton. To rebuild it, run
`python build_character.py` (about 2 minutes; `--quick` reuses the slow part).

Its muscle lines come from a screenshot of the Muscle balance design (the Front, Side and Back pictures). That
screenshot isn't in this repository; ask the owner for it. If the design changes, run `build_character.py`,
then `muscle_relief.py <screenshot>`, then `build_character.py --quick`. The places of the three pictures in
the screenshot are at the top of `muscle_relief.py`.

## Licences

- `athletic-mannequin.json`: CC0, see `athletic-mannequin.LICENSE.md`.
- The mesh, skeleton and skin weights under the figure: MakeHuman's base mesh, CC0. `build_character.py`
  downloads them from a fixed commit and checks their SHA-256 (`character-sources.json`).
- The movements are written by hand from the form cues. No motion data and no other app's animations are used.
- Blender is GPL. That covers the program, not the pictures made with it.
