# Exercise demos

Renders each exercise once, done by the green mannequin in a sleeveless top and shorts, from three angles: Front,
Side and Back (Top when lying). The results are small looping WebP pictures. The app only plays those files:
**nothing in the app may import from this folder**. The full plan is in `docs/EXERCISE_DEMO_VIEWS_PLAN.md`.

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
python render.py barbell-back-squat --plain    # without the colour on the primary muscles
python render.py barbell-back-squat --pack     # make the files again from the last render's frames
python figure.py                               # the figure alone, in five poses
python -m pytest                               # about 2 minutes
```

Files go to `out/` (not in Git): three loops, three still posters, a contact sheet, the separate frames and a
manifest entry. File names contain a hash of their content. An exercise takes about 2 minutes on a graphics
card. Don't run more than two at a time with 16 GB of memory.

`pilot/` holds the files of the first three exercises, so the app and the backend can be tried without rendering
anything. Later exercises' files are only on the computer that rendered them and, once published, in the storage.

Nothing is rendered while a check fails. The checks say what is wrong, by how much and in which pose. They
can't tell whether the exercise is done *well*, so look at the frames too. **The owner approves the form of
every exercise before it goes into the app.**

## Make approved exercises live

The backend finds a demo in two places: its files in the media storage, and its entry in
`src/main/resources/exercise-demos/manifest.json`. `publish.py` stores the files first and then adds the entry:

```bash
python publish.py barbell-back-squat --backend ../../../urec-live-backend
```

Commit the backend's manifest and deploy it. Only files named there are ever served, because members' private
photos are in the same storage.

- **Which storage** is up to the backend's own settings. Without any, it's the folder of a backend on your own
  computer (`~/.urec-live/chat-media`). For Cloudflare R2, load that backend's `MEDIA_STORAGE=s3` and
  `MEDIA_S3_*` first, for example with `set -a; source ../../../urec-live-backend/.env; set +a`.
- **Another storage:** leave out the exercises to store every demo that's live already, for example the pilot's
  three in an empty one: `python publish.py --from pilot --backend ../../../urec-live-backend`.
- **A new version** gets new file names and replaces the exercise's entry. The old files stay in the storage,
  but the backend no longer serves them.

## Add an exercise

1. Write `definitions/<catalog id>.json`: the movement, the grip, the stance, how far the joints bend, the
   camera row, the view to open on (`lead`) and whether it starts by lowering (`eccentric`) or lifting
   (`concentric`). Follow the catalog's `formCues`, including `avoid`. The tempo comes from the catalog.
   Where the tempo is in words instead of seconds, put the seconds in `tempo`. An exercise for one arm or leg at
   a time is shown on the left, with `"works": "L"`, so only that side's muscles are coloured.
2. If no movement in `demos/moves/` fits, add one. Give it rules from the form cues (`_form`), so the checks
   can guard them.
3. Run `--check`, then `--draft`, and look at the contact sheet. Then render it in full.
4. Its primary muscles are coloured. One that has no outline yet stops the render: trace it in
   `demos/muscles.py`.
5. Run the tests. They go through every definition.

## What is where

| File | What it does |
| --- | --- |
| `render.py` | Poses, checks, renders and saves an exercise |
| `publish.py` | Puts approved exercises in the storage and in the backend's manifest |
| `definitions/` | One file per exercise |
| `demos/moves/` | The movements, and the form rules each has to keep. `base.py` has what they share |
| `demos/checks.py` | The automatic checks |
| `demos/rig.py`, `demos/grip.py` | The skeleton, the skin and hands that close round a bar |
| `demos/clothes.py` | The sleeveless top and the shorts |
| `demos/gear.py`, `demos/machines.py` | Equipment, each piece with its own collision shape |
| `demos/scene.py` | Lights, materials and rendering. The only file here that needs Blender |
| `demos/views.py`, `demos/timing.py` | Cameras, and how long each pose stays |
| `demos/muscles.py` | The muscles' outlines, for their colour |
| `build_character.py` | Makes the figure, `character.npz`. Only needed when the figure changes |
| `muscle_relief.py` | Reads the muscles off the Muscle balance design, into `muscle-relief.npz` |

## Change the figure

`character.npz` is the mannequin's shape on a clean mesh with a skeleton. To rebuild it, run
`python build_character.py` (about 2 minutes; `--quick` reuses the slow part).

Its muscle lines come from a screenshot of the Muscle balance design (the Front, Side and Back pictures). That
screenshot isn't in this repository; ask the owner for it. If the design changes, run `build_character.py`,
then `muscle_relief.py <screenshot>`, then `build_character.py --quick`. The places of the three pictures in
the screenshot are at the top of `muscle_relief.py`, and so is where the arm lies in the Side picture: the
design's arm hangs further back than the figure's.

## Change the clothes

The figure wears them in every render; there's no way to leave them off. The neckline and the armholes are outlined
at the top of `demos/clothes.py`, the hems are in `Clothes` below. The colours are `CLOTHES` in `demos/scene.py`. Muscles
are coloured on the cloth as well.

The cloth isn't simulated. In each pose it's laid over the skin anew: pulled smooth, kept outside the skin, and
pressed in by equipment and arms. So it doesn't swing or wrinkle. After a change, run `python figure.py` and look at the
squat and the arms overhead, then run the tests: they look for skin coming through and ragged edges in every exercise.

## Licences

- `athletic-mannequin.json`: CC0, see `athletic-mannequin.LICENSE.md`.
- The mesh, skeleton and skin weights under the figure: MakeHuman's base mesh, CC0. `build_character.py`
  downloads them from a fixed commit and checks their SHA-256 (`character-sources.json`).
- The movements are written by hand from the form cues. No motion data and no other app's animations are used.
- Blender is GPL. That covers the program, not the pictures made with it.
