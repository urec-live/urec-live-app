import { useAppColors, useDisplay, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import { useGuestCatalog } from "@/services/guestWorkouts";
import React, { useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Keyboard, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Image } from "expo-image";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { SafeAreaProvider, SafeAreaView, initialWindowMetrics } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";

import { resolveMediaUrl } from "@/components/chat/chatUtils";
import { exerciseMediaUrl, leadView } from "@/utils/exerciseMedia";
import { Exercise } from "@/services/exerciseAPI";
import { useAuth } from "@/contexts/AuthContext";
import { useCachedResource } from "@/hooks/useCachedResource";
import { isSelectableExercise } from "@/utils/exerciseCatalog";
import { cacheKeys, fetchPlanCatalog, STALE_MS } from "@/services/cachedResources";

export default function PlanExercisePicker({ existingIds, dayName, addLabel = "Add to day", onClose, onAdd }: {
  existingIds: number[]; dayName: string; addLabel?: string; onClose: () => void; onAdd: (items: Exercise[]) => void;
}) {
  const { dark } = useDisplay();

  const themeColors = useAppColors();
  const s = useThemedStyles(createS);

  const { user } = useAuth();
  const guestCatalog = useGuestCatalog(!user);
  const memberCatalog = useCachedResource(user ? cacheKeys.planCatalog(user.username) : null, fetchPlanCatalog, { staleTime: STALE_MS.catalog });
  const catalog = user ? memberCatalog : guestCatalog;
  const [search, setSearch] = useState("");
  const [muscle, setMuscle] = useState("");
  const [equipment, setEquipment] = useState("");
  const [filter, setFilter] = useState<"muscleGroup" | "equipmentType" | null>(null);
  const [selected, setSelected] = useState<Exercise[]>([]);
  const [detail, setDetail] = useState<Exercise | null>(null);
  const exercises = useMemo(
    () => (catalog.data ?? []).filter(isSelectableExercise),
    [catalog.data],
  );
  const results = useMemo(() => exercises.filter(e =>
    e.name.toLowerCase().includes(search.trim().toLowerCase()) &&
    (!muscle || e.muscleGroup === muscle) && (!equipment || e.equipmentType === equipment)
  ), [exercises, search, muscle, equipment]);
  const options = filter ? [...new Set(exercises.map(e => e[filter]))].sort() : [];
  const pretty = (s: string) => s.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
  const openFilter = (type: "muscleGroup" | "equipmentType") => {
    Keyboard.dismiss();
    setFilter(type);
  };
  return (
    <Modal visible presentationStyle="fullScreen" animationType="slide" onRequestClose={() => filter ? setFilter(null) : onClose()}>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <StatusBar style={dark ? "light" : "dark"} />
      <SafeAreaView style={s.screen}>
        <View style={s.content} accessibilityElementsHidden={!!filter} importantForAccessibility={filter ? "no-hide-descendants" : "auto"}>
        <View style={s.header}>
          <View style={s.headerCopy}><Text accessibilityRole="header" style={s.title}>Add exercises</Text><Text style={s.caption}>{dayName}</Text></View>
          <Pressable accessibilityRole="button" accessibilityLabel="Close exercise library" onPress={onClose} style={s.close}><MaterialCommunityIcons name="close" size={23} color={themeColors.forest} /></Pressable>
        </View>
        <View style={s.search}>
          <MaterialCommunityIcons name="magnify" size={24} color={themeColors.muted} />
          <TextInput accessibilityLabel="Search exercises" placeholder="Search exercises" placeholderTextColor={themeColors.muted} returnKeyType="search" value={search} onChangeText={setSearch} style={s.input} autoCorrect={false} />
          {!!search && <Pressable accessibilityLabel="Clear search" onPress={() => setSearch("")}><MaterialCommunityIcons name="close" size={22} /></Pressable>}
        </View>
        <View style={s.filters}>
          <Pressable accessibilityRole="button" style={[s.filter, !!equipment && s.activeFilter]} onPress={() => openFilter("equipmentType")}><Text style={s.link}>{pretty(equipment) || "Equipment"} ▾</Text></Pressable>
          <Pressable accessibilityRole="button" style={[s.filter, !!muscle && s.activeFilter]} onPress={() => openFilter("muscleGroup")}><Text style={s.link}>{muscle || "Muscle focus"} ▾</Text></Pressable>
        </View>
        <View style={s.summary}><Text style={s.caption}>{results.length} exercise{results.length === 1 ? "" : "s"}</Text>
          {!!(search || muscle || equipment) && <Pressable onPress={() => { setSearch(""); setMuscle(""); setEquipment(""); }}><Text style={s.link}>Clear filters</Text></Pressable>}
        </View>
        {catalog.loading ? <ActivityIndicator color={themeColors.green} style={{ margin: 24 }} /> : null}
        {!!catalog.error && <View style={s.message}><Text>Couldn’t refresh exercises. Check your connection and try again.</Text><Pressable onPress={() => void catalog.refresh()}><Text style={s.link}>Retry</Text></Pressable></View>}
        <FlatList showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} style={s.results} contentContainerStyle={s.resultContent} data={results} keyExtractor={e => String(e.id)} keyboardShouldPersistTaps="handled"
          ListEmptyComponent={!catalog.loading && !catalog.error ? <Text style={s.message}>No exercises match. Try another search or clear the filters.</Text> : null}
          renderItem={({ item }) => {
            const added = existingIds.includes(item.id);
            const checked = added || selected.some(e => e.id === item.id);
            const gif = exerciseMediaUrl(item.gifUrl);
            return <View style={[s.row, checked && s.checkedRow]}>
              <Pressable style={s.exercise} accessibilityRole="checkbox" accessibilityState={{ checked, disabled: added }} accessibilityLabel={item.name} disabled={added} onPress={() => setSelected(prev => checked ? prev.filter(e => e.id !== item.id) : [...prev, item])}>
                <View style={s.thumbnail}>{item.demo ? <Image source={{ uri: resolveMediaUrl(leadView(item.demo).posterUrl) }} style={{ width: 48, height: 48 }} /> : gif ? <Image source={{ uri: gif }} style={{ width: 48, height: 48 }} contentFit="contain" /> : <MaterialCommunityIcons name="dumbbell" size={26} color={themeColors.green} />}</View>
                <View style={{ flex: 1 }}><Text style={s.name}>{item.name}</Text><Text style={s.caption}>{item.muscleGroup} · {pretty(item.equipmentType)}{added ? " · Added" : ""}</Text></View>
                <MaterialCommunityIcons name={checked ? "checkbox-marked-circle" : "plus-circle-outline"} size={25} color={checked ? themeColors.green : themeColors.muted} />
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: detail?.id === item.id }} accessibilityLabel={`Details for ${item.name}`} style={s.info} onPress={() => setDetail(detail?.id === item.id ? null : item)}><MaterialCommunityIcons name="information-outline" size={23} color={themeColors.muted} /></Pressable>
            </View>;
          }} />
        {detail && <View style={s.message}><View style={s.summary}><Text style={s.name}>{detail.name}</Text><Pressable accessibilityLabel="Close exercise details" onPress={() => setDetail(null)}><MaterialCommunityIcons name="close" size={24} /></Pressable></View><Text style={s.caption}>{detail.instructions || "No instructions available for this exercise."}</Text></View>}
        <View style={s.footer}>
          {selected.length > 0 && <ScrollView showsVerticalScrollIndicator={false} horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 56, flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingBottom: 12 }}>{selected.map(item => <Pressable key={item.id} accessibilityLabel={`Deselect ${item.name}`} onPress={() => setSelected(prev => prev.filter(e => e.id !== item.id))} style={s.selection}><Text style={s.selectionText}>{item.name}</Text><MaterialCommunityIcons name="close" size={15} color={themeColors.forest} /></Pressable>)}</ScrollView>}
          <View style={s.footerRow}><View style={{ flex: 1 }}><Text style={s.selectionCount}>{selected.length} selected</Text><Text style={s.caption}>For {dayName}</Text></View><Pressable accessibilityRole="button" disabled={!selected.length} style={[s.add, !selected.length && s.addDisabled]} onPress={() => onAdd(selected)}><Text style={s.addText}>{addLabel}</Text><MaterialCommunityIcons name="arrow-right" size={20} color={themeColors.forest} /></Pressable></View>
        </View>
        </View>
        {filter && <View style={s.filterOverlay}>
          <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Dismiss filter options" onPress={() => setFilter(null)} />
          <View style={s.filterPanel} accessibilityViewIsModal>
            <View style={s.panelHeader}>
              <Text accessibilityRole="header" style={s.panelTitle}>{filter === "muscleGroup" ? "Choose muscle focus" : "Choose equipment"}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close filter options" onPress={() => setFilter(null)} style={s.close}><MaterialCommunityIcons name="close" size={23} color={themeColors.forest} /></Pressable>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} key={filter} style={s.options} keyboardShouldPersistTaps="handled" contentContainerStyle={s.optionsContent}>
              {["", ...options].map(value => {
                const active = value === (filter === "muscleGroup" ? muscle : equipment);
                return <Pressable key={value} style={[s.option, active && s.activeOption]} accessibilityRole="radio" accessibilityState={{ selected: active }} onPress={() => { if (filter === "muscleGroup") setMuscle(value); else setEquipment(value); setFilter(null); }}>
                  <Text style={[s.name, s.optionLabel]}>{value ? pretty(value) : filter === "muscleGroup" ? "All muscles" : "All equipment"}</Text>
                  <MaterialCommunityIcons name={active ? "radiobox-marked" : "radiobox-blank"} size={24} color={active ? themeColors.green : themeColors.muted} />
                </Pressable>;
              })}
            </ScrollView>
          </View>
        </View>}
      </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}
