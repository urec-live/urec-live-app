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

- Navigation: each bottom tab owns a stack under `app/(tabs)/(<tab>)/`; only onboarding and Workout Splits sit above the tabs (`docs/NAVIGATION.md`).
- Auth: `app/(tabs)/(profile)/(auth)/login.tsx`.
- Tabs: home, equipment, workout, history, and profile.
- Onboarding after registration: `app/onboarding/` goals → experience (both optional: Next works with nothing picked, which saves no answer) → about you (optional gender, age, height, weight) → how will you train → split, five numbered pages via `components/onboarding/OnboardingFrame.tsx` (`ONBOARDING_STEPS`; Next above Back, page dots, optional Skip), then an unnumbered weekly draft. Register only holds the form's details in memory (`services/pendingSignUp.ts`) and opens the pages, so Back on the goals page returns to the filled form; Finish on page 3 creates the account, saves goal and experience on the device (`services/onboarding.ts`) and the rest into Body measurements (`services/bodyMeasurements.ts`: weight and height go to the backend's `/member-measurements`, gender and age stay on the device because it has no fields for them), then replaces itself with page 4. A refused sign-up (e.g. username taken) shows on page 3 with a link back to the form. The `onboarding` route is outside the auth guards, since it spans signing up. Page 4 (`training-mode.tsx`): Independent training, or UREC, which connects the gym named UREC (`findUrecGym` in `services/gymAPI.ts`; there's no gym list to pick from) before moving on; choosing Independent after coming back disconnects it. It has no Back (the account exists), and Android's back button skips. Page 5 (`split.tsx`, `components/workout/SplitPicker.tsx`, splits in `services/splits.ts`; Custom Split is listed first, Push Pull Legs is recommended and picked by default) opens the weekly draft (`weekly-draft.tsx` → `components/workout/WeeklyDraft.tsx` → `PlanEditor`), which saves the plan on Finalize. Push Pull Legs drafts Monday to Saturday (push, pull, legs, then a second set with different exercises) with Sunday off; exercises are looked up by catalog name, listing older names too (servers set up before a rename keep names like "Chest Fly"). Skip on any page after the account exists goes to the Workout tab with `router.dismissTo("/workout")` (`router.replace` would stack a second tabs navigator). Sign-in, and Google or Apple sign-in (also for a new account), skip onboarding. The Workout Splits page reuses the split picker and draft.
- Workout drill-down: strength/cardio/pilates → muscle groups → compatible equipment.
- Exercise library (`app/(tabs)/(workout)/workout/library.tsx`): categories All, Strength, Cardio, Mobility and Stretching (the backend's `trainingType`). The backend applies the At my gym filter and keeps every Mobility and Stretching exercise at any gym, since they need no equipment.
- Supporting routes: QR scan, machine detail, workout summary, workout-plan editor, progress detail, help request, demo player, and chatbot UI.
- Equipment list and workout screens receive machine changes from `/topic/machines`.
- `MapModal` and `FloorMap` show backend floor-plan data from equipment and workout flows.
- Session persistence includes sets/reps/weight, notes, history, stats, streaks, weekly activity, personal records, and weight progression.
- Weekly plans use `PlanContext` and `planAPI.ts`.
- Workout Splits (`app/workout-splits/index.tsx`, members only), from Profile > Settings > Training > Workout splits and from the swap icon (`swap-horizontal`, just left of Reset) in Today's workout's header, shown while Edit is on, so Back returns to either. It lists the member's splits (weekly plans, oldest first, at most 10: the backend's `limit`) from `GET /api/plans/splits` (`useCachedResource` key `cacheKeys.user(name, "splits")`, `fetchSplits` in `services/cachedResources.ts`, staleTime 0 here so every visit fetches). A green dot marks the current split and a grey hollow circle each of the others; under each name, the day names the member gave it (`splitDayLabels` in `utils/splitDays.ts`), nothing when none. The `list-box-outline` icon on the right of each split opens that split's plan (`app/workout-splits/[id].tsx`: `PlanEditor` with `savedSplit`, saving to that split whether or not it's current). That page always waits for the server's list, since the editor saves the whole week and an older saved copy could undo a newer change; `onSaved` puts each save into the saved list. Tapping another split asks "Switch to …?" and calls `POST /api/plans/{id}/activate`. + opens the split picker (`app/workout-splits/new.tsx`) and its weekly draft (`draft.tsx`, `WeeklyDraft source="splits"`); Finalize there only adds the split to the list (`createPlan(plan, { makeCurrent: false })`; the backend makes it current anyway when there's none) and returns with `router.dismissTo("/workout-splits")`. At 10, + is greyed but a tap shows "10 of 10 splits. Remove one to add more." for 3 s. The trash icon (hidden with no splits) turns on remove mode: tick boxes in place of the circles (the current split too, which leaves the week with no split), no list icons (their room stays empty, so names and boxes keep their size), + greyed, and "Delete split drafts (n)", which asks Dismiss or Confirm, then deletes one at a time (a 404, already deleted elsewhere, counts as done; failed ones stay ticked under an error line). Switches and deletes update the saved list at once (`updateCached`), then refetch and reload `PlanContext`. An 11th split from anywhere is a 409 `SPLIT_LIMIT` (`isSplitLimit` in `services/planErrors.ts`): the draft's Finalize and the plan editor say so and keep the draft, a copied public plan alerts, and a guest's device routine is skipped (workouts still back up; the routine stays on the device for a later import). Testing: `docs/WORKOUT_SPLITS_TESTING.md`.
- Today's workout (`app/(tabs)/(workout)/workout-session.tsx`) has a Monday to Sunday strip at the top (`components/workout/WeekdayStrip.tsx`; dates from `utils/weekdays.ts`; today comes from the phone's clock, not the server's). Today has a green outline and the day on screen a light green fill. Every day opens in the same logger, titled "Today" for today and by its name ("Tuesday") otherwise. A day with no exercises offers + Add Exercises, which saves them into the weekly plan for that weekday (`planWithExercisesOnDay` in `services/planDays.ts`, then PUT or POST /api/plans; guests `saveGuestRoutine`). Exercises added on a day that already has some stay in that workout only (until the day is synced, see Sync below). A day the split has off, while it has exercises on other days, is titled "Rest day" and names the split ("Push Pull Legs has Sunday off."), still with + Add Exercises (`isRestDay` in `utils/splitDays.ts`). The Workout tab no longer links to the plan editor; members reach it from Profile > Settings > Training > Workout plan (`/profile/plan`, in Profile's stack so Back returns to Settings) and guests, who have no Settings, from Profile. `/settings/plan` is the same editor in Workout's stack, for the exercise page's Add to plan and Matt. Its Today's targets come from the current split (`PlanContext.activePlan`) and the phone's day too, not from the backend's `/plans/me/today`, whose day is the server's (UTC in Docker, already tomorrow on a US evening); a day off reads "Rest day. Next workout: Monday (Push)." (`nextWorkoutDay`).
  - A switch on the Workout Splits page changes today and the days after; a day before today that hasn't started follows the split that was current when that day ended (`splitOnDay` in `utils/splitDays.ts`, from the splits list's `switches` since this week's Monday, so it waits for that list the first time). A day that had no split then follows the current one, so a new account sees its whole first week. Such a day following an earlier split shows its exercises and can be started; if that split has that day off ("Rest day") or was deleted, the empty day says so and offers no + Add Exercises (they'd go to the current split, which that day doesn't show). With no current split, + Add Exercises starts one.
