import { StyleSheet, Text, View } from "react-native";

import { workoutColors as c } from "@/components/workout/palette";
import rules from "@/constants/communityRules.json";

/** The community rules (generated from privacy-site/build.py), for the rules screen and the chat sheet. */
export default function CommunityRulesText({ compact = false }: { compact?: boolean }) {
  return (
    <View style={styles.blocks}>
      {rules.blocks.map(({ kind, text }, index) =>
        kind === "li" ? (
          <View key={index} style={styles.item}>
            <Text style={[styles.text, compact && styles.compact]} accessible={false}>{"•"}</Text>
            <Text style={[styles.text, styles.itemText, compact && styles.compact]}>{text}</Text>
          </View>
        ) : (
          <Text
            key={index}
            accessibilityRole={kind === "h2" ? "header" : undefined}
            style={[kind === "h2" ? styles.heading : styles.text, compact && kind !== "h2" && styles.compact]}
          >
            {text}
          </Text>
        ),
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  blocks: { gap: 10 },
  heading: { color: c.forest, fontSize: 20, lineHeight: 26, fontWeight: "700", marginTop: 6 },
  text: { color: c.forest, fontSize: 16, lineHeight: 23 },
  compact: { fontSize: 15, lineHeight: 21 },
  item: { flexDirection: "row", gap: 8, paddingRight: 8 },
  itemText: { flex: 1 },
});
