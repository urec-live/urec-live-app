import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { workoutColors as c } from "@/components/workout/palette";
import { academyLevels, academySections } from "@/constants/academy";

const goldInk = "#44300D";

export default function AcademyScreen() {
  const router = useRouter();
  const [openSection, setOpenSection] = useState<string | null>("body");

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() => router.canGoBack() ? router.back() : router.replace("/(tabs)/ai")}
          style={styles.backButton}
        >
          <MaterialCommunityIcons name="arrow-left" size={24} color={goldInk} />
        </Pressable>
        <Text accessibilityRole="header" style={styles.title}>Academy</Text>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        {academySections.map(section => {
          const expanded = openSection === section.id;
          return (
            <View key={section.id} style={styles.section}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={section.title}
                accessibilityState={{ expanded }}
                onPress={() => setOpenSection(expanded ? null : section.id)}
                style={styles.sectionButton}
              >
                <Text style={styles.sectionTitle}>{section.title}</Text>
                <MaterialCommunityIcons
                  name={expanded ? "chevron-up" : "chevron-down"}
                  size={24}
                  color={goldInk}
                />
              </Pressable>
              {expanded && (
                <View style={styles.lessons}>
                  {academyLevels.map(level => (
                    <View key={level} style={styles.level}>
                      <Text accessibilityRole="header" style={styles.levelTitle}>{level}</Text>
                      {section.lessons[level].map(lesson => (
                        <View key={lesson.title} style={styles.lesson}>
                          <Text accessibilityRole="header" style={styles.lessonTitle}>{lesson.title}</Text>
                          <Text style={styles.lessonText}>{lesson.text}</Text>
                        </View>
                      ))}
                    </View>
                  ))}
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#FFFAEF" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 12,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: c.amber,
  },
  title: { color: goldInk, fontSize: 30, fontWeight: "800", flex: 1 },
  content: { padding: 16, gap: 12 },
  section: {
    backgroundColor: c.paper,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E8CE96",
    overflow: "hidden",
  },
  sectionButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
    backgroundColor: "#FBE9BC",
  },
  sectionTitle: { flex: 1, color: goldInk, fontSize: 18, fontWeight: "700" },
  lessons: { paddingHorizontal: 16, paddingVertical: 18, gap: 20 },
  level: { gap: 8 },
  levelTitle: { color: "#76541A", fontSize: 14, fontWeight: "800" },
  lesson: { gap: 4 },
  lessonTitle: { color: goldInk, fontSize: 17, fontWeight: "700" },
  lessonText: { color: "#514537", fontSize: 16, lineHeight: 24 },
});
