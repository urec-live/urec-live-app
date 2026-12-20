import { MaterialCommunityIcons } from "@expo/vector-icons";
import React, { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { workoutColors as c } from "@/components/workout/palette";
import { MESSAGE_MAX_LENGTH } from "@/constants/chat";

/** Show how many characters are left once a message gets this close to the limit. */
const COUNTER_FROM = MESSAGE_MAX_LENGTH - 50;

interface ChatComposerProps {
  community?: boolean;
  placeholder: string;
  onSendText: (text: string) => void;
  onOpenPicker?: () => void;
  /** Extra buttons before the input (the photo button goes here). */
  leading?: React.ReactNode;
  /** Shown but off: nothing can be typed, picked or sent (until the member agrees to the community rules). */
  disabled?: boolean;
}

/** The message bar: optional leading buttons, the text input, the GIF/sticker button and Send. */
export default function ChatComposer({ community, placeholder, onSendText, onOpenPicker, leading, disabled = false }: ChatComposerProps) {
  const [input, setInput] = useState("");
  const canSend = !disabled && input.trim().length > 0;

  const handleSend = () => {
    const text = input.trim();
    if (!text || disabled) return;
    setInput("");
    onSendText(text);
  };

  return (
    <View style={[styles.inputRow, community && styles.communityRow]}>
      {leading && (
        <View pointerEvents={disabled ? "none" : "auto"} style={disabled && styles.off}
          accessibilityElementsHidden={disabled} importantForAccessibility={disabled ? "no-hide-descendants" : "auto"}>
          {leading}
        </View>
      )}
      <View style={styles.inputWrap}>
        <TextInput
          style={[styles.input, community && styles.communityInput, disabled && styles.off]}
          editable={!disabled}
          accessibilityState={{ disabled }}
          value={input}
          onChangeText={setInput}
          placeholder={placeholder}
          placeholderTextColor={community ? c.muted : "#aaa"}
          multiline
          maxLength={MESSAGE_MAX_LENGTH}
          onSubmitEditing={handleSend}
          blurOnSubmit={false}
          accessibilityLabel="Message"
        />
        {input.length >= COUNTER_FROM && (
          <Text style={styles.counter}>{`${MESSAGE_MAX_LENGTH - input.length} left`}</Text>
        )}
      </View>
      {onOpenPicker && <Pressable
        style={[styles.iconBtn, disabled && styles.off]}
        onPress={onOpenPicker}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel="GIFs and stickers"
        accessibilityState={{ disabled }}
        hitSlop={6}
      >
        <View style={[styles.gifBadge, community && styles.communityGif]}>
          <Text style={[styles.gifBadgeText, community && styles.communityAccent]}>GIF</Text>
        </View>
      </Pressable>}
      <Pressable
        style={[styles.sendBtn, community && styles.communitySend, !canSend && (community ? styles.communityDisabled : styles.sendBtnDisabled)]}
        onPress={handleSend}
        disabled={!canSend}
        accessibilityRole="button"
        accessibilityLabel="Send"
        accessibilityState={{ disabled: !canSend }}
      >
        <MaterialCommunityIcons name="send" size={20} color={community && !canSend ? c.muted : "#fff"} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  inputRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: "#f0f0f0",
    backgroundColor: "#fff",
  },
  communityRow: { borderTopColor: c.line, backgroundColor: c.paper },
  communityInput: { backgroundColor: c.canvas, color: c.forest, borderColor: c.line, borderWidth: 1 },
  communityGif: { borderColor: c.green },
  communityAccent: { color: c.green },
  communitySend: { backgroundColor: c.green },
  communityDisabled: { backgroundColor: c.pale },
  inputWrap: { flex: 1 },
  input: {
    backgroundColor: "#f5f5f5",
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 15,
    color: "#1a1a1a",
    maxHeight: 120,
  },
  off: { opacity: 0.45 },
  counter: { fontSize: 11, color: "#999", textAlign: "right", marginTop: 2, marginRight: 8 },
  iconBtn: {
    width: 38,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
  },
  gifBadge: {
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: "#4CAF50",
  },
  gifBadgeText: { fontSize: 11, fontWeight: "800", color: "#4CAF50", letterSpacing: 0.5 },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#4CAF50",
    alignItems: "center",
    justifyContent: "center",
  },
  sendBtnDisabled: {
    backgroundColor: "#ccc",
  },
});
