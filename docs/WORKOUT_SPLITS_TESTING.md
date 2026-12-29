# Testing: Workout Splits, the swap icon and Sync (mobile app)

A member keeps up to 10 weekly plans, called **splits**, on the new Workout Splits page, and one of them is current: that's the one their week shows. It needs the backend commit "Keep up to 10 workout splits, switch between them, and remember each switch", which adds `GET /api/plans/splits`, `POST /api/plans/{id}/activate`, `?makeCurrent=false`, the 10-split limit and the `plan_switches` table. With an older backend the page can't load its list, and the week shows every day with the current split, as before.

## What changed

- **Workout Splits page** (members only), from Profile > Settings > Training > **Workout splits** (it replaces "Change workout split") and from the **swap icon** in Today's workout's header, just left of Reset, which shows while Edit (the pencil left of Matt) is on. A day with nothing planned always shows it. Back returns to whichever you came from.
- **The list**: your splits, oldest first, with a green dot on the current one and a grey hollow circle on the others. Under each name are the day names you gave it ("Push · Pull · Legs"); a split with no named days shows only its name. "3 of 10 splits" sits at the bottom.
- **Each split's plan**: the list icon on the right of a split opens the Workout Plan page for that split, current or not. It doesn't switch to it. Changes save by themselves to that split, and Back returns to the list.
- **Switching**: tap another split, and "Switch to Upper Lower? Today and the days after will use it." asks first (Switch or Cancel). Tapping the current split does nothing.
- **Earlier days keep their split.** After a switch, days before today that you never started still show the split they had, until the week ends. Today and later show the new one. A day that had no split (before a new account's first one, or after you deleted your current split) shows the current split, so a new account sees its whole first week. Workouts you started, finished or logged keep their own exercises and sets whatever you switch or delete.
- **Rest days.** A day the split has off (it has exercises on other days, but none that day, like Push Pull Legs' Sunday) is titled "Rest day" and names the split: "Push Pull Legs has Sunday off." + Add Exercises still works on it. The Workout tab's Today's targets use the phone's day, like Today's workout, and on a day off read "Rest day. Next workout: Monday (Push)."
- **Adding**: + opens the split picker ("Add a split") and its weekly draft. **Finalize** adds the split to the list without switching to it, and returns to Workout Splits. When you have no current split, the new one becomes current.
- **Duplicate names** get a number: picking Push Pull Legs twice gives "Push Pull Legs 2".
- **The limit**: at 10 splits + is greyed and the bottom line reads "10 of 10 splits. Delete one to add another." Tapping the greyed + shows "10 of 10 splits. Remove one to add more." at the bottom for about 3 seconds. Every way of adding a split counts: the picker, onboarding, a copied public plan, a guest's plan brought in at sign-in, and + Add Exercises on an empty day when you have no split.
- **Remove mode**: the trash icon (hidden when there are no splits) shows tick boxes in place of the circles, hides the list icons and greys +. Names and boxes keep their size. "Delete split drafts" is greyed until something is ticked, then asks **Dismiss** or **Confirm**. The current split can be ticked too; after deleting it your week has no split until you pick or add one. Tapping the trash icon again, or leaving the page, ends remove mode without deleting.
- **Offline**: nothing changes, and the page says it can't reach UREC Live.
- **Sync** (a calendar with arrows, left of the pencil on Today's workout) writes one day's workout into your current split. It shows while Edit is on, once you change the exercises, their order or a set count, and asks first ("Update Pull plan?", Dismiss or Confirm). Confirm makes that weekday in the split match the workout: its exercises in that order, each with as many sets as the workout has. The split keeps its reps and weights for each set (a new set repeats the last one's), and the other days don't change. Reps, weights, rest timers and notes aren't synced yet. A workout with no exercises makes that day a day off. With no current split, Sync starts "Custom Split" with just that day. A day before today that follows a split you've switched away from has no Sync.

## Setup

1. Backend with the splits commit (local compose). A local database adds the `listed` column and the `plan_switches` table by itself; a shared database needs `migrations/20261224_workout_splits.sql` run by hand, after `20261224_day_session_resume.sql`.
2. App: `.env.local` with `EXPO_PUBLIC_BACKEND_ORIGIN=http://localhost:8080` (iOS Simulator) or `http://10.0.2.2:8080` (Android Emulator). Restart Metro with `npx expo start -c`; that also updates the typed routes for the new pages.
3. A member account with a current split (the Push Pull Legs draft works). Accounts that finalized several drafts before this change see only the current one: older plans stay hidden and don't count.

## Manual checks

1. **Open it from Settings.** Profile > Settings > Workout splits.
   Expected: "Workout Splits" with Back, + and the trash icon; your current split with a green dot, its day names and a list icon on the right; "1 of 10 splits".
2. **Add a split.** Tap +, pick Upper Lower, Preview weekly draft, Finalize plan.
   Expected: back on Workout Splits, with Upper Lower listed below with a grey hollow circle, "2 of 10 splits". Today's workout still shows your old split.
3. **Same name twice.** Add Upper Lower again.
   Expected: it's listed as "Upper Lower 2".
4. **Switch.** Tap Upper Lower, then Switch.
   Expected: Upper Lower's circle turns into the green dot, and the old split's into a grey hollow circle. Back, then open Today's workout: today shows Upper Lower's exercises.
5. **Earlier days.** In Today's workout, tap a day before today that you never started.
   Expected: it shows your old split's exercises for that day (or "Rest day" and "It has Monday off." if the old split had that day off). Days after today show Upper Lower.
6. **Swap icon.** Tap Edit (the pencil left of Matt), then the two-arrow swap icon left of Reset (or of Start on a day not started).
   Expected: Workout Splits opens; Back returns to the same day.
7. **Remove mode.** Tap the trash icon.
   Expected: tick boxes replace the circles, the list icons disappear, no name or box moves or changes size, + is greyed, "Delete split drafts" is greyed. Tick Upper Lower 2: the button reads "Delete split drafts (1)". Tap it, then Dismiss: nothing changes. Tap it again, then Confirm: Upper Lower 2 is gone and remove mode ends.
8. **Delete the current split.** Trash icon, tick the split with the dot, Delete split drafts, Confirm.
   Expected: the alert says your week will have no split. Afterwards no split has a dot, and Today's workout says "You have no current split…" with + Add Exercises.
9. **Earlier days of a deleted split.** After step 8, open a day before today that followed the deleted split and wasn't started.
   Expected: "No exercises planned for Monday" and "Monday followed a split you’ve since deleted.", without + Add Exercises.
10. **The limit.** Add splits until there are 10.
   Expected: + is greyed and the bottom line reads "10 of 10 splits. Delete one to add another." Tapping + shows "10 of 10 splits. Remove one to add more." at the bottom, which fades after about 3 seconds.
11. **Offline.** Stop the backend, then switch to another split.
   Expected: "Can't reach UREC Live right now…" under the list, and the dot stays where it was. Start the backend again.
12. **Guests.** Sign out and open Today's workout as a guest.
   Expected: no swap icon.
13. **A new account's first week.** On any day but Monday, register a new account, keep Push Pull Legs on the split page and tap Finalize plan on the draft.
   Expected: in Today's workout, the days before today show Push Pull Legs' exercises (not an empty day), and Sunday says "Rest day" with "Push Pull Legs has Sunday off."
14. **The Workout tab on a day off.** On a Sunday, with Push Pull Legs current, open the Workout tab.
   Expected: under TODAY’S TARGETS, "Rest day. Next workout: Monday (Push)." On another day it lists that day's exercises, the same day Today's workout opens on, also late in the evening.
15. **Sync shows after a change.** In Today's workout, tap the pencil. Expected: no Sync yet. Tap Add set under an exercise.
    Expected: the Sync icon (calendar with arrows) appears just left of the pencil.
    - Tap the pencil off, then on again. Expected: Sync is gone, and comes back only after another change (drag a card, add or trash an exercise, add or remove a set).
    - Drag a card down and back up to where it was. Expected: Sync hides again (nothing changed since the pencil went on).
16. **Sync asks, then updates one day.** Make a change, tap Sync.
    Expected: "Update Push Pull Legs?" (your split's name) saying the day will match this workout and the other days don't change, with Dismiss and Confirm. Dismiss changes nothing.
    Tap Sync again, Confirm. Expected: Sync hides. Open Profile > Settings > Workout plan (the plan editor): that weekday has the workout's exercises, order and set counts; the other days are as they were. Next week the same weekday starts that way.
17. **Sync with no exercises.** Start a day, trash every exercise, Sync, Confirm.
    Expected: the alert says the day becomes a day off. Afterwards, next week's same weekday (or the plan editor) shows it as a day off.
18. **Sync with no current split.** Start a day, then delete the current split on Workout Splits (step 8). Back on that day, tap the pencil, change something, tap Sync.
    Expected: "Start a new split?". Confirm adds "Custom Split" to Workout Splits as the current split, holding only that day. A day you change later doesn't go into it until you sync that day too.
19. **No Sync on an earlier day of an old split.** After a switch (step 4), open a day before today that shows the old split, tap the pencil and add a set.
    Expected: the set is added, but no Sync appears.
20. **A split's own plan.** On Workout Splits, tap the list icon on the right of a split with a grey circle.
    Expected: "Workout Plan" opens with that split's name and days, not the current split's. Change its name, wait for "Changes save automatically", then Back.
    Expected: the list shows the new name at once, and the green dot hasn't moved. Today's workout still shows the current split.
21. **A split's plan offline.** Stop the backend, then tap a list icon.
    Expected: "Couldn’t load this split. Can't reach UREC Live right now…" with Try again. Start the backend, tap Try again: the plan opens.
22. **Workout plan and Sessions in Settings.** Profile: "Your Progress" has no Workout plan. Settings > Training lists My gym, Workout splits, Workout plan (with the current split's name) and Sessions.
    Expected: Workout plan opens the current split, and Back returns to Settings. Sessions shows two turning gears and "Coming soon" (the gears stand still with Reduce Motion on), and Back returns to Settings.
23. **Guests' workout plan.** Sign out and open Profile.
    Expected: Workout plan is still under "Your progress" (guests have no Settings page), and Back returns to Profile.

## Automated checks

```bash
npx tsc --noEmit
npm run lint
npx jest __tests__/workout-splits.test.tsx __tests__/split-plan.test.tsx __tests__/root-screens-navigation.test.tsx __tests__/workout-splits-helpers.test.ts __tests__/guest-backup-limit.test.tsx __tests__/planned-workout.test.tsx __tests__/plan-editor.test.tsx __tests__/profile-settings.test.tsx __tests__/workout-tab-targets.test.tsx
```

Backend: `mvn test -Dtest='WorkoutSplitsIntegrationTest,PlanExerciseIntegrationTest,AccountDeletionApiTest'`.

## Known limits

- The earlier-days rule needs the backend's switch history, which starts with this change: switches made before it don't exist, so this week's earlier days show the current split until the first switch.
- Only the current week's switches are fetched, matching the weekday strip.
- An older app build on another phone still saves a new current split with every Finalize (and keeps the old one listed), so it can fill the list; at 10 it gets an error without the explanation.
- Not tested on a device.
