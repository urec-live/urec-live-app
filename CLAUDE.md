## Shared team workflow

Read `docs/TEAM_WORKFLOW.md` before making changes. It defines shared setup, platform ownership, verification, and handoff rules. Verify architecture claims against source and keep work within the current task.

# CLAUDE.md — UREC Live Mobile App

## Project overview

This repository is the Expo/React Native member client for UREC Live.

| Area | Technology |
| --- | --- |
| Framework | React Native 0.81.5, Expo 54 |
| Language | TypeScript |
| Routing | expo-router |
| State | React Context |
| HTTP/auth | Axios with JWT request/refresh interceptors |
| Real time | STOMP over SockJS |
| QR scanning | expo-camera |

The native `ios/` and `android/` projects are generated locally and ignored by Git. Do not leave required native behavior only in those folders; persist it through app configuration, plugins, or a repeatable integration step.

## Implemented routes and flows

- Auth: `app/(auth)/login.tsx`.
- Tabs: home, equipment, workout, history, and profile.
- Workout drill-down: strength/cardio/pilates → muscle groups → compatible equipment.
- Supporting routes: QR scan, machine detail, workout summary, workout-plan editor, progress detail, help request, demo player, and chatbot UI.
- Equipment list and workout screens receive machine changes from `/topic/machines`.
- `MapModal` and `FloorMap` show backend floor-plan data from equipment and workout flows.
- Session persistence includes sets/reps/weight, notes, history, stats, streaks, weekly activity, personal records, and weight progression.
- Weekly plans use `PlanContext` and `planAPI.ts`.
- Help requests use `HelpRequestContext`, five-second foreground polling while open, cancellation/completion actions, status feedback, and placeholder demo media.
- Chat: community chat (`app/chat/community.tsx`, from the League tab) and DMs (`app/chat/dm/`), with photos, GIFs, stickers, reactions, delete and report (see Chat below).

## Project structure

```text
app/                         # expo-router screens
components/                  # workout, progress, map, and help-request UI
contexts/
  AuthContext.tsx
  WorkoutContext.tsx
  PlanContext.tsx
  HelpRequestContext.tsx
services/
  authAPI.ts                 # shared Axios client and JWT refresh; reports to backendStatus
  backendStatus.ts           # whether requests reach the backend (feeds the unreachable notice)
  resourceCache.ts           # saved copies of backend data (memory + AsyncStorage)
  cachedResources.ts         # cache keys, freshness, shared fetchers
  machineAPI.ts
  sessionAPI.ts
  planAPI.ts
  helpRequestAPI.ts
  chatAPI.ts                 # AI chatbot (no backend endpoint yet)
  messagingAPI.ts            # community chat + DMs: history pages, photo upload, reactions, delete, report
  klipyAPI.ts                # GIF/sticker search through the backend
  websocketService.ts
  networkConfig.ts
hooks/
  useCachedResource.ts       # saved copy first, background refresh when stale
  useLiveMachineUpdates.ts   # live machine updates from sign-in (app/_layout.tsx)
  useChatMessages.ts         # one chat room: paged history, live upserts, pending/failed sends
utils/
  workoutSession.ts          # whether ending a session saves it
constants/
  backendStatus.ts           # the unreachable notice's wording and timings
__tests__/                   # Jest tests
```

## API and network configuration

All REST and SockJS origins come from `services/networkConfig.ts`.

- Set `EXPO_PUBLIC_BACKEND_ORIGIN` to an origin such as `http://localhost:8080`; do not include `/api` or `/ws`.
- Web development and iOS Simulator fall back to localhost.
- Android Emulator falls back to `10.0.2.2`.
- A non-local web build falls back to the configured Railway backend.
- Physical devices need an origin reachable from that device.

Do not add personal LAN addresses to source or duplicate base URLs in individual API modules.

`EXPO_PUBLIC_MAPBOX_TOKEN` (a public `pk.` token, in `.env.local`) turns on the Mapbox indoor map in the Equipment tab; without it the tab keeps the SVG floor map.

## Known integration gaps

- `app/chat.tsx` and `services/chatAPI.ts` call `POST /api/chat`, but the checked-out backend has no matching REST endpoint. Treat the chatbot as client UI, not an end-to-end completed feature.
- `machineAPI.getMyEngagement()` calls `GET /api/machines/my-engagement`, which is absent from the checked-out backend and is not currently consumed by a screen.
- Wearable/HealthKit/Google Fit sync, diet/nutrition, push notifications, and equipment reservations are not implemented.
- Native, web, hosted, and provider behavior require separate validation; a passing TypeScript or Jest check is not device proof.

