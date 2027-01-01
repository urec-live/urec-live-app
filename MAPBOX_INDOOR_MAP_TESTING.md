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
  - Switching floors fits the camera to a square around that floor, its side the floor's longer side. That opens each floor at the zoom the north-up map had (the longer side across the screen's width), with street and campus around the building, and that zoom is as far out as you can go on that floor. Level 5 is smaller, because it has only the east wing.
  - Each floor remembers where you left it: go back to a floor you panned or zoomed on and it shows the same spot at the same zoom, not the opening view. Rotation isn't per floor; it stays as you last set it. Only your own pans, pinches, double taps and twists count (with the glide after a fling), not fits or focusing a machine, and a floor you never moved opens fitted. The memory lasts until the app is closed.
  - A floor button clears the selected machine, as the backend floor tabs do.
  - **All**, before Level 1, is an overview: every level at once as gray, see-through floors on top of each other, with a gray dot for each machine however far you zoom in. It remembers its own view, as a floor does. The machine you tap gets its colored badge and its bubble there.
  - On a level, the list (and search results) holds that level's machines. In **All** it holds every machine, also the ones without a spot on the map, and picking one keeps the overview.
- **Map**: Mapbox Standard basemap with its own 3D buildings hidden.
  - It starts turned 90° clockwise from north-up (west at the top, north on the right), the way members face when they walk in. Two-finger twisting always rotates it, and later floor switches and focuses keep your rotation.
  - It stays on the building: you can't zoom out past the floor's opening view, and panning stops with the building still in view (zooming all the way out brings you back to the opening view).
  - Two switches sit in the top panel, at the right end of the floor row: **3D** and a dumbbell (**Machines**). They're outside the scrolling floor buttons, so they stay in view, and changing floors keeps their state. They hide and come back with the panel:
  - **3D** (on by default): the floor is tilted about 50°, closed rooms (studios, lockers, restrooms, stairs, the pool…) are shaded a little darker instead of walled in, and open floor (Fitness, courts, the track, open-to-below, the Welcome Desk) isn't shaded. Two-finger tilt works. Turn it off for the flat 2D view. Machines look the same in both: dots when zoomed out, then round icon badges, then badges with names. Ones that don't match a search fade.
  - **Machines** (on by default): turn it off to hide every machine and see the bare floor. Search, the list and the selected machine's bubble keep working.
- Tapping a machine opens a bubble on it with its details. The badges and the bubble have their own guide, `docs/EQUIPMENT_BUBBLE_TESTING.md`. Rooms aren't tappable in this mode, and backend "places" aren't listed.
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

1. Open **Explore**. Behind the panels you see the Mapbox basemap with the UREC building and its Level 1 rooms, turned so west is at the top (the building runs top to bottom) and tilted in 3D: Fitness on the east side, the pool on the west, lockers between them. There are no walls: the closed rooms are shaded darker than the open Fitness floor, and machines are colored dots. The floor sits between the top panel and the sheet's title bar at the zoom the north-up map used to open at: the building's long side is about as long as the screen is wide, so street and campus show beyond both ends and along both sides. The Mapbox logo and ⓘ sit just above the title bar. Nothing floats on the map: the floor row ends in the **3D** and dumbbell switches, both filled green (on).
2. The floor row shows **Level 1** to **Level 5** on one line, each with its number of machines. Level 3 shows 0, and the five numbers add up to the gym's machine count. On Level 1 the dots sit in tidy rows in both Fitness rooms, and none are on the central stairs or the partition. The Fitness area isn't shaded. With the list open, every row is a machine on this level and says "Level 1".
   - Tap **Level 2**. The whole building again: the pool's open-to-below area in the west block, the studios along the north wall, machines in rows on Fitness north and south of the central stairs, and Mats #1 and #2 in the east wing.
   - Tap **Level 3**. The map moves to the whole building: the four courts in the west block (not shaded) and the east wing beyond the stair strip, with Lockers, restrooms, the offices and the Welcome Desk. There are no machines on this floor.
   - Tap **Level 4**. The running track loops around the open courts and around Fitness in the east wing. The machines stand in rows inside the track, between the elevator core and the open-to-below box.
   - Tap **Level 5**. The map zooms in on the east wing only. Machines stand in Fitness, west of the Mind & Body Studio.
   - Tap **All**. The whole building with every level in gray, without room names, and a gray dot for each machine, also close up and with **3D** off. The list holds every level's machines, each row naming its level. Tap a dot: its colored badge and bubble open. Tap **Level 1**: that level is back in color.
   - Switching floors, the building doesn't jump: the courts on Levels 3 and 4 sit where the pool and Fitness are on Level 1, and the elevators line up.
