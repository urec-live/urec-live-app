import { useAppColors, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import React, { useMemo, useState } from "react";
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FloorPlanResponse, MachineDto } from "@/services/machineAPI";
import FloorMap from "./FloorMap";
import { equipmentMapColor, isOutOfOrder } from "@/constants/machineStatus";


interface MapModalProps {
  visible: boolean;
  onClose: () => void;
  floors: FloorPlanResponse[];
  allMachines: MachineDto[];
  targetEquipment: MachineDto | null;
}

export default function MapModal({ visible, onClose, floors, allMachines, targetEquipment }: MapModalProps) {
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const insets = useSafeAreaInsets();
  const [chosenFloorId, setChosenFloorId] = useState<number | null>(null);
  // Use the same floor order as FloorMap when locating the first physical copy.
  const orderedFloors = useMemo(() => floors.filter(f => f.id !== 0).sort((a, b) => a.floorNumber - b.floorNumber), [floors]);
  const matchesByFloor = useMemo(() => new Map(orderedFloors.map(floor => [floor.id,
    floor.equipment.filter(eq => (eq.typeId ?? eq.id) === (targetEquipment?.typeId ?? targetEquipment?.id)),
  ])), [orderedFloors, targetEquipment]);
  const matchingFloors = orderedFloors.filter(floor => matchesByFloor.get(floor.id)?.length);
  const initialFloorIdx = Math.max(0, orderedFloors.findIndex(floor => floor.id === matchingFloors[0]?.id));
  const selectedFloor = orderedFloors.find(f => f.id === chosenFloorId) ?? orderedFloors[initialFloorIdx];
  const floorMatches = matchesByFloor.get(selectedFloor?.id ?? -1) ?? [];
  const markerId = floorMatches[0]?.id;
  const matchingEquipmentIds = new Set(floorMatches.map(eq => eq.id));
  const close = () => { setChosenFloorId(null); onClose(); };

  if (!targetEquipment) return null;
  const currentTarget = allMachines.find(m => m.id === targetEquipment.id) ?? targetEquipment;
  const status = currentTarget.status;
  const isWeb = Platform.OS === "web";

  const modalContent = (
    <View accessibilityViewIsModal onAccessibilityEscape={close} style={[styles.container, isWeb && styles.webContainer]}>
      <View style={styles.handle} />
      <View style={styles.header}>
        <View style={styles.heading}>
          <Text accessibilityRole="header" style={styles.headerTitle}>Locate equipment</Text>
          <Text style={styles.subtitle}>Find your equipment on the floor map.</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Close equipment map" onPress={close} style={styles.closeBtn}>
          <MaterialCommunityIcons name="close" size={22} color={themeColors.muted} />
        </Pressable>
      </View>

      <View style={styles.infoCard}>
        <View style={styles.locationIcon}>
          <MaterialCommunityIcons name="map-marker-outline" size={24} color={themeColors.green} />
        </View>
        <View style={styles.infoContent}>
          <Text style={styles.infoName}>{targetEquipment.name}</Text>
          <Text style={styles.infoMeta}>{matchingFloors.length ? matchingFloors.map(floor => floor.name).join(", ") : "No mapped location"}</Text>
        </View>
        <View accessible accessibilityLabel={isOutOfOrder(status) ? "Out of order" : "Equipment marker"}
          style={[styles.infoDot, { borderColor: equipmentMapColor(status) }]} >
          <View style={[styles.infoDotCenter, { backgroundColor: equipmentMapColor(status) }]} />
        </View>
      </View>
      {isOutOfOrder(status) && <Text style={styles.status}>This equipment is out of order.</Text>}

      {!!orderedFloors.length && <ScrollView showsVerticalScrollIndicator={false} horizontal showsHorizontalScrollIndicator={false} style={styles.floorPicker}
        contentContainerStyle={styles.floorTabs}>
        <View accessibilityRole="tablist" style={styles.floorTabList}>
          {orderedFloors.map(floor => {
            const selected = floor.id === selectedFloor?.id;
            const hasEquipment = !!matchesByFloor.get(floor.id)?.length;
            return <Pressable key={floor.id} accessibilityRole="tab" accessibilityState={{ selected }}
              accessibilityLabel={`${floor.name}${hasEquipment ? ", equipment on this floor" : ""}`}
              onPress={() => setChosenFloorId(floor.id)} style={[styles.floorTab, selected && styles.selectedFloorTab]}>
              {hasEquipment && <MaterialCommunityIcons name="map-marker" size={15} color={selected ? themeColors.onPrimary : themeColors.green} />}
              <Text style={[styles.floorLabel, selected && styles.selectedFloorLabel]}>{floor.name}</Text>
            </Pressable>;
          })}
        </View>
      </ScrollView>}

      {!!matchingFloors.length && !floorMatches.length && <Text style={styles.floorNotice}>This equipment isn’t on {selectedFloor?.name}. Choose a floor with a location pin.</Text>}
      <View style={styles.mapWrapper}>
        <FloorMap floors={floors} allMachines={allMachines} highlightedEquipmentId={markerId} highlightedEquipmentIds={matchingEquipmentIds}
          initialFloorIdx={initialFloorIdx} selectedFloorId={selectedFloor?.id} matchingEquipmentIds={matchingEquipmentIds} hideFloorPicker fullScreen />
      </View>
      <View style={[styles.footer, { paddingBottom: Math.max(20, insets.bottom) }]}>
        <MaterialCommunityIcons name="gesture-pinch" size={18} color={themeColors.muted} />
        <Text style={styles.hint}>Pinch to zoom · Drag to explore</Text>
      </View>
    </View>
  );

  return <Modal visible={visible} animationType="slide" presentationStyle={isWeb ? undefined : "pageSheet"}
    transparent={isWeb} onRequestClose={close} onDismiss={() => setChosenFloorId(null)}>
    {isWeb ? <View style={styles.webOverlay}>{modalContent}</View> : modalContent}
  </Modal>;
}

