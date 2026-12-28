import GuestSignIn from "@/components/GuestSignIn";
import { useAuth } from "@/contexts/AuthContext";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useFocusEffect, useRouter } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useGym } from "@/contexts/GymContext";
import { useCachedResource } from "@/hooks/useCachedResource";
import { cacheKeys, fetchFloorPlans } from "@/services/cachedResources";
import { peekCached, subscribeCached } from "@/services/resourceCache";
import { MachineDto } from "@/services/machineAPI";
import websocketService from "@/services/websocketService";
import FloorMap from "@/components/FloorMap";
import IndoorMap, { indoorMapEnabled } from "@/components/equipment/IndoorMap";
import { INDOOR_FLOORS, LEVEL_1 } from "@/constants/indoorVenue";
import { placeEquipment } from "@/utils/indoorPlacement";
import EquipmentFilters from "@/components/equipment/EquipmentFilters";
import MapTopPanel from "@/components/equipment/MapTopPanel";
import ResultsSheet from "@/components/equipment/ResultsSheet";
import { equipmentMapColor, isOutOfOrder } from "@/constants/machineStatus";
import { isPositioned, MapResult, searchEquipment } from "@/utils/equipmentMap";

export default function Equipment() {
  const { user } = useAuth();
  return user ? <EquipmentContent /> : <GuestSignIn title="Equipment" cardTitle="Connect to your gym" description="Sign in to connect to your gym and view its equipment and floor map." />;
}