3. Pinch to zoom: room names appear from about street-block zoom and sit on the floor. Tilt with two fingers. Pinch out: it doesn't zoom out any further than the view the floor opened at (zoom in first, then pinch out to check it stops there). Pan hard in every direction: the map stops with part of the building still on screen.
4. Tap a machine. Its badge grows, the map focuses on it and a bubble opens above it. **View equipment** opens the machine page. Close the bubble with ✕ or a tap on empty floor: the map stays where it is.
5. Search `bench` (or filter by availability). Non-matching machines fade, and each floor button's count drops to that floor's matches. Tapping a faded one still opens it. Tap **All** and pick a result on another floor in the list: its bubble opens in the overview. Then tap its floor's button: the bubble closes and that floor fits (or shows where you left it, step 7).
6. Twist the map with two fingers. Tap a machine: the focus keeps your rotation. Close the bubble and tap another floor: that floor fits with your rotation too. There is no Rotate button and no compass.
7. Floor memory (start on a fresh launch, so no floor has been moved yet):
   - On **Level 1**, zoom in on one corner (say the pool) and pan a little. Tap **Level 4**: it opens fitted. Zoom in on part of the track there.
   - Tap **Level 1**: it comes back zoomed in on the pool, not the whole floor. Tap **Level 4**: back on the track. Tap **Level 3** (never moved): it opens fitted.
   - Double-tap to zoom in on Level 1, switch away and back: it comes back at that zoom.
   - Fling the map on Level 1 and tap **Level 3** while it's still gliding. Level 3 opens fitted (the glide doesn't carry over), and Level 1 comes back about where the glide was cut off.
   - On a remembered floor, turn **3D** off and on: the spot stays and only the tilt changes. Hide and show the top panel: the map doesn't move.
   - Tap a machine and close its bubble: that view is now the floor's spot. Switch floors and back, and it's still there.
   - Then tap a floor you never moved. It fits between the panels exactly as on a fresh launch (not squeezed into a smaller band).
   - Close the app fully and reopen it: every floor opens fitted again.
8. Tap **3D** to turn it off. The map goes flat and top-down and the room shading goes. Machines look the same. Tilting does nothing. Tap a machine and repeat step 5 here. Tap **3D** again and the tilted view comes back.
9. Tap the dumbbell (**Machines**) to turn it off (it turns white with a green outline). Every machine disappears and the room shading stays, in 3D and in 2D. Pick a machine from the list: the map still focuses on it. Tap the dumbbell again and the machines come back.
10. With **3D** off, swipe the floor buttons sideways: **3D** and the dumbbell don't move. Tap **Level 4**, then **Level 1**: 3D stays off, and the dumbbell keeps its state.
11. Hide and show the top panel: a floor you haven't moved follows the freed space (one you have stays put), and the switches go and come back with the panel.
12. Live status: on a gym with no floor plans (so the map shows the machines themselves, not numbered copies), mark a machine **Out of order** in admin. Its badge turns gray with a wrench and the map doesn't move. (Badge colors show the type of training, not whether a machine is in use.)
13. Remove `EXPO_PUBLIC_MAPBOX_TOKEN` from `.env.local` and restart Metro with `--clear`. The tab goes back to the SVG floor map, with no 3D or dumbbell switch.

Check on a mid-range Android phone that panning in 3D stays smooth. If the shading is too strong or too faint, change the `indoor-shade` layer's opacity in `components/equipment/IndoorMap.tsx`.

## Automated checks

