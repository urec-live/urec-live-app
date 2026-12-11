import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useIsFocused } from "@react-navigation/native";
import { StatusBar } from "expo-status-bar";
import React, { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { MattAvatar } from "@/components/matt/MattAvatar";
import { workoutColors as c } from "@/components/workout/palette";
import { useAuth } from "@/contexts/AuthContext";
import { useGym } from "@/contexts/GymContext";
import { useKeyboardHeight } from "@/hooks/useKeyboardHeight";
import { confirmAssistantSharing } from "@/services/aiConsent";
import { ChatMessage, ChatSource, chatAPI } from "@/services/chatAPI";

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
    `What equipment is available at ${gymName}?`,
    `Are any squat racks free at ${gymName}?`,
    `What can I use for a back workout at ${gymName}?`,
    `What leg exercises can I do with equipment at ${gymName}?`,
  ];
}

export default function AiTab() {
  const { gym } = useGym();
  const { user } = useAuth();
  return (
    <View style={{ flex: 1, backgroundColor: c.canvas }}>
      <ChatScreen key={JSON.stringify([user?.username, gym?.id])} gymName={gym?.name} />
    </View>
  );
}

function ChatScreen({ gymName }: { gymName?: string }) {
  const rootRef = useRef<View>(null);
  const [windowTop, setWindowTop] = useState(0);
  const keyboardHeight = useKeyboardHeight();
  const measureWindowTop = useCallback(() => {
    rootRef.current?.measureInWindow((_x, y) => setWindowTop(y));
  }, []);
  const { user } = useAuth();
  const focused = useIsFocused();
  const flatListRef = useRef<FlatList>(null);

  const [messages, setMessages] = useState<DisplayMessage[]>([]);
  const [input, setInput] = useState("");
  const [composerFocused, setComposerFocused] = useState(false);
  const [sending, setSending] = useState(false);
  const allowedSharing = useRef(false);

  const sendMessage = useCallback(
    async (text: string) => {
      if (!text.trim() || sending) return;
      const userText = text.trim();
      setInput("");

      const userMsg: DisplayMessage = {
        id: Date.now().toString(),
        role: "user",
        content: userText,
      };

      const pendingMsg: DisplayMessage = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content: "",
        pending: true,
      };

      setMessages((prev) => [...prev, userMsg, pendingMsg]);
      setSending(true);

      // Build message history for API (exclude pending)
      const history: ChatMessage[] = [
        ...messages
          .filter((m) => !m.pending && !m.failed)
          .map((m) => ({ role: m.role, content: m.content })),
        { role: "user" as const, content: userText },
      ];

      try {
        const reply = await chatAPI.send(history);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === pendingMsg.id
              ? { ...m, content: reply.reply, sources: reply.sources, pending: false }
              : m
          )
        );
      } catch {
        setInput(userText);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === pendingMsg.id
              ? {
                  ...m,
                  content: "Sorry, something went wrong. Please try again.",
                  pending: false,
                  failed: true,
                }
              : m
          )
        );
      } finally {
        setSending(false);
      }
    },
    [messages, sending]
  );

  function sendWithConsent(text: string) {
    if (!text.trim() || sending) return;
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
          <Text
            style={[
              styles.messageText,
              isUser ? styles.userText : styles.assistantText,
            ]}
          >
            {item.content}
          </Text>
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
              <Text style={{ color: c.green, textDecorationLine: "underline" }}>
                [{source.id}] {source.title}
              </Text>
              <Text style={{ color: c.muted, fontSize: 11, marginTop: 3 }}>
                Checked at {new Date(source.fetchedAt).toLocaleString()}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
    );
  };

  const showEmpty = messages.length === 0;
  const sendDisabled = !input.trim() || sending;

  return (
    <View ref={rootRef} onLayout={measureWindowTop} style={styles.container}>
      {focused && <StatusBar style="dark" />}
      <KeyboardAvoidingView
        style={[styles.body, Platform.OS === "android" && { paddingBottom: keyboardHeight }]}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={windowTop}
      >
        {showEmpty ? (
          <ScrollView contentContainerStyle={styles.emptyState} keyboardShouldPersistTaps="handled">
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
                    color={c.green}
                  />
                </Pressable>
              ))}
            </View>
          </ScrollView>
        ) : (
          <FlatList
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

        <View style={styles.inputBar}>
          <View style={[styles.composer, composerFocused && styles.composerFocused]}>
            <TextInput
              accessibilityLabel="Message the assistant"
              style={styles.textInput}
              value={input}
              onChangeText={setInput}
              onFocus={() => setComposerFocused(true)}
              onBlur={() => setComposerFocused(false)}
              placeholder={gymName ? `Ask about workouts or ${gymName}…` : "Ask about workouts or equipment…"}
              placeholderTextColor={c.muted}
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
                <ActivityIndicator size={18} color={c.muted} />
              ) : (
                <MaterialCommunityIcons name="arrow-up" size={22} color={sendDisabled ? c.muted : c.paper} />
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: c.canvas,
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
    backgroundColor: c.pale,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 24,
    fontWeight: "800",
    color: c.forest,
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    color: c.muted,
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
    backgroundColor: c.paper,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: c.line,
  },
  suggestionText: {
    fontSize: 15,
    fontWeight: "700",
    color: c.forest,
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
    backgroundColor: c.pale,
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
    backgroundColor: c.forest,
    borderBottomRightRadius: 4,
  },
  assistantBubble: {
    backgroundColor: c.paper,
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: c.line,
    flexShrink: 1,
  },
  messageText: {
    fontSize: 15,
    lineHeight: 21,
  },
  userText: {
    color: c.paper,
  },
  assistantText: {
    color: c.forest,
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
    backgroundColor: c.green,
  },

  inputBar: { paddingHorizontal: 16, paddingVertical: 10 },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 4,
    padding: 4,
    backgroundColor: c.paper,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: 22,
  },
  composerFocused: { borderColor: c.green },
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
    color: c.forest,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 18,
    backgroundColor: c.green,
    alignItems: "center",
    justifyContent: "center",
  },
  sendBtnDisabled: { backgroundColor: c.pale },
  sendBtnPressed: { opacity: 0.75 },
});
