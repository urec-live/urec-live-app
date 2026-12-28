# RackHaven display preferences

Member-app scope: app display name and color roles only. Existing screen layouts,
fonts, icons, gym names, data, routes and backend identifiers are retained.

Open **Profile → Settings → Preferences → Display** while signed in.

1. Select **RackHaven Original** and **Light**: the app uses Volt Lime, charcoal
   text and off-white surfaces. Visit Workout, History, AI and Profile; confirm
   their existing content and layout remain intact.
2. Select **Dark**: surfaces, text, navigation, sheets and status bars adapt
   immediately. Return to Display and choose **System**; change device appearance
   and confirm the app follows it. Restore the device's original appearance.
3. Select **Custom theme**. Open **Custom accent**, choose a swatch or enter a
   six-digit hex value, then save. Check both appearances and filled-button text.
   Invalid input must stay in the editor with an error. Editing a saved accent
   while Original is selected must not switch the active theme source.
4. Terminate and reopen the app. Revisit Display; source, appearance and custom
   accent must be retained on this device. Preferences also survive sign-out.
5. Choose **Reset to default**. Expect Match my gym + System, with the saved
   custom accent cleared. The custom editor offers blue as its initial choice.
6. Connect to UREC with **Match my gym** selected. The backend returns its
   database palette: Charlotte Green `#005035`, warm UREC Gold `#B47D0A`, and Quartz
   White `#FFFFFF`. Expect green accents and controls, gold highlights, and white
   cards in Light mode; Dark uses readable derived ramps. Switch to Original or
   Custom and confirm the gym palette no longer overrides those choices.
   Unknown gyms without a palette continue to fall back to RackHaven Original.
   The backend migration is `migrations/20261227_gym_brand_palette.sql` in the
   companion backend repository. Gym directory, connection and current-gym
   responses add `brandColor`, `brandSecondaryColor` and `brandSurfaceColor`.

Preferences are device-local under `rackhaven:display:v1`. No account sync or
backend write is performed. Source and appearance are independent. Custom seeds
are preserved; text and action ramps are adjusted for readable contrast. Status
colors remain separate from the brand, and physical map status coding is retained.
App icons and artwork remain unchanged. Bundle IDs, deep links, Expo slug and
backend addresses retain their existing values. Native display-name changes
require rebuilding/reinstalling iOS or Android; a Metro refresh alone cannot rename
an installed application.

## Automated checks

```sh
npm run lint
npx tsc --noEmit
npm test -- --runInBand
```

`display-theme.test.ts` checks invalid storage/colors, contrast across both modes
and a range of seeds, and stable semantic colors. `display-preferences.test.tsx`
checks gym fallback/switching, explicit versus system appearance, validation,
reset, remount persistence, failed writes and serialized rapid updates.

Native acceptance requires iOS Simulator/device and Android Emulator/device
checks separately. A Jest or TypeScript pass does not establish Android behavior.