## Coding conventions

- Use TypeScript functional components and hooks.
- Use expo-router file routing; add screens under `app/`.
- Keep HTTP calls in `services/`; components should not call Axios directly.
- Reuse the existing Context pattern instead of adding another global-state library.
- Use platform-specific files or guards for platform-specific behavior.
- Preserve the dynamic network resolver.
- Keep UI styles aligned with existing `StyleSheet.create()` patterns.

### Saved data (how screens load)
- Load backend data with `useCachedResource(key, fetcher, { staleTime, live })` from `hooks/useCachedResource.ts`, not `useEffect` + `useState`. It shows the saved copy at once (also after a restart), fetches only when stale, shares requests between screens, and redraws only when the data changed. `loading` is true only when nothing is saved yet, so that's the only time to show a spinner.
- Keys, freshness and shared fetchers live in `services/cachedResources.ts`. A member's data goes under `cacheKeys.user(username, …)`: it's wiped on sign-out and marked stale when a session is saved.
- Keys starting with `machines`, `machine:` or `floor-plans` are live: `hooks/useLiveMachineUpdates.ts` connects at sign-in and patches them, and they count as fresh only while the socket has stayed connected since the fetch. Apply a check-in/out response with `patchCachedMachine` instead of refetching a list.
- Tab screens stay mounted: call `revalidate()` from `useFocusEffect` to refresh when the tab is reopened.
- Machine and floor-plan keys are per gym (`machines@<gym id>`): the root layout calls `setCacheGymScope(gym?.id)` before the screens build their keys, and a gym switch marks that gym's saved copies stale, since live updates only arrive for the current gym.
- Not everything is saved: the machine page's equipment-issue banner and My Equipment Reports fetch on every focus, so a report the member just filed shows straight away.
- Ending a session with no sets doesn't save it (cardio counts after a minute): `utils/workoutSession.ts`, applied by `WorkoutContext.checkOut()`.

### Backend unreachable notice
- Every API request goes through the one Axios client in `services/authAPI.ts`. Its response interceptor reports to `services/backendStatus.ts` (the bare token-refresh call reports there itself). No answer at all (offline, server down, the 10 s timeout) or a 502/503/504 from Railway's proxy means unreachable; any other answer, error codes included, means reachable. A failure from a request that started before a newer answer is ignored (requests are numbered as they start, not timed, so clock changes don't matter). Nothing extra is sent to check. Chat's STOMP connection doesn't report.
- The refresh has the same 10 s timeout as `api`. A refresh that can't reach the server keeps the member signed in; only a refresh the server refuses signs them out.
- `components/BackendUnreachableNotice.tsx` (root layout, for signed-in and signed-out screens) shows what to try next. It hides itself after 10 s; once it's gone (on its own, closed, or turned into "Connected again" for 3 s), failures don't bring it back for 30 s. **Try again** (`GET /api/auth/test`) stops the 10 s while it checks, and a failed check shows "Still can't reach" for a fresh 10 s. Wording and timings: `constants/backendStatus.ts`. The `useSyncExternalStore` call needs its server snapshot, or the static web export renders every page empty.
- Use `unreachableKind(error)` for other messages about failed requests, with `UNREACHABLE_COPY[kind].short` for alerts. The sign-in screen does, so a server that can't be reached no longer reads as wrong credentials.

