import { MaterialCommunityIcons } from "@expo/vector-icons";
import React, { useRef, useState, useSyncExternalStore } from "react";
import { Pressable, StyleSheet, Text } from "react-native";

import ReportMessageModal from "@/components/chat/ReportMessageModal";
import { aiReportError, reportAiContent } from "@/services/chatAPI";
import { formatMattTurns, mattTranscript, type MattTurn } from "@/services/mattTranscript";

/**
 * "Report Matt": sends Matt's recent turns to staff with a reason and an optional note. Shown once
 * Matt has said something, during the session and after it (until the screen closes).
 */
export function ReportMattButton() {
  const turns = useSyncExternalStore(mattTranscript.subscribe, mattTranscript.get, mattTranscript.get);
  const [open, setOpen] = useState(false);
  // What was on screen when the member pressed Report, not lines that arrive while they write the note
  const reported = useRef<MattTurn[]>([]);

  if (turns.length === 0 && !open) return null;

  const submit = async (reason: Parameters<typeof reportAiContent>[0]["reason"], note: string) => {
    try {
      await reportAiContent({ source: "MATT", reason, note, content: formatMattTurns(reported.current) });
    } catch (e) {
      throw new Error(aiReportError(e));
    }
  };

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Report Matt"
        hitSlop={6}
        style={styles.button}
        onPress={() => {
          reported.current = turns;
          setOpen(true);
        }}
      >
        <MaterialCommunityIcons name="flag-outline" size={16} color="#8A4B2B" />
        <Text style={styles.text}>Report Matt</Text>
      </Pressable>
      <ReportMessageModal
        visible={open}
        title="Report Matt"
        subtitle="Why are you reporting what Matt said? His last few lines go to staff with your report."
        onSubmit={submit}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  button: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, paddingVertical: 8 },
  text: { color: "#8A4B2B", fontWeight: "700", fontSize: 14 },
});