- `npm test -- __tests__/indoor-map.test.ts __tests__/indoor-map-view.test.tsx __tests__/equipment-tab.test.tsx`:
  - Venue data: Levels 1 to 5, unique ids, one default floor, rooms on every floor and inside its outline, Level 5 without the roof, Level 2 without the canopy bump. Fitness zones are only on Levels 1, 2, 4 and 5, inside the Fitness rooms, and clear of every other room (stairs, partition, voids, studio).
  - Placement: 0/1/95/160 machines inside a zone on their own floor, at least 1.5 m apart, spread over Levels 1, 2, 4 and 5 (none on Level 3), grouped and deterministic.
  - Camera math (`centreShowing`): where a point lands on the screen, flat, tilted and turned.
  - Camera (`@rnmapbox/maps` mocked): starts at heading 270 with no heading on later fits (they keep the member's rotation), rotation isn't turned off, there's no Rotate switch, `maxBounds` is a square around the floor, as tall as the screen at the opening zoom plus a tenth, the same object on every render. Each floor's fit is a square around it (its longer side each way, same centre), and the minimum zoom is the zoom at which that side spans the screen width minus the padding, so the opening view is the furthest out. A smaller floor (Level 5) opens closer than a bigger one (Level 4).
  - Layers (the `is3d`/`showMachines` props): 3D has no walls and closed rooms shaded (open floor, Fitness included, excluded); **3D** off gives pitch 0 and no shading, with the same badges; **Machines** off removes the machines but keeps the shading.
  - Overview (`showAllFloors`): every floor in gray, plain gray dots at any zoom, a bubble on any level, and a saved view of its own.
  - Floors (`@rnmapbox/maps` mocked): the camera fits the shown floor and every layer filters on it; a selected machine on another floor doesn't move the camera.
  - Floor memory (`@rnmapbox/maps` mocked, `CameraGestureObserver` events sent by hand): a floor's centre and zoom from user interaction (a gesture and the fling or zoom animation it starts) come back on return, as a centre stop with no padding and no heading, and its minimum zoom stays; each floor keeps its own; turning 3D off keeps the spot; a panel change doesn't re-apply it; the app's own moves (the opening fit, a floor's fit) aren't saved; a fling still gliding when another floor is tapped stays with the floor it started on; after the map comes to rest, a new gesture belongs to the floor now shown, even if switching didn't move the camera; a selection gets its focus, and closing its bubble keeps that view as the floor's spot.
  - The tab in Mapbox mode: Level 1 by default, no backend floors, the five floor buttons, a floor button switches the map and clears the selection, per-floor counts follow a search, the list holds the chosen level's machines, and a pick in **All** keeps the overview. The **3D** and **Machines** switches are in the top panel, start on, reach the map and keep their state across a floor change; without a token there are none.
- Full suite: `npm run lint`, `npx tsc --noEmit`, `npm test -- --runInBand`.

## Platform status

The older entries below describe the boxes and the card that the badges and the bubble replaced; for those see `docs/EQUIPMENT_BUBBLE_TESTING.md`.

- Android (**All** and the new bubble drawings, branch `feature/equipment-map-card`): checked on 2026-12-30 with the Pixel_8_Pro emulator and a demo database holding the gym's real machine layout. **All** showed every level in gray with a gray dot for each machine, also close up. A tapped machine got its colored badge and its bubble, on the map and from the list (machines on Levels 1, 2, 4 and 5). Closing the bubble left the map where it was, and **Level 1** came back in color. The bubble's own results are in `docs/EQUIPMENT_BUBBLE_TESTING.md`.
- Android (floor memory, branch `feature/map-improvements`): checked on 2026-12-17 with the Pixel_8_Pro emulator and the 2026-12-14 dev build (no rebuild: `CameraGestureObserver` ships in `@rnmapbox/maps` 10.3.19), using saved data with the backend off.
  - Checked: Level 1 zoomed in by double tap and panned, Level 3 opened fitted, and Level 1 came back to the same view, identical in screenshots. Tapping a box focused it, and closing the card went back to the saved view, identical again. Level 3's fit after all that matched the earlier one pixel for pixel, so the restored view doesn't double the insets. A fling cut off by tapping Level 3 left Level 3 at its fit, and Level 1 came back where the fling had taken it. **3D** off kept the spot, flat.
  - Not run: pinch and twist (adb can't do two-finger gestures), the panel hide/show step, and a full app restart.
- Android (map improvements, branch `feature/map-improvements`): partly checked on 2026-12-14 with the Pixel_8_Pro emulator, using saved data with the backend off.
  - Checked: Levels 1, 3 and 5 opened turned (west at the top) at the old opening zoom, with the streets around the building. Level 1 matched the pre-branch view, turned. Panning hard stopped with the building still on screen. 3D and the dumbbell stayed put while the floor buttons scrolled.
  - Found and fixed: the building's own outline as `maxBounds` had forced a close-up of a few rooms on every floor.
  - Not run: pinch, two-finger rotation, 2D, focusing a machine, and live status.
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
