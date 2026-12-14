# Equipment tab: Mapbox indoor map (Levels 1 to 5)

When a Mapbox token is configured, the Equipment tab draws the real UREC building with Mapbox instead of the backend's illustrative SVG floors:

- **Floor data**: `constants/indoorVenue.ts` holds four floors in Mapbox's custom indoor schema (facility > structure > floor > room, each room with a `floor_id`; see https://docs.mapbox.com/help/dive-deeper/indoor-mapping/). It is an illustrative trace, not a survey.
  - The outlines come from OpenStreetMap: the main block (way 1051865705), the stair and elevator strip (1051865707) and the east wing (1051865706), which is turned about 9°.
  - **Level 1** (main block and strip): the rooms were traced from its wayfinding sign: Fitness north and south, pool, two locker rooms, restrooms, wet classroom, stairs, elevator and staff rooms. The sign photo was taken at an angle, so the trace is stretched (×1.09 east–west, ×1.25 north–south) onto the OSM outline. That way the floors line up when you switch between them.
  - **Levels 2, 3, 4 and 5** were traced from each level's evacuation plan, fitted to the OSM outline, and named from the level's directory sign.
    - Level 2: the pool below is open to this floor; Cycling Studio, Group Fitness Studio, restrooms and Fitness Assessment along the north; Fitness (with the central stairs and partition, as on Level 1); Mats #1 and Mats #2 in the east wing. Its east wall runs straight, without the wing's canopy bump.
    - Level 3: the four courts (Gym), Lockers, restrooms, University Recreation Offices, Welcome Desk, Demo Kitchen, stairs and elevator.
    - Level 4: the running track around the open courts and around Fitness in the east wing, open-to-below areas and a terrace.
    - Level 5: the east wing only (the main block below it is roof), with Fitness, the Mind & Body Studio and open-to-below areas.
  - There is no reference image for **Level 2**, so it has no tab.
- **Equipment**: no machine has a real position yet, so `utils/indoorPlacement.ts` lays every machine of the gym out in rows across the Fitness areas of **Levels 1, 2, 4 and 5**. Each floor gets a share by area: with 160 machines that is 62, 76, 15 and 7. Machines are grouped by their first muscle group (A–Z, ungrouped last), then sorted by name, and the groups run on from Level 1 to Level 2, 4 and 5. Level 3 (courts, offices) and the Mind & Body Studio get none. The spacing shrinks to fit any count. In the turned east wing the rows stay north-up. Backend `floorX`/`floorY` values are ignored in this mode.
- **Floors**: Mapbox's experimental indoor floor selector isn't exposed by `@rnmapbox/maps`. So the floor buttons in the top panel's floor row (**Level 1**, **Level 3**, **Level 4**, **Level 5**, each with its number of matching machines) come from the venue data, and every layer filters on `floor_id`, which is the custom-UI approach Mapbox's indoor docs describe.
  - Switching floors fits the camera to that floor's outline. Level 5 is smaller, because it has only the east wing.
  - A floor button clears the selected machine, as the backend floor tabs do.
  - Picking a machine from the list (or a search result) switches to its floor first.
- **Map**: Mapbox Standard basemap with its own 3D buildings hidden.
  - It starts turned 90° clockwise from north-up (west at the top, north on the right), the way members face when they walk in. Two-finger twisting always rotates it, and later floor switches and focuses keep your rotation.
  - It stays on the building: the camera's centre can't leave the building's outline, and you can't zoom out past z17 (about two building lengths on a phone).
  - Three toggle buttons sit at the top right, under the top panel:
  - **3D** (on by default): the floor is tilted about 50°, walls stand 2.5 m tall (`INDOOR_WALLS`; the two Fitness rooms are open floor, so no wall runs between them), room names float above the walls, and machines are small boxes in the usual status colours. Non-matching boxes fade, and the selected box rises and gets a dark ring on the floor. Two-finger tilt works. Turn it off for the flat 2D view: status-coloured dots that fade when a search doesn't match and get a dark ring when selected.
  - **Machines** (on by default): turn it off to hide every box or dot and see the bare floor. Search, the list and the selected machine's card keep working.
- Tapping a box or dot opens the same card as the list. Rooms aren't tappable in this mode, and backend "places" aren't listed.
- **No token**: the tab is unchanged and shows the SVG floor map (or "Map not available yet").

