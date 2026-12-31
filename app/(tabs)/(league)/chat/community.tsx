import { useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import React from "react";
import { StyleSheet, Text } from "react-native";

import ChatRoom from "@/components/chat/ChatRoom";


export default function CommunityChatScreen() {
  const styles = useThemedStyles(createStyles);

  return (
    <ChatRoom
      channel="community"
      placeholder="Message the community..."
      emptyText="No messages yet. Say hi to the gym!"
      title={<Text accessibilityRole="header" style={styles.title}>UREC GC</Text>}
    />
  );
}

const createStyles = (themeColors: AppColors) => (StyleSheet.create({
  title: { flex: 1, fontSize: 29, fontWeight: "800", color: themeColors.forest },
}));
