# Machine placement on the building map, and Moved / Missing reports

Admins place numbered copies of machines on the real building's floors in the admin Floor Map and click **Save changes**; the app's building (Mapbox) map then shows them there. Members can report a machine as **Moved** or **Missing** from the report-issue screen.

## Before deploying (Neon and prod)

The backend must run `migrations/20261201_issue_severity_map_reports.sql`. Without it, Moved/Missing reports fail with a 500 (Hibernate's old check constraint only allows the first two severities). To check whether it's needed:

```sql
SELECT conname FROM pg_constraint WHERE conrelid = 'equipment_issue_reports'::regclass AND contype = 'c';
```

On first start after deploy, `VenueFloorsInitializer` creates the five building floors (log line `Created 5 UREC building floors`). A database seeded before Level 2 existed gets just Level 2 on the next start (`Created 1 UREC building floors`). It doesn't move or create machines.

## The real gym's layout on Neon (since 2026-12-11)

Neon now holds the UREC gym's machine layout: 228 numbered copies on Levels 1, 2, 4 and 5 (Level 3 has no machines), drafted from walkthrough videos, plus 26 machine types added for it (ids 96 to 121, such as Curved Treadmill, Adjustable Bench and Smith Machine) with their exercise links. Positions are approximate: drag them into place on the Floor Map.

To see it:

1. Check out `feature/admin-map-placement` in the backend, admin and app. `main` has no map code; it only lists the new machines.
2. Run the backend against Neon (the database values in your `.env`). A local copy of Neon made before 2026-12-11 doesn't have the layout, so refresh it first.
3. Admin: run it locally (it uses `localhost:8080`) and open **Floor Map**.
4. App (emulator or phone build): it talks to the backend on your computer's port 8080 unless `EXPO_PUBLIC_BACKEND_ORIGIN` is set. Leave that unset, since the deployed backend runs `main`. The building map needs `EXPO_PUBLIC_MAPBOX_TOKEN` in `.env.local`.

Good to know:

- **Save changes** on the Floor Map writes to Neon for everyone, and replaces all of that floor's copies.
- "Restored your unsaved changes on …" in the admin means an old draft from your browser is laid over the shared layout. **Discard** drops it.
- Moved/Missing reports from the app need the migration above on Neon; nobody has checked whether Neon has it yet.
- The deployed app shows the layout only after this branch is merged and deployed.

## Automated

```bash
npm test -- indoor-map report-issue
```

`indoor-map.test.ts`: a saved spot (20 px per metre) lands on its floor; illustrative, unknown or missing floors and missing x/y fall back to the grid. `report-issue.test.tsx`: both new options are offered and sent as `MOVED` / `MISSING`.

If `constants/indoorVenue.ts` changes, regenerate the backend copy: `npx sucrase-node scripts/export-venue-floors.ts ../urec-live-backend/src/main/resources/venue/urec-floors.json`.

## Manual (local map demo)

1. Delete `~/.urec-live/map-demo.mv.db`, then `./runall.sh --map-demo` from the workspace root, and start the admin.
2. Admin: sign in as `mapadmin` / `MapDemo2026!`, open **Floor Map**. Expect Levels 1 to 5 with named rooms and 160 machines under **Equipment catalog**.
3. On Level 1, drag a machine into **Fitness**, then click **Save changes**. Expect "Changes saved"; reload the page and its copy (#1) is still there.
4. App (emulator, with `EXPO_PUBLIC_MAPBOX_TOKEN`): sign in as `mapmember`, open the Equipment tab (or leave and reopen it). Expect that copy on Level 1 where you dropped it.
5. App: open that machine, **Report a problem** → **Moved — not where the map shows**, write where it is, send. Admin **Equipment Issues** shows it with a **Moved** chip.

## Copies and drafts (how the Floor Map places machines)

Every database machine is a type in the Floor Map's **Equipment catalog**, and admins place as many numbered copies of it as they like ("Leg Curl Machine 1 #1", "#2", …), like a dress-up game. The copies are rows in `equipment_placements` (type, number, floor, spot); the machine rows never change. A copy's number is unique for its machine across all floors. Copies aren't real machines: they show "No live status" in a neutral blue-grey, and opening one opens the machine it copies. Everyone's app shows the copies; a machine with no copies isn't on the map.

While an admin edits a floor, their changes are a **draft** kept in their browser (localStorage, one per floor), so a reload, a closed tab or switching floors keeps them. **Save changes** writes the floor's whole list of copies to the database and deletes the draft; **Discard** deletes the draft and shows the database's copies again. Room edits aren't drafted.

`ddl-auto=update` creates `equipment_placements` on first start (Neon included); backends without this change ignore it.

Automated: `npm test -- equipment-tab map-modal exercise-machines notice-saved-data machineStatus`. The Equipment tab lists the floor plans' machines (the copies, or every machine on the backend's no-floors "Gym Floor") and never calls the machine list. **View equipment** on a copy opens the machine it copies (`typeId`). A workout's machine list offers the map button for a machine with a copy on a floor, and the map opens on the floor of its first copy with that copy highlighted. "No live status" has its own blue-grey colour. The backend and admin repos test the saves, the 409 and the drafts.

Manual (`./runall.sh --map-demo`, admin signed in as `mapadmin` / `MapDemo2026!`):

1. Admin **Floor Map**: every machine is under **Equipment catalog**, and the floors have no copies yet.
2. Drag a machine from the catalog onto Level 3, twice. Expect two blue-grey markers, named "<machine> #1" and "#2" on hover, the machine still in the catalog, and "Unsaved changes" with **Discard** next to **Save changes**.
3. Click the machine in the catalog. It's highlighted, and the sidebar says "Click the floor to add … · Esc to stop". Click the floor twice: #3 and #4. Drag the map to pan: no copy is added. Press Esc: clicks no longer add copies.
4. Click a copy: it gets a purple outline. Press Ctrl+D (⌘D on a Mac): a copy appears next to it, with the next free number. Press Delete: the selected copy goes. Drag another copy onto the catalog: it goes too. Hover a copy and click its ×: gone.
5. Press Ctrl+Z (⌘Z on a Mac) twice, then click **Undo** once. The last three changes from step 4 come back in reverse order. A drag counts as one step, however far it went.
6. Reload the page. Expect "Restored your unsaved changes on Level 3", the copies where you left them and **Save changes** enabled (Undo starts fresh).
7. Switch to Level 4 without saving: no prompt. Add a copy of the same machine: it takes the next number not used on Level 3's draft. Switch back to Level 3: its draft is still there.
8. On Level 3, click **Save changes**. Expect "Changes saved", and "Unsaved changes" goes away. Reload: no "Restored" message, and the copies are there (from the database now).
9. On Level 4, click **Discard**, then **Discard changes** in the dialog. The copy goes; reload: nothing restored.
10. Remove a saved copy with Delete and save: it's gone after a reload. Remove copy #2 of a machine and add a new copy of it: it takes #2 again. Remove every copy on a floor and save: the floor is empty.
11. Undo back to the saved state: "Unsaved changes" goes away, and a reload restores nothing.
12. App (`mapmember`), Equipment tab: one blue-grey marker per saved copy where you placed it, the copies by name ("#n") in the list, and no machine you didn't copy. Tap a copy, then **View equipment**: the page of the machine it copies. A workout's machine list shows the map button for a machine with copies, and the map opens on the floor of its first copy.
13. Restart the backend: the saved copies are still there.
