import {
  ConversationProvider,
  useConversation,
} from "@elevenlabs/react-native";
import { AudioDeviceModule, AudioEngineMuteMode, AudioSession } from "@livekit/react-native";
import { useEffect, useRef, useState } from "react";
import {
  PermissionsAndroid,
  Platform,
  Pressable,
  Text,
  View,
} from "react-native";
import api from "@/services/authAPI";
import { mattPocket } from "@/services/mattPocket";
import {
  cue,
  reportedNumber,
  snapshot,
  type MattAction,
  type MattSession,
} from "@/services/mattWorkout";
import { MattAvatar } from "./MattAvatar";

import { machineAPI } from "@/services/machineAPI";

async function gymContext(gym: Props["gym"], exercise?: string) {
  if (!gym) return null;
  try {
    const machines = await machineAPI.listAll();
    return {
      name: gym.name,
      checked_at: new Date().toISOString(),
      equipment: machines.filter(machine => exercise && [machine.exercise, ...(machine.exerciseNames ?? [])]
        .some(name => name?.toLowerCase() === exercise.toLowerCase())).map(machine => ({
          name: machine.name, status: machine.status, floor: machine.floorLabel,
        })),
      guidance: "Only listed equipment is verified. Status is a snapshot. An empty list does not prove absence.",
    };
  } catch {
    return { name: gym.name, guidance: "Equipment and location data are currently unavailable." };
  }
}

type Props = {
  gym?: { id: number; name: string } | null;
  username: string;
  session: MattSession;
  compact?: boolean;
  equipmentClaim?: number;
  opening?: string;
  cueLine?: string;
  onTranscript?: (text: string, revision: number) => VoiceResult | undefined;
  act: (
    action: MattAction,
    revision: number,
    values?: { reps?: number; weight?: number },
  ) => Promise<MattSession | null>;
};
type VoiceResult = { session: MattSession; line: string };

