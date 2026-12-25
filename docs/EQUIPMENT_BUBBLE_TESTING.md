# Testing: machine badges and the machine bubble (Equipment map)

Branch `feature/equipment-map-card`, with the same name in the backend and admin repositories.

On the Equipment tab's Mapbox map:

- Every machine is a round **badge** with an icon for its kind, colored by type of training: cardio blue, strength green, free weights orange, functional purple, stretching and recovery teal, storage gray. Zoomed out, badges are plain dots; close up, names appear under them. 2D and 3D use the same badges. The kind is read from the machine's name (`utils/equipmentKind.ts`).
- Tapping one opens a **bubble** pointing at it, with its picture, name, muscle groups, first exercises and **View equipment**. The map zooms in on the machine first.
- The bubble's card takes at most half of the map left between the two panels (top panel open, bottom panel at its title bar), and keeps that size when the top panel is hidden.
- It closes with ✕ or a tap on the map away from any machine. Tapping another machine switches it. After closing, the map stays where it is.
- The picture is the one staff uploaded in the admin site. Without one (or if it can't load) the bubble shows a drawing of that kind of machine, which is a placeholder.

The SVG floor map (no Mapbox token) is unchanged and keeps its card in the bottom panel.

## Setup

- `EXPO_PUBLIC_MAPBOX_TOKEN` in `.env.local` (see `MAPBOX_INDOOR_MAP_TESTING.md`). No new native module, so a dev build that already shows the Mapbox map doesn't need rebuilding.
- A backend whose floors have placed machines. Step 7 also needs this branch's backend and admin, and an admin account. An older backend works too: every bubble then shows its drawing.

## Manual test

1. Open **Equipment**. Machines are small colored dots. Pinch in: at about the size of one room the dots become badges with icons, and closer up the names appear (names that would overlap are left out). Turn **3D** off: same badges on the flat map.
2. Tap a badge. The map moves in, the badge grows, and a bubble opens above it with the picture, name, muscle groups, exercises, **View equipment** and ✕. It covers no more than half of the map between the panels, and isn't cut off at the top.
3. Tap a badge next to it: the bubble moves to that machine. Drag the map: the bubble stays on its machine. Dragging works from on top of the bubble too.
4. Press ✕. The bubble closes and the map doesn't move. Open it again and tap an empty part of the floor: the same.
5. Hide the top panel and tap a badge: the bubble is the same size as before.
6. Search `bench`. Other badges fade and lose their names. Pick a result on another floor from the list: the map switches floors and opens that machine's bubble. **View equipment** opens its page, and going back shows the bubble again.
7. In the admin's **Equipment** page, give that machine a picture (`docs/EQUIPMENT_PHOTOS_TESTING.md` there). Leave the Equipment tab and come back, or tap **Refresh**: the bubble shows the picture. Remove it again: the drawing is back.
8. Repeat steps 2 to 4 on a small phone (or a 360×640 screen). The bubble is lower and drops the exercises, but the name, **View equipment** and ✕ are always there.
9. With two fingers, turn the map, then tap a badge: the bubble still fits under the top panel.

## Automated checks

`npm test -- __tests__/equipment-kind.test.ts __tests__/machine-bubble.test.tsx __tests__/indoor-map-view.test.tsx __tests__/indoor-map.test.ts __tests__/equipment-tab.test.tsx __tests__/map-panels.test.ts`

- Every machine name placed in the gym gets a sensible kind; unknown names get the plain weight stack.
- The bubble's contents, its size limits, and the drawing when there's no picture or it fails to load.
- Opening, switching and closing (✕ and a tap on the map), and the view staying put after closing.
- The camera math (`centreShowing`): flat, tilted and turned.

## Changing the icons

The icons and drawings are SVG code in `constants/equipmentDrawings.ts`. The map needs PNGs, so after changing an icon or a color run `node scripts/render-equipment-icons.mjs` (uses an installed Chrome) and commit `assets/equipment/`. The drawings in the bubble need no rendering.

## Platform status

- Android: steps 1 to 8 passed on 2026-12-25 on the Pixel 8 Pro emulator. Step 9's rotation was checked with a fixed heading only, since adb can't do two-finger gestures.
- iOS: pending.

## Known limits

- A machine marked **Out of order** gets a gray badge with a wrench, but the numbered copies staff place on the floor map always report "No live status", so they never show it. The map had this limit before too.
