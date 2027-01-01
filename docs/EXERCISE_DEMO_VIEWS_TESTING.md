# Testing: 3D exercise demos (mobile app)

Branch `feature/exercise-demo-views`, with the same name in the backend repository. It's stacked on `feature/equipment-map-card`.

An exercise can have a demonstration: one repetition by the green mannequin, in a loop, from three angles (Front, Side and Back, or Top when lying down). The muscles it mainly trains are colored. The phone plays finished pictures (animated WebP) and never draws 3D. Three exercises have one so far: the barbell back squat, the barbell bench press and the lat pulldown.

| Where | What changed |
| --- | --- |
| Exercise page | The demo in place of "GIF placeholder", with the exercise's machines listed once under it. The chest presses keep their variations to swipe through: a variation with a demo shows it, the others keep their flat drawing |
| Machine page | Each linked exercise shows its demo, those with one first. The others still say "No demonstration available yet." |
| Call staff | While a request is open, **While you wait, watch how it's done** links to the demos of that machine's exercises. Exercises without one have no link |
| Exercise picker | A small still picture in place of the icon |
| Replace exercise (Today's workout) | The same carousel as the exercise page |

Also fixed, because the demos need it: on Android no carousel on an exercise or machine page could be swiped (see [NAVIGATION.md](NAVIGATION.md#transitions)).

**No dev-build rebuild is needed.** The player uses `expo-image`, which is already in it.

## Setup

- The backend on this branch, with the demos' pictures in its storage: steps 1 to 3 of `docs/EXERCISE_DEMOS_TESTING.md` in the backend repository. With an older backend every page looks as it did before.
- A member connected to the UREC gym.

In a database without the imported catalog the three exercises are called Squat, Bench Press and Lat Pulldown.

## Manual test

1. Open the barbell back squat from **Exercise library**. It opens on **Side** and squats in a loop, 7 seconds a repetition, with the thighs and glutes in orange. The machines it's done on are listed under it, each with a map button.
2. Tap **Front**, **Back** and **Side**. The picture changes at once, without a flash of the old view, and starts from standing.
3. Press pause halfway down: it freezes there. Tap another view: it shows that view's first position and stays paused. Press play: the repetition starts from the top.
4. Tap a machine under the demo. Its page opens, and Back returns to the squat.
5. On a machine with several exercises, swipe through them. Exercises with a demo come first, and only the one on screen moves. All cards have the same height, also one without a demo. Tapping the exercise's name opens it; tapping the views or pause doesn't.
6. Open the barbell bench press. The first card is the 3D demo, with **Top** in place of Back. Swipe: the other variations still show their flat drawings.
7. Put **Machine Chest Press** in today's workout, press **Start**, then the swap icon on its card. **Barbell + bench** shows the 3D demo and **Replace** still works.
8. Add an exercise to a workout and search for `squat`. The barbell back squat has a small picture, which doesn't move.
9. On one of these machines, tap **Call staff** twice. Under the status, open a demo: it plays, and Back returns to the open request. Then cancel the request.
10. Turn on reduce motion (Android: **Remove animations**; iOS: **Reduce Motion**) and restart the app. Demos wait on their first position until you press play.
11. Play a demo, turn on airplane mode and tap another view: it still plays.
12. Rename the `exercise-demos` folder in the backend's storage and open a demo this phone hasn't shown yet. You get a plain green square with **Retry demonstration**. Name the folder back and tap it: the demo plays.
13. Switch **Display** to Dark, then to a custom theme. The square stays dark green and everything on it is easy to read.
14. On Android, swipe in from the left edge, and use the back button: both go back one page.
15. On a real phone, scroll the exercise page while a demo plays. It should be as smooth as when it's paused.

## Automated checks

```bash
npx jest exercise-demo-views exercise-detail machine-details plan-exercise-picker demo-player-screen demoPlayer help-request-screen nested-tab-navigation slide-fade
npx tsc --noEmit
npm run lint
```

They cover switching views, one loop at a time, pausing, reduce motion, a picture that won't load, exercises without a demo and responses of an older backend.

How the pictures are made, checked and published: `tools/exercise-demos/README.md`. Nothing in the app may import from `tools/`.

## Platform status

- **Android:** steps 1 to 14 done on the emulator on 2027-01-01, with the first three demos, except for pressing **Replace** (step 7), canceling the request in the app (step 9) and a custom theme (step 13). Step 15 needs a real phone: the emulator drops frames even while a demo is paused.
- **iOS:** not run yet.
