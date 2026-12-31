import { MainScreenTitle } from "@/components/MainScreenTitle";
import { useAppColors, useDisplay, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import { subscribeAssistantContext } from "@/services/assistantContextEvents";
import { useWorkout } from "@/contexts/WorkoutContext";
import { readAssistantWorkout, assistantWorkoutRevision } from "@/services/assistantWorkout";
import { useRouter } from "expo-router";
import { randomUUID } from "expo-crypto";
import { guestAiAPI, guestAiError, type GuestAiUsage } from "@/services/guestAiAPI";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useIsFocused } from "@react-navigation/native";
import { StatusBar } from "expo-status-bar";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  FlatList,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { MattAvatar } from "@/components/matt/MattAvatar";

import { useAuth } from "@/contexts/AuthContext";
import { useGym } from "@/contexts/GymContext";
import { useKeyboardHeight } from "@/hooks/useKeyboardHeight";
import { confirmAssistantSharing } from "@/services/aiConsent";
import { ChatMessage, ChatSource, chatAPI } from "@/services/chatAPI";
import AssistantMessage from "@/components/assistant/AssistantMessage";
import { useCachedResource } from "@/hooks/useCachedResource";
import { cacheKeys, fetchPlanCatalog, STALE_MS } from "@/services/cachedResources";
import { useGuestCatalog } from "@/services/guestWorkouts";
import { machineAPI } from "@/services/machineAPI";
import type { AssistantEntity } from "@/utils/assistantEntities";

interface DisplayMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  pending?: boolean;
  failed?: boolean;
  sources?: ChatSource[];
}

const WORKOUT_SUGGESTIONS = [
  "What are good dumbbell exercises for beginners?",
  "What can I use instead of a cable machine?",
  "How can I build a full-body workout?",
  "What equipment can I use to train my back?",
];

function suggestionsForGym(gymName?: string) {
  if (!gymName) return WORKOUT_SUGGESTIONS;
  if (/\burec\b/i.test(gymName)) {
    return [
      "What are the UREC hours?",
      "Who can get a UREC membership?",
      "What group fitness classes does UREC offer?",
      "How do I sign up for personal training at UREC?",
    ];
  }
  return [
    `What equipment does ${gymName} have?`,
    `Where can I find squat racks at ${gymName}?`,
    `What can I use for a back workout at ${gymName}?`,
    `What leg exercises can I do with equipment at ${gymName}?`,
  ];
}

export default function AiTab() {
  const { gym } = useGym();
  const { user } = useAuth();
  return (
    <View style={{ flex: 1, backgroundColor: "transparent" }}>
      <ChatScreen key={JSON.stringify([user?.username, gym?.id])} gymName={user ? gym?.name : undefined} />
    </View>
  );
}

