# Community rules: testing guide (app)

Google Play's user-generated content policy wants members to agree to rules before they post. This
branch (`feature/community-rules`, in the app and the backend) adds:

- **The rules text**, generated with the privacy site: `privacy-site/build.py` writes
  `privacy-site/public/community-rules/index.html` and `constants/communityRules.json`.
  `app/community-rules.tsx` shows it (sign-in footer, the sign-up box's link, Settings → Privacy, the chat sheet).
- **A sign-up box**: "I agree to the Community rules and Privacy policy". Register stays off until it's
  ticked, and the register call sends `acceptedCommunityRulesVersion` (the backend refuses a
  registration without the current version).
- **A chat gate**: a member whose account hasn't agreed sees `CommunityRulesSheet` on opening community
  chat or a DM. Reading works; the composer stays off after **Not now** (a "Review rules" bar brings the
  sheet back) and turns on after **Agree** (`POST /api/users/me/community-rules`). The backend refuses
  sends (`COMMUNITY_RULES_REQUIRED` on `/user/queue/errors`) and photo uploads (403 with that code)
  until then; either brings the sheet back.

> **The rules wording is a draft and needs team approval before release**, including the "AI answers"
> section (the AI assistant and Matt aren't medical advice; report harmful answers). Edit the text in
> `privacy-site/build.py` (the block marked DRAFT), then run `py -3 -X utf8 build.py` (Windows) or
> `python3 build.py` from `privacy-site/`, and commit the generated files on their own.

## How the version works

- `constants/communityRulesVersion.ts` reads the version from `communityRules.json` (`RULES_VERSION` in
  build.py). The backend's `CommunityRulesService.CURRENT_VERSION` must match: raise both together.
  Raising it makes every member agree again the next time they post.
- Sign-in, registration and refresh return `communityRulesVersion`; `AuthContext` saves it with the
  user. A user saved before this change has no version, so the chat screen asks the server
  (`GET /api/users/me/community-rules`) before showing the sheet: an account that agreed on another
  device isn't asked again.

## Merging with Mario's onboarding

This branch builds the box on **main's** register form (`app/(auth)/login.tsx`). Mario's onboarding
(commit 3fa1077, on `origin/feature/workout-body-map` and `origin/feature/editable-split-plans` as of
2026-12-21, no PR yet) changes Register to save the form with `setPendingSignUp` and open
`/onboarding/goals`. The account is created later, on `app/onboarding/about-you.tsx`, through
`AuthContext.signUp`, which on this branch already sends `COMMUNITY_RULES_VERSION`. So the box stays on
the first sign-up page, and the onboarding screens need no change.

Merging the two conflicts in three files (checked 2026-12-21 by applying this branch onto
`feature/workout-body-map` in a throwaway worktree: 81 suites / 686 tests, tsc and lint pass):

- `app/(auth)/login.tsx`, one hunk in the register branch of `handleSubmit`: keep this branch's
  `if (!agreed) { … return; }` check, then onboarding's `setPendingSignUp(…)` and
  `router.push("/onboarding/goals")`. Drop this branch's `try { await signUp(…) … }` block there.
- `__tests__/login-unreachable.test.tsx`: keep onboarding's side. This branch's two "Registration
  Failed" tests no longer apply, since About you shows the server's reason (`onboarding.test.tsx`).
- `__tests__/community-rules.test.tsx` merges without markers, but two tests fail. Change "won't register
  until the box is ticked" to call `clearPendingSignUp()` first and to expect
  `mockRouter.push("/onboarding/goals")` and `getPendingSignUp()` (`@/services/pendingSignUp`) instead
  of `signUp`. Delete the "Rules on a failed registration" block and the then-unused `waitFor` import.

## Automated tests

```bash
npx jest __tests__/community-rules.test.tsx __tests__/community-rules-chat.test.tsx __tests__/community-rules-auth.test.tsx __tests__/profile-settings.test.tsx __tests__/login-unreachable.test.tsx __tests__/privacy-policy-community-rules.test.ts
```

- `community-rules.test.tsx`: Register stays off until the box is ticked; switching to sign-in unticks
  it; the box's links and the sign-in footer open the rules and the privacy policy; the rules screen
  shows the generated text; the register body carries `acceptedCommunityRulesVersion`; the status and
  accept requests; a rules 403 is told apart from other 403s; the server's refusal reason is shown.
- `community-rules-chat.test.tsx`: the sheet in community chat and in a DM; the composer stays off after
  Not now (typing, Send and GIFs do nothing) and works after Agree; a failed Agree keeps the sheet with
  an error; an account that agreed elsewhere isn't asked; a saved agreement skips the server check; a
  send refused with `COMMUNITY_RULES_REQUIRED` brings the sheet back; the hook reports refused sends and
  uploads, and only for that code.
- `community-rules-auth.test.tsx`: registration sends version 1 and saves it; sign-in saves what the
  server says (null for an account that never agreed, or an older backend); agreeing in chat is saved
  and survives a restart; the setter is stable.
- `privacy-policy-community-rules.test.ts`: the generated privacy policy, in the app and on the website,
  says the agreed rules version is stored, and is dated December 21, 2026 (the date of this policy change).

Google-created accounts can't be tested by hand without a real Google account: they start with no
version and are asked in chat like any account that hasn't agreed. The backend's
`CommunityRulesServiceTest` covers that.

## Manual test

Backend from the same branch, app as a dev build on the emulator.

1. **Sign-up box.** Sign-in screen → "Don't have an account? Register". Fill in the form: Register is
   dimmed. Tap "Community rules" in the box's text: the rules open; back. Tap "Privacy policy": the
   policy opens; back. Tick the box, Register: the account is created.
2. **Rules screen.** Sign out. The sign-in footer has "Community rules": it opens the rules.
   Signed in: Profile → Settings → Privacy → Community rules opens them too. Profile → Settings →
   Privacy policy reads "Last updated: December 21, 2026" and, under Community features, "We also
   store which version of the community rules you agreed to."
3. **Chat gate.** Use an account that hasn't agreed: one from before this change, or reset one with
   `UPDATE users SET community_rules_version = NULL WHERE username = '<name>';` (local database only).
   Sign in again, open League → community chat: the rules sheet opens. Messages still show behind it.
   Tap **Not now**: the message box is greyed out, Send/GIF/📷 do nothing, and a "Review rules" bar shows.
   Tap it: the sheet is back. Tap **Agree**: the box works; send a message.
4. **DM.** Reset the account again, sign in, open a DM: the same sheet, Not now keeps the box off.
5. **Server check.** With the account still not agreed, take its token and try:
   ```bash
   curl -s -H "Authorization: Bearer $TOKEN" http://127.0.0.1:8080/api/users/me/community-rules
   curl -s -o /dev/null -w "%{http_code}\n" -H "Authorization: Bearer $TOKEN" -F "file=@photo.jpg;type=image/jpeg" http://127.0.0.1:8080/api/messaging/media
   ```
   The status says `"accepted":false` and the upload answers 403 (with
   `CHAT_MODERATION_MEDIA_ENABLED=true`). After Agree in the app, the upload answers 201.
6. **Rules changed.** In the app with an agreed account, set the column back to NULL in the database
   (simulating newer rules), and send a message: it fails with "Agree to the rules first", and the
   sheet opens.

Note: workout-friend nudges are DMs, so an account has to agree before it can send one.