- Each day's workout is a day session (`services/daySessions.ts`, used through `hooks/useDaySessions.ts`). Before Start a day is a preview of its plan where nothing can be typed or logged (Edit's tools can still change it, see below). Start (or the timer's Play) makes it LIVE, and from then on every change is saved on the phone at once (AsyncStorage `day_sessions:member:<name>` or `day_sessions:guest`) and, for members, sent to `/api/day-sessions/me` (`services/daySessionAPI.ts`) about 1.5 s after the last change. So switching days, leaving the page or closing the app asks nothing and loses nothing. `components/AssistantWorkoutPublisher.tsx` (root layout) gives the live one to the AI tab, whichever screen or day is open.
  - One workout per day, and one LIVE workout per member (the backend enforces both across phones). Start on another day asks to end the live one: "End session" finishes it like Finish, "Dismiss" changes nothing.
  - Finish saves the logged sets to History (members through `WorkoutContext.saveWorkoutSessions`, guests `finishGuestWorkout`), marks the workout COMPLETE and stops its timer. A finished day stays on screen, read-only, and Start reads **Resume**.
  - Resume (or Play) on a finished day makes the same workout LIVE again (`resumeDaySession`): its sets stay, the timer goes on from where Finish stopped it, and the 12 hours start again (the backend gets `resumedAt` and counts from it). The session count doesn't change, and Resume asks to end another day's live workout like Start does. Each Finish it undoes is kept in `DaySession.resumes` (also in the draft JSON), so History's durations leave the gap out. History keeps the first Finish's rows until the next Finish, which swaps them for the whole workout in one go: members `WorkoutContext.replaceWorkoutSessions` (queue `pending_workout_replacements:<account>`, sent after the plain rows, as `PUT /api/day-sessions/me/{id}/history`; a 404 from an older backend posts the rows one by one instead), guests `replaceGuestWorkout`.
  - Reset (the two-arrow icon by Start, shown once the day has a workout) asks first, then deletes the workout and its History rows: queued rows and swaps through `discardPendingSessions` (members) or `deleteGuestSessions` (guests), rows already sent through the backend's DELETE. History rows are `<workout id>-<exercise key>`, which is how they're found.
  - A LIVE workout nobody finished is finished 12 hours after Start or its last Resume (the finish activity timer; checked on open, every minute and on return to the app), ending at its last logged set (or the Resume, if later).
  - The session timer box (`components/workout/SessionTimer.tsx`, maths in `utils/sessionTimer.ts`) shows 00:00, or 01:05:09 past an hour, with a blinking colon while it runs. Play (= Start, or Resume on a finished day) before the workout; then Pause, or Continue (fading, except at 00:00) and Restart (only the timer, never the sets). While the workout is live (running or paused), pressing and holding the time opens three scroll wheels, hours, minutes and seconds up to 11:59:59 (`SessionTimeSheet.tsx` → `TimeWheels.tsx`, plain `ScrollView`s with `snapToInterval`, a haptic tick from `utils/haptics.ts`). Save sets only the timer (`setTimerTime`): a running timer runs on from the new time, History is unchanged, and saving the time the wheels opened at changes nothing.
  - The weekday strip puts a green dot between the letter and the date of the day whose workout is live (`live` on `WeekdayStrip`, only for a day in this week), on every day's page. Left of Matt is **Edit**, a pencil toggle (`components/workout/EditToggle.tsx`, the Logger's `editing`) that works before Start, while live and after Finish. With it on the header shows the swap icon (hidden otherwise; a day with nothing planned and the loading pages have no Edit, so they always show it), and the workout shows the tools that change it (`tools`) before Start, while live and after Finish (Mario's ask, Dec 28): drag handles, a trash icon in place of each card's info icon, each set's minus, Add set, and + Add Exercise at the top of the list (what it adds goes to the bottom). Typing and logging sets still need a live workout (`canEdit`; the tools use `canChange`). Before Start the first change makes the day's plan its workout on the phone with the status EDITING (`editDaySession`, the hook's `edit`): never sent (the backend refuses that status) or counted, thrown away by Reset, and made live by Start with the changes in it; a workout started for that day on another phone replaces it. After Finish, taking logged sets away (a set's minus, or the trash) asks first and swaps the workout's History rows for what's left before changing it (the hook's `rewriteHistory`, like a second Finish). The trash takes the exercise out of this workout only (the split keeps it unless the day is synced), asking first when it has logged sets; its rest timer, and a rest running there, go with it. Logging sets, typing and rest timers work with Edit off too.
  - **Sync** (`calendar-sync`, a pale square just left of Edit) writes the day's workout into the split, for that weekday only: its exercises in the workout's order, each with as many sets as it has there (`planWithWorkoutDay` in `services/planDays.ts`; set targets stay, cut from the end or repeating the last one; a new exercise gets no targets). Reps, weights, rest timers and notes aren't synced (Mario's picks, rest "for now"). The other days are sent back unchanged: a PUT replaces the whole plan, so it reads `planAPI.getMyPlan()` first and stops if the current split changed on another phone. It shows only while Edit is on, once `workoutShape` (exercises, order, set counts; a timed exercise's rows and a muscle goal don't count) differs from when Edit was turned on or from the last Sync, and only if it would change the split (`syncChangesPlan`), so turning Edit off and on hides it until a new change (Mario's rule). It asks first ("Update Pull plan?", Dismiss or Confirm). A workout with no exercises takes that day out of the split. With no current split it starts "Custom Split" holding just that day (Mario's pick; a 409 `SPLIT_LIMIT` says so). An earlier day that follows another split (`splitOnDay` "earlier" or "deleted") has no Sync. Guests sync into the device routine (`saveGuestRoutine`).
  - EDITING is only ever a day changed with Edit before Start, kept on the phone. The session count (Start +1, Reset −1) is the backend's for members (`GET /api/day-sessions/me/count`) and the phone's for guests; nothing shows it yet. A guest's single draft from before day sessions becomes that day's workout once (started) or is dropped (never started).
- Today's workout puts a rest timer under every exercise, the last one too, and none above the first. Each is on at 2:00 by default, with ±15 s and an on/off switch. After a logged set the timer under that exercise counts down, and the workout's last set starts no rest. End stops a rest early. A round Pause/Play button right after the countdown pauses the rest (no fading; the countdown and its bar turn grey): `ActiveRest.pausedAt`, maths in `utils/restTimer.ts`. ±15 s and End work while paused, and a set logged meanwhile starts the next rest as usual. Timers are keyed by the exercise above them and drawn inside its card's drag piece (`SortablePlanExercise`), so a timer moves with its exercise when cards are dragged or reordered, counting down or paused; the day session saves them. Their labels name that exercise ("Rest timer after Pulldown").
- Settings > Training > Sessions (`app/(tabs)/(profile)/profile/sessions.tsx`, members only) is a "Coming soon" placeholder for session options to come, showing `components/ComingSoon.tsx`: two turning gears over "Coming soon", to reuse wherever something isn't built yet.
- Help requests use `HelpRequestContext`, five-second foreground polling while open, cancellation/completion actions, status feedback, and links to the 3D demos of the exercises that have one.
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
  planAPI.ts                 # plans, including the Workout Splits page's list, switch and makeCurrent
  planErrors.ts              # isSplitLimit (409 SPLIT_LIMIT) and isPlanGone (404), without the HTTP client
  helpRequestAPI.ts
  daySessionAPI.ts           # each day's workout on the backend: live state, reset, count
  daySessions.ts             # each day's workout on the phone (Start, changes, Finish, Reset) and its sync
  chatAPI.ts                 # AI chatbot (no backend endpoint yet)
  messagingAPI.ts            # community chat + DMs: history pages, photo upload, reactions, delete, report
  klipyAPI.ts                # GIF/sticker search through the backend
  websocketService.ts
  networkConfig.ts
hooks/
  useCachedResource.ts       # saved copy first, background refresh when stale
  useLiveMachineUpdates.ts   # live machine updates from sign-in (app/_layout.tsx)
  useChatMessages.ts         # one chat room: paged history, live upserts, pending/failed sends
  useDaySessions.ts          # Today's workout: Finish and Reset (with History) and the 12-hour check
utils/
  workoutSession.ts          # whether ending a session saves it
  sessionTimer.ts            # Today's workout's session timer: play, pause, continue, restart, format
  splitDays.ts               # which split a day of the week follows, its rest days, and a split's day names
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

### 3D exercise demos
- `components/exercise/ExerciseDemoViews.tsx` plays an exercise's `demo` (on `/exercises`, the machines' exercise lists and help requests): looping WebP pictures rendered in advance from three angles, never 3D on the phone. The exercise page and the Replace sheet show it through `equipment-demo-gallery.tsx`, the machine page in its own carousel, and Call staff through the demo player. `PlanExercisePicker` rows only show the still picture (`leadView` in `utils/exerciseMedia.ts`).
- In a carousel, pass `slidesAway`: 0 plays, 1 shows the still, further away loads nothing and only keeps its size. Only the loop on screen is ever mounted.
- `expo-image` on Android reads `autoplay` only when a picture has loaded, so pausing calls `stopAnimating()`. `startAnimating()` starts the repetition over; it can't continue from a paused pose.
- An exercise without a demo keeps its placeholder or bundled flat GIF. Remove a flat GIF only once its 3D demo is live.
- `tools/exercise-demos` renders and publishes the pictures (see its README). Nothing in the app may import from `tools/`.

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
- **Mapbox indoor map** (when `EXPO_PUBLIC_MAPBOX_TOKEN` is set): `components/equipment/IndoorMap.tsx` (`@rnmapbox/maps`, native, Standard style) replaces `FloorMap` and draws Levels 1 to 5 from `constants/indoorVenue.ts`, in Mapbox's custom indoor schema (facility > structure > floor > room with `floor_id`). Outlines are the three OSM ways (main block, stair strip, east wing turned ~9°). Level 1 is the sign trace stretched onto them; Levels 2–5 are traced from the evacuation plans (Level 2's east wall is straight, without the wing's canopy bump). The backend's floor plans aren't drawn in this mode, but `utils/indoorPlacement.ts` puts a machine at the spot an admin saved (`floorX`/`floorY` ÷ `FLOOR_PX_PER_M` = 20 metres) when its floor plan isn't illustrative and its `floorNumber` is an indoor floor's `level`. The backend seeds those floors from `scripts/export-venue-floors.ts` (re-run it into the backend's `venue/urec-floors.json` when the trace changes). Machines without a saved spot are laid out in rows across the Fitness zones of Levels 1, 2, 4 and 5 (`FITNESS_ZONES`, a share per floor by area), grouped by first muscle group, and can overlap saved ones. The tab's machines are the floor plans' equipment, not `/api/machines`: the numbered copies admins place on the Floor Map (the backend's `equipment_placements`), or every machine on the backend's no-floors "Gym Floor". Copies carry `typeId` and `copy` on `MachineDto`, and the status "No live status", and a machine with no copies isn't on the map. **View equipment**, and `FloorMap`'s fallback push, opens the machine a copy copies (`typeId ?? id`). A workout's map button (`MapModal`) finds a machine through its first copy. Testing: `docs/MAP_PLACEMENT_TESTING.md`. Each placed machine carries its `floorId`. The screen places them once and passes `placed` to the map. Floor buttons come from `INDOOR_FLOORS`, with a count per floor, and the layers filter on `floor_id` (Mapbox's custom-UI approach; rnmapbox doesn't expose the native indoor selector). **All**, before them, is an overview of every level (`showAllFloors`, its saved view under the key `"all"`): gray see-through floors and plain gray dots. It hides badges and names with a minimum zoom nobody reaches instead of unmounting them, since their order matters; the machine you tap still gets its badge and bubble. On a level the results list holds that level's machines, in All every machine. The camera shows the shown floor's `view`: a square around it, its side the floor's longer side (built once, for stable identity). On a portrait screen that's the old north-up fit, the longer side across the width, whichever way the map is turned. A selected machine gets the close focus (`FOCUS_ZOOM`), placed so its bubble just fits under the top panel. Every camera stop is a centre and a zoom with zero padding, worked out by `centreShowing` in `constants/indoorVenue.ts`: the library's bounds fits miss in the tilted view, and leave their padding on the map differently on Android and iOS. A floor button clears the selection, a machine picked in All keeps the overview, and on a level the map only focuses a selection on that floor. Back on a floor, the camera returns to where the member's own gestures left it. The centre and zoom go into a ref keyed by floor, from `CameraGestureObserver`'s `onCameraChanged` while `isUserInteraction` is true (a gesture or the fling or zoom animation it started; MapView's own camera events miss Android's double-tap zoom). Each run of user interaction is filed under the floor it started on, until a non-user frame or `onMapIdle`, so a fling cut off by a floor button stays with its floor. Fits and focus don't count, except that closing a machine's bubble saves the view as it is, so the map stays put; a floor they never moved opens fitted. The stop is memoized on floor, focus, 3D and insets, and saving doesn't re-render. Open floor (`OPEN_CLASSES`: Fitness, courts, track, voids, the desk) gets no shade. Camera props must keep their identity between renders, or live updates move the map. A **3D** toggle (on by default) tilts the camera, shades the closed rooms (the `indoor-shade` fill; walls were dropped as visual noise, and in 2D its opacity is 0 rather than unmounting it, so it keeps its draw order); off is the flat map, with the same machine markers. `ShapeSource` only passes its `sourceID` to direct children, so layers inside a fragment must set `sourceID` themselves (otherwise they look for the style's `composite` source and draw nothing). The map starts at heading 270 (north-up turned 90° clockwise, the way members face walking in) through the Camera's `defaultSettings`, and rotation is always on: the `heading` prop stays unset, so fits keep the member's rotation (rnmapbox's compass is off). Mapbox keeps the whole screen inside `maxBounds`, measured as if the map were flat and north-up (not just the centre: the building's own outline as `maxBounds` forced a close-up of a few rooms), so it's a square around the floor as tall as the screen at the opening zoom plus a tenth (`squareAround`, memoized). The minimum zoom is the floor's opening zoom (`zoomToFit(view.side, window width − padding)`), so members can't lose the building or zoom out past the opening view. A **Machines** toggle (on by default) unmounts the `equipment` source to show the bare floor. Both switches are the screen's state (`is3d`, `showMachines` props on `IndoorMap`) and sit in the top panel at the right end of the floor row, outside the floors' horizontal `ScrollView`, so they never scroll away and floor changes keep them; they only render in Mapbox mode. Under Jest, `@rnmapbox/maps` doesn't load: tests that render the tab mock `@/components/equipment/IndoorMap` (at least `{ indoorMapEnabled: false }`).
- **Machine badges and the bubble** (Mapbox mode only). `utils/equipmentKind.ts` reads a machine's kind and color (type of training) from its name, since the backend sends no category; add a word there when a new machine gets the wrong icon. `IndoorMap` draws dots, then badges from zoom 19.5, then names from 20.7. The badges are PNGs in `assets/equipment/`, rendered from the SVG in `constants/equipmentIcons.ts` by `node scripts/render-equipment-icons.mjs`: run it after changing an icon or a color. A badge's `iconPadding` and the names' `NAME_OFFSET` matter: with the defaults, a badge's collision box hides its own name. Selecting a machine on the shown floor, or any machine in All, opens `components/equipment/MachineBubble.tsx` in a `MarkerView` on the machine, so it follows the map; the results sheet's card is left for places, machines without a spot and the SVG map (`inBubble` in the screen). Its size cap is `bubbleMaxHeight` (`utils/mapPanels.ts`), half the map between the open top panel and the closed sheet. ✕ and `MapView.onPress` (not called for a tap that hits a machine) close it. The picture is `MachineDto.imageUrl`, a backend path staff fill from the admin; without one, or when it fails to load, the bubble shows a drawing of that type of machine. Those are SVG code in `constants/equipmentPictures.ts`, one per type, in the flat greens of the exercise animations and on a background that's the same in every theme. `utils/equipmentPicture.ts` picks one from the name, finer than the kind ("Leg Extension" and "Leg Press" share a badge, not a drawing), and falls back to the kind's. A new machine, or a new drawing, goes into the lists in `__tests__/equipment-kind.test.ts` too. How to add a drawing, and testing: `docs/EQUIPMENT_BUBBLE_TESTING.md`.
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