Not included: navigation or routes, staff placement of machines, Level 2, the Level 5 roof, a stacked multi-floor 3D view, and other gyms. Every gym shows this venue.

## Setup

1. Create a free Mapbox account and copy its **Default public token** (`pk.…`). No secret download token is needed for Android.
2. In this repository, add it to `.env.local` (gitignored) next to your backend origin:
   ```
   EXPO_PUBLIC_MAPBOX_TOKEN=pk.your-token
   ```
3. `@rnmapbox/maps` is native, so rebuild the dev client once: `npm run android` (Windows/Android) or `npm run ios` (macOS, which runs `pod install`). After a token change, restart Metro with `npx expo start --clear`.
4. Start your backend (any database). The map works with gyms that have no floor plans and no machine positions.

## Manual test

1. Open **Equipment**. Behind the panels you see the Mapbox basemap with the UREC building and its Level 1 rooms, turned so west is at the top (the building runs top to bottom) and tilted in 3D: Fitness on the east side, the pool on the west, lockers between them. Walls stand up, and machines are boxes. The floor fits between the top panel and the sheet's title bar. The Mapbox logo and ⓘ sit just above the title bar, and the **3D** (on) and **Machines** (on) buttons sit at the top right, under the top panel.
2. The floor row shows **Level 1** to **Level 5** on one line, each with its number of machines. Level 3 shows 0, and the five numbers add up to the gym's machine count. On Level 1 the boxes sit in tidy rows in both Fitness rooms, and none are on the central stairs or the partition. No wall runs across the middle of the Fitness area. With the list open, each machine's row names its floor ("Level 1", "Level 2", "Level 4" or "Level 5"), not "Location not mapped".
   - Tap **Level 2**. The whole building again: the pool's open-to-below area in the west block, the studios along the north wall, machines in rows on Fitness north and south of the central stairs, and Mats #1 and #2 in the east wing.
   - Tap **Level 3**. The map moves to the whole building: the four courts in the west block (no walls around them) and the east wing beyond the stair strip, with Lockers, restrooms, the offices and the Welcome Desk. There are no machines on this floor.
   - Tap **Level 4**. The running track loops around the open courts and around Fitness in the east wing. The machines stand in rows inside the track, between the elevator core and the open-to-below box.
   - Tap **Level 5**. The map zooms in on the east wing only. Machines stand in Fitness, west of the Mind & Body Studio.
   - Switching floors, the building doesn't jump: the courts on Levels 3 and 4 sit where the pool and Fitness are on Level 1, and the elevators line up.
3. Pinch to zoom: room names appear from about street-block zoom and float above the walls. Tilt with two fingers. Pinch out as far as it goes: the whole building stays on screen, with only a little street around it. Pan hard in every direction: the building never leaves the view.
4. Tap a box. It rises, gets a dark ring on the floor, the map focuses on it in the uncovered band, and its card shows in the closed sheet. **View equipment** opens the machine page. Close the card with ✕ and the same tilted view of the whole floor comes back, without zooming far out.
5. Search `bench` (or filter by availability). Non-matching boxes fade, and each floor button's count drops to that floor's matches. Tapping a faded box still opens it. Tap a result on another floor in the list: the map switches to that floor and focuses on it. Then tap another floor's button: the card closes and that floor fits.
6. Twist the map with two fingers. Tap a box: the focus keeps your rotation. Close the card and tap another floor: that floor fits with your rotation too. There is no Rotate button and no compass.
7. Tap **3D** to turn it off. The map goes flat and top-down, the walls disappear, and machines are dots again. Tilting does nothing. Tap a dot and repeat step 5 here. Tap **3D** again and the tilted view comes back.
8. Tap **Machines** to turn it off. Every box disappears and the walls stay. Turn **3D** off: no dots either. Pick a machine from the list: the map still focuses on it. Tap **Machines** again and the dots come back.
9. Hide and show the top panel: the fitted floor and the buttons follow the freed space.
10. Live status: in admin, set a machine to In Use. Its box (or dot) changes colour and the map doesn't move.
11. Remove `EXPO_PUBLIC_MAPBOX_TOKEN` from `.env.local` and restart Metro with `--clear`. The tab goes back to the SVG floor map.