const createStyles = (themeColors: AppColors) => (StyleSheet.create({
  webOverlay: { flex: 1, backgroundColor: "rgba(19,43,32,0.34)", alignItems: "center", justifyContent: "center" },
  webContainer: { maxWidth: 560, maxHeight: "90%", borderRadius: 28, overflow: "hidden" },
  container: { flex: 1, backgroundColor: themeColors.canvas },
  handle: { alignSelf: "center", marginTop: 10, width: 39, height: 4, borderRadius: 2, backgroundColor: themeColors.line },
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 20 },
  heading: { flex: 1, gap: 6 },
  headerTitle: { fontSize: 25, fontWeight: "800", color: themeColors.forest, letterSpacing: -0.5 },
  subtitle: { fontSize: 14, lineHeight: 20, color: themeColors.muted },
  closeBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: themeColors.pale, alignItems: "center", justifyContent: "center" },
  infoCard: { flexDirection: "row", alignItems: "center", backgroundColor: themeColors.paper, marginHorizontal: 20, padding: 16,
    borderWidth: 1, borderColor: themeColors.line, borderRadius: 20, gap: 12 },
  locationIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: themeColors.pale, alignItems: "center", justifyContent: "center" },
  infoContent: { flex: 1, gap: 4 },
  infoName: { fontSize: 17, lineHeight: 22, fontWeight: "700", color: themeColors.forest },
  infoMeta: { fontSize: 13, color: themeColors.muted },
  infoDot: { width: 16, height: 16, borderRadius: 8, borderWidth: 1, backgroundColor: themeColors.paper, alignItems: "center", justifyContent: "center" },
  infoDotCenter: { width: 8, height: 8, borderRadius: 4 },
  status: { marginHorizontal: 24, marginTop: 10, color: themeColors.muted, fontSize: 14 },
  floorPicker: { flexGrow: 0, flexShrink: 0, marginTop: 18, marginBottom: 14 },
  floorTabs: { paddingHorizontal: 20 },
  floorTabList: { flexDirection: "row", gap: 8 },
  floorNotice: { marginHorizontal: 24, marginBottom: 12, color: themeColors.muted, fontSize: 14, lineHeight: 20 },
  floorTab: { flexDirection: "row", alignItems: "center", gap: 5, minHeight: 44, justifyContent: "center", paddingHorizontal: 17, paddingVertical: 10, borderRadius: 14,
    backgroundColor: themeColors.paper, borderWidth: 1, borderColor: themeColors.line },
  selectedFloorTab: { backgroundColor: themeColors.primary, borderColor: themeColors.green },
  floorLabel: { fontSize: 14, fontWeight: "600", color: themeColors.muted },
  selectedFloorLabel: { color: themeColors.onPrimary },
  mapWrapper: { flex: 1, marginHorizontal: 20, borderWidth: 1, borderColor: themeColors.line, borderRadius: 22, overflow: "hidden" },
  footer: { paddingTop: 14, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  hint: { fontSize: 12, lineHeight: 18, color: themeColors.muted },
}));