Help-request-specific manual and automated checks are documented in `HELP_REQUESTS_TESTING.md`; saved data, live updates and empty sessions in `MINOR_FIXES_TESTING.md`; the unreachable notice in `BACKEND_UNREACHABLE_TESTING.md`; chat GIFs, stickers, reactions and reporting in `CHAT_MEDIA_TESTING.md`; chat photos in `CHAT_PHOTOS_TESTING.md`; the Equipment tab's full-screen map and sliding panels in `EQUIPMENT_MAP_PANELS_TESTING.md`; the Mapbox indoor map in `MAPBOX_INDOOR_MAP_TESTING.md`; its machine badges and bubble in `docs/EQUIPMENT_BUBBLE_TESTING.md`; the 3D exercise demos in `docs/EXERCISE_DEMO_VIEWS_TESTING.md`; live workout sessions on Today's workout in `docs/LIVE_WORKOUT_SESSIONS_TESTING.md`; the Workout Splits page and the swap icon in `docs/WORKOUT_SPLITS_TESTING.md`.

AsyncStorage throws under Jest without its mock: add `jest.mock("@react-native-async-storage/async-storage", () => jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock"))` to any test that loads `services/resourceCache.ts` or `services/daySessions.ts`, and `await clearCache()` (or `resetDaySessionStores()`, then `await loadDaySessions(owner)`) in `beforeEach`, since saved data is module-level.

Tests of Today's workout that fake timers: let one real timer tick pass before `jest.useFakeTimers` (Reanimated registers the cards' frame callbacks on timers), and run pending timers before `jest.useRealTimers` (`useRealTimersAgain` in `__tests__/planned-workout.test.tsx`). Otherwise the unmount unregisters a callback that was never registered and Node crashes. Pin the clock (`jest.setSystemTime`) when a test moves it by hours, so it doesn't cross into the next week.

## Jira

- Project key: UREC
- Cloud: ureclivessdi.atlassian.net
- Relevant historical epics: UREC-9 (Auth), UREC-10 (Workout), UREC-11 (QR/Equipment)

Historical roadmap text is context only. Current tasks authorize scope.
