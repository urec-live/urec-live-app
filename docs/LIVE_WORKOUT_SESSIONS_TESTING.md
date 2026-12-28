# Testing: live workout sessions (mobile app)

Today's workout keeps each day's workout as a **day session**. It works best with the backend branch `feature/live-day-sessions`, which adds `/api/day-sessions/me` and the `workout_day_sessions` table. With an older backend the app still works: each workout stays on the phone and Finish still saves its sets to History, but nothing is shared between phones, the backend can't enforce one live workout, and Reset can't remove sets that already reached the backend.

## What changed

- **Before Start a day is a preview.** It shows the plan (with last week's sets as grey hints), but nothing can be typed or logged. A hint says "Press Start to log this workout." Edit's tools still work on it (see Edit below).
- **Start, or Play on the timer, makes the workout live.** From then on every change is saved on the phone straight away and, for members, sent to the backend about 1.5 s after the last change. Switching days, leaving the page or closing the app no longer asks anything, and nothing is lost.
- **One live workout at a time.** Start on another day asks "End today’s workout?" (or Monday’s, and so on). **End session** saves that workout's sets to History like Finish, then starts this one. **Dismiss** changes nothing.
- **Finish** saves the sets to History, stops the timer, and keeps the workout on screen, read-only. Start now reads **Resume**.
- **Resume** (or Play) on a finished day makes the same workout live again: its sets stay, the timer goes on from where it stopped, and it has a fresh 12 hours. History keeps the first Finish's sets until the next Finish, which swaps them for the whole workout in one go, leaving out the time between Finish and Resume. The session count doesn't change. With another day live, it asks to end that one first, like Start.
- **Reset** (two arrows, left of Start or Finish, shown once the day has a workout) asks first. **Yes, reset** deletes the workout and its sets in History, and the day shows its plan again.
- **Finish activity timer.** A live workout nobody finishes is finished 12 hours after Start (or its last Resume), ending at its last logged set.
- **Session timer box** under the weekdays: 00:00 (01:05:09 past an hour), the colon blinking while it runs. Play before the workout; then Pause, or Continue (fading in and out, but still at 00:00) and Restart (one arrow round an unbroken circle). Restart sets only the timer back to 00:00 and never touches the sets.
- **Setting the session time.** While the workout is live, press and hold the time: three wheels (hours, minutes, seconds, up to 11:59:59) open at the time it showed. **Save time** sets only the timer; a running timer runs on from there. History's times still come from the logged sets.
- **Pausing a rest.** A round Pause button sits right after the rest countdown. Paused, the countdown and its bar turn grey and Play carries on from the same second. −15s, +15s and End still work, and logging a set starts the next rest as usual.
- **A rest timer under every exercise**, the last one too. A logged set starts the timer under its own exercise. Each timer belongs to the exercise above it, so it moves with it when cards are dragged, counting down or paused.
- **Green dot** in the weekday strip, between the letter and the date of the day whose workout is live, whichever day is on screen. It replaced the badge left of Matt (Live, Finished, "Live: Mon").
- **Edit** (a pencil, no word) left of Matt. On (filled green), the header shows the swap icon and the workout shows drag handles, a trash icon in place of each card's info icon, each set's minus, Add set, and + Add Exercise at the top (what it adds goes to the bottom), whether it's live, finished or not started. Off, those tools hide; logging, typing and rest timers still work.
  - **Before Start** the first change saves the day's workout on this phone only (not sent, not counted). Start makes it live with the changes; Reset throws them away ("This throws away the changes you made with Edit.").
  - **After Finish**, removing a logged set, or an exercise with logged sets, asks first ("…removed there too") and takes them out of History as well. Other changes don't touch History.
- **Sync** (a calendar with arrows, left of the pencil) shows while Edit is on, once you change the exercises, their order or a set count. It asks "Update Pull plan?" (your split's name) with Dismiss and Confirm. Confirm makes that weekday in your split match the workout (exercises, order, how many sets) and leaves the other days alone. Turning Edit off hides it; turning Edit back on shows it again only after a new change. With no current split it offers to start "Custom Split" with just that day. Reps, weights, rest timers and notes aren't synced yet.
- **Gone:** the "Switch to …?" alert, "N sets logged", and the plan's label under the title ("Pull day"). The rest timer's **Skip** is now **End**. Titles read "Today" and "Tuesday".
- **Session count:** Start adds one and Reset takes one away (the backend counts members; guests are counted on the phone). Nothing shows it yet.
- **The EDITING status** is used only on the phone, for a day changed with Edit before Start. The backend still refuses it, so it's never sent.

## Setup

1. Backend on `feature/live-day-sessions` with the Resume commit (local compose). A local database creates the table and the `resumed_at` column by itself; a shared database needs `migrations/20261220_workout_day_sessions.sql` and then `migrations/20261224_day_session_resume.sql` run by hand.
2. App: `.env.local` with `EXPO_PUBLIC_BACKEND_ORIGIN=http://localhost:8080` (iOS Simulator) or `http://10.0.2.2:8080` (Android Emulator). Restart Metro with `npx expo start -c`.
3. An account with an active weekly plan that has at least two planned days (the Push Pull Legs draft works).

## Manual checks

1. **Preview.** Workout tab → Start workout.
   Expected: title "Today", timer 00:00 with Play, "Press Start to log this workout.", fields can't be typed, no Add set or + Add Exercise, no Reset icon.
2. **Start.** Tap Start.
   Expected: Finish replaces Start, the Reset icon appears, the timer counts with a blinking colon, and a green dot appears between today's letter and date in the weekday strip.
3. **Nothing is lost.** Type a weight, log a set, tap another day, then come back.
   Expected: no alert; the weight, the logged set and the running timer are as you left them.
4. **Leave and come back.** Go back to the Workout tab.
   Expected: the button reads "Resume workout".
   Close the app from the app switcher, open it again, and tap Resume workout.
   Expected: the live day opens with everything in place, and the timer includes the time the app was closed.
5. **One live workout.** Open another planned day.
   Expected: the green dot stays on today's tile; tapping today goes back to it.
   - Tap Start. Expected: "End today’s workout?" with Dismiss and End session. Dismiss changes nothing.
   - Tap Play, then End session. Expected: this day goes live, and today's sets are in the History tab.
   - Expected: the dot moves to this day's tile.
   - Open today again. Expected: no dot on today, "Saved to History. Press Resume to log more.", read-only fields, and Resume instead of Start.
6. **Session timer.** On the live day, tap Pause.
   Expected: the time stops, and Continue (fading) and Restart appear.
   - Restart. Expected: 00:00, still paused, Continue stops fading (it stays still), and the logged sets unchanged.
   - Continue. Expected: it counts again.
7. **Rest.** Log a set.
   Expected: the rest countdown under that exercise shows **End**, and End stops it.
   - Log another set, then tap the round Pause button after the countdown. Expected: the countdown stops and turns grey, its bar turns grey, and the button shows Play. Wait 10 s: it hasn't moved.
   - Tap −15s and +15s. Expected: the paused time changes by 15 s and stays paused.
   - Leave the page and come back, or close and reopen the app. Expected: still paused at the same time.
   - Tap Play. Expected: it counts down from the same second, green again.
   - Pause it, then log a set. Expected: a new rest starts, counting.
8. **Set the session time.** On the live day, press and hold the time box for half a second.
   Expected: a light buzz and a "Session time" sheet with hours, minutes and seconds wheels showing the timer's time. Scrolling ticks as each number passes; tapping a number above or below the band moves it in.
   - Pick 10 min 0 s and tap Save time. Expected: the timer shows 10:00 and keeps counting (if it was running). The sets and History are unchanged.
   - Pause, press and hold, set 1 hr, Save time. Expected: 01:10:xx, still paused.
   - Press and hold, change a wheel, then close with ✕ or tap outside. Expected: the time is unchanged.
   - Before Start and after Finish, press and hold does nothing.
9. **Finish.** Tap Finish.
   Expected: the workout stays on screen, the timer stops, Start reads Resume, and "Saved to History. Press Resume to log more." shows. History lists the sets.
10. **Resume.** Wait a minute, then tap Resume.
    Expected: the green dot is back on this day, the sets are still there and still ticked, Finish is back, and the timer goes on from the time it stopped at. History still shows the first Finish's sets.
    Log one more set on an exercise that had sets, and one on an exercise that had none. Tap Finish.
    Expected: History shows the workout once, now with every set (no duplicates), and its time doesn't include the minute you waited.
    Optional: Resume, untick every set, Finish. Expected: the workout is gone from History.
11. **Resume with another day live.** Start another day, go back to the finished day and tap Resume.
    Expected: "End Monday’s workout?" (or whichever day is live) ending "…then this one resumes." Dismiss changes nothing; End session finishes that day and resumes this one.
12. **Reset after Finish.** Tap the two-arrow icon.
    Expected: "Reset today’s workout?". No keeps everything.
    Yes, reset. Expected: the plan preview again, no Reset icon, and History no longer shows those sets (reopen the History tab).
13. **Reset while live.** Start, log a set, tap Edit (the pencil) and add an exercise with + Add Exercise, then Reset → Yes, reset.
    Expected: the plan preview, 00:00, the added exercise gone, and nothing new in History.
    After a Resume the question instead says "This removes the workout and its sets from History", since the first Finish's sets are there.
14. **12-hour finish (optional).** In `services/daySessions.ts`, set `FINISH_ACTIVITY_MS` to `2 * 60 * 1000` and reload. Start, log a set, and stay on the page for 3 minutes.
    Expected: it finishes by itself, its timer stops at the time of that set, and History has the set.
    Put the value back afterwards.
15. **Guest.** Sign out and tap Continue as guest, then repeat steps 2, 3, 9, 10 and 12.
    Expected: the same, with History kept on the phone.
16. **Edit before Start.** On a planned day that hasn't started, tap the pencil left of Matt.
    Expected: it fills green with a white pencil, the swap icon appears left of Start, and so do the tools (+ Add Exercise, drag handles, trash icons, minus, Add set). Fields still can't be typed, and "Press Start to log this workout." shows.
    - Add a set and drag a card. Expected: no green dot, Start still reads Start, and the Reset icon appears. Leave the page and come back: the changes are still there.
    - Reset → Yes, reset. Expected: "This throws away the changes you made with Edit." and the plan comes back as it was.
    - Change something again, then Start. Expected: the workout goes live with your change, and Edit stays on.
17. **Edit while live.** Start, then tap the pencil.
    Expected: + Add Exercise at the top of the list, a drag handle on each card (with two or more), a trash icon where each info icon was, a minus on each set, and Add set under each table. Tap the pencil again: they all hide, the info icons come back, and you can still type and log sets.
    - Edit on, add an exercise. Expected: it lands at the bottom of the list, with its own rest timer.
    - Trash an exercise with no logged sets. Expected: it goes at once. Trash one with a logged set. Expected: "Remove Pulldown?" (its name) with Keep and Remove; Keep changes nothing, Remove takes it and its rest timer away. Next week that day still starts with it.
    - Switching days turns Edit off.
    - After Finish, with Edit on, tap the minus on a logged set. Expected: "Remove set 2 of Pulldown?" with Keep and Remove. Remove takes it away, and the History tab no longer shows it. The minus on a set you didn't log removes it at once.
18. **Rest timers move with their exercise.** Log a set, pause its rest, tap the pencil, then press and hold a card's handle and drag it below the next card.
    Expected: the paused rest under it moves with the card while you drag and stays under it after you let go, still paused at the same second. Play it and drag again: it keeps counting where it went.
    The last exercise has a rest timer too, and a set logged there starts it (unless it was the workout's last set).

Sync is tested in `docs/WORKOUT_SPLITS_TESTING.md`.

Record the simulator or emulator, its OS version, the app and backend revisions, and the results. Android is pending until Abel runs it.

## Automated checks

`npx tsc --noEmit`, `npm run lint` and `npx jest`.

For just this feature:

```bash
npx jest __tests__/planned-workout.test.tsx __tests__/day-sessions.test.ts __tests__/use-day-sessions.test.tsx __tests__/plan-days.test.ts __tests__/session-timer.test.ts __tests__/rest-timer.test.ts __tests__/weekdays.test.ts __tests__/workout-outbox.test.tsx
```

## Known limits

- **The 12-hour finish runs in the app.** A workout left live on a phone that's never opened again stays in its saved copy. The backend stops counting it as live after 12 hours, but its sets reach History only when that phone opens the app again.
- **Late Sunday workouts.** A workout still live after midnight on Sunday belongs to last week's strip, which the screen doesn't show, so no tile gets the green dot. Start on any day still offers to end it (by name), and it finishes itself 12 hours after Start.
- **Two phones, one workout.** When two phones change the same workout, the newest change wins. Nothing is merged.
- **Finished workouts.** Edit's tools change a finished workout's exercises and sets, but its sets can't be typed or logged: Resume makes it live again, and Reset starts the day over.
- **Changes before Start stay on one phone.** They're not sent until Start. Starting that day on another phone replaces them.
- **A changed day keeps its own exercises.** Once a day has been changed with Edit (started or not), switching splits or editing the plan doesn't change it. Reset brings back the split's day; Sync does the opposite and writes the day into the split.
- **Resuming an earlier day.** Any finished day on this week's strip can be resumed, even days later. Sets logged then keep their real times, so an exercise whose sets all came after the Resume is listed in History on the day it was logged, not the workout's day.
- **Resume on an older backend.** A backend from before Resume ignores `resumedAt` (counting the 12 hours from Start, so it may not see the workout as live) and can't swap History rows. The app then saves the second Finish's rows one by one: new exercises get theirs, and exercises already in History keep the first Finish's sets.
- **Paused rests on an older app.** A phone running an app from before rest pausing ignores the pause and counts that rest down from its old end time.
- **Narrow phones.** Below 375 points wide (many 360-wide Androids), a running rest's −15s, +15s, End and switch move to a second line under the countdown.
