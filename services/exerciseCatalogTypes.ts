export type FormCuePhase = "setup" | "startingPosition" | "concentric" | "bottom" | "eccentric" | "avoid";
export type FormCues = Record<FormCuePhase, string[]>;
/** Numeric phase durations are seconds; text describes cadence or non-timed transitions. */
export type FormCueTempo = Partial<Record<FormCuePhase, number | string>>;
export interface CatalogMuscle {
  muscle: string;
  regionsOrHeads: string[];
  description?: string;
  useCase?: string;
}
export interface ExerciseCatalogMetadata {
  id: string;
  name: string;
  aliases: string[];
  muscleGroups: string[];
  muscles: Partial<Record<"primary" | "secondary" | "stabilizers" | "stretchTargets", string[]>>;
  muscleDefinitions: Record<string, CatalogMuscle>;
  formCues?: FormCues;
  tempo?: FormCueTempo;
}
