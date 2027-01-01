# Testing: machine badges and the machine bubble (Equipment map)

Branch `feature/equipment-map-card`, with the same name in the backend and admin repositories.

On the **Explore** tab's Mapbox map:

- Every machine is a round **badge** with an icon for its kind, colored by type of training: cardio blue, strength green, free weights orange, functional purple, stretching and recovery teal, storage gray. Zoomed out, badges are plain dots; close up, names appear under them. 2D and 3D use the same badges. The kind is read from the machine's name (`utils/equipmentKind.ts`).
- **All**, the first floor button, shows every level at once in gray, with a gray dot for each machine at any zoom. The machine you tap there gets its colored badge.
- Tapping one opens a **bubble** pointing at it, with its picture, name, muscle groups, first exercises and **View equipment**. The map zooms in on the machine first.
- The bubble's card takes at most half of the map left between the two panels (top panel open, bottom panel at its title bar), and keeps that size when the top panel is hidden.
- It closes with ✕ or a tap on the map away from any machine. Tapping another machine switches it. After closing, the map stays where it is.
- The picture is the one staff uploaded in the admin site. Without one (or if it can't load) the bubble shows a drawing of that type of machine, which is a placeholder. There are 150, in the flat green style of the exercise animations, each machine as it stands at the start of a rep and seen from where it's easiest to recognize (most from the front corner, cardio from the side), and the machine's name decides which one it gets (`utils/equipmentPicture.ts`).
- The card follows the app's theme (light, dark, custom accent). The picture's pale background stays the same in all of them.

The SVG floor map (no Mapbox token) is unchanged and keeps its card in the bottom panel.

## Setup

- `EXPO_PUBLIC_MAPBOX_TOKEN` in `.env.local` (see `MAPBOX_INDOOR_MAP_TESTING.md`). A dev build that already shows the Mapbox map needs no rebuild (checked on Android): this branch adds no native module, and the one main has added since, Sentry, only starts in release builds.
- A backend whose floors have placed machines. Step 7 also needs this branch's backend and admin, and an admin account. An older backend works too: every bubble then shows its drawing.

## Manual test

1. Open **Explore**. Machines are small colored dots. Pinch in: at about the size of one room the dots become badges with icons, and closer up the names appear (names that would overlap are left out). Turn **3D** off: same badges on the flat map.
2. Tap a badge. The map moves in, the badge grows, and a bubble opens above it with the picture, name, muscle groups, exercises, **View equipment** and ✕. It covers no more than half of the map between the panels, and isn't cut off at the top.
3. Tap a badge next to it: the bubble moves to that machine. Drag the map: the bubble stays on its machine. Dragging works from on top of the bubble too.
4. Press ✕. The bubble closes and the map doesn't move. Open it again and tap an empty part of the floor: the same.
5. Hide the top panel and tap a badge: the bubble is the same size as before.
6. Search `bench`. Other badges fade and lose their names. Pick a result from the list, which holds this level's matches: that machine's bubble opens. **View equipment** opens its page, and going back shows the bubble again.
7. In the admin's **Equipment** page, give that machine a picture (`docs/EQUIPMENT_PHOTOS_TESTING.md` there). Leave the tab and come back, or tap **Refresh**: the bubble shows the picture. Remove it again: the drawing is back.
8. Repeat steps 2 to 4 on a small phone (or a 360×640 screen). The bubble is lower and drops the exercises, but the name, **View equipment** and ✕ are always there.
9. With two fingers, turn the map, then tap a badge: the bubble still fits under the top panel.
10. Tap **All**. The levels lie on top of each other in gray, with a gray dot for each machine, also when you zoom in. Tap a dot: that machine gets its colored badge, and its bubble opens. Tap another one, then close it with ✕: the map stays where it is. The list now holds every level's machines: pick one on Level 5, and its bubble opens in the overview. Tap **Level 1**: colors, room names and badges are back.
11. In the profile's settings, open **Display** and switch **Appearance mode** to **Dark**, then open a bubble: the card is dark, everything on it is easy to read, and the picture keeps its pale background. Do the same with a **Custom theme** and another accent color.
12. Open the bubbles of machines of different types that have no staff picture, for example a treadmill, a recumbent bike, a leg extension, a functional trainer, a dumbbell rack, a plyo box and a massage chair. Each shows a drawing of its own type, sharp and not cut off.

## Automated checks

`npm test -- __tests__/equipment-kind.test.ts __tests__/machine-bubble.test.tsx __tests__/indoor-map-view.test.tsx __tests__/indoor-map.test.ts __tests__/equipment-tab.test.tsx __tests__/map-panels.test.ts`

- Every machine name placed in the gym gets a sensible kind and the drawing of its own type; unknown names get the plain weight stack and a drawing of their kind.
- Every drawing is SVG the app's library can draw, in the set's colors only and with no loose text between the shapes.
- The bubble's contents, its size limits, the drawing when there's no picture or it fails to load, and readable text in light, dark and custom accents.
- The overview: gray dots at any zoom, a bubble on any level, closing it, and a view of its own.
- Opening, switching and closing (✕ and a tap on the map), and the view staying put after closing.
- The camera math (`centreShowing`): flat, tilted and turned.

## Changing the icons and drawings

The badges' icons are SVG code in `constants/equipmentIcons.ts`. The map needs PNGs, so after changing an icon or a color run `node scripts/render-equipment-icons.mjs` (uses an installed Chrome) and commit `assets/equipment/`.

The bubble's drawings are SVG code in `constants/equipmentPictures.ts` and need no rendering. To add one:

1. Add it to `PICTURES`. Its key is also what screen readers say ("Drawing of a recumbent bike"), so use plain words. Build it from the helpers at the top of the file on the 120 x 90 canvas, with its moving parts where they are at the start of a rep and as wide or slim as the real machine, not stretched to fill the canvas. Pick the view that shows best what it is: the side, facing right, for cardio; the front for cable columns, shelves and machines you know by their two arms (both stand on y = 80); the front corner for the rest. A drawing from the front corner starts with `floor3` and uses the helpers that end in 3, which take x (right), y (down, the floor is 79) and z (towards you). The bubble shows it at 104 x 78, so draw only what tells the machine apart, without text or logos.
2. Give the machine's name a rule in `utils/equipmentPicture.ts`. The first match wins.
3. Add the drawing and the name to the lists in `__tests__/equipment-kind.test.ts`.

## Platform status

- Android: passed on 2026-12-30 on the Pixel 8 Pro emulator, with the gym's real machine layout, except for the parts below. For step 12, the bubbles of 15 machines were opened, and the 142 drawings of that day were compared with how Chrome draws them, without a visible difference. After that 130 of them were redrawn, most from a new angle, and eight were added; those have only been looked at in Chrome. The picture for step 7 was uploaded through the backend's API, not the admin page.
  - Not repeated: dragging the map under an open bubble (step 3) and hiding the top panel (step 5). Both passed on 2026-12-25, with the old drawings.
  - Not run: two-finger gestures, which adb can't do. Zooming was done with double taps, and a turned map (step 9) was only checked on 2026-12-25, with a fixed heading.
- iOS: pending.

## Known limits

- In **All**, the bubble doesn't say which level its machine is on. The list does.
- A machine marked **Out of order** gets a gray badge with a wrench, but the numbered copies staff place on the floor map always report "No live status", so they never show it. The map had this limit before too.
