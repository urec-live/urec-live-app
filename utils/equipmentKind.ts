// What kind of machine a name stands for, for the map's icon badges. (The picture in a machine's bubble
// is finer: utils/equipmentPicture.ts.) The backend sends no category, so this reads the name; an unknown
// name gets the plain weight-stack icon. Add a word here when staff add a machine that ends up with the
// wrong one.

export type EquipmentFamily = "cardio" | "strength" | "weights" | "functional" | "recovery" | "storage";

/** Badge colors by type of training. Storage is quiet, so racks and carts don't compete with machines. */
export const FAMILY_COLOR: Record<EquipmentFamily, string> = {
  cardio: "#2F6FB5",
  strength: "#216C50",
  weights: "#C2601D",
  functional: "#7A4FB0",
  recovery: "#0F8088",
  storage: "#93A1AA",
};

/** Each kind's family and what people call it. */
const KINDS = {
  treadmill: ["cardio", "Treadmill"],
  climber: ["cardio", "Stair climber"],
  rower: ["cardio", "Rowing machine"],
  bike: ["cardio", "Exercise bike"],
  elliptical: ["cardio", "Elliptical"],
  cable: ["strength", "Cable machine"],
  core: ["strength", "Core machine"],
  legs: ["strength", "Leg machine"],
  upper: ["strength", "Upper-body machine"],
  machine: ["strength", "Strength machine"],
  weights: ["weights", "Free weights"],
  rack: ["weights", "Lifting rack"],
  bench: ["weights", "Bench"],
  functional: ["functional", "Functional training"],
  pullup: ["functional", "Pull-up and dip station"],
  stretch: ["recovery", "Stretching and recovery"],
  storage: ["storage", "Storage"],
} as const satisfies Record<string, readonly [EquipmentFamily, string]>;

export type EquipmentKind = keyof typeof KINDS;
export const EQUIPMENT_KINDS = Object.keys(KINDS) as EquipmentKind[];

export const kindColor = (kind: EquipmentKind) => FAMILY_COLOR[KINDS[kind][0]];
export const kindLabel = (kind: EquipmentKind) => KINDS[kind][1];

// The first match wins, so the order matters: "Leg Press" is legs before "press" makes it upper body,
// and "Force Sled Treadmill" is a treadmill before "sled" makes it functional.
const RULES: [RegExp, EquipmentKind][] = [
  [/stretch|massage|recover|normatec/, "stretch"],
  [/dumbbell|kettlebell|\bbar(bell)? rack|trap bar/, "weights"],
  [/storage|accessory|attachment|mat rack|plate tree|ball rack|\bcart\b|holder/, "storage"],
  [/treadmill|hiitmill|incline trainer|s-drive/, "treadmill"],
  [/climber|stair/, "climber"],
  [/rowerg|skierg|peloton row|\brow(er|ing)\b/, "rower"],
  [/\bbike|cycle\b/, "bike"],
  [/elliptical|max trainer/, "elliptical"],
  [/sled|\btire\b|\brope\b|\bbox|trampoline|synrgy/, "functional"],
  // Freemotion's and HumanSport's strength lines are all cable stations.
  [/cable|functional trainer|pulley|kinesis|humansport|freemotion/, "cable"],
  [/\babs?\b|absolo|abdominal|crunch|torso|back extension|hyperextension/, "core"],
  [/triceps?/, "upper"],
  [/pull-?up|\bdip\b|\bchin\b|knee raise|captain/, "pullup"],
  [/\brack\b|smith|\brig\b/, "rack"],
  [/\blegs?\b|calf|squat|glute|\bhip\b|abduct|adduct|\bhamstring|lunge/, "legs"],
  [/bench(?! press)|(flat|incline|decline) bench/, "bench"],
  [/chest|press|\blat\b|pull|\brow\b|shoulder|delt|\bpec\b|\bfly\b|curl|biceps?|raise/, "upper"],
];

export function equipmentKind(name: string): EquipmentKind {
  const n = name.toLowerCase();
  return RULES.find(([words]) => words.test(n))?.[1] ?? "machine";
}
