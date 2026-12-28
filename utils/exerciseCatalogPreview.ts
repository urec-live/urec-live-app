import type { LoggingMode } from "@/services/exerciseAPI";

interface Equipment {
  name: string;
  category: string;
  manufacturer: string | null;
  model: string | null;
  floor: number;
}

interface EquipmentLink {
  equipmentKey: string;
  requires?: string[];
}

interface Muscle {
  muscle: string;
  description: string;
  useCase: string;
  regionsOrHeads: string[];
}

export type { FormCuePhase, FormCues, FormCueTempo } from "@/services/exerciseCatalogTypes";
import type { FormCues, FormCueTempo } from "@/services/exerciseCatalogTypes";

interface CatalogExercise {
  id: string;
  name: string;
  aliases: string[];
  trainingType: string;
  loggingMode: LoggingMode;
  muscleGroups: string[];
  muscles: Partial<Record<"primary" | "secondary" | "stabilizers" | "stretchTargets", string[]>>;
  equipment: EquipmentLink[];
  formCues?: FormCues;
  tempo?: FormCueTempo;
}

interface Catalog {
  exercises: CatalogExercise[];
  equipment: Record<string, Equipment>;
  muscleDefinitions: Record<string, Muscle>;
}

export const exerciseCatalogPreviewEnabled =
  __DEV__ && process.env.EXPO_PUBLIC_UREC_EXERCISE_CATALOG_PREVIEW === "1";

function loadPreviewCatalog(): Catalog | null {
  if (!exerciseCatalogPreviewEnabled) return null;
  return require("@/assets/catalog/urec-exercise-catalog.json") as Catalog;
}

export const previewCatalog = loadPreviewCatalog();

function normalizeSearch(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function equipmentTypeFor(item: Equipment): string {
  if (/dumbbell/i.test(item.name)) return "DUMBBELL";
  if (/kettlebell/i.test(item.name)) return "KETTLEBELL";
  if (/barbell|curl bar|olympic bar|trap bar|olympic.*bench|rack rig|half rack/i.test(item.name)) return "BARBELL";
  if (/cable|functional trainer|humansport|kinesis|freemotion/i.test(item.name) && item.category !== "Cardio") return "CABLE";
  if (/plyo|bench|knee raise tower|pull-up \/ dip/i.test(item.name)) return "BODYWEIGHT";
  if (/ball rack/i.test(item.name)) return "OTHER";
  return "MACHINE";
}

const catalogRows = previewCatalog?.exercises.map(exercise => {
  const types = [...new Set(exercise.equipment.map(link =>
    equipmentTypeFor(previewCatalog.equipment[link.equipmentKey])))];
  // Keep entries without verified equipment links usable in the preview.
  if (!types.length) types.push("OTHER");
  return {
    ...exercise,
    id: `urec-preview-${exercise.id}`,
    muscleGroup: exercise.muscleGroups.join(" / "),
    equipmentType: types[0],
    equipmentTypes: types,
    custom: false,
    searchTerms: [exercise.name, ...exercise.aliases].map(normalizeSearch),
  };
}) ?? [];

export function filterPreviewExercises(search: string, muscle: string, equipment: string, training: string) {
  const query = normalizeSearch(search);
  return catalogRows.filter(row =>
    row.searchTerms.some(term => term.includes(query)) &&
    (!muscle || row.muscleGroups.includes(muscle)) &&
    (!equipment || row.equipmentTypes.includes(equipment)) &&
    (!training || row.trainingType === training),
  );
}

export function getPreviewExercise(id: string | undefined) {
  return catalogRows.find(row => row.id === id);
}

export function getPreviewEquipment(id: string | undefined) {
  if (!previewCatalog || !id?.startsWith("urec-preview-")) return undefined;
  const key = id.slice("urec-preview-".length);
  const equipment = Object.prototype.hasOwnProperty.call(previewCatalog.equipment, key) ? previewCatalog.equipment[key] : undefined;
  if (!equipment) return undefined;
  return {
    ...equipment,
    exercises: catalogRows.filter(row => row.equipment.some(link => link.equipmentKey === key)),
  };
}
