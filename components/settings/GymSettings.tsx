import { useAppColors, useDisplay, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useGym } from "@/contexts/GymContext";
import { useWorkout } from "@/contexts/WorkoutContext";
import { useHelpRequest } from "@/contexts/HelpRequestContext";
import { Gym, gymAPI } from "@/services/gymAPI";


const benefits = [
  { icon: "dumbbell", label: "Equipment" },
  { icon: "map-outline", label: "Gym maps" },
  { icon: "message-text-outline", label: "Staff support" },
] as const;

export default function GymSettings() {
  const { dark } = useDisplay();

  const themeColors = useAppColors();
  const s = useThemedStyles(createS);

  const router = useRouter();
  const { gym, loading, changeGym } = useGym();
  const { currentSession } = useWorkout();
  const { activeRequest } = useHelpRequest();
  const [gyms, setGyms] = useState<Gym[]>([]);
  const [error, setError] = useState("");
  const [changeError, setChangeError] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<{
    id: number | null;
    name: string;
  } | null>(null);
  const load = () => {
    setError("");
    void gymAPI
      .list()
      .then(setGyms)
      .catch(() =>
        setError("Could not load gyms. Check your connection and retry."),
      );
  };
  useEffect(load, []);
  const blocked = !!currentSession || !!activeRequest;
  const chooseGym = (choice: typeof pending) => {
    setChangeError("");
    setPending(choice);
  };
  const save = async () => {
    if (!pending || blocked || busy) return;
    setBusy(true);
    setChangeError("");
    try {
      await changeGym(pending.id);
      setPending(null);
    } catch {
      setChangeError(
        "Could not change your gym. Check your connection and finish any open staff-help request, then retry.",
      );
    } finally {
      setBusy(false);
    }
  };
  const availableGyms = gym && !gyms.some((entry) => entry.id === gym.id) ? [gym, ...gyms] : gyms;
  const confirmation = pending && (
    <View style={s.confirmation}>
      <Text style={s.text}>
        {pending.id === null ? `Disconnect from ${gym?.name ?? "your gym"}?` : `${gym ? "Switch" : "Connect"} to ${pending.name}?`} Your plans and workout history will stay with you.
      </Text>
      {!!changeError && <Text accessibilityRole="alert" style={s.error}>{changeError}</Text>}
      <View style={s.actions}>
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => chooseGym(null)} style={s.cancel}>
          <Text style={s.link}>Cancel</Text>
        </Pressable>
        <Pressable accessibilityRole="button" disabled={blocked || busy} onPress={save}
          style={[s.button, s.confirmButton, (blocked || busy) && s.disabled]}>
          <Text style={s.buttonText}>{busy ? "Saving…" : "Confirm"}</Text>
        </Pressable>
      </View>
    </View>
  );
  return (
    <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} style={s.page} contentContainerStyle={s.content}>
      <StatusBar style={dark ? "light" : "dark"} />
      <View style={s.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={s.back}
          onPress={() => router.canGoBack() ? router.back() : router.replace("/profile")}
        >
          <MaterialCommunityIcons name="chevron-left" size={30} color={themeColors.green} />
        </Pressable>
        <Text accessibilityRole="header" style={s.title}>My gym</Text>
      </View>
      <Text style={s.subtitle}>Your training, connected when you want.</Text>
      <View style={s.mode}>
        <Text style={[s.sectionTitle, s.modeLabel]}>YOUR CURRENT MODE</Text>
        <Text style={s.modeTitle}>{gym ? `Connected to ${gym.name}` : "Independent training"}</Text>
        <Text style={s.modeDescription}>
          {gym ? "Equipment, gym maps, and staff support are available." : "Train anywhere. A gym connection is optional."}
        </Text>
      </View>
      {loading && <ActivityIndicator />}
      {blocked && (
        <Text style={s.error}>
          Finish your active workout and finish or cancel your staff-help
          request before changing gyms.
        </Text>
      )}
      <View style={s.section}>
        <Text accessibilityRole="header" style={s.sectionTitle}>CONNECT TO A GYM</Text>
        {availableGyms.map((g) => {
          const connected = gym?.id === g.id;
          const disabled = blocked || busy;
          const selected = pending?.id === g.id || (connected && pending?.id === null);
          return (
            <View key={g.id} style={[s.card, selected && s.selectedCard]}>
              <View style={s.gymDetails}>
                <View style={s.gymIcon}>
                  <MaterialCommunityIcons name="home-outline" size={26} color={themeColors.green} />
                </View>
                <View style={s.gymCopy}>
                  <Text style={s.name}>{g.name}</Text>
                  <Text style={s.text}>Connection does not verify gym membership.</Text>
                </View>
                {connected && <MaterialCommunityIcons name="check-circle" size={22} color={themeColors.green} accessibilityLabel="Connected" />}
              </View>
              {selected ? confirmation : connected ? (
                <Pressable accessibilityRole="button" disabled={disabled}
                  style={[s.button, s.disconnect, disabled && s.disabled]}
                  onPress={() => chooseGym({ id: null, name: g.name })}>
                  <Text style={[s.buttonText, s.disconnectText]}>Disconnect from gym</Text>
                </Pressable>
              ) : (
                <Pressable accessibilityRole="button" disabled={disabled}
                  style={[s.button, disabled && s.disabled]}
                  onPress={() => chooseGym({ id: g.id, name: g.name })}>
                  <Text style={s.buttonText}>Connect to {g.name}</Text>
                </Pressable>
              )}
            </View>
          );
        })}
      </View>
      {!!error && (
        <>
          <Text accessibilityRole="alert" style={s.error}>
            {error}
          </Text>
          <Pressable onPress={load}>
            <Text style={s.link}>Retry loading gyms</Text>
          </Pressable>
        </>
      )}
      <View style={s.section}>
        <Text accessibilityRole="header" style={s.sectionTitle}>WHAT A CONNECTION ADDS</Text>
        {benefits.map(({ icon, label }) => (
          <View key={label} style={s.benefit}>
            <MaterialCommunityIcons name={icon} size={23} color={themeColors.green} />
            <Text style={s.benefitText}>{label}</Text>
          </View>
        ))}
      </View>
      <View style={s.note}>
        <Text style={s.noteText}>Your exercise library and history stay with you.</Text>
      </View>
    </ScrollView>
  );
}


