# UREC Live iOS manual QA checklist

Use this checklist for the App Store fixes on `fix/ios-app-store-blockers`. Check a box only after the expected result is observed. Record failures with the build number, device, account role, exact steps, and a screenshot or log that contains no credentials or real member data.

| Component | Baseline revision |
| --- | --- |
| iOS member app | `f81eb0f` |
| Backend | `6fb45cf` |
| Admin web | `48fbcdd` |

**Test date:** __________  **Tester:** __________  **iOS version and device:** __________

**Build number:** __________  **Backend and admin environment:** __________

## 1. Set up disposable test data

- [ ] Start the matching backend against a disposable database. For a local run, use the backend repository's `bash scripts/run-local-standalone.sh` with JDK 21. Then start the admin app with `npm start` and confirm it uses the same backend. The admin's local default is `http://localhost:8080`.
- [ ] Install an iPhone development build connected to that backend. For the signed release checks in section 2, use the actual internal TestFlight candidate and its approved backend. Use only synthetic data for deletion, reports, and blocked messages.
- [ ] Create three member accounts, A, B, and C, one separate staff/admin account, and one disposable deletion account. Give A a saved workout plan and test gym. Sign A and B into separate devices or simulators for live chat. Keep C available as an unaffected participant.
- [ ] Confirm chat media is disabled in the environment used for release checks. The standalone backend uses the test profile, which enables media unless you pass `--chat.moderation.media-enabled=false`. Confirm Matt and the text assistant have test provider credentials before testing accepted AI requests.

## 2. Production backend configuration

- [ ] From the app repository, run `env -u EXPO_PUBLIC_BACKEND_ORIGIN node scripts/validate-production-origin.cjs --production`. It fails and tells you to set the approved HTTPS origin.
- [ ] Repeat with `EXPO_PUBLIC_BACKEND_ORIGIN=http://localhost:8080` and with the approved HTTPS origin plus `/api`. Both fail. The approved HTTPS origin without `/api` or `/ws` passes.
- [ ] Check that the EAS production environment has the approved API origin. On a physical iPhone with the signed TestFlight candidate, turn off Wi-Fi and use cellular. Sign in, load workout history, and send a message to a test peer. History loads and the peer receives the message live.
- [ ] From the admin repo, compare the production environment file against the existing production configuration. It still points to the configured Render API. Run the staff workflow against a disposable local or approved test backend.

## 3. Self-service account deletion

- [ ] On the disposable deletion account, create a workout or plan and a test chat post. Open **Profile → Settings → Delete account**. **Permanently delete account** stays disabled until you type `DELETE`.
- [ ] Type `DELETE`, tap **Cancel**, then reopen the confirmation. The account still works and the confirmation field is empty.
- [ ] Begin deletion while offline. A failure message appears and the screen lets you try again. Reconnect, submit again, and confirm the app returns to sign-in after successful deletion.
- [ ] Attempt to sign in with the deleted account's old credentials. Sign-in fails. From a second client already signed into that account, make a fresh authenticated request. The deleted session loses access.
- [ ] From another test account, confirm the deleted member's test post and account-linked fixture data are no longer available. Confirm unrelated accounts and their activity still work.
- [ ] Re-register the same username and email. The new account has no old workout, profile, or chat history. If you kept an old session active on another client, it still cannot access the new account.
- [ ] If the test environment can seed an existing chat photo, verify the background cleanup removes its storage object. Where object storage is used, check the disposable test bucket independently of the iPhone UI.

## 4. Privacy policy and support

- [ ] Before signing in, open **Privacy policy** from the sign-in screen. Repeat from **Profile → Settings → Privacy policy** while signed in. Both show the same policy and back navigation returns to the correct screen.
- [ ] Read the sections about Matt, the UREC AI assistant, guest mode, notifications and deletion. They name the relevant providers, explain the data shared, and describe how to stop voice coaching or delete an account.
- [ ] At the bottom of the policy, **Privacy questions → Email privacy questions** opens a new email to the privacy contact from `privacy-site/config.json`.
- [ ] Open **Help & support** from sign-in, Profile Settings, and chat. Each opens the same screen with the selectable support inbox `Rubyrumbleter@proton.me`, no placeholder note, and instructions to press and hold a message to report it.
- [ ] Before submission, confirm the support inbox is monitored, confirm live AI retention settings, and verify that the published privacy and support URLs in App Store Connect open over HTTPS without signing in.

