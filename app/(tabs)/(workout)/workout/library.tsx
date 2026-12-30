import { useAppColors, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import { useGuestCatalog } from "@/services/guestWorkouts";
import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useAuth } from "@/contexts/AuthContext";
import { exerciseAPI, Exercise } from "@/services/exerciseAPI";
import { isSelectableExercise } from "@/utils/exerciseCatalog";
import { exerciseCatalogPreviewEnabled, filterPreviewExercises, previewCatalog } from "@/utils/exerciseCatalogPreview";
import { useGym } from "@/contexts/GymContext";
import { useWorkout } from "@/contexts/WorkoutContext";
import Animated, { cancelAnimation, Easing, ReduceMotion, type SharedValue, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

const ListRevealContext = createContext<SharedValue<number> | null>(null);

function LibraryCell({ style, index = 0, ...props }: React.ComponentProps<typeof View> & { index?: number }) {
  const reveal = useContext(ListRevealContext);
  const fadeStyle = useAnimatedStyle(() => {
    // Stagger the first screenful; offscreen rows never accumulate a long delay.
    const delay = Math.min(index, 5) * 28;
    return { opacity: Math.min(1, Math.max(0, ((reveal?.value ?? 1) * 280 - delay) / 140)) };
  });
  return <Animated.View {...props} style={[style, fadeStyle]} />;
}

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>["name"];

const categories: { value: string; label: string; icon: IconName }[] = [
  { value: "", label: "All exercises", icon: "view-grid-outline" },
  { value: "STRENGTH", label: "Strength", icon: "dumbbell" },
  { value: "CARDIO", label: "Cardio", icon: "heart-pulse" },
  { value: "MOBILITY", label: "Mobility", icon: "yoga" },
  // Stretching sits next to Mobility, so warm-up and cool-down stretches are easy to find instead of being mixed into Mobility.
  // It filters on the backend's trainingType STRETCHING; a backend without stretches just shows an empty list.
  { value: "STRETCHING", label: "Stretching", icon: "gymnastics" },
];
const muscles = [
  "Chest",
  "Back",
  "Shoulders",
  "Biceps",
  "Triceps",
  "Quads",
  "Hamstrings",
  "Glutes",
  "Calves",
  "Core",
  "Forearms",
  "Full Body",
];
const equipment = [
  "BARBELL",
  "DUMBBELL",
  "CABLE",
  "MACHINE",
  "BODYWEIGHT",
  "KETTLEBELL",
  "NONE",
  "BICYCLE",
  "POOL",
  "OTHER",
];
const equipmentLabels: Record<string, string> = {
  BARBELL: "Barbell",
  DUMBBELL: "Dumbbell",
  CABLE: "Cable",
  MACHINE: "Machine",
  BODYWEIGHT: "Bodyweight",
  KETTLEBELL: "Kettlebell",
  NONE: "No equipment",
  BICYCLE: "Bicycle",
  POOL: "Pool",
  OTHER: "Other",
};
const metricLabels = {
  WEIGHT_REPS: "Weight & reps",
  REPS: "Repetitions",
  DURATION: "Time",
  DISTANCE_DURATION: "Distance & time",
};
function matchesLibrarySearch(exercise: Pick<Exercise, "name" | "catalog">, search: string) {
  const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const query = normalize(search);
  return [exercise.name, exercise.catalog?.name ?? "", ...(exercise.catalog?.aliases ?? [])]
    .some(term => normalize(term).includes(query));
}

function exerciseDisplayName(exercise: Pick<Exercise, "name" | "catalog">) {
  return exercise.catalog?.name || exercise.name;
}

function exerciseAppearance(themeColors: AppColors, exercise: Pick<Exercise, "trainingType" | "equipmentType">): {
  icon: IconName;
  background: string;
  color: string;
} {
  if (exercise.trainingType === "CARDIO")
    return {
      icon:
        exercise.equipmentType === "POOL"
          ? "swim"
          : exercise.equipmentType === "BICYCLE"
            ? "bike"
            : "run",
      background: themeColors.infoFill,
      color: themeColors.info,
    };
  if (exercise.trainingType === "MOBILITY")
    return { icon: "yoga", background: themeColors.warningFill, color: themeColors.warning };
  // Stretching has its own icon and colors so it's easy to tell apart from Mobility in the list
  if (exercise.trainingType === "STRETCHING")
    return { icon: "gymnastics", background: "#F3ECF6", color: "#7A5A8C" };
  const icons: Record<string, IconName> = {
    BARBELL: "weight-lifter",
    DUMBBELL: "dumbbell",
    BODYWEIGHT: "human-handsup",
    KETTLEBELL: "kettlebell",
    CABLE: "weight",
    MACHINE: "weight-lifter",
  };
  return {
    icon: icons[exercise.equipmentType] || "dumbbell",
    background: themeColors.pale,
    color: themeColors.green,
  };
}

export default function WorkoutLibrary() {
  const { user } = useAuth();
  return <LibraryContent key={user ? `member:${user.username}` : "guest"} signedIn={!!user} />;
}

function LibraryContent({ signedIn }: { signedIn: boolean }) {
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const { muscle, training, q } = useLocalSearchParams<{
    muscle?: string;
    training?: string;
    q?: string;
  }>();
  const preview = exerciseCatalogPreviewEnabled;
  const guestCatalog = useGuestCatalog(!preview && !signedIn);
  const { currentSession } = useWorkout();
  const router = useRouter();
  const { gym } = useGym();
  const { width } = useWindowDimensions();
  const desktop = width >= 1000;
  const twoColumns = width >= 720;
  const [search, setSearch] = useState(preview ? q ?? "" : "");
  const [muscleGroup, setMuscle] = useState(muscle || "");
  const [equipmentType, setEquipment] = useState("");
  const [trainingType, setTraining] = useState(training || "");
  const [atMyGym, setAtGym] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [memberItems, setItems] = useState<Exercise[]>([]);
  const [page, setPage] = useState(0);
  const [pages, setPages] = useState(0);
  const [memberTotal, setMemberTotal] = useState<number | null>(null);
  const [memberLoading, setLoading] = useState(true);
  const [memberError, setError] = useState("");
  const queryKey = JSON.stringify([search, muscleGroup, equipmentType, trainingType, atMyGym, gym?.id]);
  const [memberQueryKey, setMemberQueryKey] = useState<string | null>(null);
  const previousSearch = useRef(search);
  const queryPending = memberQueryKey !== queryKey;
  const generation = useRef(0);
  const previewItems = useMemo(() => filterPreviewExercises(search, muscleGroup, equipmentType, trainingType), [search, muscleGroup, equipmentType, trainingType]);
  const items = preview ? previewItems : signedIn ? (queryPending ? [] : memberItems) : (guestCatalog.data ?? []).filter(exercise =>
    isSelectableExercise(exercise) &&
    matchesLibrarySearch(exercise, search) &&
    (!muscleGroup || exercise.muscleGroup.toLowerCase() === muscleGroup.toLowerCase() ||
      (muscleGroup === "Core" && exercise.muscleGroup === "Abs") ||
      (muscleGroup === "Quads" && exercise.muscleGroup === "Legs")) &&
    (!equipmentType || exercise.equipmentType === equipmentType) &&
    (!trainingType || exercise.trainingType === trainingType));
  const loading = !preview && (signedIn ? memberLoading || queryPending : guestCatalog.loading);
  const error = preview ? "" : signedIn ? (queryPending ? "" : memberError) : guestCatalog.error && !guestCatalog.data
    ? "Connect to download the exercise library for offline use." : "";
  const listReveal = useSharedValue(1);
  const libraryFocused = useRef(true);
  const [categoryTransition, setCategoryTransition] = useState<"idle" | "waiting">("idle");
  const selectCategory = (value: string) => {
    if (value === trainingType) return;
    cancelAnimation(listReveal);
    listReveal.value = 0;
    setTraining(value);
    setCategoryTransition("waiting");
  };
  useLayoutEffect(() => {
    // Content stays opaque during navigation. Only a deliberate category change
    // reveals rows; mounting, refocusing, and fetching must not start a second
    // animation alongside the native screen transition.
    if (!libraryFocused.current || loading || categoryTransition !== "waiting") return;
    listReveal.value = 0;
    listReveal.value = withTiming(1, { duration: 280, easing: Easing.linear, reduceMotion: ReduceMotion.System });
    setCategoryTransition("idle");
  }, [categoryTransition, loading, listReveal]);
  useFocusEffect(useCallback(() => {
    libraryFocused.current = true;
    return () => {
      libraryFocused.current = false;
      cancelAnimation(listReveal);
      listReveal.value = 1;
    };
  }, [listReveal]));
  const filterCount =
    Number(!!muscleGroup) + Number(!!equipmentType) + Number(!!gym && atMyGym);
  const load = useCallback(
    async (next = 0) => {
      if (preview || !signedIn) return;
      const version = ++generation.current;
      setLoading(true);
      setError("");
      try {
        const loadPage = (page: number) => exerciseAPI.list({
          search,
          muscleGroup,
          equipmentType,
          trainingType,
          atMyGym: !!gym?.id && atMyGym,
          page,
        });
        let loadedPage = next;
        let data = await loadPage(loadedPage);
        let visible = data.content.filter(exercise => (signedIn || !exercise.custom) && isSelectableExercise(exercise));
        while (version === generation.current && !visible.length && loadedPage + 1 < data.totalPages) {
          data = await loadPage(++loadedPage);
          visible = data.content.filter(exercise => (signedIn || !exercise.custom) && isSelectableExercise(exercise));
        }
        if (version !== generation.current) return;
        setItems((old) => (next ? [...old, ...visible] : visible));
        setPage(loadedPage);
        setPages(data.totalPages);
        setMemberTotal(data.totalElements ?? (data.totalPages <= 1 ? visible.length : null));
      } catch {
        if (version === generation.current) {
          if (!next) setItems([]);
          setError(
            "Could not load exercises. Check your connection and retry.",
          );
        }
      } finally {
        if (version === generation.current) {
          setMemberQueryKey(queryKey);
          setLoading(false);
        }
      }
    },
    [search, muscleGroup, equipmentType, trainingType, atMyGym, gym?.id, signedIn, preview, queryKey],
  );
  useFocusEffect(
    useCallback(() => {
      const searchChanged = previousSearch.current !== search;
      previousSearch.current = search;
      const timer = setTimeout(() => {
        void load();
      }, searchChanged ? 250 : 0);
      return () => {
        clearTimeout(timer);
        generation.current++;
      };
    }, [load, search]),
  );
  useEffect(() => {
    setAtGym(false);
    setItems([]);
  }, [gym?.id]);
  useEffect(() => {
    setMuscle(muscle || "");
    setTraining(training || "");
  }, [muscle, training]);
  useEffect(() => {
    if (preview) setSearch(q ?? "");
  }, [preview, q]);
  const clearFilters = () => {
    setMuscle("");
    setEquipment("");
    setAtGym(false);
  };
  const createExercise = () => router.push("/exercise/custom");
  const renderChoices = (
    values: string[],
    selected: string,
    set: (value: string) => void,
    labels?: Record<string, string>,
  ) => (
    <View style={styles.choices}>
      {["", ...values].map((value) => (
        <Pressable
          key={value}
          accessibilityRole="button"
          accessibilityState={{ selected: selected === value }}
          onPress={() => set(value)}
          style={({ pressed }) => [
            styles.choice,
            selected === value && styles.choiceSelected,
            pressed && styles.pressed,
          ]}
        >
          <Text
            style={[
              styles.choiceText,
              selected === value && styles.choiceTextSelected,
            ]}
          >
            {value ? labels?.[value] || value : "Any"}
          </Text>
        </Pressable>
      ))}
    </View>
  );
  const filters = (
    <>
      <View style={styles.filterTitleRow}>
        <Text style={styles.panelTitle}>Filters</Text>
        {filterCount > 0 && (
          <Pressable
            accessibilityRole="button"
            onPress={clearFilters}
            hitSlop={8}
          >
            <Text style={styles.clearText}>Reset</Text>
          </Pressable>
        )}
      </View>
      {!preview && gym && (
        <View style={styles.gymFilter}>
          <View style={{ flex: 1 }}>
            <Text style={styles.filterLabel}>At my gym</Text>
            <Text style={styles.smallText}>{gym.name} equipment</Text>
          </View>
          <Switch
            accessibilityLabel="At my gym"
            value={atMyGym}
            onValueChange={setAtGym}
            trackColor={{ false: themeColors.line, true: themeColors.primary }}
            thumbColor={themeColors.paper}
          />
        </View>
      )}
      <Text style={styles.filterLabel}>Muscle group</Text>
      {renderChoices(previewCatalog ? [...new Set(previewCatalog.exercises.flatMap(exercise => exercise.muscleGroups))].sort() : muscles, muscleGroup, setMuscle)}
      <View style={styles.filterDivider} />
      <Text style={styles.filterLabel}>Equipment</Text>
      {renderChoices(equipment, equipmentType, setEquipment, equipmentLabels)}
      {!preview && signedIn && <View style={styles.customPrompt}>
        <MaterialCommunityIcons
          name="pencil-plus-outline"
          size={22}
          color={themeColors.green}
        />
        <Text style={styles.promptTitle}>Make it your own</Text>
        <Text style={styles.smallText}>
          Add an exercise that fits the way you train.
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={createExercise}
          style={styles.promptLink}
        >
          <Text style={styles.clearText}>Create an exercise</Text>
          <MaterialCommunityIcons
            name="arrow-right"
            size={16}
            color={themeColors.green}
          />
        </Pressable>
      </View>}
    </>
  );
  const total = error ? null
    : preview || !signedIn ? (loading ? null : items.length)
    : memberTotal ?? (!loading && page + 1 >= pages ? items.length : null);
  const libraryHeading = (
        <View style={!desktop && styles.headerCopy}>
          <Text accessibilityRole="header" style={[styles.libraryTitle, !desktop && styles.mobileTitle]}>Exercise library</Text>
          <Text style={styles.smallText}>
            Find a movement that works for you
          </Text>
        </View>
  );
  const listHeader = (
    <>
      {desktop && <View style={styles.libraryHeading}>
        {libraryHeading}
        {desktop && (
          <View style={styles.viewBadge}>
            <MaterialCommunityIcons
              name="view-grid-outline"
              size={16}
              color={themeColors.muted}
            />
            <Text style={styles.viewBadgeText}>Browse</Text>
          </View>
        )}
      </View>}
      <View style={styles.searchRow}>
        <View style={styles.searchBox}>
          <MaterialCommunityIcons
            name="magnify"
            size={23}
            color={themeColors.muted}
          />
          <TextInput
            accessibilityLabel="Search exercises"
            style={styles.searchInput}
            placeholder="Search exercises…"
            placeholderTextColor={themeColors.muted}
            value={search}
            onChangeText={setSearch}
            returnKeyType="search"
            autoCorrect={false}
          />
          {!!search && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              onPress={() => setSearch("")}
              hitSlop={8}
            >
              <MaterialCommunityIcons
                name="close-circle"
                size={18}
                color={themeColors.muted}
              />
            </Pressable>
          )}
        </View>
        {!desktop && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Filters${filterCount ? `, ${filterCount} active` : ""}`}
            onPress={() => setFiltersOpen(true)}
            style={[
              styles.filterButton,
              filterCount > 0 && styles.filterButtonActive,
            ]}
          >
            <MaterialCommunityIcons
              name="tune-variant"
              size={22}
              color={themeColors.green}
            />
            {filterCount > 0 && (
              <Text style={styles.clearText}>{filterCount}</Text>
            )}
          </Pressable>
        )}
      </View>
      {filterCount > 0 && (
        <View style={styles.activeFilters}>
          {muscleGroup && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Remove ${muscleGroup} filter`}
              style={styles.activeFilter}
              onPress={() => setMuscle("")}
            >
              <Text style={styles.activeFilterText}>{muscleGroup}</Text>
              <MaterialCommunityIcons
                name="close"
                size={13}
                color={themeColors.green}
              />
            </Pressable>
          )}
          {equipmentType && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Remove ${equipmentLabels[equipmentType]} filter`}
              style={styles.activeFilter}
              onPress={() => setEquipment("")}
            >
              <Text style={styles.activeFilterText}>
                {equipmentLabels[equipmentType]}
              </Text>
              <MaterialCommunityIcons
                name="close"
                size={13}
                color={themeColors.green}
              />
            </Pressable>
          )}
          {!!gym && atMyGym && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Remove gym filter"
              style={styles.activeFilter}
              onPress={() => setAtGym(false)}
            >
              <Text style={styles.activeFilterText}>At {gym.name}</Text>
              <MaterialCommunityIcons
                name="close"
                size={13}
                color={themeColors.green}
              />
            </Pressable>
          )}
        </View>
      )}
      {!!error && (
        <View accessibilityRole="alert" style={styles.errorBox}>
          <MaterialCommunityIcons name="wifi-off" size={22} color={themeColors.error} />
          <View style={{ flex: 1 }}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable accessibilityRole="button" onPress={() => signedIn ? load() : guestCatalog.refresh()}>
              <Text style={styles.clearText}>Try again</Text>
            </Pressable>
          </View>
        </View>
      )}
      <View style={styles.resultsLabel}>
        <Text style={styles.resultsText}>
          {search ? `Results for “${search}”` : "Explore the library"}
          {total !== null ? ` (${total})` : ""}
        </Text>
        <Text style={styles.resultsHint}>Select an exercise to start</Text>
      </View>
    </>
  );
  const pageHeader = (
    <>
      <View style={!desktop && styles.headerRow}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back to Workout"
          onPress={() => router.canGoBack() ? router.back() : router.replace("/workout")}
          style={styles.back}>
          <MaterialCommunityIcons name="chevron-left" size={26} color={themeColors.green} />
        </Pressable>
        {!desktop && libraryHeading}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}
        style={styles.categoryRow} contentContainerStyle={styles.categoryContent}>
        {categories.map((category) => {
          const selected = category.value === trainingType;
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected }}
              key={category.value}
              onPress={() => selectCategory(category.value)}
              style={({ pressed }) => [
                styles.category,
                selected && styles.categorySelected,
                pressed && styles.pressed,
              ]}
            >
              {/* Five categories only fit with icons on wide screens, so phones show the labels alone */}
              {width >= 560 && (
                <MaterialCommunityIcons
                  name={category.icon}
                  size={20}
                  color={selected ? themeColors.green : themeColors.muted}
                />
              )}
              <Text
                numberOfLines={1}
                style={[
                  styles.categoryText,
                  selected && styles.categoryTextSelected,
                ]}
              >
                {!desktop && category.value === "" ? "All" : category.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </>
  );
  return (
    <View style={styles.page}>
      <View style={[styles.shell, !desktop && styles.shellMobile]}>
        {desktop && pageHeader}
        <View style={styles.workspace}>
          {desktop && (
            <View style={styles.sidebar}>
              <ScrollView showsHorizontalScrollIndicator={false}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.sidebarContent}
              >
                {filters}
              </ScrollView>
            </View>
          )}
          <View style={styles.library}>
            <ListRevealContext.Provider value={listReveal}>
            <FlatList<Exercise | (typeof previewItems)[number]> showsHorizontalScrollIndicator={false}
              key={twoColumns ? "grid" : "list"}
              data={items}
              numColumns={twoColumns ? 2 : 1}
              keyExtractor={(item) => `${trainingType}:${item.id}`}
              CellRendererComponent={LibraryCell}
              columnWrapperStyle={twoColumns ? styles.gridRow : undefined}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{
                paddingBottom: currentSession ? 440 : 30,
              }}
              keyboardShouldPersistTaps="handled"
              ListHeaderComponent={
                <>
                  {!desktop && pageHeader}
                  {listHeader}
                </>
              }
              renderItem={({ item }) => {
                const appearance = exerciseAppearance(themeColors, item);
                return (
                  <Pressable
                    accessibilityRole="button"
                    disabled={categoryTransition !== "idle"}
                    accessibilityLabel={`${exerciseDisplayName(item)}, ${item.muscleGroup}, ${metricLabels[item.loggingMode]}`}
                    onPress={() =>
                      router.push({
                        pathname: "/(tabs)/(workout)/exercise/[id]",
                        params: { id: item.id },
                      })
                    }
                    style={({ pressed }) => [
                      styles.exerciseCard,
                      twoColumns && styles.exerciseCardGrid,
                      pressed && styles.exerciseCardPressed,
                    ]}
                  >
                    <View
                      style={[
                        styles.exerciseIcon,
                        { backgroundColor: appearance.background },
                      ]}
                    >
                      <MaterialCommunityIcons
                        name={appearance.icon}
                        size={30}
                        color={appearance.color}
                      />
                    </View>
                    <View style={styles.exerciseInfo}>
                      <View style={styles.exerciseTitleRow}>
                        <Text style={styles.exerciseName} numberOfLines={2}>
                          {exerciseDisplayName(item)}
                        </Text>
                        {item.custom && (
                          <MaterialCommunityIcons
                            name="pencil-outline"
                            size={13}
                            color={themeColors.green}
                          />
                        )}
                      </View>
                      <Text style={styles.exerciseMeta} numberOfLines={1}>
                        {item.muscleGroup}
                        <Text style={styles.metaDivider}> / </Text>
                        {equipmentLabels[item.equipmentType] ||
                          item.equipmentType}
                      </Text>
                      <View style={styles.metricRow}>
                        <MaterialCommunityIcons
                          name={
                            item.loggingMode === "DURATION" ||
                            item.loggingMode === "DISTANCE_DURATION"
                              ? "timer-outline"
                              : "format-list-numbered"
                          }
                          size={12}
                          color={themeColors.muted}
                        />
                        <Text style={styles.metricText}>
                          {metricLabels[item.loggingMode]}
                        </Text>
                        {item.custom && (
                          <Text style={styles.customTag}>Custom</Text>
                        )}
                      </View>
                    </View>
                    <MaterialCommunityIcons
                      name="chevron-right"
                      size={21}
                      color={themeColors.muted}
                    />
                  </Pressable>
                );
              }}
              ListEmptyComponent={
                loading ? categoryTransition !== "idle" ? null : (
                  <View key={`loading:${queryKey}`} style={styles.loadingState}>
                    <ActivityIndicator color={themeColors.green} />
                    <Text style={styles.smallText}>
                      Finding your exercises…
                    </Text>
                  </View>
                ) : error ? null : (
                  <View key={`empty:${queryKey}`} style={styles.emptyState}>
                    <View style={styles.emptyIcon}>
                      <MaterialCommunityIcons
                        name="magnify"
                        size={32}
                        color={themeColors.green}
                      />
                    </View>
                    <Text style={styles.emptyTitle}>
                      Let’s try a different angle.
                    </Text>
                    <Text style={styles.emptyText}>
                      Try another search or loosen your filters. You can also
                      add an exercise of your own.
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        setSearch("");
                        clearFilters();
                        setTraining("");
                      }}
                      style={styles.emptyButton}
                    >
                      <Text style={styles.clearText}>Show all exercises</Text>
                    </Pressable>
                  </View>
                )
              }
              ListFooterComponent={
                <View>
                {items.length > 0 ? (
                  loading ? (
                    <ActivityIndicator
                      style={{ marginVertical: 20 }}
                      color={themeColors.green}
                    />
                  ) : page + 1 < pages ? (
                    <Pressable
                      accessibilityRole="button"
                      style={styles.loadMore}
                      onPress={() => load(page + 1)}
                    >
                      <Text style={styles.loadMoreText}>
                        Explore more exercises
                      </Text>
                      <MaterialCommunityIcons
                        name="arrow-down"
                        size={17}
                        color={themeColors.green}
                      />
                    </Pressable>
                  ) : (
                    <Text style={styles.endNote}>
                      Your next personal best starts with showing up.
                    </Text>
                  )
                ) : null}
                </View>
              }
            />
            </ListRevealContext.Provider>
          </View>
        </View>
        <Modal
          visible={filtersOpen && !desktop}
          transparent
          animationType="fade"
          onRequestClose={() => setFiltersOpen(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.filterSheet}>
              <View style={styles.sheetHeader}>
                <Text style={styles.panelTitle}>Find your focus</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close filters"
                  onPress={() => setFiltersOpen(false)}
                  hitSlop={12}
                >
                  <MaterialCommunityIcons
                    name="close"
                    size={24}
                    color={themeColors.forest}
                  />
                </Pressable>
              </View>
              <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={{ padding: 24 }}>
                {filters}
              </ScrollView>
              <Pressable
                accessibilityRole="button"
                onPress={() => setFiltersOpen(false)}
                style={styles.sheetDone}
              >
                <Text style={styles.createButtonText}>Show exercises</Text>
                <MaterialCommunityIcons
                  name="arrow-right"
                  size={20}
                  color={themeColors.onPrimary}
                />
              </Pressable>
            </View>
          </View>
        </Modal>
      </View>
    </View>
  );
}

const createStyles = (themeColors: AppColors) => (StyleSheet.create({
  page: { flex: 1, backgroundColor: "transparent" },
  shell: {
    width: "100%",
    maxWidth: 1240,
    alignSelf: "center",
    flex: 1,
    paddingHorizontal: 36,
    paddingTop: 30,
  },
  shellMobile: { paddingHorizontal: 20, paddingTop: 18 },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  headerCopy: { flex: 1 },
  back: { minHeight: 44, minWidth: 30, justifyContent: "center" },
  createButtonText: { color: themeColors.onPrimary, fontSize: 14, fontWeight: "700" },
  categoryRow: {
    flexGrow: 0,
    marginTop: 22,
    marginBottom: 22,
    borderBottomWidth: 1,
    borderColor: themeColors.line,
  },
  categoryContent: { flexGrow: 1, gap: 4 },
  category: {
    flexDirection: "row",
    flexGrow: 1,
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
    gap: 7,
    paddingVertical: 14,
    borderBottomWidth: 3,
    borderBottomColor: "transparent",
  },
  categorySelected: { borderBottomColor: themeColors.green },
  categoryText: {
    fontSize: 13,
    color: themeColors.muted,
    fontWeight: "500",
  },
  categoryTextSelected: { color: themeColors.green, fontWeight: "700" },
  workspace: { flex: 1, flexDirection: "row", gap: 28 },
  sidebar: {
    width: 242,
    backgroundColor: themeColors.paper,
    borderRadius: 16,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: themeColors.line,
  },
  sidebarContent: { padding: 20 },
  filterTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 24,
  },
  panelTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: themeColors.forest,
    letterSpacing: -0.4,
  },
  clearText: {
    color: themeColors.green,
    fontWeight: "600",
    fontSize: 13,
    lineHeight: 22,
  },
  filterLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: themeColors.forest,
    marginBottom: 12,
  },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  choice: {
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: themeColors.line,
    borderRadius: 8,
    minHeight: 36,
    justifyContent: "center",
  },
  choiceSelected: { backgroundColor: themeColors.primary, borderColor: themeColors.green },
  choiceText: { fontSize: 12, color: themeColors.muted },
  choiceTextSelected: { color: themeColors.onPrimary, fontWeight: "600" },
  filterDivider: {
    height: 1,
    backgroundColor: themeColors.line,
    marginVertical: 24,
  },
  gymFilter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 24,
  },
  smallText: { color: themeColors.muted, fontSize: 12, lineHeight: 18 },
  customPrompt: {
    marginTop: 28,
    padding: 16,
    backgroundColor: themeColors.pale,
    borderRadius: 12,
    gap: 8,
  },
  promptTitle: { fontSize: 14, color: themeColors.forest, fontWeight: "700" },
  promptLink: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 2,
  },
  library: { flex: 1, minWidth: 0 },
  libraryHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 18,
  },
  libraryTitle: {
    fontSize: 22,
    lineHeight: 30,
    color: themeColors.forest,
    fontWeight: "700",
    letterSpacing: -0.6,
    marginBottom: 3,
  },
  mobileTitle: { fontSize: 29, lineHeight: 35, fontWeight: "800" },
  viewBadge: { flexDirection: "row", alignItems: "center", gap: 7 },
  viewBadgeText: { fontSize: 12, color: themeColors.muted },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 16,
  },
  searchBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: themeColors.paper,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: themeColors.line,
    paddingHorizontal: 15,
    minHeight: 50,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 14,
    fontSize: 14,
    color: themeColors.forest,
  },
  filterButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 50,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: themeColors.line,
    backgroundColor: themeColors.paper,
  },
  filterButtonActive: { backgroundColor: themeColors.pale, borderColor: themeColors.line },
  activeFilters: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
    marginBottom: 16,
  },
  activeFilter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 9,
    borderRadius: 7,
    backgroundColor: themeColors.pale,
  },
  activeFilterText: { fontSize: 12, color: themeColors.green, fontWeight: "500" },
  resultsLabel: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 12,
  },
  resultsText: {
    fontSize: 12,
    color: themeColors.muted,
    fontWeight: "600",
    flexShrink: 1,
  },
  resultsHint: { fontSize: 11, color: themeColors.muted },
  gridRow: { gap: 12 },
  exerciseCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
    padding: 16,
    backgroundColor: themeColors.paper,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: themeColors.line,
    marginBottom: 10,
    minHeight: 112,
  },
  exerciseCardGrid: { flex: 1, maxWidth: "50%" },
  exerciseCardPressed: { backgroundColor: themeColors.pale, borderColor: themeColors.line },
  exerciseIcon: {
    width: 56,
    height: 62,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  exerciseInfo: { flex: 1, minWidth: 0 },
  exerciseTitleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  exerciseName: {
    flexShrink: 1,
    fontSize: 16,
    fontWeight: "700",
    lineHeight: 21,
    color: themeColors.forest,
    letterSpacing: -0.2,
  },
  exerciseMeta: {
    fontSize: 12,
    color: themeColors.muted,
    marginTop: 5,
    lineHeight: 17,
  },
  metaDivider: { color: themeColors.muted },
  metricRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 9,
  },
  metricText: { color: themeColors.muted, fontSize: 11 },
  customTag: {
    fontSize: 10,
    color: themeColors.green,
    marginLeft: 5,
    fontWeight: "600",
  },
  loadingState: { padding: 38, alignItems: "center", gap: 12 },
  emptyState: {
    alignItems: "center",
    paddingVertical: 34,
    paddingHorizontal: 24,
  },
  emptyIcon: {
    padding: 18,
    borderRadius: 22,
    backgroundColor: themeColors.pale,
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 19,
    fontWeight: "700",
    color: themeColors.forest,
    textAlign: "center",
  },
  emptyText: {
    fontSize: 14,
    lineHeight: 22,
    color: themeColors.muted,
    textAlign: "center",
    maxWidth: 320,
    marginTop: 9,
  },
  emptyButton: { padding: 14, marginTop: 12 },
  errorBox: {
    flexDirection: "row",
    gap: 12,
    padding: 16,
    backgroundColor: themeColors.errorFill,
    borderRadius: 12,
    marginBottom: 16,
  },
  errorText: {
    fontSize: 13,
    lineHeight: 20,
    color: themeColors.error,
    marginBottom: 6,
  },
  loadMore: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    marginTop: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: themeColors.line,
    borderRadius: 12,
  },
  loadMoreText: { color: themeColors.green, fontSize: 13, fontWeight: "700" },
  endNote: {
    fontSize: 12,
    color: themeColors.muted,
    textAlign: "center",
    paddingVertical: 24,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(20,40,29,0.38)",
  },
  filterSheet: {
    maxHeight: "88%",
    backgroundColor: themeColors.paper,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    paddingBottom: 20,
  },
  sheetHeader: {
    padding: 24,
    borderBottomWidth: 1,
    borderColor: themeColors.line,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sheetDone: {
    backgroundColor: themeColors.primary,
    marginHorizontal: 24,
    borderRadius: 12,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  pressed: { opacity: 0.8 },
}));
