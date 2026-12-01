# Machine placement on the building map, and Moved / Missing reports

Admins place machines on the real building's floors in the admin Floor Map and click **Save changes**; the app's building (Mapbox) map then shows them there. Members can report a machine as **Moved** or **Missing** from the report-issue screen.

## Before deploying (Neon and prod)

The backend must run `migrations/20261201_issue_severity_map_reports.sql`. Without it, Moved/Missing reports fail with a 500 (Hibernate's old check constraint only allows the first two severities). To check whether it's needed:

```sql
SELECT conname FROM pg_constraint WHERE conrelid = 'equipment_issue_reports'::regclass AND contype = 'c';
```

On first start after deploy, `VenueFloorsInitializer` creates the four building floors (log line `Created 4 UREC building floors`). It doesn't move or create machines.

## Automated

```bash
npm test -- indoor-map report-issue
```

`indoor-map.test.ts`: a saved spot (20 px per metre) lands on its floor; illustrative, unknown or missing floors and missing x/y fall back to the grid. `report-issue.test.tsx`: both new options are offered and sent as `MOVED` / `MISSING`.

If `constants/indoorVenue.ts` changes, regenerate the backend copy: `npx sucrase-node scripts/export-venue-floors.ts ../urec-live-backend/src/main/resources/venue/urec-floors.json`.

## Manual (local map demo)

1. Delete `~/.urec-live/map-demo.mv.db`, then `./runall.sh --map-demo` from the workspace root, and start the admin.
2. Admin: sign in as `mapadmin` / `MapDemo2026!`, open **Floor Map**. Expect Level 1, 3, 4 and 5 with named rooms and 160 machines under **Unassigned Equipment**.
3. On Level 1, drag a machine into **Fitness**, then click **Save changes**. Expect "Changes saved"; reload the page and it's still there.
4. App (emulator, with `EXPO_PUBLIC_MAPBOX_TOKEN`): sign in as `mapmember`, open the Equipment tab (or leave and reopen it). Expect that machine on Level 1 where you dropped it.
5. App: open that machine, **Report a problem** → **Moved — not where the map shows**, write where it is, send. Admin **Equipment Issues** shows it with a **Moved** chip.
