# Plan: three-view 3D demos for every exercise

Written 2027-01-01. Status: the owner approved the pilot (sections 1 to 3), with the muscles colored. Sections 4 and 5 are built: see `docs/EXERCISE_DEMO_VIEWS_TESTING.md` here and `docs/EXERCISE_DEMOS_TESTING.md` in the backend. Section 6, the other exercises, has started. What the pilot did differently is in [What the pilot changed](#what-the-pilot-changed); how to use the tool is in `tools/exercise-demos/README.md`.

**Branch:** `feature/exercise-demo-views`, in the app and backend repositories. It's stacked on the equipment pop-up branch, `feature/equipment-map-card` (app `c9235c3`, backend `5d05cc0`), not on `main`.

- Pull requests target `feature/equipment-map-card`. Once that branch is merged, retarget them to `main`.
- If the pop-up branch moves on, merge it into this one. Don't rebase.
- It builds on the pop-up work: tapping a machine opens the bubble, **View equipment** opens the machine page, and the demos play there. It also reuses that branch's public picture endpoint pattern, media storage and machine drawings. The bubble itself doesn't change.

## Goal

Each exercise gets one 3D demonstration by the green mannequin from the Muscle balance design, rendered in advance from three angles. The phone only plays a small looping picture. It never draws a 3D scene.

One demo is made per exercise, not per machine: a machine page shows the demos of its exercises. The catalog (`assets/catalog/urec-exercise-catalog.json`) has 381 exercises, so the full set is 1,143 loops.

Out of scope: an in-app 3D viewer, how-to videos, sound, demos for members' own custom exercises, and admin upload screens.

## Checked already

| Question | Result |
| --- | --- |
| Is there a 3D model? | Yes. `origin/feature/workout-body-map` (not merged) has `components/workout/athletic-mannequin.json`: 38,688 vertices, 77,376 triangles, 11 muscle regions, CC0 licence. It has no skeleton. The design screenshot is only a flat picture. |
| Can it move? | Yes. Blender's automatic weights covered every vertex, and a test squat bent cleanly at the hips, knees and shoulders. |
| What needs fixing? | A jagged edge around the crown, a notch at the back of the neck, 96 open edges, lumpy outer thighs, and no shorts (the design has them). |
| Can it render without a PC? | Yes. `pip install bpy==5.3.1` (Python 3.13) runs Blender without a screen in a cloud session. 3.3 s per 720 px frame on 4 CPU cores with a simple scene. |
| Which format? | The same 720 px, 38-frame loop was **122 KB as animated WebP** and 4.5 MB as a plain GIF. |

## Decisions

### Format: animated WebP
It loops like a GIF, and the app's `expo-image` 3.0.11 already includes animated WebP decoders for Android and iOS, so no native rebuild is needed. At GIF sizes the full set would be about 5 GB, against roughly 150 to 300 MB. Confirm playback and pause on the Android emulator during the pilot. If it fails, fall back to GIF at 480 px.

Square, 720 × 720, so barbells and lying positions fit. Every loop also gets a still first frame (poster).

### The three views
Buttons stay **Front**, **Side**, **Back**, as in the design, with two rules for when those angles don't show the movement:

| Position | View 1 | View 2 | View 3 |
| --- | --- | --- | --- |
| Standing, kneeling, hanging | Front (0°) | Side (90°) | Back (180°) |
| Seated, or a machine or movement blocks the front | Front, turned 30° | Side (90°) | Back, turned 30° |
| Lying on a bench or floor | Front, from the feet, raised 25° | Side (90°) | **Top**, because the bench hides the back |

The page opens on the view that teaches most, called `lead`: usually Side, but Front for raises and hip abduction. Each loop uses one fixed camera that never moves.

### Timing
- 311 of the 381 exercises have a numeric tempo in the catalog, and 285 of those last 7 seconds per rep.
- Render about 20 poses from start to end position, then play them out and back, setting each frame's duration from the tempo. That halves the rendering. Use it only where the way back follows the same path.
- Exercises start in different phases: a squat or bench press starts by lowering (`eccentric`), a pulldown or curl by lifting (`concentric`). Each exercise definition must say which.
- Running, cycling, rowing, swings and punches need a full cycle of 24 to 30 poses.
- All three views use the same poses and durations. Switching view restarts the loop at the starting position.

### Look
Sage-green matte figure, dark-green gradient background, soft key light and a rim light that follow the camera, as in the Muscle balance design. Equipment is plain dark steel without logos.

## Work

### 1. Character (`tools/exercise-demos/` in the app repository)
- Copy only `athletic-mannequin.json` and `athletic-mannequin.LICENSE.md` from `origin/feature/workout-body-map`. Don't merge that branch: it brings `expo-gl` and older plan screens.
- Nothing in the app may import from `tools/`, so the 3 MB mesh stays out of the app bundle.
- Repair the mesh, add shorts, then build a skeleton with IK targets for hands and feet and finger poses for grips.
- Check it at the extremes: deep squat, arms overhead, lying, hanging.

### 2. Render pipeline
- One definition per exercise, keyed by catalog id: movement template, grip, stance, equipment, start phase, camera row and `lead`.
- About 28 movement patterns are tagged in the catalog (192 exercises have none). Build templates per pattern and vary them by parameters.
- Equipment is a small set of adjustable props (bench, barbell, dumbbell, cable column, leg press and so on). Use the 150 drawings in `constants/equipmentPictures.ts` and the name rules in `utils/equipmentPicture.ts` as the reference for shapes.
- `formCues` in the catalog describe the correct movement. Follow them, including `avoid`.
- Automatic checks for every pose: hands stay on the grip, planted feet don't slide, joints stay in range, limbs don't pass through equipment, nothing leaves the frame, and the loop ends where it starts.
- Output: three loops, three posters, one contact sheet for review and a manifest entry. File names contain a hash of their content.
- Rendered files go to an ignored `out/` folder. The pilot's files are committed for review.

### 3. Pilot, then stop for review
| Catalog id | What it proves |
| --- | --- |
| `barbell-back-squat` | Standing, free weight, feet planted |
| `barbell-bench-press` | Lying, Top in place of Back |
| `lat-pulldown` | Seated machine, turned Front, its own 1/2/3/4 tempo |

Render the squat twice, once with its primary muscles tinted (the mesh already has muscle regions). Decide at this point, since adding it later means rendering everything again.

**Nothing else is rendered until the owner approves the look, the angles and the form.**

### 4. Backend
- `src/main/resources/exercise-demos/manifest.json` lists the approved demos. A demo goes live by being in the manifest, so no database change is needed.
- `ExerciseDemoService` finds an exercise's demo by catalog key (`gym_exercise_catalog.exercise_key`), then by name or alias for databases without the catalog import. Custom exercises (`ownerId` set) never match.
- `GET /api/exercise-demos/{key}/{file}`: public, `image/webp`, cached for a year, read through `MediaStorage` under `exercise-demos/`. It must serve **only files named in the manifest**, because private chat photos live in the same storage.
- New optional field `demo` with `lead`, `loopMs` and `views` (`view`, `label`, `url`, `posterUrl`) on:
  - `ExerciseDto` (`/api/exercises`)
  - the machine exercise endpoints, which return the `Exercise` entity today. Keep every existing field.
  - `HelpDemoLink`, which also gets the lead view as `gifUrl` with `gifPlaceholder: false`, so older app versions improve too
- A real GIF set by an admin still wins: then `demo` is null.
- Look up keys for a list in one query, not one per exercise.
- `tools/exercise-demos/publish.py` (app repository) copies files to `MEDIA_LOCAL_DIR` or uploads them to R2 with the `MEDIA_S3_*` variables.

### 5. App
New `components/exercise/ExerciseDemoViews.tsx`: square dark-green panel, a view label at the bottom, a Front / Side / Back control, and pause.

- Loads only the visible view, over its poster. Fetches the other two once it's playing.
- Plays only when its slide is on screen. With the phone's reduce-motion setting on, it starts paused.
- Views change by tapping, since the carousels already use swipes.
- A view that fails to load shows its poster and a retry.

| Place | File | Today |
| --- | --- | --- |
| Exercise page | `components/exercise/equipment-demo-gallery.tsx` | "GIF placeholder", or 12 flat chest-press GIFs |
| Machine page (from the pop-up) | `app/(tabs)/(equipment)/machine/[id].tsx` | "No demonstration available yet." |
| Call staff demos | `screens/demo-player.tsx`, `utils/demoPlayer.ts` | Placeholder GIF and video |
| Exercise picker rows | `components/PlanExercisePicker.tsx` | Icon; use the still poster, never the loop |

Exercises without a demo keep today's placeholder. An exercise linked to several machines shows one player with the machine links under it, not the same demo on every slide. Remove a bundled flat GIF only when its 3D demo is live.

### 6. The rest, in batches
1. The 44 catalog exercises used by the starter splits (`services/splits.ts`), the pilot's three among them.
2. The other 337, about 25 at a time by movement pattern, most-used machines first.

At the measured speed, 20 poses × 3 views take about 3.3 minutes per exercise: about 2.5 hours for the first batch and at least 21 hours for everything. Real equipment and full-cycle exercises add to that, and a PC with a graphics card cuts it. Cloud sessions don't keep files, so publish each batch before the session ends.

The owner knows proper lifting form and approves every exercise before it enters the manifest, since a wrong demo can hurt someone. For each batch, send the Side loops along with the contact sheets, because form is hard to judge from stills. List any exercise where `formCues` left a choice open (grip width, stance, depth, elbow angle) and say what was chosen. If the owner's correction disagrees with `formCues`, the owner's version wins; note the difference so the catalog text can be fixed too.

## What the pilot changed

| Planned | Built | Why |
| --- | --- | --- |
| Repair the mannequin's mesh, add shorts | Its shape on a clean, closed CC0 mesh (MakeHuman's) that has fingers and a skeleton. Outline and muscles matched to the design, thighs and upper arms a little longer, briefs in the body's colour | The open edges and lumpy thighs tore when bent, and with short thighs a squat can't look right. The design shows briefs, not shorts |
| The briefs (from January 2027 on) | A light sleeveless top and gray shorts in every render, with the muscles coloured on the cloth too | The owner asked for it after the pilot |
| A Blender armature | Our own posing code; Blender only renders | Hands and feet land exactly, and the checks and tests run without Blender |
| The mesh's muscle regions for the tint | Outlines traced over the design. Every exercise is tinted, and each muscle is traced when its first exercise needs it | The mesh's regions are rough boxes |
| 70 mm lens | 120 mm | The near plate looked much bigger than the far one |
| Near equipment drawn as it is | In the squat's and the bench press's Side view the near plate is a thin ring, and the near end of the bar is see-through | It hid the shoulder and the bar's path |
| WebP quality 75, frames stored as differences | Quality 80, every frame stored whole | Differences left a grid on the skin |

