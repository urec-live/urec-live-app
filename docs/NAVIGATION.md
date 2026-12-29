# Member app navigation

The root Stack contains `(tabs)` and onboarding, which covers the tab bar (see Above the tabs). Each native bottom tab owns a Stack; detail screens and authentication routes live inside these stacks so the tab bar remains mounted. Tab presses use React Navigation's bottom-tab actions. Do not add a second bottom bar or manually translate tab presses into root-stack routing actions.

| Tab group | Landing URL | Detail routes |
| --- | --- | --- |
| `(workout)` | `/workout` | Workout library/categories, workout session, exercise details/custom exercises, plan editor, Matt, demo player |
| `(equipment)` | `/equipment` | Machine details, exercise details, help request, report a problem, reports, demo player |
| `(history)` | `/history` | Exercise progression, session summary |
| `(league)` | `/league` | Community chat, direct messages, member profiles |
| `(ai)` | `/ai` | Matt |
| `(profile)` | `/profile` | Profile settings, measurements/progress, plan editor (`/profile/plan`), Sessions (placeholder), gym connection, reports, privacy/support, sign-in |

Parenthesized groups do not change public URLs. Existing links such as `/machine/12`, `/report-issue`, and `/settings/plan` continue to resolve. Shared screens have thin route files that import one implementation from `screens/`; do not restore duplicate routes at the root.

Exercise details are shared between Workout and Equipment. Use a group-qualified pathname when opening a shared route so the originating stack is explicit:

- Workout: `/(tabs)/(workout)/exercise/[id]`
- Equipment: `/(tabs)/(equipment)/exercise/[id]`

`ExerciseNavigationContext` keeps variation links in the current exercise stack. Other shared destinations (Matt, reports) also use qualified paths where the caller needs a particular tab. Ordinary unique destinations can keep their public URLs.

Each stack declares its landing screen with `unstable_settings.initialRouteName` for direct links and back navigation. Tabs preserve their own stack when switching destinations. Profile retains the existing behavior of returning to Profile home when its tab is pressed. Authentication guards remain next to the protected stack screens. Gym prerequisites render inside the affected tab through `GymRouteGate`, rather than replacing the root navigator.

## Above the tabs

Only these sit in the root Stack, declared in `app/_layout.tsx`. Everything else belongs in a tab's stack.

- `onboarding/*`: opened from the sign-up form inside Profile's stack and finished on the Workout tab. It spans signing up, so it's outside the auth guards, and there are no tabs to wander off to halfway. Leave it with `router.dismissTo("/workout")`, or `router.dismissTo("/login")` to go back to the filled form; `router.replace` would stack a second tabs navigator.
Workout Splits lives inside both Workout and Profile stacks, behind their member guards. The list, picker, draft and plan editor share implementations in `screens/workout-splits/`. `SplitNavigationContext` supplies group-qualified paths so every step and Finalize stays in the originating tab. Back returns to Settings or Today’s workout, and the native tab bar stays available throughout. Public `/workout-splits/*` links still resolve to a tab-owned flow.

`__tests__/root-screens-navigation.test.tsx` checks both with the real root layout.

## Equipment popups and carousels

Help requests and reports use `containedTransparentModal` inside Equipment's Stack. This keeps the machine mounted beneath the sheet and leaves the tab bar visible and usable. `EquipmentActionSheet` sizes to its content with a 65% maximum; longer content scrolls. Keep sheet layout constraints in that shared component and preserve shrinking scroll containers in its screens.

The exercise and equipment carousels keep a stationary rounded outer card. Each sliding page contains its own numbered badge. Route refactors should not move the rounded background onto individual pages or move the badge outside them.

## Verification

Run `npx jest --runInBand nested-tab-navigation tab-layout machine-details help-request-screen report-issue exercise-detail exercise-catalog-preview`. The routing test uses the actual route inventory and production navigator layouts, with leaf data/UI replaced by fixtures. Jest checks selected native tab state, stack history, direct links, guards, and popup dismissal. UIKit's lazy screen attachment and swipe behavior require a native device check.

On iOS/Android:

1. Open Equipment → a machine → an exercise, then go back to the same machine.
2. Switch to History and return to Equipment; the machine should remain open.
3. Open Report a problem. Confirm its content height, 65% maximum and scrolling. Switch tabs and return, then close it without submitting.
4. Open an existing help request (or `/help-request` for its empty state), then close it. Do not create a staff request solely to validate navigation.
5. Swipe the carousels in both screens; their number badges should move with the pages while the outer card stays fixed.
6. Open Profile settings, switch away and tap Profile; Profile home should open. Check guest sign-in and confirm main tabs remain accessible.
