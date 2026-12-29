import { useAppColors, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import { MaterialCommunityIcons } from "@expo/vector-icons";
import React, { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";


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
}

/** The message bar: optional leading buttons, the text input, the GIF/sticker button and Send. */
export default function ChatComposer({ community, placeholder, onSendText, onOpenPicker, leading }: ChatComposerProps) {
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const [input, setInput] = useState("");
  const canSend = input.trim().length > 0;

  const handleSend = () => {
    const text = input.trim();
    if (!text) return;
    setInput("");
    onSendText(text);
  };

  return (
    <View style={[styles.inputRow, community && styles.communityRow]}>
      {leading}
      <View style={styles.inputWrap}>
        <TextInput
          style={[styles.input, community && styles.communityInput]}
          value={input}
          onChangeText={setInput}
          placeholder={placeholder}
          placeholderTextColor={community ? themeColors.muted : themeColors.muted}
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
        style={styles.iconBtn}
        onPress={onOpenPicker}
        accessibilityRole="button"
        accessibilityLabel="GIFs and stickers"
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
        <MaterialCommunityIcons name="send" size={20} color={community && !canSend ? themeColors.muted : themeColors.paper} />
      </Pressable>
    </View>
  );
}

const createStyles = (themeColors: AppColors) => (StyleSheet.create({
  inputRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: themeColors.canvas,
    backgroundColor: themeColors.paper,
  },
  communityRow: { borderTopColor: themeColors.line, backgroundColor: themeColors.paper },
  communityInput: { backgroundColor: themeColors.canvas, color: themeColors.forest, borderColor: themeColors.line, borderWidth: 1 },
  communityGif: { borderColor: themeColors.green },
  communityAccent: { color: themeColors.green },
  communitySend: { backgroundColor: themeColors.primary },
  communityDisabled: { backgroundColor: themeColors.pale },
  inputWrap: { flex: 1 },
  input: {
    backgroundColor: themeColors.canvas,
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 15,
    color: themeColors.forest,
    maxHeight: 120,
  },
  counter: { fontSize: 11, color: themeColors.muted, textAlign: "right", marginTop: 2, marginRight: 8 },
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
    borderColor: themeColors.green,
  },
  gifBadgeText: { fontSize: 11, fontWeight: "800", color: themeColors.green, letterSpacing: 0.5 },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: themeColors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  sendBtnDisabled: {
    backgroundColor: themeColors.line,
  },
}));