Measured in the pilot:

- **Size:** 246 to 415 KB per loop, 332 KB on average, and about 9 KB per poster. At that size the full set is about 380 MB.
- **Speed:** 1.5 to 2 minutes per exercise on a laptop with an RTX 4070, two at a time: about 6 hours for all 381. Writing and checking each movement takes far longer than rendering it.
- **Android:** on the emulator, in the app's own dev build and `expo-image`, all three exercises play. In the recorded loops (the squat's and the pulldown's Side) every pose showed in order and stayed on screen as planned, within 20 ms on average. No need for GIFs.
- **Pause:** `stopAnimating()` freezes the picture, but `startAnimating()` starts the repetition over, it doesn't continue from the paused pose. Section 5 has to live with that or work around it.

## Tests
- Backend: manifest loading, match by key, name and alias, custom exercises, admin GIF wins, a file outside the manifest gives 404 (try a chat photo's key), older fields unchanged, query count for lists. Extend `HelpDemoLinksTest` and `MachineApiIntegrationTest`.
- App: switching views, one loop at a time, reduce motion, load failure, no demo, and responses without `demo`. Tests that expect "GIF placeholder" or "No demonstration available yet." stay valid for exercises without one.
- On Android: playback, pause and smooth scrolling on the emulator. iOS stays pending until Thanmay checks it.
- Write `docs/EXERCISE_DEMO_VIEWS_TESTING.md` with the manual steps.

## Risks
- **Believable movement is the hard part**, more than rendering or code. The pilot exists to test it.
- Don't trace or copy other apps' animations, and check the licence of any motion data. SMPL body models aren't free for commercial use.
- Production needs `MEDIA_STORAGE=s3`, or the files vanish at the next deploy.

## Notes from the test render
- The mesh's axes are x right, y **down**, z towards the viewer. For Blender use `(x, -z, maxY - y)`, scaled to 1.80 m, then recalculate normals. The figure faces −Y.
- Joint positions that rigged cleanly, in metres for the left side (mirror x for the right): shoulder (0.185, 0.02, 1.43), elbow (0.245, 0.03, 1.15), wrist (0.29, −0.02, 0.93), hip (0.095, 0.01, 0.93), knee (0.125, 0, 0.50), ankle (0.135, 0.035, 0.085). Spine: pelvis 0.95, lower chest 1.27, neck 1.50, head 1.60 m high.
- Used `ARMATURE_AUTO` weights with "preserve volume", Cycles on CPU, 24 samples with denoising, 70 mm lens, and WebP quality 75.