### Equipment Issue Reporting
- Members report a machine as "Not working", "Damaged / hard to use", "Moved — not where the map shows" or "Missing — can't find it" with a required 10–1000 character description (`app/report-issue.tsx`, `services/issueAPI.ts`)
- Entry points: machine page, scan result, and the workout tracker header (the tracker hides itself on the form without unmounting, so entered sets survive)
- `WorkoutSession.machineId` holds the machine's QR **code**, so the tracker/scanner open the form with `?code=`; the machine page uses `?id=`
- Profile → My Equipment Reports shows each report's status (Submitted → Seen by staff → Repair on the way → Fixed)
- Members can withdraw their own open report from My Reports ("Reported by mistake? Withdraw", confirmed on the card): `issueAPI.withdrawReport` → `POST /equipment-issues/{id}/withdraw`. A withdrawn report is RESOLVED with `withdrawnAt` set and shows as **Withdrawn**
- `components/MachineIssueBanner.tsx` warns every member when a machine has open reports (no reporter details)
- Errors/success are shown inline, not via `Alert` (Alert buttons don't work on web)

### Chat
- Both screens are thin wrappers around `components/chat/ChatRoom.tsx`, which uses `hooks/useChatMessages.ts`. The list is an inverted `FlatList` (newest at the bottom); scrolling up loads the page before the oldest message (`?before=<id>`, 50 at a time).
- The server re-broadcasts the whole message on every change (new, reaction, delete, staff removal), so the hook replaces by id. An unknown id older than the loaded page is ignored.
- Sends: each gets a `clientId` and shows at once as "Sending…". The echo carrying that `clientId` replaces it; an error on `/user/queue/errors`, a closed socket, or no echo within 10 s marks it failed ("Tap to retry", same `clientId`, so the server never saves it twice). After a reconnect the hook refetches the newest page.
- GIFs and stickers come from KLIPY through the backend (`klipyAPI.ts`; the key never ships in the app). `GifStickerPicker` shows "Powered by KLIPY", which KLIPY's terms require. `expo-image` plays them. A 503 means the server has no `KLIPY_API_KEY`.
- Long press opens `MessageActionsSheet`: the six quick reactions (one per member; tapping yours removes it), then Delete (own) or Report (others'). Reaction chips under a message toggle too. Deleted and staff-removed messages stay as placeholders.
- iOS can't present a modal or alert while another modal is closing, so actions from the sheet run 350 ms after it closes. `ChatRoom` clears that timer on unmount, so backing out within the delay can't pop a dialog over the next screen.
- Photos: the 📷 button (in `ChatComposer`'s `leading` slot) opens `PhotoSourceSheet`. `utils/chatPhotos.ts` picks with `expo-image-picker` (camera permission asked first; the library picker needs none) and resizes with `expo-image-manipulator` to 1600 px, JPEG 0.75. `PhotoPreviewModal` adds an optional caption. The hook uploads (`messagingAPI.uploadPhoto`, multipart, with progress) and then sends `{kind: "IMAGE", content: caption, media: {mediaId}}` on the usual send path. The echo timeout starts only after the upload. Retry uploads again if the upload never finished (or the server answered `INVALID_MEDIA`); otherwise it resends the same `clientId` and `mediaId`. Leaving the room or discarding aborts the upload.
- Photo URLs expire and change on every fetch, so bubbles and `PhotoViewer` load them with `cacheKey: chat-media-<mediaId>`. URLs starting with `/` (the backend's local storage mode) are resolved against `BACKEND_ORIGIN` (`resolveMediaUrl` in `components/chat/chatUtils.ts`). A photo that fails to load shows "Photo unavailable". `expo-image-picker` and `expo-image-manipulator` are native: adding or upgrading them needs a dev-client rebuild.
- Limits mirror the backend in `constants/chat.ts` (500-character messages and captions, 300-character report notes; photos resized to 1600 px before upload).
- Keyboard: `KeyboardAvoidingView` measures itself within its parent, so it needs `keyboardVerticalOffset` = how far down the window the screen starts (the root `SafeAreaView`'s status bar inset, plus any banner above the stack). Android runs edge-to-edge (`edgeToEdgeEnabled`), so the window doesn't shrink for the keyboard either, and there `measureInWindow` leaves the status bar out while the keyboard's position includes it, so the message bar ended up ~one status bar behind the keyboard. `ChatRoom` and `GifStickerPicker` pad by `useKeyboardHeight()` on Android instead; React Native reports that height without the navigation bar, which the root `SafeAreaView` already keeps screens above (the picker's modal isn't inside it, so it adds the bottom inset itself). iOS keeps `KeyboardAvoidingView` with `keyboardVerticalOffset` set to the screen's measured top.

### Equipment tab layout
- The floor map fills the screen (`FloorMap` with `fullScreen`). `components/equipment/MapTopPanel.tsx` (search, filters, floors, status) slides over its top. It's open by default, swipe up or tap its grab bar to hide it, and a pill brings it back. `components/equipment/ResultsSheet.tsx` (list, legend) slides over the bottom. It's closed by default, showing only its title bar and the selected item's card, and you swipe up or tap the title bar to open it. The panels overlay the map and never resize it.
- Drags use react-native-gesture-handler `Pan` gestures and reanimated shared values. Snap rules (follow a flick over 300 dp/s, otherwise the nearer end) are in `utils/mapPanels.ts`. Only the sheet's title area drags it, so the list scrolls freely. The top panel's pan fails on horizontal movement, so the floor tabs still scroll.
- The screen passes `insets={{ top, bottom }}` (how much the panels cover) to `FloorMap` → `MapViewport`, so fit, focus, clamping and the zoom buttons use the uncovered band (`fitCameraWithin`, `clampCameraWithin`, `focusCamera` in `utils/equipmentMap.ts`). `followCamera` decides what happens when the insets change: a fitted or focused view slides along. Once the member pans or zooms, their view stays put, apart from a sliding clamp that closes any gap a closing panel left.
- **Mapbox indoor map** (when `EXPO_PUBLIC_MAPBOX_TOKEN` is set): `components/equipment/IndoorMap.tsx` (`@rnmapbox/maps`, native, Standard style) replaces `FloorMap` and draws Levels 1 to 5 from `constants/indoorVenue.ts`, in Mapbox's custom indoor schema (facility > structure > floor > room with `floor_id`). Outlines are the three OSM ways (main block, stair strip, east wing turned ~9°). Level 1 is the sign trace stretched onto them; Levels 2–5 are traced from the evacuation plans (Level 2's east wall is straight, without the wing's canopy bump). The backend's floor plans aren't drawn in this mode, but `utils/indoorPlacement.ts` puts a machine at the spot an admin saved (`floorX`/`floorY` ÷ `FLOOR_PX_PER_M` = 20 metres) when its floor plan isn't illustrative and its `floorNumber` is an indoor floor's `level`. The backend seeds those floors from `scripts/export-venue-floors.ts` (re-run it into the backend's `venue/urec-floors.json` when the trace changes). Machines without a saved spot are laid out in rows across the Fitness zones of Levels 1, 2, 4 and 5 (`FITNESS_ZONES`, a share per floor by area), grouped by first muscle group, and can overlap saved ones. The tab's machines are the floor plans' equipment, not `/api/machines`: the numbered copies admins place on the Floor Map (the backend's `equipment_placements`), or every machine on the backend's no-floors "Gym Floor". Copies carry `typeId` and `copy` on `MachineDto`, and the status "No live status", and a machine with no copies isn't on the map. **View equipment**, and `FloorMap`'s fallback push, opens the machine a copy copies (`typeId ?? id`). A workout's map button (`MapModal`) finds a machine through its first copy. Testing: `docs/MAP_PLACEMENT_TESTING.md`. Each placed machine carries its `floorId`. The screen places them once and passes `placed` to the map. Floor buttons come from `INDOOR_FLOORS`, with a count per floor, and the layers filter on `floor_id` (Mapbox's custom-UI approach; rnmapbox doesn't expose the native indoor selector). The camera shows the shown floor's `view`: a square around it, its side the floor's longer side (built once, for stable identity). On a portrait screen that's the old north-up fit, the longer side across the width, whichever way the map is turned. A selected machine gets the close focus (`FOCUS_ZOOM`), placed so its bubble just fits under the top panel. Every camera stop is a centre and a zoom with zero padding, worked out by `centreShowing` in `constants/indoorVenue.ts`: the library's bounds fits miss in the tilted view, and leave their padding on the map differently on Android and iOS. A floor button clears the selection, a list pick switches to the machine's floor, and the map only focuses a selection on the shown floor. Back on a floor, the camera returns to where the member's own gestures left it. The centre and zoom go into a ref keyed by floor, from `CameraGestureObserver`'s `onCameraChanged` while `isUserInteraction` is true (a gesture or the fling or zoom animation it started; MapView's own camera events miss Android's double-tap zoom). Each run of user interaction is filed under the floor it started on, until a non-user frame or `onMapIdle`, so a fling cut off by a floor button stays with its floor. Fits and focus don't count, except that closing a machine's bubble saves the view as it is, so the map stays put; a floor they never moved opens fitted. The stop is memoized on floor, focus, 3D and insets, and saving doesn't re-render. Open floor (`OPEN_CLASSES`: Fitness, courts, track, voids, the desk) gets no shade. Camera props must keep their identity between renders, or live updates move the map. A **3D** toggle (on by default) tilts the camera, shades the closed rooms (the `indoor-shade` fill; walls were dropped as visual noise, and in 2D its opacity is 0 rather than unmounting it, so it keeps its draw order); off is the flat map, with the same machine markers. `ShapeSource` only passes its `sourceID` to direct children, so layers inside a fragment must set `sourceID` themselves (otherwise they look for the style's `composite` source and draw nothing). The map starts at heading 270 (north-up turned 90° clockwise, the way members face walking in) through the Camera's `defaultSettings`, and rotation is always on: the `heading` prop stays unset, so fits keep the member's rotation (rnmapbox's compass is off). Mapbox keeps the whole screen inside `maxBounds`, measured as if the map were flat and north-up (not just the centre: the building's own outline as `maxBounds` forced a close-up of a few rooms), so it's a square around the floor as tall as the screen at the opening zoom plus a tenth (`squareAround`, memoized). The minimum zoom is the floor's opening zoom (`zoomToFit(view.side, window width − padding)`), so members can't lose the building or zoom out past the opening view. A **Machines** toggle (on by default) unmounts the `equipment` source to show the bare floor. Both switches are the screen's state (`is3d`, `showMachines` props on `IndoorMap`) and sit in the top panel at the right end of the floor row, outside the floors' horizontal `ScrollView`, so they never scroll away and floor changes keep them; they only render in Mapbox mode. Under Jest, `@rnmapbox/maps` doesn't load: tests that render the tab mock `@/components/equipment/IndoorMap` (at least `{ indoorMapEnabled: false }`).
- **Machine badges and the bubble** (Mapbox mode only). `utils/equipmentKind.ts` reads a machine's kind and color (type of training) from its name, since the backend sends no category; add a word there when a new machine gets the wrong icon. `IndoorMap` draws dots, then badges from zoom 19.5, then names from 20.7. The badges are PNGs in `assets/equipment/`, rendered from the SVG in `constants/equipmentDrawings.ts` by `node scripts/render-equipment-icons.mjs`: run it after changing an icon or a color. A badge's `iconPadding` and the names' `NAME_OFFSET` matter: with the defaults, a badge's collision box hides its own name. Selecting a machine on the shown floor opens `components/equipment/MachineBubble.tsx` in a `MarkerView` on the machine, so it follows the map; the results sheet's card is left for places, machines without a spot and the SVG map (`inBubble` in the screen). Its size cap is `bubbleMaxHeight` (`utils/mapPanels.ts`), half the map between the open top panel and the closed sheet. ✕ and `MapView.onPress` (not called for a tap that hits a machine) close it. The picture is `MachineDto.imageUrl`, a backend path staff fill from the admin; without one, or when it fails to load, the bubble draws the kind instead. Testing: `docs/EQUIPMENT_BUBBLE_TESTING.md`.
- Tests that render the Equipment tab need `import "react-native-gesture-handler/jestSetup";` as their first import. Drive swipes with `fireGestureHandler` from `react-native-gesture-handler/jest-utils` inside `await act(async () => …)`, because the `runOnJS` state updates arrive as microtasks. Simulate measured sizes with `fireEvent(el, "layout", …)`. Panels hidden from accessibility are excluded from queries by default.

### Out of Order machines
- Staff can set a machine's status to "Out of Order"; use `isOutOfOrder()` from `constants/machineStatus.ts` (case-insensitive) rather than comparing strings
- It shows gray (`OUT_OF_ORDER_COLOR`, wrench icon) in the equipment list, workout machine list and floor map; the machine page replaces check-in with a notice
- The backend refuses check-in with 409 (the scan screen explains it) but still accepts check-out, so an in-progress workout can end

## Development and checks

```bash
npm ci
npm start
npm run lint
npx tsc --noEmit
npm test

# Native validation
npx expo prebuild --platform ios --no-install
npm run ios

npx expo prebuild --platform android --no-install
npm run android
```

Follow `docs/TEAM_WORKFLOW.md` before prebuild or native validation. After adding a route, regenerate typed routes if necessary by starting Expo, then rerun TypeScript.

Help-request-specific manual and automated checks are documented in `HELP_REQUESTS_TESTING.md`; saved data, live updates and empty sessions in `MINOR_FIXES_TESTING.md`; the unreachable notice in `BACKEND_UNREACHABLE_TESTING.md`; chat GIFs, stickers, reactions and reporting in `CHAT_MEDIA_TESTING.md`; chat photos in `CHAT_PHOTOS_TESTING.md`; the Equipment tab's full-screen map and sliding panels in `EQUIPMENT_MAP_PANELS_TESTING.md`; the Mapbox indoor map in `MAPBOX_INDOOR_MAP_TESTING.md`; its machine badges and bubble in `docs/EQUIPMENT_BUBBLE_TESTING.md`.

AsyncStorage throws under Jest without its mock: add `jest.mock("@react-native-async-storage/async-storage", () => jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock"))` to any test that loads `services/resourceCache.ts`, and `await clearCache()` in `beforeEach`, since saved data is module-level.

## Jira

- Project key: UREC
- Cloud: ureclivessdi.atlassian.net
- Relevant historical epics: UREC-9 (Auth), UREC-10 (Workout), UREC-11 (QR/Equipment)

Historical roadmap text is context only. Current tasks authorize scope.
