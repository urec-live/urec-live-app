import { useAppColors } from '@/contexts/DisplayContext';

import { guestAiAPI, guestAiError } from "@/services/guestAiAPI";
import {
  ConversationProvider,
  useConversation,
} from "@elevenlabs/react-native";
import { AudioDeviceModule, AudioEngineMuteMode, AudioSession } from "@livekit/react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AppState,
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

import { assistantContextAPI } from "@/services/assistantContextAPI";
import { subscribeAssistantContext } from "@/services/assistantContextEvents";
import { useAuth } from "@/contexts/AuthContext";

type Props = {
  gym?: { id: number; name: string } | null;
  session: MattSession;
  compact?: boolean;
  guest?: boolean;
  onPreviewEnd?: () => void;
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
  const { user } = useAuth();
  return (
    <ConversationProvider key={user?.username ?? "guest"} isMuted={false}>
      <VoiceControls {...props} />
    </ConversationProvider>
  );
}

function VoiceControls(props: Props) {
  const themeColors = useAppColors();

  const { user } = useAuth();
  const owner = useRef(user?.username);
  owner.current = user?.username;
  const live = useRef(props);
  live.current = props;
  const [error, setError] = useState("");
  const [remaining, setRemaining] = useState<number | null>(null);
  const [previewEnded, setPreviewEnded] = useState(false);
  const tokenDuration = useRef<number | null>(null);
  const deadline = useRef<number | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [lastLine, setLastLine] = useState("");
  const accepting = useRef(false);
  const waiting = useRef(false);
  const [waitingForEquipment, setWaitingForEquipment] = useState(false);
  const lastClaim = useRef(props.equipmentClaim);

  const personalVersion = useRef(0);
  const personalQuery = useRef("");
  const mounted = useRef(true);
  async function personalContext(query = personalQuery.current) {
    if (live.current.guest || !owner.current) return { state: "not_requested" };
    const username = owner.current;
    const gymId = live.current.gym?.id;
    const request = ++personalVersion.current;
    try {
      const data = await assistantContextAPI.context(query);
      if (!mounted.current || request !== personalVersion.current || owner.current !== username || live.current.gym?.id !== gymId)
        return { state: "superseded" };
      if (data.username !== username) return { state: "unavailable" };
      return { state: "ready", data };
    } catch {
      if (!mounted.current || request !== personalVersion.current || owner.current !== username || live.current.gym?.id !== gymId)
        return { state: "superseded" };
      return { state: "unavailable", guidance: "Personal context could not refresh. Do not use earlier personal facts as current." };
    }
  }
  async function refreshPersonal(query = personalQuery.current) {
    personalQuery.current = query.slice(-2000);
    const revision = live.current.session.revision;
    const context = await personalContext(personalQuery.current);
    if (!mounted.current || !accepting.current || context.state === "superseded" || revision !== live.current.session.revision) return;
    apiRef.current.sendContextualUpdate(JSON.stringify({ personal_context: context,
      guidance: "This replaces earlier personal context. Use for the next relevant answer; do not announce this update." }));
  }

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
  const scheduleReconnect = useCallback(() => {
    clearTimeout(reconnect.current);
    if (props.guest || paused.current || retryCount.current == null) return;
    const delay = Math.min(30000, 2500 * 2 ** retryCount.current);
    retryCount.current += 1;
    reconnect.current = setTimeout(() => setAttempt((n) => n + 1), delay);
  }, [props.guest]);

  const conversation = useConversation({
    onConnect: () => {
      clearTimeout(reconnect.current);
      setError("");
      retryCount.current = 0;
      accepting.current = true;
      if (live.current.guest && tokenDuration.current != null && deadline.current == null) {
        deadline.current = Date.now() + tokenDuration.current * 1000;
        setRemaining(tokenDuration.current);
      }
      apiRef.current.sendContextualUpdate(
        "Before answering about the member’s plan, history, or gym, call get_session_state and use its personal_context. " +
        "New personal_context replaces earlier facts. If unavailable, explain the gap and continue with known data. " +
        "Inventory does not report live equipment availability. " +
        (live.current.compact ? voiceEditGuidance : ""));
      void refreshPersonal();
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
      personalQuery.current = message.slice(-2000);
      if (!live.current.guest) {
        apiRef.current.sendUserActivity();
        void refreshPersonal(personalQuery.current);
      }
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
      if (live.current.guest && tokenDuration.current != null) {
        setPreviewEnded(true);
        return;
      }
      setError("Voice disconnected. You can keep logging below.");
      scheduleReconnect();
    },
    clientTools: {
      get_session_state: async () => {
        const context = await personalContext();
        if (context.state === "superseded") return JSON.stringify({ error: "Context changed. Call get_session_state again." });
        const { session } = live.current;
        const turn = reply.current;
        const applied = turn?.applied;
        const current = applied && applied.session.revision >= session.revision ? applied.session : session;
        const voiceEdit = current === applied?.session
          ? { success: true, result: applied.line }
          : turn?.rejected && { success: false, error: turn.rejected };
        return JSON.stringify({
          ...snapshot(current),
          ...(voiceEdit && { voice_edit: voiceEdit }),
          personal_context: context,
        });
      },
      get_exercise_guidance: async ({ exercise_id }: { exercise_id: string }) => {
        const e = live.current.session.queue[0];
        const revision = live.current.session.revision;
        const context = await personalContext(e?.name);
        if (context.state === "superseded" || revision !== live.current.session.revision)
          return JSON.stringify({ error: "Workout context changed. Check get_session_state again." });
        return JSON.stringify(
          e && String(e.id) === exercise_id
            ? {
                name: e.name,
                target_muscle: e.muscle,
                instructions: e.instructions || "No instructions available.",
                personal_context: context,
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
    mounted.current = true;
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
        const guestToken = props.guest ? await guestAiAPI.matt() : null;
        if (guestToken) tokenDuration.current = guestToken.durationSeconds;
        const token = guestToken?.token ?? (await api.post<{ token: string }>("/matt/voice-token")).data.token;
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
        const context = await personalContext();
        if (!active || paused.current) return;
        const { session, opening, compact } = live.current;
        announced.current = session.revision;
        apiRef.current.startSession({
          connectionType: "webrtc",
          conversationToken: token,
          overrides: { agent: { firstMessage: waiting.current ? "" : opening ?? cue(session), language: "en" } },
          dynamicVariables: {
            urec_pocket_mode: true,
            workout_context: JSON.stringify({
              ...snapshot(session), personal_context: context,
              ...(compact ? {
                coaching_instructions:
                  "Confirm the exercise’s set targets before coaching. " + voiceEditGuidance +
                  " Use the tools to log a set, skip an exercise, or end the workout. Do not log a set from a target confirmation.",
              } : {}),
            }),
            user_name: props.guest ? "" : owner.current ?? "",
            coaching_style: "standard",
          },
        });
      } catch (reason) {
        if (active) {
          await stop();
          if (!active) return;
          if (props.guest) {
            const type = guestAiError(reason);
            if (type === "exhausted" || tokenDuration.current != null) {
              setPreviewEnded(true);
              return;
            }
            setError(type === "offline" ? "Connect to the internet to use Matt."
              : type === "rate" ? "Matt is busy right now. Try again shortly."
              : "Matt could not connect. Check microphone access and try again.");
            return;
          }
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
      mounted.current = false;
      personalVersion.current += 1;
      paused.current = true;
      clearTimeout(reconnect.current);
      interruption.remove();
      void stop();
    };
  }, [attempt, props.guest, scheduleReconnect]);

  useEffect(() => {
    if (props.guest || conversation.status !== "connected") return;
    void refreshPersonal();
    const unsubscribe = subscribeAssistantContext(() => { void refreshPersonal(); });
    const foreground = AppState.addEventListener("change", state => {
      if (state === "active") void refreshPersonal();
    });
    return () => { personalVersion.current += 1; unsubscribe(); foreground.remove(); };
    // Fresh backend reads use current refs, never a stored copy of personal context.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.gym?.id, props.session.revision, props.guest, conversation.status]);

  useEffect(() => {
    if (!props.guest || conversation.status !== "connected" || deadline.current == null || previewEnded) return;
    const update = () => {
      const seconds = Math.max(0, Math.ceil(((deadline.current ?? Date.now()) - Date.now()) / 1000));
      setRemaining(seconds);
      if (seconds > 0) return;
      paused.current = true;
      accepting.current = false;
      setPreviewEnded(true);
      apiRef.current.endSession();
    };
    const interval = setInterval(update, 1000);
    update();
    return () => clearInterval(interval);
  }, [conversation.status, previewEnded, props.guest]);

  useEffect(() => {
    if (!previewEnded) return;
    paused.current = true;
    accepting.current = false;
    void mattPocket.stop();
  }, [previewEnded]);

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
      {props.guest && previewEnded && <View>
        <Text accessibilityLiveRegion="polite">Matt’s preview ended. You can keep logging this workout.</Text>
        {props.onPreviewEnd && <Pressable accessibilityRole="button" onPress={props.onPreviewEnd}>
          <Text style={{ color: themeColors.green, paddingVertical: 12 }}>Sign in to keep using Matt</Text>
        </Pressable>}
      </View>}
      {props.guest && !previewEnded && <Text accessibilityLabel="Matt preview time remaining" style={{ color: themeColors.green }}>
        {remaining == null ? "Matt preview · up to 10 minutes"
          : `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")} left with Matt`}
      </Text>}
      {remaining != null && remaining <= 30 && !previewEnded && <Text accessibilityLiveRegion="polite">Matt’s preview ends soon.</Text>}
      {!props.compact && <MattAvatar size={110} speaking={conversation.isSpeaking} />}
      {!previewEnded && <Text accessibilityLiveRegion="polite" style={{ color: themeColors.green }}>
        {conversation.status === "connected"
          ? waitingForEquipment ? "Waiting until you’re ready" : conversation.isSpeaking ? "Matt is speaking" : "Matt is listening"
          : error || "Connecting to Matt…"}
      </Text>}
      {!waitingForEquipment && !!lastLine && conversation.status === "connected" && (
        <Text style={{ color: themeColors.forest, textAlign: props.compact ? "left" : "center" }}>
          {lastLine}
        </Text>
      )}
      {!previewEnded && !!error && conversation.status !== "connected" && conversation.status !== "connecting" && (
        <Pressable accessibilityRole="button" onPress={() => setAttempt((n) => n + 1)}>
          <Text style={{ minHeight: 44, textAlignVertical: "center", color: themeColors.green }}>Reconnect voice</Text>
        </Pressable>
      )}
    </View>
  );
}
