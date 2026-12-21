# Reporting AI answers: testing guide (app)

Google Play's AI-generated content policy: members must be able to report offensive AI output without
leaving the app. Branch `feature/report-ai-content` (app, backend, admin). The backend stores each
report with the reported text (`POST /api/ai/reports`, see the backend's `docs/AI_REPORTS_TESTING.md`);
staff review them in the admin site's **AI answers** tab.

## What changed

- **`reportAiContent({ source, reason, note, prompt, content })`** in `services/chatAPI.ts`. Signed in
  (`hasStoredSession()` in `authAPI.ts`, the same saved token the request interceptor sends), it posts
  with the member's sign-in; otherwise it goes through `guestAiAPI.report` with the AI preview's
  `X-Guest-Token`. Fields are trimmed and cut to the server's limits (note 500, prompt 2000, content
  4000, keeping the newest end of the content). `aiReportError()` turns failures into the modal's message.
- **AI tab** (`app/(tabs)/ai.tsx`): every assistant answer (not a failed send) has a **Report** flag. It
  opens `ReportMessageModal` (new `title` / `subtitle` props) as "Report this answer", and sends that
  answer plus the question asked just before it. Members and guests alike.
- **Matt**: `MattVoice` records each turn (`services/mattTranscript.ts`, the last 6, in memory only,
  cleared when a new session starts and when the Matt screen or workout screen closes).
  `components/matt/ReportMattButton.tsx` shows **Report Matt** once Matt has said something: inside
  the voice panel during the session (and after a guest preview ends), and on `app/matt.tsx` and
  `app/workout-session.tsx` after Matt is stopped. The report carries the turns as "Matt: …" / "Me: …"
  lines, as they were when Report was pressed.
- **Privacy**: the policy has a "Reporting AI answers" section (`privacy-site/build.py`, regenerated),
  and its "Last updated" date is December 21, 2026.

## Automated tests

```bash
npx jest __tests__/ai-reports.test.tsx __tests__/matt-voice.test.tsx __tests__/ai-consent.test.tsx __tests__/chat-components.test.tsx __tests__/privacy-policy-ai-reports.test.ts
```

- `ai-reports.test.tsx`: the flag sends the right answer and the question before it (second of two
  answers); a failed submit shows the error, keeps the modal open, and retrying works; failed sends have
  no flag; a guest's report goes through the guest API; Report Matt is hidden until Matt speaks, sends the
  last 6 turns as they were when pressed, and shows a 429 error; `reportAiContent` trims to the limits,
  leaves out empty fields, and picks member or guest; `aiReportError`; the transcript store.
- `matt-voice.test.tsx`: `MattVoice` records Matt's and the member's turns, starts fresh per session,
  shows Report Matt, and keeps the turns after it unmounts.
- `privacy-policy-ai-reports.test.ts`: the generated policy, in the app and on the website, has the
  Reporting AI answers section and is dated December 21, 2026.

## Manual test

Backend and admin from the same branch, app as a dev build. Keep paid AI calls few.

1. **AI tab, member.** Ask one question. Under the answer, tap **Report**: "Report this answer" opens.
   Pick a reason, add a note, tap Report: "Report sent". In the admin site → AI answers, the report shows
   source AI tab, your username, the question and the answer.
2. **Failed report.** Stop the backend, report another answer: an error shows and the modal stays open.
   Start the backend and tap Report again: it's sent.
3. **AI tab, guest.** Sign out, open the AI tab (preview), ask one question, report the answer. Admin
   shows it with reporter "Guest".
4. **Matt.** Start Matt from a workout (under a minute), wait for his greeting, tap **Report Matt**,
   pick a reason and send. Stop Matt: Report Matt stays until you leave the screen. Admin shows the
   report with source Matt and his greeting in the text.
5. **Privacy policy.** Profile → Settings → Privacy policy: "Last updated: December 21, 2026", and a
   "Reporting AI answers" section. The website (`privacy-site/public/privacy/`, served locally) matches.