function EquipmentContent() {
  const { gym, loading } = useGym(),
    router = useRouter();
  if (loading)
    return (
      <View style={s.center}>
        <ActivityIndicator color="#216C50" />
      </View>
    );
  if (!gym)
    return (
      <View style={s.center}>
        <Text style={s.heading}>Connect to your gym</Text>
        <Text style={s.muted}>
          Choose a gym to explore its equipment and floor map.
        </Text>
        <Pressable style={s.primary} onPress={() => router.push("/profile")}>
          <Text style={s.primaryText}>Choose gym</Text>
        </Pressable>
      </View>
    );
  return <ConnectedEquipment key={gym.id} gymName={gym.name} />;
}
function ConnectedEquipment({ gymName }: { gymName: string }) {
  const router = useRouter();
  const [query, setQuery] = useState(""),
    [muscle, setMuscle] = useState(""),
    [area, setArea] = useState("");
  const [allFloors, setAllFloors] = useState(false);
  const [floorId, setFloorId] = useState<number | null>(null),
    [indoorFloorId, setIndoorFloorId] = useState(LEVEL_1.id),
    [selectedKey, setSelectedKey] = useState<string | null>(null);
  // The Mapbox map's switches sit in the top panel, so floor changes don't touch them.
  const [is3d, setIs3d] = useState(true),
    [showMachines, setShowMachines] = useState(true);
  // The map fills the screen; the search panel starts open over its top, the results sheet
  // starts closed at its bottom.
  const [topOpen, setTopOpen] = useState(true),
    [sheetOpen, setSheetOpen] = useState(false);
  const [pageHeight, setPageHeight] = useState(0),
    [topCover, setTopCover] = useState(0),
    [peek, setPeek] = useState(0);
  const floorResource = useCachedResource(
    cacheKeys.floorPlans,
    fetchFloorPlans,
    { staleTime: 0, live: true },
  );
  const { refresh: refreshFloors } = floorResource;
  useFocusEffect(
    useCallback(() => {
      void refreshFloors();
    }, [refreshFloors]),
  );
  const connected = useSyncExternalStore(
    websocketService.onConnectionChange,
    () => websocketService.getConnectedSince(),
    () => null,
  );
  useEffect(() => {
    if (connected) void refreshFloors();
  }, [connected, refreshFloors]);
  const key = cacheKeys.floorPlans;
  const timestamp = useSyncExternalStore(
    useCallback((cb) => subscribeCached(key, cb), [key]),
    () => peekCached(key)?.updatedAt ?? 0,
    () => 0,
  );
  // The response includes mapped copies and a separate list of unmapped equipment.
  const machines = useMemo(
    () => (floorResource.data ?? []).flatMap((f) => f.equipment),
    [floorResource.data],
  );
  // With configured floors, show markers only for equipment with mapped copies.
  const placed = useMemo(
    () => {
      if (!indoorMapEnabled) return [];
      const plans = floorResource.data ?? [];
      const mappedFloors = plans.filter((plan) => plan.id !== 0);
      const mapMachines = mappedFloors.length
        ? mappedFloors.flatMap((plan) => plan.equipment)
        : machines;
      return placeEquipment(mapMachines, plans);
    },
    [machines, floorResource.data],
  );
  const floorOf = useMemo(
    () => new Map(placed.map((e) => [e.machine.id, e.floorId])),
    [placed],
  );
  const floorName = (id?: string) =>
    INDOOR_FLOORS.find((f) => f.id === id)?.name;
  // The Mapbox map draws its own floors, so the backend's floor plans are left out there.
  const floors = useMemo(
    () =>
      (indoorMapEnabled ? [] : (floorResource.data ?? []))
        .filter((f) => f.id !== 0)
        .sort((a, b) => a.floorNumber - b.floorNumber),
    [floorResource.data],
  );
  const floor = floors.find((f) => f.id === floorId) ?? floors[0];
  const filters = useMemo(
    () => ({ query, muscle, status: "", area }),
    [query, muscle, area],
  );
  // A new search or level starts at the top of the list.
  const list = useRef<FlatList<MapResult>>(null);
  useEffect(() => {
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [filters, allFloors, indoorFloorId, floor?.id]);
  const allResults = useMemo(
    () =>
      searchEquipment(machines, floors, {
        query: "",
        muscle: "",
        status: "",
        area: "",
      }),
    [machines, floors],
  );
  const matches = useMemo(
    () => searchEquipment(machines, floors, filters),
    [machines, floors, filters],
  );
  // All shows the full list and the grey map overview. Keep the last selected
  // level for returning from the overview; unmapped equipment stays in All.
  const showAllFloors = allFloors || (!indoorMapEnabled && !floor);
  const selectedLevelName = indoorMapEnabled ? floorName(indoorFloorId) : floor?.name;
  const results = useMemo(
    () => matches
      .filter(r => showAllFloors || (indoorMapEnabled
        ? !!r.machine && floorOf.get(r.machine.id) === indoorFloorId
        : r.floor?.id === floor?.id))
      .sort((a, b) => a.name.localeCompare(b.name)),
    [matches, showAllFloors, indoorFloorId, floorOf, floor?.id],
  );
  const selected = allResults.find((r) => r.key === selectedKey);
  const active = !!(query || muscle || area);
  const matchingIds = useMemo(
    () => new Set(matches.flatMap((r) => (r.machine ? [r.machine.id] : []))),
    [matches],
  );
  const matchingAreas = useMemo(
    () =>
      new Set(
        matches
          .filter((r) => !r.machine && r.floor?.id === floor?.id)
          .flatMap((r) => (r.area ? [r.area.id] : [])),
      ),
    [matches, floor?.id],
  );
  const choose = (r: MapResult) => {
    if (r.floor) setFloorId(r.floor.id);
    const indoorFloor = r.machine && floorOf.get(r.machine.id);
    if (indoorFloor) setIndoorFloorId(indoorFloor);
    setSelectedKey(r.key);
    setSheetOpen(false);
  };
  const clear = () => {
    setQuery("");
    setMuscle("");
    setArea("");
    setSelectedKey(null);
  };
  const refresh = () => {
    void refreshFloors();
  };
  const muscleOptions = [
    ...new Set(machines.flatMap((m) => m.muscleGroups ?? [])),
  ].sort();
  const meta = (r: MapResult) =>
    r.machine
      ? `${r.floor?.name ?? ""}${r.area ? ` · ${r.area.name}` : ""}${indoorMapEnabled ? (floorName(floorOf.get(r.machine.id)) ?? " · Location not mapped") : !isPositioned(r.machine, r.floor) ? " · Location not mapped" : ""}`.replace(
          /^ · /,
          "",
        )
      : `${r.floor?.name} · Place`;
  const selectionPanel = selected ? (
    <View style={s.detail}>
      <View style={{ flex: 1 }}>
        <Text style={s.detailTitle}>{selected.name}</Text>
        <Text style={s.muted}>{meta(selected)}</Text>
        {selected.machine && (
          <>
            {isOutOfOrder(selected.machine.status) && (
              <Text
                style={{
                  color: equipmentMapColor(selected.machine.status),
                  fontWeight: "700",
                  marginTop: 5,
                }}
              >
                Out of order
              </Text>
            )}
            <Text numberOfLines={2} style={s.muted}>
              {(
                selected.machine.exerciseNames ?? [selected.machine.exercise]
              ).join(", ")}
            </Text>
          </>
        )}
      </View>
      <View style={{ gap: 8 }}>
        <Pressable
          accessibilityLabel="Close selection"
          onPress={() => setSelectedKey(null)}
          style={{ alignSelf: "flex-end", padding: 4 }}
        >
          <MaterialCommunityIcons name="close" size={20} color="#6B7D72" />
        </Pressable>
        {selected.machine && (
          <Pressable
            style={s.primary}
            onPress={() =>
              router.push({
                pathname: "/machine/[id]",
                params: {
                  id: String(selected.machine!.typeId ?? selected.machine!.id),
                },
              })
            }
          >
            <Text style={s.primaryText}>View equipment</Text>
          </Pressable>
        )}
      </View>
    </View>
  ) : null;
  const selectMachine = (m: MachineDto) =>
    choose(
      allResults.find((r) => r.machine?.id === m.id) ?? {
        key: `machine:${m.id}`,
        name: m.name,
        machine: m,
        floor: floors.find((f) => f.equipment.some((eq) => eq.id === m.id)),
      },
    );
  return (
    <GestureHandlerRootView
      testID="equipment-screen"
      style={s.page}
      onLayout={(e) => setPageHeight(e.nativeEvent.layout.height)}
    >
      <View style={StyleSheet.absoluteFill}>
        {indoorMapEnabled ? (
          <IndoorMap
            placed={placed}
            floorId={indoorFloorId}
            showAllFloors={showAllFloors}
            insets={{ top: topCover, bottom: peek }}
            is3d={is3d}
            showMachines={showMachines}
            matchingEquipmentIds={active ? matchingIds : undefined}
            highlightedEquipmentId={selected?.machine?.id}
            onSelectEquipment={selectMachine}
          />
        ) : (
          <FloorMap
            floors={floors}
            allMachines={machines}
            selectedFloorId={floor?.id}
            hideFloorPicker
            fullScreen
            insets={{ top: topCover, bottom: peek }}
            matchingEquipmentIds={active ? matchingIds : undefined}
            matchingAreaIds={active ? matchingAreas : undefined}
            highlightedEquipmentId={selected?.machine?.id}
            selectedAreaId={
              selected && !selected.machine ? selected.area?.id : null
            }
            onSelectEquipment={selectMachine}
            onSelectArea={(a, f) =>
              choose({
                key: `area:${f.id}:${a.id}`,
                name: a.name,
                area: a,
                floor: f,
              })
            }
          />
        )}
      </View>
      <MapTopPanel
        open={topOpen}
        onOpenChange={setTopOpen}
        onCoverChange={setTopCover}
        collapsedLabel={[showAllFloors ? "All levels" : selectedLevelName ?? "Search", query && `“${query}”`]
          .filter(Boolean)
          .join(" · ")}
      >
        <View style={s.header}>
          <View style={{ flex: 1 }}>
            <Text style={s.gym}>{gymName}</Text>
            <Text style={s.heading}>Explore your gym</Text>
          </View>
        </View>
        <View style={s.search}>
          <MaterialCommunityIcons name="magnify" size={23} color="#687E70" />
          <TextInput
            accessibilityLabel="Search equipment, exercises, or places"
            placeholder="Search equipment, exercises, or places"
            placeholderTextColor="#7E8C84"
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => setSheetOpen(true)}
            style={s.input}
            returnKeyType="search"
          />
          {query ? (
            <Pressable
              accessibilityLabel="Clear search"
              onPress={() => setQuery("")}
              style={{ padding: 10 }}
            >
              <Text>✕</Text>
            </Pressable>
          ) : null}
          <EquipmentFilters
            count={[muscle, area].filter(Boolean).length}
            onClear={() => {
              setMuscle("");
              setArea("");
              setSelectedKey(null);
            }}
          >
            <EquipmentFilters.Group
              label="Muscle group"
              value={muscle}
              onChange={setMuscle}
              options={[
                { value: "", label: "All muscles" },
                ...muscleOptions.map((v) => ({ value: v, label: v })),
              ]}
            />
            <EquipmentFilters.Group
              label="Area"
              value={area}
              onChange={setArea}
              options={[
                { value: "", label: "All areas" },
                ...floors.flatMap((f) =>
                  (f.layout?.areas ?? [])
                    .filter((a) => a.kind !== "void")
                    .map((a) => ({
                      value: `${f.id}:${a.id}`,
                      label: `${f.name} · ${a.name}`,
                    })),
                ),
              ]}
            />
          </EquipmentFilters>
        </View>
        <View style={s.floorRow}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={s.floors}
            contentContainerStyle={{ gap: 6 }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="All levels"
              accessibilityState={{ selected: showAllFloors }}
              onPress={() => {
                setAllFloors(true);
                setSelectedKey(null);
              }}
              style={[s.floorTab, showAllFloors && s.floorActive]}
            >
              <Text style={[s.floorText, showAllFloors && { color: "white" }]}>
                All <Text style={{ opacity: 0.7 }}>{matches.length}</Text>
              </Text>
            </Pressable>
            {/* Mapbox mode: the venue's own floors, filtered by floor_id as Mapbox's indoor docs suggest. */}
            {(indoorMapEnabled ? INDOOR_FLOORS : []).map((f) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={f.name}
                accessibilityState={{ selected: !showAllFloors && f.id === indoorFloorId }}
                key={f.id}
                onPress={() => {
                  setAllFloors(false);
                  setIndoorFloorId(f.id);
                  setSelectedKey(null);
                }}
                style={[s.floorTab, !showAllFloors && f.id === indoorFloorId && s.floorActive]}
              >
                <Text
                  style={[
                    s.floorText,
                    !showAllFloors && f.id === indoorFloorId && { color: "white" },
                  ]}
                >
                  {f.name}{" "}
                  <Text style={{ opacity: 0.7 }}>
                    {" "}
                    {
                      matches.filter(
                        (r) => r.machine && floorOf.get(r.machine.id) === f.id,
                      ).length
                    }
                  </Text>
                </Text>
              </Pressable>
            ))}
            {floors.map((f) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={f.name}
                accessibilityState={{ selected: !showAllFloors && f.id === floor?.id }}
                key={f.id}
                onPress={() => {
                  setAllFloors(false);
                  setFloorId(f.id);
                  setSelectedKey(null);
                }}
                style={[s.floorTab, !showAllFloors && f.id === floor?.id && s.floorActive]}
              >
                <Text
                  style={[s.floorText, !showAllFloors && f.id === floor?.id && { color: "white" }]}
                >
                  {f.name}{" "}
                  <Text style={{ opacity: 0.7 }}>
                    {" "}
                    {matches.filter((r) => r.floor?.id === f.id).length}
                  </Text>
                </Text>
              </Pressable>
            ))}
          </ScrollView>
          {/* Outside the scroll, so they stay in view whichever floor is picked. */}
          {indoorMapEnabled &&
            (
              [
                ["3D view", is3d, setIs3d],
                ["Show machines", showMachines, setShowMachines],
              ] as const
            ).map(([label, on, set]) => (
              <Pressable
                key={label}
                accessibilityRole="switch"
                accessibilityLabel={label}
                accessibilityState={{ checked: on }}
                onPress={() => set(!on)}
                style={[s.mapToggle, on && s.floorActive]}
              >
                {label === "3D view" ? (
                  <Text style={[s.mapToggleText, on && { color: "white" }]}>
                    3D
                  </Text>
                ) : (
                  <MaterialCommunityIcons
                    name="dumbbell"
                    size={20}
                    color={on ? "white" : "#216C50"}
                  />
                )}
              </Pressable>
            ))}
        </View>
        <View style={s.statusRow}>
          <Text style={s.sync}>
            {timestamp
              ? `Map updated at ${new Date(timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
              : "Gym map"}
          </Text>
          <Pressable accessibilityRole="button" onPress={refresh}>
            <Text style={s.link}>
              {floorResource.refreshing ? "Refreshing…" : "Refresh"}
            </Text>
          </Pressable>
        </View>
        {floorResource.error ? (
          <Text accessibilityRole="alert" style={s.notice}>
            Couldn’t refresh the map.
            Check your connection and try Refresh.
          </Text>
        ) : null}
        {floor?.illustrative && (
          <Text style={s.illustrative}>
            Illustrative university gym · room and equipment locations are
            fictional
          </Text>
        )}
      </MapTopPanel>
      <ResultsSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        maxHeight={pageHeight - topCover - 8}
        onPeekChange={setPeek}
        title={active ? "Search results" : "Equipment & places"}
        count={results.length}
        subtitle={showAllFloors ? "All levels" : selectedLevelName ?? ""}
        peek={selectionPanel}
      >
        {floorResource.loading ? (
          <View style={s.center}>
            <ActivityIndicator color="#216C50" />
            <Text style={s.muted}>Loading machines...</Text>
          </View>
        ) : (
          <FlatList
            ref={list}
            data={results}
            keyExtractor={(r) => r.key}
            keyboardShouldPersistTaps="handled"
            refreshing={floorResource.refreshing}
            onRefresh={refresh}
            ListEmptyComponent={
              <View style={{ padding: 24 }}>
                <Text style={s.detailTitle}>
                  {active ? "No matches" : showAllFloors ? "No equipment yet" : "No equipment on this level"}
                </Text>
                <Text style={s.muted}>
                  {active
                    ? "Try All, another level, or clear your filters."
                    : showAllFloors ? "Equipment will appear when your gym adds it." : "Choose All to see equipment on other levels."}
                </Text>
                {active && (
                  <Pressable onPress={clear} style={{ paddingTop: 14 }}>
                    <Text style={s.link}>Clear filters</Text>
                  </Pressable>
                )}
              </View>
            }
            renderItem={({ item: r }) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${r.name}, ${meta(r)}${isOutOfOrder(r.machine?.status) ? ", out of order" : ""}`}
                onPress={() => choose(r)}
                style={[
                  s.resultRow,
                  r.key === selectedKey && { backgroundColor: "#EAF3ED" },
                ]}
              >
                <View
                  style={[
                    s.resultIcon,
                    { backgroundColor: r.machine ? "#EEF4F0" : "#EDF1F6" },
                  ]}
                >
                  <MaterialCommunityIcons
                    name={
                      r.machine
                        ? "dumbbell"
                        : r.area?.kind === "pool"
                          ? "pool"
                          : r.area?.kind === "court"
                            ? "basketball"
                            : "map-marker-outline"
                    }
                    size={20}
                    color={
                      r.machine ? equipmentMapColor(r.machine.status) : "#57718B"
                    }
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.resultName}>{r.name}</Text>
                  {r.machine && isOutOfOrder(r.machine.status) && (
                    <Text
                      style={{
                        fontSize: 12,
                        color: equipmentMapColor(r.machine.status),
                        fontWeight: "600",
                      }}
                    >
                      Out of order
                    </Text>
                  )}
                  <Text style={s.resultMeta}>{meta(r)}</Text>
                </View>
                <MaterialCommunityIcons
                  name="chevron-right"
                  size={18}
                  color="#8A9B90"
                />
              </Pressable>
            )}
          />
        )}
      </ResultsSheet>
    </GestureHandlerRootView>
  );
}
const s = StyleSheet.create({
  // Clips the panels as they slide off the top and bottom.
  page: { flex: 1, backgroundColor: "#F4F6F5", overflow: "hidden" },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 14,
  },
  header: { flexDirection: "row", alignItems: "center", marginBottom: 14 },
  gym: { fontSize: 13, fontWeight: "600", color: "#62796B", marginBottom: 3 },
  heading: { fontSize: 26, fontWeight: "800", color: "#1D3828" },
  link: { fontSize: 13, color: "#216C50", fontWeight: "600" },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: "#CEDCD2",
    backgroundColor: "white",
    borderRadius: 12,
    paddingLeft: 14,
    paddingRight: 4,
    minHeight: 50,
  },
  input: {
    flex: 1,
    fontSize: 15,
    color: "#203C2B",
    paddingVertical: 12,
    minWidth: 0,
  },
  floorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 10,
    marginBottom: 7,
  },
  floors: { flex: 1 },
  floorTab: {
    minHeight: 42,
    justifyContent: "center",
    paddingHorizontal: 15,
    borderRadius: 9,
    backgroundColor: "#EBF0EC",
  },
  floorActive: { backgroundColor: "#216C50" },
  floorText: { fontSize: 13, fontWeight: "600", color: "#516A5B" },
  // Outlined, so they don't read as floor buttons.
  mapToggle: {
    minHeight: 42,
    minWidth: 44,
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 9,
    borderWidth: 1,
    borderColor: "#216C50",
    backgroundColor: "white",
  },
  mapToggleText: { fontSize: 13, fontWeight: "700", color: "#216C50" },
  statusRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingBottom: 6,
  },
  sync: { fontSize: 12 },
  illustrative: { fontSize: 11, color: "#77877C", paddingBottom: 4 },
  muted: { fontSize: 12, color: "#708175", marginTop: 3 },
  resultRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    gap: 10,
    borderBottomWidth: 1,
    borderColor: "#F0F3F1",
    minHeight: 78,
  },
  resultIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  resultName: { fontSize: 14, fontWeight: "600", color: "#263D2E" },
  resultMeta: { fontSize: 11, color: "#7A897F", marginTop: 4 },
  detail: {
    flexDirection: "row",
    gap: 12,
    padding: 14,
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: "#CEDCD2",
    borderRadius: 12,
  },
  detailTitle: { fontSize: 16, fontWeight: "700", color: "#23432E" },
  primary: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    backgroundColor: "#216C50",
    borderRadius: 8,
  },
  primaryText: { fontSize: 12, color: "white", fontWeight: "700" },
  notice: { fontSize: 12, color: "#925A22", paddingBottom: 8 },
});