function ChatScreen({ gymName }: { gymName?: string }) {
  const { dark } = useDisplay();

  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const router = useRouter();
  const rootRef = useRef<View>(null);
  const [windowTop, setWindowTop] = useState(0);
  const keyboardHeight = useKeyboardHeight();
  const measureWindowTop = useCallback(() => {
    rootRef.current?.measureInWindow((_x, y) => setWindowTop(y));
  }, []);
  const { user } = useAuth();
  const { currentSession } = useWorkout();
  const { gym } = useGym();
  const memberCatalog = useCachedResource(user ? cacheKeys.planCatalog(user.username) : null,
    fetchPlanCatalog, { staleTime: STALE_MS.catalog });
  const guestCatalog = useGuestCatalog(!user);
  const machines = useCachedResource(user && gym ? cacheKeys.machines : null,
    machineAPI.listAll, { staleTime: STALE_MS.catalog });
  const catalog = user ? memberCatalog.data : guestCatalog.data;
  const entities = useMemo<AssistantEntity[]>(() => [
    ...(catalog ?? []).map(exercise => ({ id: exercise.id, kind: "exercise" as const,
      name: exercise.name, aliases: exercise.catalog?.aliases })),
    ...(machines.data ?? []).map(machine => ({ id: machine.id, kind: "machine" as const, name: machine.name })),
  ], [catalog, machines.data]);
  const explore = useCallback((entity: AssistantEntity) => {
    Keyboard.dismiss();
    router.push({ pathname: entity.kind === "exercise"
      ? "/(tabs)/(ai)/explore/exercise/[id]" : "/(tabs)/(ai)/explore/machine/[id]", params: { id: String(entity.id) } });
  }, [router]);
  const liveSession = useRef(currentSession);
  liveSession.current = currentSession;
  const focused = useIsFocused();
  const contextVersion = useRef(0);
  useEffect(() => subscribeAssistantContext(() => { contextVersion.current += 1; }), []);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const flatListRef = useRef<FlatList>(null);

  const [messages, setMessages] = useState<DisplayMessage[]>([]);
  const [input, setInput] = useState("");
  const [composerFocused, setComposerFocused] = useState(false);
  const [sending, setSending] = useState(false);
  const allowedSharing = useRef(false);
  const inFlight = useRef(false);
  const sendRetry = useRef<{ text: string; id: string } | null>(null);
  const [usage, setUsage] = useState<GuestAiUsage | null>(null);
  const [previewError, setPreviewError] = useState("");
  const exhausted = !user && usage?.chatRemaining === 0;

  useEffect(() => {
    if (user || !focused) return;
    let active = true;
    void guestAiAPI.usage().then(next => { if (active) setUsage(next); }, () => {});
    return () => { active = false; };
  }, [user, focused]);

  const sendMessage = useCallback(
    async (text: string) => {
      if (!text.trim() || inFlight.current || exhausted) return;
      inFlight.current = true;
      setPreviewError("");
      const userText = text.trim();
      setInput("");

      const requestId = sendRetry.current?.text === userText ? sendRetry.current.id : randomUUID();
      const userMsg: DisplayMessage = {
        id: requestId,
        role: "user",
        content: userText,
      };

      const pendingMsg: DisplayMessage = {
        id: `${requestId}:reply`,
        role: "assistant",
        content: "",
        pending: true,
      };

      setMessages((prev) => [...prev.filter(m => m.id !== userMsg.id && m.id !== pendingMsg.id), userMsg, pendingMsg]);
      setSending(true);

      // Build message history for API (exclude pending)
      const history: ChatMessage[] = [
        ...messages
          .filter((m) => !m.pending && !m.failed && m.id !== userMsg.id && m.id !== pendingMsg.id)
          .map((m) => ({ role: m.role, content: m.content })),
        { role: "user" as const, content: userText },
      ];

      try {
        const version = contextVersion.current;
        const workoutVersion = assistantWorkoutRevision();
        const exerciseVersion = JSON.stringify(liveSession.current);
        const response = user ? null : await guestAiAPI.chat(history, requestId);
        const currentWorkout = user ? readAssistantWorkout(user.username) ?? (currentSession ? {
          source: "exercise_logger", exerciseId: currentSession.exerciseId,
          exerciseName: currentSession.exerciseName, startedAt: currentSession.startTime,
          sets: currentSession.setDetails, phase: "in_progress",
        } : undefined) : undefined;
        const reply = response ? response.answer : await chatAPI.send(history, currentWorkout);
        if (!alive.current) return;
        if (version !== contextVersion.current || workoutVersion !== assistantWorkoutRevision() ||
            exerciseVersion !== JSON.stringify(liveSession.current)) throw new Error("Personal context changed; resend for current advice.");
        if (response) setUsage(response.usage);
        sendRetry.current = null;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === pendingMsg.id
              ? { ...m, content: reply.reply, sources: reply.sources, pending: false }
              : m
          )
        );
      } catch (error) {
        if (!alive.current) return;
        sendRetry.current = { text: userText, id: requestId };
        const reason = guestAiError(error);
        if (!user && reason === "exhausted") setUsage(prev => ({
          chatRemaining: 0, mattSecondsRemaining: prev?.mattSecondsRemaining ?? 600,
        }));
        const description = reason === "exhausted" ? "You’ve used your 10 preview messages."
          : reason === "offline" ? "Connect to the internet to use chat."
          : reason === "rate" ? "Chat is busy right now. Try again shortly."
          : "Chat is unavailable right now. Try again shortly.";
        if (!user) setPreviewError(description);
        setInput(userText);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === pendingMsg.id
              ? {
                  ...m,
                  content: user ? "Couldn’t send that message. Please try again." : description,
                  pending: false,
                  failed: true,
                }
              : m.id === userMsg.id ? { ...m, failed: true } : m
          )
        );
      } finally {
        inFlight.current = false;
        setSending(false);
      }
    },
    [messages, exhausted, user, currentSession]
  );

  function sendWithConsent(text: string) {
    if (!text.trim() || sending || exhausted) return;
    if (allowedSharing.current) {
      void sendMessage(text);
      return;
    }
    confirmAssistantSharing(() => {
      allowedSharing.current = true;
      void sendMessage(text);
    });
  }

  const renderMessage = ({ item }: { item: DisplayMessage }) => {
    const isUser = item.role === "user";

    if (item.pending) {
      return (
        <View style={[styles.messageBubble, styles.assistantBubble]}>
          <View style={styles.typingRow}>
            <View style={[styles.typingDot, { opacity: 0.4 }]} />
            <View style={[styles.typingDot, { opacity: 0.6 }]} />
            <View style={[styles.typingDot, { opacity: 0.8 }]} />
          </View>
        </View>
      );
    }

    return (
      <View
        style={[
          styles.messageRow,
          isUser ? styles.userRow : styles.assistantRow,
        ]}
      >
        {!isUser && (
          <View style={styles.avatarCircle}>
            <MattAvatar size={28} />
          </View>
        )}
        <View
          style={[
            styles.messageBubble,
            isUser ? styles.userBubble : styles.assistantBubble,
          ]}
        >
          {isUser ? <Text
            style={[
              styles.messageText,
              isUser ? styles.userText : styles.assistantText,
            ]}
          >
            {item.content}
          </Text> : <AssistantMessage content={item.content} entities={entities} onExplore={explore} />}
          {!isUser && item.sources?.map((source) => (
            <Pressable
              key={source.id}
              accessibilityRole="link"
              accessibilityLabel={`Open source ${source.id}: ${source.title}`}
              onPress={() => {
                if (!source.url.startsWith("https://urec.charlotte.edu/")) return;
                Linking.openURL(source.url).catch(() =>
                  Alert.alert("Could not open source", "Please try again."));
              }}
              style={{ marginTop: 10 }}
            >
              <Text style={{ color: themeColors.green, textDecorationLine: "underline" }}>
                [{source.id}] {source.title}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
    );
  };

  const showEmpty = messages.length === 0;
  const sendDisabled = !input.trim() || sending || exhausted;

  return (
    <View ref={rootRef} onLayout={measureWindowTop} style={styles.container}>
      {focused && <StatusBar style={dark ? "light" : "dark"} />}
      <MainScreenTitle style={styles.screenHeader}>AI</MainScreenTitle>
      <KeyboardAvoidingView
        style={[styles.body, Platform.OS === "android" && { paddingBottom: keyboardHeight }]}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={windowTop}
      >
        {!user && <View style={styles.guestCard}>
          <View style={styles.guestUsageRow}>
            <View style={styles.guestUsageLabel}>
              <MaterialCommunityIcons name="message-text-outline" size={17} color={themeColors.green} />
              <Text style={styles.guestLabel}>Chat preview</Text>
            </View>
            <Text accessibilityLiveRegion="polite" style={styles.guestCount}>
              {usage?.chatRemaining ?? 10}<Text style={styles.guestCountCaption}> / 10 left</Text>
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={usage?.mattSecondsRemaining === 0 ? "Sign in to keep using Matt" : "Try Matt, up to 10 minutes"}
            onPress={() => router.push(usage?.mattSecondsRemaining === 0
              ? "/login" : { pathname: "/workout-session", params: { coach: "matt" } })}
            style={({ pressed }) => [styles.guestMattButton, pressed && styles.guestMattPressed]}
          >
            <View style={styles.guestMattIcon}>
              <MaterialCommunityIcons name="microphone-outline" size={20} color={themeColors.green} />
            </View>
            <View style={styles.guestMattCopy}>
              <Text style={styles.guestMattTitle}>{usage?.mattSecondsRemaining === 0 ? "Keep talking with Matt" : "Try Matt"}</Text>
              <Text style={styles.guestMattSubtitle}>{usage?.mattSecondsRemaining === 0 ? "Sign in to continue" : "Your voice workout coach · up to 10 min"}</Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={20} color={themeColors.green} />
          </Pressable>
          {(exhausted || previewError) && <Text accessibilityLiveRegion="polite" style={styles.guestNotice}>
            {exhausted ? "You’ve used your 10 preview messages." : previewError}
          </Text>}
        </View>}
        {showEmpty ? (
          <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.emptyState} keyboardShouldPersistTaps="handled">
            <View style={styles.emptyAvatar}>
              <MattAvatar size={72} />
            </View>
            <Text style={styles.emptyTitle}>
              Hey{user?.username ? ` ${user.username}` : ""}! 👋
            </Text>
            <Text style={styles.emptySubtitle}>
              {gymName
                ? `Ask about workouts or equipment at ${gymName}.`
                : "Ask about exercises, workout routines, and equipment options."}
            </Text>

            <View style={styles.suggestionsGrid}>
              {suggestionsForGym(gymName).map((s) => (
                <Pressable
                  key={s}
                  style={styles.suggestionChip}
                  onPress={() => sendWithConsent(s)}
                >
                  <Text style={styles.suggestionText}>{s}</Text>
                  <MaterialCommunityIcons
                    name="arrow-up-right"
                    size={14}
                    color={themeColors.green}
                  />
                </Pressable>
              ))}
            </View>
          </ScrollView>
        ) : (
          <FlatList showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            ref={flatListRef}
            data={messages}
            keyExtractor={(item) => item.id}
            renderItem={renderMessage}
            contentContainerStyle={styles.messageList}
            onContentSizeChange={() =>
              flatListRef.current?.scrollToEnd({ animated: true })
            }
            onLayout={() =>
              flatListRef.current?.scrollToEnd({ animated: false })
            }
          />
        )}

        {exhausted ? <View style={styles.preview}>
          <Pressable accessibilityRole="button" onPress={() => router.push("/login")}>
            <Text style={styles.previewLink}>Sign in or create an account to keep chatting</Text>
          </Pressable>
        </View> : <View style={styles.inputBar}>
          <View style={[styles.composer, composerFocused && styles.composerFocused]}>
            <TextInput
              accessibilityLabel="Message the assistant"
              style={styles.textInput}
              value={input}
              onChangeText={setInput}
              onFocus={() => setComposerFocused(true)}
              onBlur={() => setComposerFocused(false)}
              placeholder={gymName ? `Ask about workouts or ${gymName}…` : "Ask about workouts or equipment…"}
              placeholderTextColor={themeColors.muted}
              multiline
              maxLength={1000}
              editable={!sending}
              onSubmitEditing={() => sendWithConsent(input)}
              blurOnSubmit={false}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Send message"
              accessibilityState={{ disabled: sendDisabled, busy: sending }}
              style={({ pressed }) => [
                styles.sendBtn,
                sendDisabled && styles.sendBtnDisabled,
                pressed && styles.sendBtnPressed,
              ]}
              onPress={() => sendWithConsent(input)}
              disabled={sendDisabled}
            >
              {sending ? (
                <ActivityIndicator size={18} color={themeColors.muted} />
              ) : (
                <MaterialCommunityIcons name="arrow-up" size={22} color={sendDisabled ? themeColors.muted : themeColors.onPrimary} />
              )}
            </Pressable>
          </View>
        </View>}
      </KeyboardAvoidingView>
    </View>
  );
}

const createStyles = (themeColors: AppColors) => (StyleSheet.create({
  screenHeader: { marginHorizontal: 20, marginTop: 18, marginBottom: 14 },
  guestCard: {
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 4,
    padding: 14,
    gap: 12,
    backgroundColor: themeColors.paper,
    borderWidth: 1,
    borderColor: themeColors.line,
    borderRadius: 18,
  },
  guestUsageRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" },
  guestUsageLabel: { flexDirection: "row", alignItems: "center", gap: 7 },
  guestLabel: { fontSize: 13, fontWeight: "600", color: themeColors.muted },
  guestCount: { fontSize: 15, fontWeight: "800", color: themeColors.forest, fontVariant: ["tabular-nums"] },
  guestCountCaption: { fontSize: 12, fontWeight: "500", color: themeColors.muted },
  guestMattButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: themeColors.pale,
    borderRadius: 12,
    padding: 12,
    minHeight: 64,
  },
  guestMattPressed: { opacity: 0.7 },
  guestMattIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: themeColors.paper, alignItems: "center", justifyContent: "center" },
  guestMattCopy: { flex: 1, gap: 3 },
  guestMattTitle: { fontSize: 14, fontWeight: "700", color: themeColors.forest },
  guestMattSubtitle: { fontSize: 12, lineHeight: 17, color: themeColors.muted },
  guestNotice: { fontSize: 13, lineHeight: 19, color: themeColors.muted },
  preview: { padding: 16, gap: 8, backgroundColor: themeColors.paper },
  previewLink: { color: themeColors.green, fontWeight: "700", paddingVertical: 10 },
  container: {
    flex: 1,
    backgroundColor: "transparent",
  },

  body: { flex: 1 },

  // Empty state
  emptyState: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
    paddingVertical: 20,
  },
  emptyAvatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: themeColors.pale,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 24,
    fontWeight: "800",
    color: themeColors.forest,
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    color: themeColors.muted,
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 28,
  },
  suggestionsGrid: {
    width: "100%",
    gap: 10,
  },
  suggestionChip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: themeColors.paper,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: themeColors.line,
  },
  suggestionText: {
    fontSize: 15,
    fontWeight: "700",
    color: themeColors.forest,
    flex: 1,
  },

  // Messages
  messageList: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 8,
  },
  messageRow: {
    flexDirection: "row",
    marginBottom: 16,
    maxWidth: "85%",
  },
  userRow: {
    alignSelf: "flex-end",
  },
  assistantRow: {
    alignSelf: "flex-start",
    gap: 8,
  },
  avatarCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: themeColors.pale,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  messageBubble: {
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 10,
    maxWidth: "100%",
  },
  userBubble: {
    backgroundColor: themeColors.hero,
    borderBottomRightRadius: 4,
  },
  assistantBubble: {
    backgroundColor: themeColors.paper,
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: themeColors.line,
    flexShrink: 1,
  },
  messageText: {
    fontSize: 15,
    lineHeight: 21,
  },
  userText: {
    color: themeColors.onHero,
  },
  assistantText: {
    color: themeColors.forest,
  },

  // Typing indicator
  typingRow: {
    flexDirection: "row",
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 4,
  },
  typingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: themeColors.primary,
  },

  inputBar: { paddingHorizontal: 16, paddingVertical: 10 },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 4,
    padding: 4,
    backgroundColor: themeColors.paper,
    borderWidth: 1,
    borderColor: themeColors.line,
    borderRadius: 22,
  },
  composerFocused: { borderColor: themeColors.green },
  textInput: {
    flex: 1,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 12,
    textAlignVertical: "center",
    includeFontPadding: false,
    minHeight: 44,
    maxHeight: 116,
    fontSize: 15,
    lineHeight: 22,
    color: themeColors.forest,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 18,
    backgroundColor: themeColors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  sendBtnDisabled: { backgroundColor: themeColors.pale },
  sendBtnPressed: { opacity: 0.75 },
}));
