# Personalized answers in Matt and the AI tab

Both channels use the authenticated backend’s shared context: the selected weekly plan, a 28-day saved-training summary, relevant older sessions, connected gym, and exercise/equipment evidence. Equipment means inventory; live occupancy is unsupported. Existing workout actions are preserved, and this change adds no saved-plan/history editing actions.

## Client integration

- `services/assistantContextAPI.ts` uses the shared authenticated HTTP client for no-store `/assistant/context` and paged `/assistant/history` reads. Personal context is not persisted to a shared client cache.
- `MattVoice` includes `personal_context` in the initial `workout_context` variable and existing `get_session_state` and `get_exercise_guidance` results. The existing ElevenLabs agent needs those tools and the existing workout-action tool; no new tool schema is required. It receives an instruction to call `get_session_state` before personal answers.
- Context refreshes after plan/session/gym mutations, workout revisions, foregrounding, and user transcripts. Results from obsolete requests, users or gyms are discarded. Account changes remount the voice provider.
- The AI tab gets fresh backend context on every answer. An optional `currentWorkout` payload supplies current app state. A plan logger publishes an owner-scoped memory snapshot; otherwise the tab uses the current exercise logger. Targets and unsaved sets stay separate from saved history.
- The AI tab remounts for account/gym changes and discards a pending answer if saved data changed during the request.
- Guest previews do not fetch or send authenticated personal context.
- Sharing notices and the privacy policy now disclose plan/history processing by Groq and ElevenLabs. Provider keys remain on the backend.

## Native manual test

Prerequisites: matching backend on its local H2 preview or your own development database, a native development build, a disposable member with a plan/history, `GROQ_API_KEY` for actual text answers, and `ELEVENLABS_API_KEY`/`ELEVENLABS_AGENT_ID` for voice.

1. Sign in, open AI, allow the sharing notice, and ask “What is my selected split?” Confirm its name and weekly schedule against the plan editor.
2. Ask about recent training and progress since an older month. Confirm dates, reps, load and units against saved history. Missing data and incomplete samples should be described accurately.
3. Edit the plan and ask again in the same conversation. Switch gyms and verify inventory recommendations follow the new connection without saying a machine is currently free.
4. Start a planned workout and enable Matt. Ask the same questions. Change a target and log a set using the existing controls and voice flow. Confirm the personal context stays current and guarded actions still work.
5. Try an account without a plan, history or gym. Answers should use known data and ask only relevant follow-up questions.
6. Switch accounts/gyms while a context read is pending. Previous private context must not appear afterward.

## Validation

TypeScript and lint passed (five warnings in unchanged files). The focused Matt voice, consent, planned-workout and workout-state suites passed 26 tests, including context refresh and stale-gym rejection. Matching backend verification ran 423 tests with zero failures/errors and three skipped.

Live Groq checks with synthetic H2 users returned different personal splits, reflected a plan edit within a conversation, and correctly compared a 70 lb August Bench Press with a 100 lb recent session. The local voice-token endpoint returns 503 because ElevenLabs is unconfigured; real voice/audio remains pending.

The changed bundle was loaded and the AI tab reopened on iPhone 17 Pro / iOS 26.1. That screen was signed out; signed-in native conversational testing and Android remain pending. Local validation used backend `http://127.0.0.1:18121` and Metro `http://localhost:8083`.
