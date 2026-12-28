# Testing Matt on a phone

Sign in with a plan that has at least two exercises scheduled today. Open **Workout**, tap **Start workout**, then tap **Matt** beside the plan name and allow microphone access. The first card should highlight, and Matt should read its set targets and ask you to confirm them.

Try each interaction while Matt is listening.

- Edit reps or weight in the highlighted card. Matt should acknowledge the change and use the new target.
- Say “Change to three sets of eight reps.” Check that the set rows update.
- Tap **I got the Machine** on another card, or say “The barbell is taken, I’m going with Lat Pulldown,” using an exercise or equipment name from the plan. Check that Matt highlights and coaches that card.
- Tap **Set done** or say “set done.” Complete the remaining sets and check that Matt advances to the next card.
- Tap **Stop Matt**. Voice and the coaching controls should close while the sets you logged stay in the workout. **Finish** saves the workout.

## Development setup

Use a native development build. Install dependencies with `npm ci` and install iOS pods before building. The postinstall adjustment to the ElevenLabs WebRTC client lets the voice session join before the provider enables microphone capture. Review this adjustment when upgrading the SDK. Native integration includes the MattPocket Expo module, LiveKit startup in each app delegate, and the iOS audio background mode.

The companion backend serves authenticated `POST /api/matt/voice-token`. Configure `ELEVENLABS_API_KEY` and `ELEVENLABS_AGENT_ID` in its environment. The Spotter agent needs its existing session-state, exercise-guidance and workout-action client tools plus the first-message override. The mobile bundle receives a short-lived conversation token. Use the backend's optional plan-target migration for databases managed with migrations.

## Personalized user context

Matt voice and the AI tab’s chatbot now share backend context for the member’s selected plan, saved training history, connected gym inventory and relevant exercises. See [Personalized assistant context](ASSISTANT_CONTEXT.md) for API integration, refresh behavior, provider prerequisites and manual checks. Gym inventory does not include live equipment availability.
