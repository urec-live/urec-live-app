import { useAppColors, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import { useExerciseDetailPathname, useMachineDetailPathname } from "@/components/navigation/exercise-navigation-context";
import { Image } from "expo-image";
import { MaterialCommunityIcons } from "@expo/vector-icons";

import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { useCachedResource } from "@/hooks/useCachedResource";
import { cacheKeys, fetchFloorPlans, fetchPlanCatalog, STALE_MS } from "@/services/cachedResources";
import { Exercise } from "@/services/exerciseAPI";
import ExerciseDemoViews from "@/components/exercise/ExerciseDemoViews";
import MapModal from "@/components/MapModal";
import { machineAPI } from "@/services/machineAPI";
import { WorkoutSheet, WorkoutSheetButton } from "@/components/workout/WorkoutSheet";
import { isSelectableExercise } from "@/utils/exerciseCatalog";
import { exerciseMediaUrl } from "@/utils/exerciseMedia";

type BundledDemo = { name: string; source: number };

type VariationSetup = { label: string; names: string[]; demo?: BundledDemo };

const chestPressSetups: VariationSetup[] = [
  {
    label: "Chest press machine",
    names: ["machine chest press", "seated chest press", "chest press"],
    demo: { name: "Machine Chest Press", source: require("@/assets/exercise-demos/chest-press-machine.gif") },
  },
  {
    label: "Dumbbells + bench",
    names: ["dumbbell bench press"],
    demo: { name: "Dumbbell Bench Press", source: require("@/assets/exercise-demos/chest-press-dumbbell.gif") },
  },
  {
    label: "Barbell + bench",
    names: ["bench press"],
    demo: { name: "Bench Press", source: require("@/assets/exercise-demos/chest-press-barbell.gif") },
  },
  { label: "Smith machine + bench", names: ["smith machine bench press", "smith machine chest press"] },
  {
    label: "Cable station",
    names: ["standing cable chest press", "cable chest press"],
    demo: { name: "Standing Cable Chest Press", source: require("@/assets/exercise-demos/chest-press-cable.gif") },
  },
];

const inclinePressSetups: VariationSetup[] = [
  {
    label: "Barbell",
    names: ["barbell incline bench press", "incline barbell press", "incline bench press", "incline press"],
    demo: { name: "Incline Barbell Press", source: require("@/assets/exercise-demos/incline-press-barbell.gif") },
  },
  {
    label: "Dumbbell",
    names: ["incline dumbbell press", "dumbbell incline bench press"],
    demo: { name: "Incline Dumbbell Press", source: require("@/assets/exercise-demos/incline-press-dumbbell.gif") },
  },
  {
    label: "Smith machine",
    names: ["smith machine incline press", "incline smith machine press", "smith machine incline bench press"],
    demo: { name: "Incline Smith Machine Press", source: require("@/assets/exercise-demos/incline-press-smith.gif") },
  },
  {
    label: "Weight stack machine",
    names: ["incline selectorized press", "incline chest press machine", "incline machine chest press", "incline chest press"],
    demo: { name: "Incline Selectorized Press", source: require("@/assets/exercise-demos/incline-press-selectorized.gif") },
  },
  {
    label: "Plate-loaded machine",
    names: ["incline plate-loaded press", "plate-loaded incline chest press"],
    demo: { name: "Incline Plate-Loaded Press", source: require("@/assets/exercise-demos/incline-press-plate-loaded.gif") },
  },
  {
    label: "Cable",
    names: ["cable incline press", "incline cable press", "cable incline bench press"],
    demo: { name: "Incline Cable Press", source: require("@/assets/exercise-demos/incline-press-cable.gif") },
  },
  {
    label: "Kettlebell",
    names: ["incline kettlebell press", "incline kettlebell bench press"],
    demo: { name: "Incline Kettlebell Press", source: require("@/assets/exercise-demos/incline-press-kettlebell.gif") },
  },
  {
    label: "Resistance band",
    names: ["incline band press", "band incline chest press"],
    demo: { name: "Incline Band Press", source: require("@/assets/exercise-demos/incline-press-band.gif") },
  },
];

type Demo = {
  name: string;
  machineId?: number | string;
  exercise?: Exercise;
  bundled?: BundledDemo;
};

interface Props {
  exercise: Exercise;
  username?: string;
  genericEquipmentName: string;
  hasGym: boolean;
  aliases?: string[];
  previewEquipment?: { name: string; machineId: string }[];
  sourceExerciseId?: string;
  fromMachineId?: string;
}

export default function EquipmentDemoGallery({ exercise, username, genericEquipmentName, hasGym, aliases, previewEquipment, sourceExerciseId, fromMachineId }: Props) {
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const router = useRouter();
  const exerciseDetailPathname = useExerciseDetailPathname();
  const machineDetailPathname = useMachineDetailPathname();
  const { name: exerciseName, custom: isCustomExercise } = exercise;
  const names = [exerciseName, ...(aliases ?? [])].map(name => name.trim().toLowerCase());
  const setupName = isCustomExercise ? undefined : names.find(name => variationSetups(name));
  const setups = setupName ? variationSetups(setupName) : undefined;
  const catalog = useCachedResource<Exercise[]>(
    setups && username ? cacheKeys.planCatalog(username) : null,
    fetchPlanCatalog,
    { staleTime: STALE_MS.catalog },
  );
  const { data, loading, error, refresh, revalidate } = useCachedResource(
    hasGym && !isCustomExercise && !setups ? cacheKeys.machinesFor(exerciseName) : null,
    () => machineAPI.getByExercise(exerciseName),
    { live: true, staleTime: STALE_MS.live },
  );
  useFocusEffect(useCallback(() => { revalidate(); }, [revalidate]));

  // Equipment records identify individual machines. Numbered copies share the same demo.
  const equipmentTypes = new Map<string, { name: string; machineId: number }>();
  for (const machine of data ?? []) {
    const name = machine.name.trim().replace(/\s+#?\d+$/, "").replace(/\s+/g, " ");
    const type = name.toLowerCase();
    const existing = equipmentTypes.get(type);
    if (!existing || String(machine.id) === fromMachineId ||
      (String(existing.machineId) !== fromMachineId && machine.id < existing.machineId)) {
      equipmentTypes.set(type, { name, machineId: machine.id });
    }
  }

  if (setups) {
    const currentSetup = isSelectableExercise(exercise)
      ? setups.find(({ names }) => names.includes(setupName ?? ""))
      : undefined;
    const alternatives = buildVariationDemos(
      setups.filter(setup => setup !== currentSetup),
      exercise,
      catalog.data ?? [],
    );
    const demos = currentSetup
      ? [{ name: currentSetup.label, exercise, bundled: currentSetup.demo }, ...alternatives]
      : alternatives;

    return (
      <View style={styles.section}>
        <DemoCarousel
          key={demos.map(demo => demo.name).join("|")}
          demos={demos}
          blockedMachineId={fromMachineId}
          openDemo={demo => {
            if (demo.exercise && demo.exercise.id !== exercise.id) {
              router.push({ pathname: exerciseDetailPathname, params: { id: demo.exercise.id } });
            }
          }}
          currentExerciseId={exercise.id}
          locateExercise={hasGym && username ? exerciseName : undefined}
        />
        {catalog.loading && <ActivityIndicator accessibilityLabel="Loading variations" color={themeColors.green} />}
        {!!catalog.error && (
          <Pressable accessibilityRole="button" onPress={() => void catalog.refresh()}>
            <Text style={styles.retry}>Couldn’t load variations. Tap to retry.</Text>
          </Pressable>
        )}
      </View>
    );
  }

  const linkedDemos: Demo[] = previewEquipment?.length
    ? previewEquipment
    : hasGym ? Array.from(equipmentTypes.values()) : [{ name: genericEquipmentName }];
  const demos = [...linkedDemos].sort((a, b) =>
    Number(b.machineId !== undefined && String(b.machineId) === fromMachineId) -
    Number(a.machineId !== undefined && String(a.machineId) === fromMachineId),
  );
  const machines = demos.filter(({ machineId }) => machineId !== undefined);
  const openMachine = ({ machineId }: Demo) => {
    if (machineId !== undefined) {
      router.push({ pathname: machineDetailPathname, params: { id: String(machineId), fromExerciseId: sourceExerciseId ?? String(exercise.id) } });
    }
  };

  return (
    <View style={styles.section}>
      {exercise.demo && <ExerciseDemoViews demo={exercise.demo} name={exerciseName} />}
      {loading && <ActivityIndicator accessibilityLabel="Loading equipment" color={themeColors.green} />}
      {!!error && (
        <View style={styles.errorRow}>
          <Text style={styles.status}>Couldn’t refresh linked equipment.</Text>
          <Pressable accessibilityRole="button" onPress={() => void refresh()}>
            <Text style={styles.retry}>Retry</Text>
          </Pressable>
        </View>
      )}
      {hasGym && !loading && !error && !demos.length && (
        <Text style={styles.status}>No equipment at your gym is linked to this exercise.</Text>
      )}
      {exercise.demo && !!machines.length && (
        // The demo is the exercise's, not a machine's: once above, with its machines under it
        <View style={styles.machines}>
          {machines.map(machine => (
            <DemoHeader
              key={machine.machineId}
              demo={machine}
              openDemo={String(machine.machineId) === fromMachineId ? undefined : openMachine}
              locateExercise={hasGym && username ? exerciseName : undefined}
            />
          ))}
        </View>
      )}
      {!exercise.demo && !!demos.length && (
        <DemoCarousel
          key={JSON.stringify(demos)}
          locateExercise={hasGym && username ? exerciseName : undefined}
          demos={demos}
          blockedMachineId={fromMachineId}
          openDemo={openMachine}
        />
      )}
    </View>
  );
}

function variationSetups(name: string): VariationSetup[] | undefined {
  if (chestPressSetups.some(setup => setup.names.includes(name))) return chestPressSetups;
  if (inclinePressSetups.some(setup => setup.names.includes(name))) return inclinePressSetups;
}

function buildVariationDemos(setups: VariationSetup[], exercise: Exercise, catalog: Exercise[]): Demo[] {
  const byName = new Map(
    catalog.filter(item => !item.custom && isSelectableExercise(item)).map(item => [item.name.trim().toLowerCase(), item] as const),
  );
  if (isSelectableExercise(exercise)) byName.set(exercise.name.trim().toLowerCase(), exercise);
  return setups.flatMap(({ label, names, demo }) => {
    const matches = names.flatMap(name => {
      const match = byName.get(name);
      return match ? [match] : [];
    });
    const variation = matches.find(item => item.id === exercise.id && hasOwnMedia(item))
      ?? matches.find(hasOwnMedia)
      ?? matches[0];
    return variation || demo ? [{ name: label, exercise: variation, bundled: demo }] : [];
  });
}

function hasOwnMedia({ demo, gifUrl }: Exercise) {
  return !!demo || !!exerciseMediaUrl(gifUrl);
}

export function replacementDemos(exercise: Exercise, catalog: Exercise[]) {
  const setup = chestPressSetups.find(({ names }) => names.includes(exercise.name.trim().toLowerCase()));
  if (exercise.custom || !setup) return [];
  return buildVariationDemos(chestPressSetups, exercise, catalog).filter(demo =>
    demo.name !== setup.label && demo.exercise && (demo.bundled || hasOwnMedia(demo.exercise)));
}

export function ExerciseReplacementSheet({ name, demos, close, replace }: {
  name: string;
  demos: Demo[];
  close: () => void;
  replace: (exercise: Exercise) => void;
}) {
  const styles = useThemedStyles(createStyles);

  return (
    <WorkoutSheet title="Replace exercise" subtitle={name} close={close}>
      <View style={styles.section}>
        {demos.length > 1 && <Text style={styles.status}>Swipe to browse variations</Text>}
        <DemoCarousel demos={demos} renderAction={({ exercise }) => exercise && (
          <WorkoutSheetButton label="Replace" onPress={() => replace(exercise)} />
        )} />
      </View>
    </WorkoutSheet>
  );
}

function DemoCarousel({ demos, openDemo, currentExerciseId, renderAction, locateExercise, blockedMachineId }: {
  demos: Demo[];
  locateExercise?: string;
  openDemo?: (demo: Demo) => void;
  renderAction?: (demo: Demo) => ReactNode;
  currentExerciseId?: number;
  blockedMachineId?: string;
}) {
  const styles = useThemedStyles(createStyles);

  const { width } = useWindowDimensions();
  const [measuredWidth, setMeasuredWidth] = useState(0);
  const pageWidth = measuredWidth || Math.max(1, width - 40);
  const [activePage, setActivePage] = useState(0);
  const paged = demos.length > 1;
  // 3D demos are square; give the flat GIFs beside them the same space
  const square = demos.some(({ exercise }) => exercise?.demo);

  return (
    <View style={styles.carousel} onLayout={event => setMeasuredWidth(event.nativeEvent.layout.width)}>
      <ScrollView showsVerticalScrollIndicator={false}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        accessibilityLabel="Equipment demos"
        scrollEventThrottle={32}
        onScroll={event => {
          const index = Math.round(event.nativeEvent.contentOffset.x / pageWidth);
          setActivePage(Math.max(0, Math.min(demos.length - 1, index)));
        }}
      >
        {demos.map((demo, index) => {
          const { name, machineId, exercise, bundled } = demo;
          const canOpen = machineId !== undefined
            ? String(machineId) !== blockedMachineId
            : exercise && exercise.id !== currentExerciseId;
          return (
            <View key={machineId ?? name} style={[styles.slide, (exercise || bundled) && styles.variationSlide, { width: pageWidth }]}>
              <DemoHeader demo={demo} openDemo={canOpen ? openDemo : undefined} locateExercise={locateExercise}>
                {paged && (
                  <View style={styles.positionBadge} accessible accessibilityLabel={`Demo ${index + 1} of ${demos.length}`}>
                    <Text style={styles.position}>{index + 1} / {demos.length}</Text>
                  </View>
                )}
              </DemoHeader>
              {exercise?.demo ? <>
                <Text style={styles.variationName}>{exercise.name}</Text>
                <View style={styles.variationDemo}>
                  <ExerciseDemoViews demo={exercise.demo} name={exercise.name} slidesAway={Math.abs(index - activePage)} />
                </View>
              </> : (exercise || bundled) ? <VariationMedia exercise={exercise} bundled={bundled} active={index === activePage} square={square} /> : <View style={styles.preview}>
                <Text style={styles.gif}>GIF</Text>
                <Text style={styles.placeholder}>GIF placeholder</Text>
              </View>}

            </View>
          );
        })}
      </ScrollView>
      {renderAction?.(demos[activePage] ?? demos[0])}
    </View>
  );
}

/** What a demo belongs to: a machine or a variation, linked when it opens something, and its map button. */
function DemoHeader({ demo, openDemo, locateExercise, children }: {
  demo: Demo;
  openDemo?: (demo: Demo) => void;
  locateExercise?: string;
  children?: ReactNode;
}) {
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const title = <Text style={styles.name}>{demo.name}</Text>;
  return (
    <View style={styles.slideHeader}>
      <View style={styles.titleCopy}>
        {!openDemo ? title : (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={demo.name}
            onPress={() => openDemo(demo)}
            style={styles.equipmentLink}
          >
            {title}
            <MaterialCommunityIcons name="chevron-right" size={16} color={themeColors.green} />
          </Pressable>
        )}
      </View>
      <View style={styles.headerActions}>
        {locateExercise && <LocateDemo demo={demo} exerciseName={locateExercise} />}
        {children}
      </View>
    </View>
  );
}

function LocateDemo({ demo, exerciseName }: { demo: Demo; exerciseName: string }) {
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const [open, setOpen] = useState(false);
  const linked = useCachedResource(cacheKeys.machinesFor(demo.exercise?.name ?? exerciseName),
    () => machineAPI.getByExercise(demo.exercise?.name ?? exerciseName), { live: true, staleTime: STALE_MS.live });
  const floors = useCachedResource(open ? cacheKeys.floorPlans : null, fetchFloorPlans, { live: true, staleTime: STALE_MS.live });
  const machines = linked.data ?? [];
  const target = demo.machineId !== undefined
    ? machines.find(machine => machine.id === demo.machineId)
    : machines[0];
  if (!target) return null;
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={`Locate ${demo.name}`} onPress={() => setOpen(true)} hitSlop={6} style={styles.locate}>
      <MaterialCommunityIcons name="map-marker-outline" size={22} color={themeColors.onPrimary} />
    </Pressable>
    {open && <MapModal visible onClose={() => setOpen(false)} floors={floors.data ?? []} allMachines={machines} targetEquipment={target} />}
  </>;
}

function VariationMedia({ exercise, bundled, active, square }: {
  exercise?: Exercise;
  bundled?: BundledDemo;
  active: boolean;
  square: boolean;
}) {
  const styles = useThemedStyles(createStyles);

  const uri = exerciseMediaUrl(exercise?.gifUrl);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [localFailed, setLocalFailed] = useState(false);
  const remote = uri && failedUrl !== uri ? uri : null;
  const local = bundled && !localFailed ? bundled.source : null;
  const source = remote ?? local;
  const name = remote ? exercise?.name : bundled?.name ?? exercise?.name;

  return (
    <>
      <Text style={styles.variationName}>{name}</Text>
      <View style={[styles.variationMedia, square && styles.squareMedia]}>
        {source !== null ? (
          <Image
            key={active ? "playing" : "still"}
            source={typeof source === "string" ? { uri: source } : source}
            style={StyleSheet.absoluteFill}
            contentFit="contain"
            autoplay={active}
            accessibilityLabel={`${name} demonstration`}
            onError={() => {
              if (remote) setFailedUrl(remote);
              else setLocalFailed(true);
            }}
          />
        ) : uri || bundled ? (
          <Pressable accessibilityRole="button" onPress={() => { setFailedUrl(null); setLocalFailed(false); }}>
            <Text style={styles.placeholder}>Retry demonstration</Text>
          </Pressable>
        ) : (
          <Text style={styles.placeholder}>No demonstration available yet.</Text>
        )}
      </View>
    </>
  );
}

const createStyles = (themeColors: AppColors) => (StyleSheet.create({
  locate: { width: 32, height: 32, borderRadius: 16, backgroundColor: themeColors.primary, alignItems: "center", justifyContent: "center" },
  section: { gap: 8 },
  variationName: { marginTop: 4, color: themeColors.muted, fontSize: 13 },
  variationMedia: {
    marginTop: 12,
    width: "100%",
    aspectRatio: 16 / 9,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: themeColors.hero,
    alignItems: "center",
    justifyContent: "center",
  },
  squareMedia: { aspectRatio: 1 },
  variationDemo: { marginTop: 12 },
  machines: { borderWidth: 1, borderColor: themeColors.line, backgroundColor: themeColors.hero, borderRadius: 22, borderCurve: "continuous", paddingHorizontal: 16, paddingVertical: 8, gap: 4 },
  carousel: { borderWidth: 1, borderColor: themeColors.line, backgroundColor: themeColors.hero, borderRadius: 22, borderCurve: "continuous", overflow: "hidden" },
  slide: { minHeight: 200, aspectRatio: 1.7, padding: 16 },
  variationSlide: { aspectRatio: undefined, minHeight: 0 },
  equipmentLink: { zIndex: 1, flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 4, minHeight: 32 },
  name: { color: themeColors.onHero, fontSize: 16, fontWeight: "700", flexShrink: 1, paddingVertical: 2 },
  slideHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  titleCopy: { flex: 1 },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  preview: { position: "absolute", top: 56, bottom: 56, left: 16, right: 16, alignItems: "center", justifyContent: "center", gap: 6 },
  gif: { color: themeColors.green, fontSize: 28, fontWeight: "800", letterSpacing: 3 },
  placeholder: { color: themeColors.muted, fontSize: 12 },
  positionBadge: { height: 32, borderRadius: 16, paddingHorizontal: 9, backgroundColor: themeColors.primary, alignItems: "center", justifyContent: "center" },
  position: { color: themeColors.onPrimary, fontSize: 12, fontWeight: "700" },
  errorRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  status: { color: themeColors.muted, fontSize: 13 },
  retry: { color: themeColors.green, fontSize: 13, fontWeight: "700", padding: 10 },
}));