Check on a mid-range Android phone that panning in 3D stays smooth. If walls hide too many machines, lower `WALL_H` in `constants/indoorVenue.ts`.

## Automated checks

- `npm test -- __tests__/indoor-map.test.ts __tests__/indoor-map-view.test.tsx __tests__/equipment-tab.test.tsx`:
  - Venue data: Levels 1 to 5, unique ids, one default floor, rooms on every floor and inside its outline, Level 5 without the roof, Level 2 without the canopy bump. Fitness zones are only on Levels 1, 2, 4 and 5, inside the Fitness rooms, and clear of every other room (stairs, partition, voids, studio).
  - Placement: 0/1/95/160 machines inside a zone on their own floor, at least 1.5 m apart, spread over Levels 1, 2, 4 and 5 (none on Level 3), grouped and deterministic.
  - Walls: one wall-thick quad inside each edge for either winding, every wall inside its own room or its floor's outline, unique ids, walls on every floor, the partition included. There are no walls around open floor (Fitness, courts, the track, voids, the Welcome Desk) or on the machines' floor.
  - Boxes: centred and sized right, no two overlapping on a floor with 160 machines.
  - Camera (`@rnmapbox/maps` mocked): starts at heading 270 with no heading on later fits (they keep the member's rotation), rotation isn't turned off, there's no Rotate switch, `maxBounds` is the building's bounds and the minimum zoom is 17.
  - Toggles: starts in 3D; **3D** off gives pitch 0, no walls and dots; **Machines** off removes the boxes and dots but keeps the walls.
  - Floors (`@rnmapbox/maps` mocked): the camera fits the shown floor and every layer filters on it; a selected machine on another floor doesn't move the camera.
  - The tab in Mapbox mode: Level 1 by default, no backend floors, the five floor buttons, a floor button switches the map and clears the selection, per-floor counts follow a search, and a list pick switches to the machine's floor.
- Full suite: `npm run lint`, `npx tsc --noEmit`, `npm test -- --runInBand`.

## Platform status

- Android (Level 2): passed on 2026-12-09, Pixel_8_Pro emulator, local map-demo backend. On start, the backend added Level 2 to the existing demo database. The floor row read Level 1 63 (one machine an admin had placed), Level 2 75, Level 3 0, Level 4 15, and Level 5 7. Level 2 drew in 3D and 2D: the pool open to below, the studios, machines in rows north and south of the central stairs, and the Mats rooms. iOS pending.
- Android (Levels 3–5 and 3D): passed on 2026-12-01, Pixel_8_Pro emulator, the same dev build, local map-demo backend (160 machines; this map ignores the demo's floor plans).
  - Step 1: all four floors drawn in 3D and in 2D.
  - Step 2: the floor row read Level 1 125, Level 3 0, Level 4 20, Level 5 15. Level 3 showed the courts and the wing, Level 4 the track with boxes inside it, and Level 5 only the wing.
  - Step 4: tapping a Level 5 box showed its card ("Level 5"), and the box rose over a ring.
  - Step 5: searching updated each floor's count. Picking a Level 5 machine from the list while on Level 1 switched to Level 5 and focused on it, with the other boxes faded. Tapping the Level 1 button closed the card.
  - Step 7: 3D off and on.
  - The 3D machine boxes, faded boxes and selection ring had never drawn before this check: their layers sit in a fragment, and `ShapeSource` doesn't pass its id into fragments. They now set `sourceID` themselves.
  - Not run: steps 3, 6 and 8–11.
- Android (2D view, before the toggles): passed on 2026-11-27, Pixel_8_Pro emulator, dev build with `@rnmapbox/maps` 10.3.19 (Maps SDK 11.33; no download token needed), local backend on the Neon dev database (95 machines, no floor plans).
  - Checked steps 1–6: Level 1 on the basemap, 95 dots in both Fitness rooms, tapping a dot, View equipment, closing back to the fit, searching `bench` (12 matches, the rest faded, a list pick centred), and hiding and showing the top panel.
  - Not run: step 7 (admin wasn't started) and step 8 (the no-token fallback, covered by `equipment-tab.test.tsx`).
- iOS: pending (Thanmay). The Podfile got the `@rnmapbox/maps` pre/post-install hooks from the config plugin, but `pod install` and an iOS build haven't run.