const createS = (themeColors: AppColors) => (StyleSheet.create({
  page: { flex: 1, backgroundColor: "transparent" },
  content: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 28 },
  header: { flexDirection: "row", alignItems: "center", gap: 12 },
  back: { minWidth: 30, minHeight: 44, justifyContent: "center" },
  title: { flexShrink: 1, color: themeColors.forest, fontSize: 28, fontWeight: "700" },
  subtitle: { marginTop: 12, color: themeColors.muted, fontSize: 14, lineHeight: 20 },
  mode: { borderWidth: 1, borderColor: themeColors.line,
    marginTop: 24,
    minHeight: 128,
    borderRadius: 20,
    padding: 18,
    backgroundColor: themeColors.hero,
    gap: 12,
  },
  modeLabel: { color: themeColors.green },
  modeTitle: { fontSize: 22, fontWeight: "700", color: themeColors.onHero },
  modeDescription: { fontSize: 12, lineHeight: 17, color: themeColors.heroMuted },
  section: { marginTop: 28, gap: 10 },
  sectionTitle: { fontSize: 11, lineHeight: 14, fontWeight: "700", color: themeColors.muted },
  card: {
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: themeColors.cardOutline,
    backgroundColor: themeColors.paper,
    gap: 12,
  },
  selectedCard: { borderColor: themeColors.cardOutline },
  disconnect: { backgroundColor: themeColors.pale, borderWidth: 1, borderColor: themeColors.line },
  disconnectText: { color: themeColors.onPale },
  confirmation: { borderTopWidth: 1, borderTopColor: themeColors.line, paddingTop: 12, gap: 12 },
  actions: { flexDirection: "row", alignItems: "center", gap: 10 },
  cancel: { minHeight: 48, paddingHorizontal: 14, justifyContent: "center", backgroundColor: themeColors.pale, borderRadius: 14 },
  confirmButton: { flex: 1 },
  gymDetails: { flexDirection: "row", alignItems: "center", gap: 14 },
  gymIcon: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    backgroundColor: themeColors.pale,
  },
  gymCopy: { flex: 1, gap: 5 },
  name: { color: themeColors.forest, fontSize: 20, fontWeight: "700" },
  text: { color: themeColors.muted, fontSize: 13, lineHeight: 19 },
  button: {
    minHeight: 48,
    justifyContent: "center",
    alignItems: "center",
    padding: 10,
    borderRadius: 14,
    backgroundColor: themeColors.primary,
  },
  disabled: { opacity: 0.55 },
  buttonText: { color: themeColors.onPrimary, fontSize: 14, fontWeight: "700", textAlign: "center" },
  benefit: { flexDirection: "row", alignItems: "center", gap: 16, minHeight: 35 },
  benefitText: { flexShrink: 1, fontSize: 14, fontWeight: "500", color: themeColors.forest },
  note: { borderWidth: 1, borderColor: themeColors.line, marginTop: 28, borderRadius: 20, backgroundColor: themeColors.pale, padding: 15, minHeight: 56, justifyContent: "center" },
  noteText: { fontSize: 12, lineHeight: 17, fontWeight: "500", color: themeColors.green },
  link: { color: themeColors.green, fontWeight: "600", paddingVertical: 12 },
  error: { color: themeColors.error, marginTop: 12 },
}));