const createS = (themeColors: AppColors) => (StyleSheet.create({
  close: { backgroundColor: themeColors.paper, borderColor: themeColors.line, borderWidth: 1, width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  selection: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: themeColors.pale, padding: 10, borderRadius: 8 },
  selectionText: { color: themeColors.forest, fontSize: 12, fontWeight: "600" },
  selectionCount: { color: themeColors.forest, fontSize: 18, fontWeight: "800" },
  footerRow: { flexDirection: "row", alignItems: "center", gap: 16 },
  screen: { flex: 1, backgroundColor: themeColors.canvas },
  content: { flex: 1, minHeight: 0 },
  header: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  headerCopy: { flex: 1 },
  title: { fontSize: 27, letterSpacing: -0.7, fontWeight: "800", color: themeColors.forest },
  link: { color: themeColors.green, fontSize: 15, fontWeight: "600" },
  caption: { color: themeColors.muted, fontSize: 13, marginTop: 4 },
  search: { marginHorizontal: 20, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: themeColors.line, backgroundColor: themeColors.paper, flexDirection: "row", alignItems: "center", gap: 8 },
  input: { flex: 1, paddingVertical: 14, fontSize: 16, color: themeColors.forest },
  filters: { flexDirection: "row", gap: 10, paddingHorizontal: 20, paddingTop: 12 },
  filter: { flex: 1, minHeight: 44, padding: 10, backgroundColor: themeColors.paper, borderWidth: 1, borderColor: themeColors.line, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  activeFilter: { backgroundColor: themeColors.pale, borderColor: themeColors.green },
  filterOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(16, 35, 27, 0.45)", justifyContent: "center", alignItems: "center", padding: 16 },
  filterPanel: { width: "100%", maxWidth: 480, height: "75%", maxHeight: 600, backgroundColor: themeColors.canvas, borderRadius: 20, overflow: "hidden" },
  panelHeader: { flexDirection: "row", alignItems: "center", gap: 12, padding: 20, borderBottomWidth: 1, borderColor: themeColors.line },
  panelTitle: { flex: 1, fontSize: 21, fontWeight: "800", color: themeColors.forest },
  options: { flex: 1, minHeight: 0 },
  optionsContent: { padding: 12, gap: 6 },
  results: { flex: 1, minHeight: 0 },
  resultContent: { paddingHorizontal: 20, paddingBottom: 12, gap: 8 },
  option: { minHeight: 56, padding: 16, flexDirection: "row", alignItems: "center", gap: 16, backgroundColor: themeColors.paper, borderRadius: 12 },
  activeOption: { backgroundColor: themeColors.pale },
  optionLabel: { flex: 1 },
  summary: { paddingHorizontal: 20, paddingVertical: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  row: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: themeColors.line, paddingHorizontal: 12, backgroundColor: themeColors.paper, borderRadius: 16 },
  checkedRow: { backgroundColor: themeColors.pale, borderColor: themeColors.green },
  exercise: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, minHeight: 68, paddingVertical: 10 },
  thumbnail: { width: 48, height: 48, backgroundColor: themeColors.pale, borderRadius: 12, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  name: { fontSize: 16, fontWeight: "600", color: themeColors.forest, flexShrink: 1 },
  info: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  message: { padding: 20, gap: 10 },
  footer: { paddingHorizontal: 20, paddingVertical: 14, borderTopWidth: 1, borderColor: themeColors.line, backgroundColor: themeColors.paper },
  add: { padding: 14, borderRadius: 14, backgroundColor: themeColors.primary, alignItems: "center", flexDirection: "row", gap: 16 },
  addDisabled: { backgroundColor: themeColors.pale, opacity: 0.65 },
  addText: { color: themeColors.forest, fontWeight: "700", fontSize: 16 },
}));
