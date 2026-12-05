import React from "react";
import { StyleSheet, Text } from "react-native";

import ChatRoom from "@/components/chat/ChatRoom";
import { workoutColors as c } from "@/components/workout/palette";

export default function CommunityChatScreen() {
  return (
    <ChatRoom
      channel="community"
      placeholder="Message the community..."
      emptyText="No messages yet. Say hi to the gym!"
      title={<Text accessibilityRole="header" style={styles.title}>UREC GC</Text>}
    />
  );
}

const styles = StyleSheet.create({
  title: { flex: 1, fontSize: 29, fontWeight: "800", color: c.forest },
});
