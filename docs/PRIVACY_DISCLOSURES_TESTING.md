# Testing: privacy disclosures and support contact

Branch `fix/privacy-disclosures` (app only). Google Play plan 4.

## What changed

- **Help & support** (`app/support.tsx`) shows the support inbox `Rubyrumbleter@proton.me` (`constants/support.ts`). The "Placeholder address. This inbox is not monitored." note is gone.
- **Privacy policy screen** (`app/privacy-policy.tsx`): the email row at the bottom is now **Privacy questions → Email privacy questions**. It uses the contact from `privacy-site/config.json`.
- **Privacy and deletion contact** (`privacy-site/config.json` `contactEmail`): now the same support inbox, `Rubyrumbleter@proton.me`, instead of a team member's Gmail. Privacy questions, the policy text, and the website's account deletion button and links all use it.
- **Policy text** (`privacy-site/build.py`), regenerated into `privacy-site/public/` and `constants/privacyPolicy.json`:
  - Last updated: December 21, 2026.
  - **Body measurements**: saved privately with the account on the server (backend #36 / app #47). Earlier on-device values move to the account the next time they're opened. They're deleted with the account.
  - **Guest mode** (new): guest workouts stay on the device. The AI preview's random guest token sits in secure storage. The server keeps a hash of the token with the preview counts and no expiry date. Answers are kept for about an hour, and an IP hash for rate limiting is deleted within about an hour.
  - **Notifications**: workout nudges go through the Expo push service, then Firebase Cloud Messaging on Android or the Apple Push Notification service on iOS. A nudge carries both usernames. The token is removed when nudges are turned off, on sign-out, or when the account is deleted.
  - Account deletion now lists body measurements and push tokens. A new paragraph says guest data isn't linked to an account.
  - The QR scanner sentences are gone. #44 removed the scan route and edited the JSON by hand, but not `build.py`, so the website still described it.

## Automated checks

```sh
npm ci
npx jest --runInBand __tests__/support-screens.test.tsx __tests__/privacy-policy-content.test.ts
npm run lint
npx tsc --noEmit
```

- `support-screens.test.tsx` checks the support address, that the placeholder note is gone, the back routes, and the privacy row's label, its mailto and its fallback alert.
- `privacy-policy-content.test.ts` checks that `constants/privacyPolicy.json` matches `privacy-site/public/privacy/index.html` block for block, so a hand edit to either fails. It also checks each new disclosure, the privacy contact, and the deletion page.

## Regenerating the policy

Edit the text in `privacy-site/build.py` only, then from `privacy-site/`:

```sh
python3 build.py            # macOS / Linux
python -X utf8 build.py     # Windows (the text has non-ASCII characters)
```

Commit `privacy-site/public/` and `constants/privacyPolicy.json`. Running it again on a committed tree should leave `git status` clean.

## Manual test

Needs a dev build of this branch on an emulator or simulator, and any backend. Only the sign-in and settings screens are used.

1. **Help & support, signed out:** on the sign-in screen, open **Help & support**. You see `Rubyrumbleter@proton.me`. Long-press it to select or copy it. There is no "Placeholder address" line. **Go back** returns to sign-in.
2. **Help & support, signed in:** open it from **Profile → Settings** and from a chat room. It's the same screen, and back returns where you came from.
3. **Privacy policy:** open **Privacy policy** from the sign-in screen and from **Profile → Settings**.
   - The second paragraph reads "Last updated: December 21, 2026".
   - There's a **Guest mode** section, and **Body measurements** mentions "our servers".
   - **Notifications** names Firebase Cloud Messaging.
   - Nothing mentions a QR scanner.
4. **Privacy contact:** at the bottom, the group is **Privacy questions**. Tap **Email privacy questions**: your mail app opens a new email to `Rubyrumbleter@proton.me`. With no mail app set up, an alert shows that address instead.
5. **Website preview:** from the repository root, run `python3 -m http.server 4173 --directory privacy-site/public --bind 127.0.0.1` and open `http://127.0.0.1:4173/privacy/`.
   - It has the same text as the app.
   - `/delete-account/` lists "body measurements and weigh-in history".
   - On `/delete-account/`, the deletion button and both email links go to `Rubyrumbleter@proton.me`, and no page mentions a Gmail address.

## After merge

The live privacy site is a Render static site (`privacy-site/render.yaml`) that builds from `main`. Whoever owns the Render service redeploys it, then checks that `/privacy/` shows "Last updated: December 21, 2026" and `/delete-account/` lists body measurements. Update the Play Console Data safety form to match the policy.
