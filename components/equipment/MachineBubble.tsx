import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SvgXml } from "react-native-svg";
import { resolveMediaUrl } from "@/components/chat/chatUtils";
import { wrapDrawing } from "@/constants/equipmentDrawings";
import { isOutOfOrder, OUT_OF_ORDER_COLOR } from "@/constants/machineStatus";
import type { MachineDto } from "@/services/machineAPI";
import { equipmentKind, kindColor, kindLabel } from "@/utils/equipmentKind";
import { exerciseMediaUrl } from "@/utils/exerciseMedia";

/** Height of the pointer under the card. */
export const TAIL = 9;
const EXERCISES_SHOWN = 3;

/**
 * A machine's card on the Mapbox map. It stands on the machine's badge: `badgeRadius` is the room left
 * under its pointer. The card is never taller than `maxHeight`; on a small phone that leaves it compact.
 */
export default function MachineBubble({
  machine,
  width,
  maxHeight,
  badgeRadius,
  onClose,
  onView,
}: {
  machine: MachineDto;
  width: number;
  maxHeight: number;
  badgeRadius: number;
  onClose: () => void;
  onView: () => void;
}) {
  const kind = equipmentKind(machine.name);
  const muscles = machine.muscleGroups ?? [];
  const exercises = (machine.exerciseNames ?? [machine.exercise]).filter(Boolean);
  const more = exercises.length - EXERCISES_SHOWN;
  const compact = maxHeight < 130;
  return (
    // Only the card takes touches: taps beside the pointer still reach the map.
    <View pointerEvents="box-none" style={{ width, paddingBottom: badgeRadius + TAIL }}>
      <View
        testID="machine-bubble"
        accessibilityLiveRegion="polite"
        style={[s.card, { maxHeight }]}
      >
        {/* Keyed, so a new picture gets its own try after an older one failed. */}
        <MachinePicture key={machine.imageUrl} machine={machine} />
        <View style={[s.body, compact && s.bodyCompact]}>
          <View style={s.top}>
            <Text accessibilityRole="header" numberOfLines={compact ? 1 : 2} style={s.name}>
              {machine.name}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} onPress={onClose} style={s.close}>
              <MaterialCommunityIcons name="close" size={20} color="#5B6D62" />
            </Pressable>
          </View>
          <ScrollView style={s.details} contentContainerStyle={{ gap: 5 }}>
            {isOutOfOrder(machine.status) && <Text style={s.broken}>Out of order</Text>}
            {muscles.length > 0 ? (
              <View style={s.tags}>
                {muscles.map((muscle) => (
                  <View key={muscle} style={s.tag}>
                    <Text style={s.tagText}>{muscle}</Text>
                  </View>
                ))}
              </View>
            ) : (
              <Text style={s.exercises}>{kindLabel(kind)}</Text>
            )}
            {exercises.length > 0 && (
              <Text style={s.exercises}>
                {exercises.slice(0, EXERCISES_SHOWN).join(", ")}
                {more > 0 && <Text style={s.more}>{`  +${more} more`}</Text>}
              </Text>
            )}
          </ScrollView>
          <Pressable accessibilityRole="button" hitSlop={4} onPress={onView} style={[s.view, compact && s.viewCompact]}>
            <Text style={s.viewText}>View equipment</Text>
          </Pressable>
        </View>
      </View>
      <View pointerEvents="none" style={[s.tail, { bottom: badgeRadius }]} />
    </View>
  );
}

/** Staff's picture, or the drawing of that kind of machine when there's none or it doesn't load. */
function MachinePicture({ machine }: { machine: MachineDto }) {
  const [failed, setFailed] = useState(false);
  const url = resolveMediaUrl(exerciseMediaUrl(machine.imageUrl));
  const kind = equipmentKind(machine.name);
  return (
    <View style={s.picture}>
      {url && !failed ? (
        <Image
          accessibilityLabel={`Picture of ${machine.name}`}
          source={{ uri: url }}
          contentFit="cover"
          transition={150}
          onError={() => setFailed(true)}
          style={StyleSheet.absoluteFill}
        />
      ) : (
        <View accessible accessibilityRole="image" accessibilityLabel={`Drawing of a ${kindLabel(kind).toLowerCase()}`}>
          <SvgXml xml={wrapDrawing(kind, kindColor(kind))} width={104} height={78} />
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    flexDirection: "row",
    backgroundColor: "white",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#CEDCD2",
    elevation: 6,
    shadowColor: "#13291B",
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  picture: {
    width: 112,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#EEF4F0",
    borderTopLeftRadius: 13,
    borderBottomLeftRadius: 13,
    overflow: "hidden",
  },
  body: { flex: 1, padding: 10, gap: 6 },
  bodyCompact: { paddingVertical: 7, gap: 4 },
  top: { flexDirection: "row", alignItems: "flex-start", gap: 6 },
  name: { flex: 1, fontSize: 15, lineHeight: 18, fontWeight: "700", color: "#1D3828" },
  close: { padding: 2 },
  // Gives way first when space is short, so the X and the button stay in reach.
  details: { flexGrow: 0, flexShrink: 1 },
  broken: { fontSize: 12, fontWeight: "700", color: OUT_OF_ORDER_COLOR },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: 4 },
  tag: { backgroundColor: "#E6F0EA", borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 },
  tagText: { fontSize: 11, lineHeight: 15, fontWeight: "600", color: "#216C50" },
  exercises: { fontSize: 12, lineHeight: 16, color: "#5B6D62" },
  more: { fontWeight: "700", color: "#216C50" },
  view: { alignItems: "center", paddingVertical: 9, borderRadius: 8, backgroundColor: "#216C50" },
  viewCompact: { paddingVertical: 6 },
  viewText: { fontSize: 12, fontWeight: "700", color: "white" },
  tail: {
    position: "absolute",
    alignSelf: "center",
    width: 0,
    height: 0,
    borderLeftWidth: TAIL,
    borderRightWidth: TAIL,
    borderTopWidth: TAIL + 1, // one over the card's outline
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderTopColor: "white",
  },
});
