# Testing: Android build cleanup for Google Play

Branch `fix/android-manifest-cleanup`. Files changed: `app.json`, `android/app/src/main/AndroidManifest.xml`, `android/app/src/main/res/values/strings.xml`.

**Why.** Google Play asks about every permission and foreground service an app declares. The phone build declared permissions it never uses:

| Removed | Where it came from | Why it's safe to remove |
|---|---|---|
| `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION` | `@rnmapbox/maps`' library manifest | The indoor map never shows the member's position (no `UserLocation`, no location requests). |
| `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE` | `expo-image-picker`'s library manifest, and our own manifest | Chat photos use the system photo picker, which needs no permission on Android 13+. |
| `SYSTEM_ALERT_WINDOW` | our own manifest | The app draws nothing over other apps. |
| `com.oney.WebRTCModule.MediaProjectionService` (`foregroundServiceType="mediaProjection"`) | `@livekit/react-native-webrtc` | LiveKit's screen-share service. The app never shares its screen. |

The app's name is now **UREC Live** (`app.json` `name` and `strings.xml` `app_name`, which the launcher shows).

**What stays.** `CAMERA` (chat photos), `RECORD_AUDIO` (Matt), `POST_NOTIFICATIONS` (from `expo-notifications`), and Matt's own foreground service, `edu.urec.matt.MattWorkoutService` with `foregroundServiceType="microphone|mediaPlayback"` (from `modules/matt-pocket`), plus its `FOREGROUND_SERVICE_MICROPHONE` and `FOREGROUND_SERVICE_MEDIA_PLAYBACK` permissions.

**How.** `android/` is tracked, so EAS builds use it as it is. The removals are `tools:node="remove"` entries in the tracked main manifest, which strip the library entries during the manifest merge. `app.json` `android.blockedPermissions` says the same thing, so a future `npx expo prebuild` regenerates the same entries.

## 1. Automated checks

```bash
npx jest __tests__/android-manifest.test.ts
```

`android-manifest.test.ts` (13 tests) checks:
- the name in `app.json` and `strings.xml`
- `blockedPermissions` lists exactly the five permissions
- each of the five has exactly one `tools:node="remove"` entry in the main manifest, and no plain request
- the `MediaProjectionService` remove entry, and no `mediaProjection` anywhere in the manifest
- `CAMERA`, `RECORD_AUDIO` and `INTERNET` are still requested
- Matt's service and its foreground-service permissions are untouched
- the `expo-notifications` plugin (the source of `POST_NOTIFICATIONS`) is still listed

**Mutation check.** With main's manifest put back, 6 tests fail. With the old `name` in `app.json`, 1 fails.

**Merged manifest.** The real proof is Gradle's merge. From `android/`:

```bash
./gradlew :app:processReleaseMainManifest
grep -E 'LOCATION|EXTERNAL_STORAGE|SYSTEM_ALERT_WINDOW|mediaProjection' app/build/intermediates/merged_manifest/release/processReleaseMainManifest/AndroidManifest.xml
```

The `grep` prints nothing. Then check that these are still there:

```bash
grep -E 'CAMERA|RECORD_AUDIO|POST_NOTIFICATIONS|microphone\|mediaPlayback' app/build/intermediates/merged_manifest/release/processReleaseMainManifest/AndroidManifest.xml
```

**Debug builds still list `SYSTEM_ALERT_WINDOW`.** It comes from `android/app/src/debug/AndroidManifest.xml` (Expo's template; React Native's dev tools, such as the performance monitor, draw an overlay). A build-type manifest outranks the main manifest in the merge, so the main manifest's remove entry doesn't reach it. Release builds, the only ones uploaded to Play, don't have it. To check the build that's installed:

```bash
"$ANDROID_HOME/build-tools/<version>/aapt2" dump permissions <apk>
```

## 2. Manual checks

This is a native change: rebuild the dev client before testing (`npm run android`, or `./gradlew app:installDebug` with Metro running).

1. **Name.** The launcher label under the app icon reads **UREC Live**.
2. **No location prompt.** Open every tab, the Equipment map and chat. Android never asks for location. In Settings → Apps → UREC Live → Permissions, Location isn't listed.
3. **Photos from the library.** In community chat, tap 📷 → photo library. The system photo picker opens with no permission prompt. Pick a photo and send it.
4. **Photos from the camera.** Tap 📷 → camera. Allow camera access, take a photo and send it.
5. **Map.** The Equipment tab's map draws its floors and machines.
6. **Matt in the background.** Start a guided workout with Matt. When he speaks, press Home (or turn the screen off on a real phone). Matt keeps talking, and the "Matt" notification stays in the shade. Come back and end the session.

**Known limit.** On Android 9 and older (API 28 and below), `expo-image-picker` asks for `WRITE_EXTERNAL_STORAGE` before it opens the camera. Without that permission, taking a photo fails there (picking from the library still works). If those versions matter, add `<uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="28"/>` instead of removing it.

## 3. Google Play Console

- Foreground service declaration for Matt: type **microphone** and **media playback**, used while a guided workout with the voice coach runs. Attach a short screen recording of a Matt session continuing after Home is pressed.
- The Data safety form no longer needs a location answer.
