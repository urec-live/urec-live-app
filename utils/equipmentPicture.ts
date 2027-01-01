import type { EquipmentPicture } from "@/constants/equipmentPictures";
import { equipmentKind, type EquipmentKind } from "@/utils/equipmentKind";

// Which picture (constants/equipmentPictures.ts) a machine gets in its bubble on the map. Like the badge
// it's read from the machine's name, but finer: "Leg Extension" and "Leg Press" share a badge, not a
// picture. A name no rule knows gets the picture of its kind. After adding a machine or a picture, add
// the name to the list in __tests__/equipment-kind.test.ts.

const PLATE_LOADED = /hammer strength|plate.loaded/;

// The first match wins, so the special ones come first. The third entry is the plate-loaded version.
const RULES: [words: RegExp, picture: EquipmentPicture, plateLoaded?: EquipmentPicture][] = [
  // Cardio
  [/curve.*treadmill/, "curved treadmill"],
  [/sled treadmill|s-drive|hiitmill/, "sled treadmill"],
  [/incline trainer/, "incline trainer"],
  [/4front/, "treadmill with curved rails"],
  [/treadmill/, "treadmill"],
  [/versaclimber|vertical climber/, "vertical climber"],
  [/climber|stair/, "stair climber"],
  [/skierg/, "ski machine"],
  [/peloton row/, "rowing machine with a screen"],
  [/rowerg|\brow(er|ing)\b/, "rowing machine"],
  [/krankcycle/, "arm bike"],
  [/air bike|airdyne/, "air bike"],
  [/recumbent/, "recumbent bike"],
  [/peloton/, "indoor bike with a screen"],
  [/indoor bike/, "indoor bike"],
  [/\bbike|cycle\b/, "upright bike"],
  [/lateralx/, "lateral elliptical"],
  [/max trainer/, "max trainer"],
  [/xt4700/, "front-drive elliptical"],
  [/true.*elliptical/, "elliptical with side rails"],
  [/elliptical/, "elliptical"],
  // Recovery
  [/massage chair/, "massage chair"],
  [/massage/, "massage recliner"],
  [/normatec|leg sleeves/, "pair of leg sleeves"],
  [/stretching bench/, "stretching bench"],
  [/seated stretch/, "seated stretcher"],
  [/stretch stool/, "stretch stool"],
  [/stretch/, "stretch cage"],
  [/recovery station/, "recovery station"],
  [/fitness hub/, "fitness hub"],
  // Storage and free weights
  [/dumbbell cart/, "dumbbell cart"],
  [/dumbbell/, "dumbbell rack"],
  [/kettlebell/, "kettlebell rack"],
  [/curl bar/, "curl bar rack"],
  [/\bbar(bell)? rack/, "barbell rack"],
  [/\bhex\b|trap bar/, "hex bar"],
  [/bar storage/, "barbell holder"],
  [/attachment/, "cable attachment rack"],
  [/storage tower/, "accessory tower"],
  [/\bcart\b/, "accessory cart"],
  [/\bballs?\b.*rack/, "ball rack"],
  [/\bmats?\b/, "mat rack"],
  [/plate tree/, "plate tree"],
  [/accessory|storage/, "accessory rack"],
  // Functional area
  [/battle rope/, "battle rope"],
  [/\brope\b/, "rope trainer"],
  [/sled/, "push sled"],
  [/\btire\b/, "tire flip trainer"],
  [/trampoline/, "trampoline"],
  [/boxing|boxmaster/, "boxing station"],
  [/soft plyo/, "set of soft plyo boxes"],
  [/\bbox/, "set of plyo boxes"],
  [/synrgy/, "training rig"],
  // Cable stations
  [/freemotion.*(chest|shoulder)/, "seated cable press"],
  [/freemotion lat/, "seated cable pulldown"],
  [/freemotion row/, "seated cable row"],
  [/freemotion bicep/, "cable biceps curl"],
  [/freemotion tricep/, "cable triceps extension"],
  [/freemotion step/, "cable step"],
  [/freemotion.*lift/, "cable lift platform"],
  [/freemotion.*(glute|hamstring)/, "standing cable leg curl"],
  [/dual cable cross/, "dual cable cross"],
  [/humansport pull/, "cable station with a platform"],
  [/humansport.*delt/, "cable station with a bench"],
  [/humansport.*(lat|station)/, "cable station with high arms"], // the gym's list has the Lat Pulley as "Station"
  [/humansport/, "cable station with a seat"],
  [/kinesis/, "cable wall"],
  [/bravo/, "twin-tower functional trainer"],
  [/cable column/, "cable column"],
  [/functional trainer|pulley|cable/, "functional trainer"],
  // Pull-ups and dips
  [/triceps? (dip|press)/, "triceps press"],
  [/nautilus.*assist/, "assisted pull-up and dip machine with four steps"],
  [/assist/, "assisted pull-up and dip machine"],
  [/pull-?up|knee raise|captain/, "pull-up tower"],
  // Racks and benches
  [/smith|max rack/, "Smith machine"],
  [/half rack/, "half rack"],
  [/\brig\b/, "rack rig"],
  [/\brack\b/, "power rack"],
  [/preacher/, "preacher curl bench"],
  [/utility bench/, "utility bench"],
  [/decline|ab bench/, "decline bench"],
  [/olympic incline|incline bench press/, "incline bench press"],
  [/olympic flat|flat bench press/, "flat bench press"],
  [/flat bench/, "flat bench"],
  [/45.*back extension|hyperextension/, "45 degree back extension"],
  [/glute.ham/, "glute-ham bench"],
  [/glute drive|hip thrust bench/, "plate-loaded hip thrust"],
  [/bench(?! press)/, "adjustable bench"],
  // EGYM: a padded tower and a touchscreen, no weights
  [/egym.*leg press/, "leg press with a screen"],
  [/egym.*leg extension/, "leg extension with a screen"],
  [/egym.*leg curl/, "seated leg curl with a screen"],
  [/egym.*(chest|smart strength)/, "chest press with a screen"],
  [/egym.*shoulder/, "shoulder press with a screen"],
  [/egym.*\blat\b/, "lat pulldown with a screen"],
  [/egym.*\brow\b/, "seated row with a screen"],
  [/egym.*bicep/, "biceps curl with a screen"],
  [/egym.*(abdominal|crunch)/, "ab crunch with a screen"],
  [/egym.*back extension/, "back extension with a screen"],
  // Core
  [/ab coaster/, "ab coaster"],
  [/absolo/, "ball-throw ab trainer"],
  [/vertical crunch/, "vertical crunch"],
  [/abdominal|crunch/, "ab crunch"],
  [/matrix back extension/, "back extension with a high seat"],
  [/back extension/, "back extension"],
  [/matrix rotary torso/, "kneeling rotary torso"],
  [/torso/, "rotary torso"],
  // Legs
  [/linear leg press/, "angled leg press"],
  [/leg press/, "leg press", "plate-loaded leg press"],
  [/leg extension/, "leg extension", "plate-loaded leg extension"],
  [/kneeling leg curl/, "kneeling leg curl"],
  [/(prone|lying) leg curl/, "lying leg curl"],
  [/leg curl/, "seated leg curl", "plate-loaded leg curl"],
  [/hack squat/, "hack squat"],
  [/v-squat/, "V-squat"],
  [/belt squat/, "belt squat"],
  [/squat/, "squat machine"],
  [/seated calf/, "seated calf raise"],
  [/calf extension/, "calf extension"],
  [/calf/, "standing calf raise"],
  [/hip thrust/, "hip thrust"],
  [/glute/, "glute press"],
  [/^(?!.*abduct).*adduct/, "hip adductor"], // starts with the knee pads apart, the others with them together
  [/matrix.*abduct|^(?!.*adduct).*abduct/, "hip abductor"],
  [/abduct|\bhip\b/, "hip abductor and adductor"],
  // Upper body
  [/plate.loaded machine/, "plate-loaded lateral raise"], // the gym's list has it as "unidentified"
  [/shoulder press/, "shoulder press", "plate-loaded shoulder press"],
  [/matrix chest/, "chest press with low arms"],
  [/chest|bench press/, "chest press", "plate-loaded chest press"],
  [/impact lat/, "cable lat pulldown"],
  [/front lat/, "lat pulldown", "plate-loaded front pulldown"],
  [/pull ?down|\blat\b/, "lat pulldown", "plate-loaded lat pulldown"],
  [/pullover/, "pullover machine"],
  [/low row/, "low row"],
  [/matrix seated row/, "seated row with low arms"],
  [/\brow\b/, "seated row", "plate-loaded row"],
  [/versa.*(pec|fly)/, "pec fly with low arms"],
  [/inspiration.*(pec|fly)/, "pec fly with bent handles"],
  [/\bpec\b|\bfly\b/, "pec fly"],
  [/lateral raise|deltoid|delt\b/, "lateral raise", "plate-loaded lateral raise"],
  [/tricep/, "triceps extension"],
  [/matrix bicep/, "seated biceps curl"],
  [/bicep|arm curl/, "biceps curl", "plate-loaded biceps curl"],
];

const FALLBACK: Record<EquipmentKind, EquipmentPicture> = {
  treadmill: "treadmill",
  climber: "stair climber",
  rower: "rowing machine",
  bike: "upright bike",
  elliptical: "elliptical",
  cable: "functional trainer",
  core: "ab crunch",
  legs: "leg press",
  upper: "chest press",
  machine: "chest press",
  weights: "dumbbell rack",
  rack: "power rack",
  bench: "adjustable bench",
  functional: "set of plyo boxes",
  pullup: "pull-up tower",
  stretch: "stretching bench",
  storage: "accessory rack",
};

export function equipmentPicture(name: string): EquipmentPicture {
  const n = name.toLowerCase();
  const rule = RULES.find(([words]) => words.test(n));
  if (!rule) return FALLBACK[equipmentKind(name)];
  const [, picture, plateLoaded] = rule;
  return plateLoaded && PLATE_LOADED.test(n) ? plateLoaded : picture;
}

/** What a picture shows, for screen readers: "Drawing of an air bike", but "a utility bench". */
export const pictureLabel = (picture: EquipmentPicture) => `Drawing of ${/^(?!util)[aeiou]/.test(picture) ? "an" : "a"} ${picture}`;