## 5. Matt voice and UREC text assistant consent

Use a fresh screen for each consent test. To check for early requests, use test-environment logs or a network inspector. For Matt, look for `/api/matt/voice-token`; for the text assistant, look for `/api/chat`.

- [ ] Open the standalone Matt screen without starting voice. There is no spoken greeting, microphone prompt, or voice-token request.
- [ ] From a planned workout, tap **Start Matt** and choose **Not now**. The disclosure names ElevenLabs and describes the voice and workout data shared. No request starts, and you can log a set manually.
- [ ] Tap **Start Matt** and choose **Allow and start Matt**. If the OS asks for microphone access, grant it. Voice connects, Matt responds, and a test coaching action updates the workout. Repeat the consent check from the standalone Matt screen.
- [ ] Tap **Stop Matt**. Coaching and microphone use end, and logged sets remain. Start again and confirm the sharing prompt appears again. If you deny microphone access after consenting, manual workout controls remain usable.
- [ ] In the UREC AI assistant, type a synthetic question and tap **Send message**. The prompt names Groq and Tavily. Choose **Not now** and verify the draft remains and no chat request was sent.
- [ ] Send again and choose **Allow and send**. The question is sent and the assistant responds with the test provider configured. A follow-up in the same conversation sends without another prompt. Fully close and reopen the app, then send from a fresh assistant conversation. The prompt appears again.

## 6. Member blocking and content filtering

- [ ] Before blocking, send an ordinary Community Chat post and exchange DMs between A and B. Verify both members can load the history and the DM appears in the inbox.
- [ ] As A, long-press a B community post, tap **Block member**, then cancel. B's post remains visible and DMs still work.
- [ ] Repeat and confirm the block. On A's screen, B's post disappears. On both accounts, reopen community history and the DM inbox. The other account's posts and conversation are hidden.
- [ ] With both accounts connected, have A and B each post ordinary text in Community Chat. C receives both posts. A and B do not receive each other's posts. Direct messaging between A and B cannot deliver in either direction.
- [ ] As A, open **Profile → Settings → Blocked members** and unblock B. Reopen the chats and verify ordinary community posts and DMs work again in both directions. Also verify the block action is available from the DM header.
- [ ] Send a synthetic test phrase included in the configured moderation policy, in both Community Chat and a DM between unblocked accounts. The sender sees rejection feedback. No other member receives it, and reloading history does not show it. Ordinary workout text still sends successfully.
- [ ] With release media settings, verify the composer has no camera or GIF/sticker controls. If using the API or a compatible older test client, attempt a photo upload or media send. The server rejects it and other members see nothing.

## 7. Staff report review

Use disposable member reports and the [admin Chat Reports page](http://localhost:4200/chat-reports).

- [ ] As A, report a normal test community message from C. Add a reason and note. Create a second report on a different message with known timing. If testing with a second channel, use a DM involving the reporting account.
- [ ] Sign in as staff. Open **Chat Reports** and confirm the reports appear with the oldest open item first. Verify the report count, sender, channel, original content, reporter, reason, note, and waiting-since date. Change the channel filter and confirm it affects the list.
- [ ] Submit another test report while the queue is open. Wait for the next refresh cycle or use **Refresh reports**. The new report appears without navigating away.
- [ ] Choose **Keep message** on a test report, then cancel. The report remains open. Repeat and confirm. It leaves the open queue, the counts update, and the original message remains visible in member chat.
- [ ] Choose **Remove message** on another report, then cancel. The message stays visible. Repeat and confirm. The report leaves the open queue and the member chat shows a **Removed by staff** placeholder.
- [ ] Enable **Show resolved**. Verify both outcomes, staff usernames, and resolution timestamps. There are no keep or remove actions on resolved report cards.
- [ ] In two staff sessions, open the same report. Resolve it in the first, then attempt a stale decision in the second before it refreshes. The second session reloads the queue and the first decision remains recorded.
- [ ] Simulate losing the local backend connection and refresh the queue. The page shows an error with **Retry**. Restore the connection, retry, and confirm the queue is back.

## Sign-off

- [ ] All release-critical checks passed on the pinned build or have a linked issue with the exact reproduction steps.
- [ ] The final TestFlight build number, backend revision, admin revision, and test evidence are recorded.
- [ ] The reviewer demo account, monitored support address, and public privacy URLs have been checked from outside the gym network.