const waitRequest = /\b(?:stop (?:talking|speaking)|(?:stay|be|keep) quiet|(?:pause|hold) (?:the )?(?:coaching|check-ins)|give me (?:some time|a (?:minute|moment|sec(?:ond)?)|(?:one|two|three|few|\d+)(?:[ /-]+(?:or[ /-]+)?(?:one|two|three|\d+))?\s*(?:minutes?|mins?|seconds?|secs?))|wait (?:a (?:minute|moment)|for me|until)|hold on|(?:walking|heading|on my way) to (?:the|my|that))\b/i;
const readyRequest = /\b(?:(?:i['’]m|i am) ready|i (?:got|have) the machine|(?:you can|please) (?:talk|speak) now|(?:talk|speak) (?:now|again)|resume (?:coaching|talking|speaking)|(?:start|go ahead and) (?:talking|speaking|talk|speak))\b/i;

const voiceEditGuidance =
  "For spoken target edits and exercise switches, call get_session_state before speaking. " +
  "If voice_edit succeeded, briefly confirm its actual result. If it failed, explain the error. " +
  "The app applies these changes from the transcript. Do not resubmit them.";

export function MattVoice(props: Props) {
  return (
    <ConversationProvider isMuted={false}>
      <VoiceControls {...props} />
    </ConversationProvider>
  );
}

function VoiceControls(props: Props) {
  const live = useRef(props);
  live.current = props;
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [lastLine, setLastLine] = useState("");
  const accepting = useRef(false);
  const waiting = useRef(false);
  const [waitingForEquipment, setWaitingForEquipment] = useState(false);
  const lastClaim = useRef(props.equipmentClaim);

  function setWaiting(next: boolean) {
    waiting.current = next;
    setWaitingForEquipment(next);
    if (!accepting.current) return;
    apiRef.current.setVolume({ volume: next ? 0 : 1 });
    apiRef.current.sendContextualUpdate(next
      ? "The member requested silence. Stay quiet until they ask you to speak, say they are ready, or claim equipment."
      : "The member asked to resume coaching. Continue with the current exercise.");
    if (next) apiRef.current.sendUserActivity();
  }
  const reply = useRef<{
    revision: number; text: string; applied?: VoiceResult; rejected?: string;
  } | null>(null);
  const retryCount = useRef<number | null>(null);
  const paused = useRef(false);
  const announced = useRef(props.session.revision);
  const reconnect = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  function scheduleReconnect() {
    clearTimeout(reconnect.current);
    if (paused.current || retryCount.current == null) return;
    const delay = Math.min(30000, 2500 * 2 ** retryCount.current);
    retryCount.current += 1;
    reconnect.current = setTimeout(() => setAttempt((n) => n + 1), delay);
  }

  const conversation = useConversation({
    onConnect: () => {
      clearTimeout(reconnect.current);
      setError("");
      retryCount.current = 0;
      accepting.current = true;
      if (live.current.compact) apiRef.current.sendContextualUpdate(voiceEditGuidance);
      if (waiting.current) setWaiting(true);
      void AudioSession.getAudioOutputs()
        .then((outputs) => {
          const route = ["bluetooth", "headset", "default"].find((id) =>
            outputs.includes(id),
          );
          if (route) return AudioSession.selectAudioOutput(route);
        })
        .catch(() => setError("Check your audio output."));
    },
    onMessage: ({ source, message }) => {
      if (!accepting.current) return;
      if (source === "ai") {
        if (!waiting.current) setLastLine(message);
        return;
      }
      const { session, onTranscript, compact } = live.current;
      if (compact && waitRequest.test(message)) {
        reply.current = null;
        setWaiting(true);
        return;
      }
      if (waiting.current) {
        if (readyRequest.test(message) && !/\b(?:not|never)\b/i.test(message)) setWaiting(false);
        else return;
      }
      const turn: NonNullable<typeof reply.current> = { revision: session.revision, text: message };
      reply.current = turn;
      try {
        turn.applied = onTranscript?.(message, session.revision);
      } catch (err) {
        turn.rejected = err instanceof Error ? err.message : "Could not update the workout.";
        setLastLine(turn.rejected);
      }
      if (turn.applied) {
        const { session: updated, line } = turn.applied;
        announced.current = updated.revision;
        apiRef.current.sendContextualUpdate(JSON.stringify({
          ...snapshot(updated), voice_edit: { success: true, result: line },
        }));
      } else if (turn.rejected) {
        apiRef.current.sendContextualUpdate(JSON.stringify({ voice_edit: { success: false, error: turn.rejected } }));
      }
    },
    onError: () => {
      accepting.current = false;
      reply.current = null;
      setError("Voice connection interrupted. You can keep logging below.");
      scheduleReconnect();
    },
    onDisconnect: () => {
      accepting.current = false;
      reply.current = null;
      if (paused.current) return;
      setError("Voice disconnected. You can keep logging below.");
      scheduleReconnect();
    },
    clientTools: {
      get_session_state: async () => {
        const { session, gym } = live.current;
        const turn = reply.current;
        const applied = turn?.applied;
        const current = applied && applied.session.revision >= session.revision ? applied.session : session;
        const voiceEdit = current === applied?.session
          ? { success: true, result: applied.line }
          : turn?.rejected && { success: false, error: turn.rejected };
        return JSON.stringify({
          ...snapshot(current),
          ...(voiceEdit && { voice_edit: voiceEdit }),
          gym: await gymContext(gym, current.queue[0]?.name),
        });
      },
      get_exercise_guidance: async ({ exercise_id }: { exercise_id: string }) => {
        const e = live.current.session.queue[0];
        return JSON.stringify(
          e && String(e.id) === exercise_id
            ? {
                name: e.name,
                target_muscle: e.muscle,
                instructions: e.instructions || "No instructions available.",
                gym: await gymContext(live.current.gym, e.name),
              }
            : { error: "Unknown current exercise." },
        );
      },
      submit_workout_action: async (args: {
        action: string;
        exercise_instance_id?: string;
        set_index?: number;
        weight_lb?: number;
        weight_increase_lb?: number;
      }) => {
        try {
          const { session, act } = live.current;
          const e = session.queue[0];
          const turn = reply.current;
          if (!accepting.current || waiting.current || !turn?.text)
            throw new Error("Ask the member to confirm the current action.");
          if (turn.rejected) throw new Error(turn.rejected);
          if (turn.applied) {
            if (turn.applied.session.revision < session.revision)
              throw new Error("The workout changed. Check the current targets.");
            return JSON.stringify({
              success: true, snapshot: snapshot(turn.applied.session), last_decision: turn.applied.line,
            });
          }
          if (turn.revision !== session.revision || (!e && args.action !== "end_session"))
            throw new Error("The workout changed. Ask the member to confirm.");
          if (
            args.action !== "end_session" &&
            (!e || args.exercise_instance_id !== e.instance ||
              args.set_index !== e.sets.length + 1)
          )
            throw new Error("Stale exercise or set.");
          const supported: Record<string, MattAction> = {
            set_completed: "set_completed",
            equipment_taken: "equipment_taken",
            equipment_claimed: "equipment_claimed",
            skip_exercise: "skip_exercise",
            weight_updated: "weight_updated",
            end_session: "end_session",
            rest_skipped: "rest_finished",
          };
          const action = supported[args.action];
          if (!action)
            throw new Error("This action is unavailable for this workout.");
          if (live.current.compact && action === "set_completed" &&
            !/\b(?:done|finished|completed|did|log|record)\b/i.test(turn.text))
            throw new Error("Wait for the member to say they completed the set.");
          const reps = reportedNumber(turn.text, "reps");
          const reportedWeight = reportedNumber(turn.text, "weight");
          const targetWeight = snapshot(session).current?.weight_lb;
          const weight =
            action === "weight_updated"
              ? (args.weight_lb ??
                (targetWeight != null && args.weight_increase_lb != null
                  ? targetWeight + args.weight_increase_lb
                  : undefined))
              : reportedWeight;
          reply.current = null;
          const saved = await act(action, session.revision, { reps, weight });
          if (saved) announced.current = saved.revision;
          return JSON.stringify({
            success: true,
            snapshot: saved && snapshot(saved),
            last_decision: saved && cue(saved),
          });
        } catch (err) {
          return JSON.stringify({
            success: false,
            error: err instanceof Error ? err.message : "Action rejected.",
          });
        }
      },
    },
  });
  const apiRef = useRef(conversation);
  apiRef.current = conversation;
  useEffect(() => {
    let active = true;
    paused.current = false;
    const stop = async () => {
      accepting.current = false;
      reply.current = null;
      try {
        apiRef.current.endSession();
      } finally {
        await mattPocket.stop();
      }
    };
    const interruption = mattPocket.addListener("interrupted", () => {
      paused.current = true;
      clearTimeout(reconnect.current);
      void stop();
      setError("Audio paused. Reconnect when you are ready.");
    });
    async function connect() {
      setError("");
      try {
        if (Platform.OS === "ios" && !(await mattPocket.permission()))
          throw new Error("Microphone permission is required.");
        if (
          Platform.OS === "android" &&
          (await PermissionsAndroid.request(
            PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
          )) !== "granted"
        )
          throw new Error("Microphone permission is required.");
        const { data } = await api.post<{ token: string }>("/matt/voice-token");
        if (!active) return;
        if (Platform.OS === "ios") {
          // Input-node muting can leave capture silent when LiveKit starts the next room.
          await AudioDeviceModule.setMuteMode(AudioEngineMuteMode.InputMixer);
        }
        if (!active) return;
        await mattPocket.start();
        if (!active || paused.current) {
          await mattPocket.stop();
          return;
        }
        const context = await gymContext(live.current.gym, live.current.session.queue[0]?.name);
        if (!active || paused.current) return;
        const { session, username, opening, compact } = live.current;
        announced.current = session.revision;
        apiRef.current.startSession({
          connectionType: "webrtc",
          conversationToken: data.token,
          overrides: { agent: { firstMessage: waiting.current ? "" : opening ?? cue(session), language: "en" } },
          dynamicVariables: {
            urec_pocket_mode: true,
            workout_context: JSON.stringify({
              ...snapshot(session), gym: context,
              ...(compact ? {
                coaching_instructions:
                  "Confirm the exercise’s set targets before coaching. " + voiceEditGuidance +
                  " Use the tools to log a set, skip an exercise, or end the workout. Do not log a set from a target confirmation.",
              } : {}),
            }),
            user_name: username,
            coaching_style: "standard",
          },
        });
      } catch {
        if (active) {
          await stop();
          if (!active) return;
          setError(
            "Matt could not connect. Check microphone access and your connection, or use the workout controls.",
          );
          scheduleReconnect();
        }
      }
    }
    void connect();
    return () => {
      active = false;
      paused.current = true;
      clearTimeout(reconnect.current);
      interruption.remove();
      void stop();
    };
  }, [attempt]);

  useEffect(() => {
    if (lastClaim.current === props.equipmentClaim) return;
    lastClaim.current = props.equipmentClaim;
    if (waiting.current) setWaiting(false);
  }, [props.equipmentClaim]);

  useEffect(() => {
    if (!waitingForEquipment || conversation.status !== "connected") return;
    // Reset the provider's silence timeout while the member has asked for silence.
    const keepAlive = setInterval(() => {
      if (accepting.current && waiting.current) apiRef.current.sendUserActivity();
    }, 2000);
    return () => clearInterval(keepAlive);
  }, [waitingForEquipment, conversation.status]);

  useEffect(() => {
    if (props.session.revision === announced.current || conversation.status !== "connected") return;
    const timer = setTimeout(() => {
      const { session, cueLine } = live.current;
      if (!accepting.current || waiting.current || session.revision === announced.current) return;
      announced.current = session.revision;
      apiRef.current.sendContextualUpdate(JSON.stringify(snapshot(session)));
      apiRef.current.sendUserMessage(
        "Workout update from app. Briefly acknowledge it and give this cue. Do not submit an action: " +
          (cueLine ?? cue(session)),
      );
    }, props.compact ? 650 : 0);
    return () => clearTimeout(timer);
  }, [props.session.revision, props.compact, conversation.status]);

  return (
    <View style={{ gap: 6, alignItems: props.compact ? "flex-start" : "center" }}>
      {!props.compact && <MattAvatar size={110} speaking={conversation.isSpeaking} />}
      <Text accessibilityLiveRegion="polite" style={{ color: "#365F4B" }}>
        {conversation.status === "connected"
          ? waitingForEquipment ? "Waiting until you’re ready" : conversation.isSpeaking ? "Matt is speaking" : "Matt is listening"
          : error || "Connecting to Matt…"}
      </Text>
      {!waitingForEquipment && !!lastLine && conversation.status === "connected" && (
        <Text style={{ color: "#223E31", textAlign: props.compact ? "left" : "center" }}>
          {lastLine}
        </Text>
      )}
      {!!error && conversation.status !== "connected" && conversation.status !== "connecting" && (
        <Pressable accessibilityRole="button" onPress={() => setAttempt((n) => n + 1)}>
          <Text style={{ minHeight: 44, textAlignVertical: "center", color: "#216C50" }}>Reconnect voice</Text>
        </Pressable>
      )}
    </View>
  );
}
