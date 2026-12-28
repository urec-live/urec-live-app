# Native provider authentication

Google uses `@react-native-google-signin/google-signin` and Apple's native sheet uses `expo-apple-authentication`. Both feed the existing AuthContext session persistence and guest-workout backup behavior. Username/password and the close/guest actions remain available. Provider buttons are available on both sign-in and registration; Apple renders only when the device supports it.

Public Google defaults live in `constants/nativeAuth.ts`; optional `EXPO_PUBLIC_GOOGLE_CLIENT_ID` and `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` overrides require a Metro restart. Changing the iOS OAuth client also requires updating the reversed-client URL scheme in `app.json` and the tracked native Info.plist. No private Apple material belongs in this repository.

## Build

Native dependencies require a new development/production binary; an OTA JavaScript update alone is insufficient. Expo Go does not include the Google library.

```bash
npm ci
pod install --project-directory=ios
npm run ios
# On Android with its SDK and emulator configured:
npm run android
```

The tracked iOS project includes Apple entitlements, Google's callback scheme and explicit callback handling in the custom AppDelegate/SceneDelegate flow. The matching Expo config plugins preserve required configuration for future regeneration. Avoid clean prebuild: this app has custom tracked native source.

The local Android OAuth client is registered for package `com.tanboyy.urecliveapp` and SHA-1 `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25`. EAS/Play signing certificates require additional OAuth Android clients. An Android client ID is registered in Google Cloud; it is not passed as `webClientId` in JavaScript.

## Backend and manual checks

Use the compatible backend branch `feature/native-apple-google-sign-in` and its `NATIVE_PROVIDER_AUTH.md`. Set a local `EXPO_PUBLIC_BACKEND_ORIGIN` without `/api`, restart Metro, then reopen `/login` on the native client.

1. Press each available provider button; cancel and verify password login and close remain usable.
2. Complete sign-in with a disposable account; verify navigation to Workout and session restoration after relaunch.
3. Repeat Apple login, including Hide My Email. Only the first new account should trigger automatic guest-workout backup.
4. Disconnect the backend, retry sign-in, verify the network error, restore connectivity and retry.
5. Test username/password fallback and registration.
6. Delete a disposable Apple account through Profile settings; the backend must revoke Apple authorization and then delete UREC data.

Apple will refuse a new identity whose email belongs to an existing UREC account; use that account's password login. Authenticated provider linking is a separate flow. Real provider completion requires the account owner's interaction; automated tests mock the provider UI and token exchange.

Automated checks: `npx tsc --noEmit`, focused ESLint, and `npx jest __tests__/native-sign-in.test.ts __tests__/login-unreachable.test.tsx --runInBand`.

## Current local validation (2026-12-22)

- iPhone 17 Pro / iOS 26.1 simulator: native build installed; both provider buttons render and open their system prompts. Google cancellation restores the form. Apple reports no Apple Account signed into the simulator; dismissing restores the form and shows a retry message.
- TypeScript, focused ESLint, and 14 focused app tests pass. Backend has 13 passing focused tests with provider boundaries mocked.
- Metro: `http://localhost:8081`; isolated backend: `http://127.0.0.1:18121`. The ignored `.env.development.local` selects this backend; `.env.local` retains its prior origin.
- Real provider authentication, Android execution, and production deployment are pending.
- Xcode's existing signing team is `3FSK65C843`; the supplied Apple key belongs to `KRBV7RCV35`. For an actual device/App Store build, select the team that owns the configured App ID and key (`KRBV7RCV35` per the supplied details) in local signing configuration. Do not mix a key from one team with an App ID owned by another. Existing checked-in signing settings were preserved.
