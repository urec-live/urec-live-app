import { parse } from "react-native-svg";
import { EquipmentPicture, PICTURES, wrapPicture } from "@/constants/equipmentPictures";
import { EQUIPMENT_KINDS, equipmentKind, EquipmentKind, FAMILY_COLOR, kindColor, kindLabel } from "@/utils/equipmentKind";
import { equipmentPicture, pictureLabel } from "@/utils/equipmentPicture";

// Every machine in the gym's catalog, plus the older generic names some floors still use.
const NAMES: Record<EquipmentKind, string[]> = {
  treadmill: [
    "Freemotion 22 Series REFLEX Treadmill", "Freemotion Incline Trainer", "Freemotion REFLEX Treadmill",
    "Matrix S-Drive Performance Trainer", "Precor Treadmill", "StairMaster HIITMill X", "Woodway 4Front Treadmill",
    "Woodway Curve Treadmill", "Woodway Curved Manual Treadmill", "Woodway EcoMill Curved Treadmill",
    "Woodway Force Sled Treadmill", "Treadmill 1", "Curved Treadmill",
  ],
  climber: ["Life Fitness PowerMill Climber", "Precor Stair Climber", "VersaClimber Vertical Climber"],
  rower: ["Concept2 RowErg", "Concept2 SkiErg", "Peloton Row", "Rowing Machine 1"],
  bike: [
    "Keiser M3 Indoor Bike", "Life Fitness Lifecycle Upright Bike", "Matrix Krankcycle", "Octane Fitness AirDyne X Air Bike",
    "Peloton Bike", "TRUE Fitness Recumbent Bike", "TRUE Fitness Upright Bike", "Recumbent Bike",
  ],
  elliptical: [
    "Octane Fitness LateralX Elliptical", "Octane Fitness MAX Trainer MTX", "Octane Fitness XT4700 Standing Elliptical",
    "Precor EFX Elliptical", "TRUE Fitness Elliptical", "Elliptical 1",
  ],
  cable: [
    "Cybex Bravo Functional Trainer", "Cybex Prestige Cable Column", "Freemotion Biceps", "Freemotion Dual Cable Cross",
    "Freemotion Lat", "Freemotion Multi-Plane Chest", "Freemotion Multi-Plane Lift", "Freemotion Multi-Plane Shoulder",
    "Freemotion Row", "Freemotion Step", "Freemotion Total Glute Hamstring", "Freemotion Triceps",
    "Matrix Dual Adjustable Pulley", "Matrix Functional Trainer", "Nautilus HumanSport Chest", "Nautilus HumanSport Pull",
    "Nautilus HumanSport Station (placard not photographed)", "Nautilus HumanSport Total Delts", "Technogym Kinesis",
    "Cable Crossover Station 1",
  ],
  core: [
    "45° Back Extension Bench", "Ab Coaster", "AbSolo Ab Trainer", "Decline / Ab Bench", "EGYM Abdominal Crunch",
    "EGYM Back Extension", "Matrix Back Extension", "Matrix Rotary Torso", "Nautilus 45° Back Extension",
    "Nautilus Inspiration Abdominal", "Nautilus Inspiration Back Extension", "Nautilus Inspiration Rotary Torso",
    "Star Trac 45° Back Extension", "The Vertical Crunch", "Vertical Crunch Machine", "Ab Crunch Machine",
    "Hyperextension Bench 1", "Rotary Torso",
  ],
  legs: [
    "EGYM Hip Thrust", "EGYM Leg Curl", "EGYM Leg Extension", "EGYM Leg Press", "EGYM Squat", "Hammer Strength Belt Squat",
    "Hammer Strength Hack Squat", "Hammer Strength Iso-Lateral Kneeling Leg Curl", "Hammer Strength Iso-Lateral Leg Extension",
    "Hammer Strength Leg Extension", "Hammer Strength Leg Press", "Hammer Strength Linear Hack Squat",
    "Hammer Strength Linear Leg Press", "Hammer Strength Seated Calf", "Hammer Strength Seated Leg Curl",
    "Hammer Strength V-Squat", "Life Fitness Glute", "Matrix Calf Extension", "Matrix Hip Abductor", "Matrix Hip Adductor",
    "Matrix Leg Extension", "Matrix Leg Press", "Matrix Prone Leg Curl", "Matrix Seated Leg Curl",
    "Matrix Versa Hip Adductor / Abductor", "Nautilus Glute Drive", "Nautilus Glute/Ham Developer",
    "Nautilus Impact Standing Calf", "Nautilus Inspiration Abduction / Adduction", "Nautilus Inspiration Glute Press",
    "Nautilus Inspiration Leg Curl", "Nautilus Inspiration Leg Extension", "Nautilus Inspiration Leg Press",
    "UCS Glute-Ham Developer", "Hip Abductor/Adductor", "Multi-Hip Machine", "Glute Kickback Machine", "Hip Thrust Bench 1",
    "Seated Leg Curl 1",
  ],
  upper: [
    "EGYM Biceps Curl", "EGYM Chest Press", "EGYM Lat Pulldown", "EGYM Seated Row", "EGYM Shoulder Press",
    "Hammer Strength Iso-Lateral Bench Press", "Hammer Strength Iso-Lateral Front Lat Pulldown",
    "Hammer Strength Iso-Lateral Row", "Hammer Strength Iso-Lateral Shoulder Press",
    "Hammer Strength Iso-Lateral Wide Pulldown", "Hammer Strength Seated Bicep", "Matrix Biceps Curl", "Matrix Chest Press",
    "Matrix Lat Pulldown", "Matrix Lateral Raise", "Matrix Seated Row", "Matrix Shoulder Press", "Matrix Triceps Press",
    "Matrix Ultra Pec Fly / Rear Delt", "Matrix Versa Pec Fly / Rear Delt", "Nautilus Impact Lat Pull Down",
    "Nautilus Impact Low Row", "Nautilus Inspiration Bilateral Arm Curl", "Nautilus Inspiration Chest Press",
    "Nautilus Inspiration Deltoid Raise", "Nautilus Inspiration Lat Pull Down", "Nautilus Inspiration Pec Fly / Rear Delt",
    "Nautilus Inspiration Pullover", "Nautilus Inspiration Row", "Nautilus Inspiration Shoulder Press",
    "Nautilus Inspiration Triceps Extension", "Lateral Raise Machine", "Bicep Curl Machine 1", "Rear Delt Fly Machine 1",
    "Tricep Dip/Press Machine",
  ],
  machine: [
    "EGYM Fitness Hub", "Hammer Strength Plate-Loaded Machine (unidentified)", "EGYM Smart Strength Machine", "Something New",
  ],
  weights: [
    "Dumbbell Rack", "Fixed EZ-Curl Bar Rack", "Fixed Straight Barbell Rack", "Hampton Neoprene Dumbbell Cart",
    "Hex / Trap Bar", "Kettlebell Rack", "Barbell Rack 1",
  ],
  rack: [
    "Cybex Smith Machine", "Hammer Strength Power Rack", "Hammer Strength Rack Rig", "Nautilus Half Rack",
    "Star Trac Max Rack", "Squat Rack 1", "Dual Axis Smith Machine",
  ],
  bench: [
    "Adjustable Bench", "Flat Bench", "Matrix Olympic Incline Bench", "Preacher Curl Bench", "Star Trac Preacher Curl Bench",
    "TRUE Olympic Flat Bench", "Upright Utility Bench", "Flat Bench Press 1", "Incline Bench 1",
  ],
  functional: [
    "Battle Rope", "BoxMaster Boxing Station", "Fitness Trampoline", "Life Fitness SYNRGY360", "Marpo Rope Trainer",
    "Plyo Box", "Plyo Box Set", "Soft Plyo Box", "Soft Plyo Box Set", "TANK Push Sled", "Tire Flip Trainer",
  ],
  pullup: [
    "Matrix Assisted Chin / Dip", "Nautilus Impact Chin / Dip Assist", "Nautilus Pull-Up / Dip / Vertical Knee Raise",
    "Pull-Up / Dip / Vertical Knee Raise Tower", "Assisted Dip/Chin", "Captain's Chair 1",
  ],
  stretch: [
    "Escape Fitness Recovery Station", "Full-Body Massage Chair", "Hyperice Normatec 3 Leg Sleeves",
    "Kneeling Stretch Stool", "Massage Recliner", "Seated Stretching Machine", "Stretching Bench", "TRUE Stretch",
  ],
  storage: [
    "Accessory Cart", "Accessory Storage Rack", "Accessory Storage Tower", "Cable Attachment Rack", "Exercise Mat Rack",
    "Medicine Ball and Stability Ball Rack", "Olympic Bar Storage", "Plate Tree",
  ],
};

// The same machines by the picture in their bubble: one per type of machine.
const PICTURE_NAMES: Record<EquipmentPicture, string[]> = {
  treadmill: [
    "Freemotion 22 Series REFLEX Treadmill", "Freemotion REFLEX Treadmill", "Precor Treadmill", "Treadmill 1",
  ],
  "treadmill with curved rails": ["Woodway 4Front Treadmill"],
  "curved treadmill": [
    "Woodway Curve Treadmill", "Woodway Curved Manual Treadmill", "Woodway EcoMill Curved Treadmill",
    "Curved Treadmill",
  ],
  "incline trainer": ["Freemotion Incline Trainer"],
  "sled treadmill": ["Matrix S-Drive Performance Trainer", "StairMaster HIITMill X", "Woodway Force Sled Treadmill"],
  "indoor bike": ["Keiser M3 Indoor Bike"],
  "indoor bike with a screen": ["Peloton Bike"],
  "upright bike": ["Life Fitness Lifecycle Upright Bike", "TRUE Fitness Upright Bike"],
  "air bike": ["Octane Fitness AirDyne X Air Bike"],
  "recumbent bike": ["TRUE Fitness Recumbent Bike", "Recumbent Bike"],
  "arm bike": ["Matrix Krankcycle"],
  elliptical: ["Precor EFX Elliptical", "Elliptical 1"],
  "front-drive elliptical": ["Octane Fitness XT4700 Standing Elliptical"],
  "elliptical with side rails": ["TRUE Fitness Elliptical"],
  "lateral elliptical": ["Octane Fitness LateralX Elliptical"],
  "max trainer": ["Octane Fitness MAX Trainer MTX"],
  "stair climber": ["Life Fitness PowerMill Climber", "Precor Stair Climber"],
  "vertical climber": ["VersaClimber Vertical Climber"],
  "rowing machine": ["Concept2 RowErg", "Rowing Machine 1"],
  "rowing machine with a screen": ["Peloton Row"],
  "ski machine": ["Concept2 SkiErg"],
  "leg press": ["Matrix Leg Press", "Nautilus Inspiration Leg Press"],
  "leg press with a screen": ["EGYM Leg Press"],
  "angled leg press": ["Hammer Strength Linear Leg Press"],
  "plate-loaded leg press": ["Hammer Strength Leg Press"],
  "leg extension": ["Matrix Leg Extension", "Nautilus Inspiration Leg Extension"],
  "leg extension with a screen": ["EGYM Leg Extension"],
  "plate-loaded leg extension": ["Hammer Strength Iso-Lateral Leg Extension", "Hammer Strength Leg Extension"],
  "seated leg curl": ["Matrix Seated Leg Curl", "Nautilus Inspiration Leg Curl", "Seated Leg Curl 1"],
  "seated leg curl with a screen": ["EGYM Leg Curl"],
  "plate-loaded leg curl": ["Hammer Strength Seated Leg Curl"],
  "lying leg curl": ["Matrix Prone Leg Curl"],
  "kneeling leg curl": ["Hammer Strength Iso-Lateral Kneeling Leg Curl"],
  "hack squat": ["Hammer Strength Hack Squat", "Hammer Strength Linear Hack Squat"],
  "V-squat": ["Hammer Strength V-Squat"],
  "belt squat": ["Hammer Strength Belt Squat"],
  "squat machine": ["EGYM Squat"],
  "seated calf raise": ["Hammer Strength Seated Calf"],
  "standing calf raise": ["Nautilus Impact Standing Calf"],
  "calf extension": ["Matrix Calf Extension"],
  "hip thrust": ["EGYM Hip Thrust"],
  "glute press": ["Life Fitness Glute", "Nautilus Inspiration Glute Press", "Glute Kickback Machine"],
  "hip abductor and adductor": [
    "Nautilus Inspiration Abduction / Adduction", "Hip Abductor/Adductor", "Multi-Hip Machine",
  ],
  "hip adductor": ["Matrix Hip Adductor"],
  "hip abductor": ["Matrix Hip Abductor", "Matrix Versa Hip Adductor / Abductor"],
  "chest press": ["Nautilus Inspiration Chest Press", "Something New"],
  "chest press with low arms": ["Matrix Chest Press"],
  "chest press with a screen": ["EGYM Chest Press", "EGYM Smart Strength Machine"],
  "plate-loaded chest press": ["Hammer Strength Iso-Lateral Bench Press"],
  "shoulder press": ["Matrix Shoulder Press", "Nautilus Inspiration Shoulder Press"],
  "shoulder press with a screen": ["EGYM Shoulder Press"],
  "plate-loaded shoulder press": ["Hammer Strength Iso-Lateral Shoulder Press"],
  "plate-loaded lateral raise": ["Hammer Strength Plate-Loaded Machine (unidentified)"],
  "cable lat pulldown": ["Nautilus Impact Lat Pull Down"],
  "lat pulldown": ["Matrix Lat Pulldown", "Nautilus Inspiration Lat Pull Down"],
  "lat pulldown with a screen": ["EGYM Lat Pulldown"],
  "plate-loaded lat pulldown": ["Hammer Strength Iso-Lateral Wide Pulldown"],
  "plate-loaded front pulldown": ["Hammer Strength Iso-Lateral Front Lat Pulldown"],
  "pullover machine": ["Nautilus Inspiration Pullover"],
  "low row": ["Nautilus Impact Low Row"],
  "seated row": ["Nautilus Inspiration Row"],
  "seated row with low arms": ["Matrix Seated Row"],
  "seated row with a screen": ["EGYM Seated Row"],
  "plate-loaded row": ["Hammer Strength Iso-Lateral Row"],
  "pec fly": ["Matrix Ultra Pec Fly / Rear Delt", "Rear Delt Fly Machine 1"],
  "pec fly with bent handles": ["Nautilus Inspiration Pec Fly / Rear Delt"],
  "pec fly with low arms": ["Matrix Versa Pec Fly / Rear Delt"],
  "lateral raise": ["Matrix Lateral Raise", "Nautilus Inspiration Deltoid Raise", "Lateral Raise Machine"],
  "biceps curl": ["Nautilus Inspiration Bilateral Arm Curl", "Bicep Curl Machine 1"],
  "biceps curl with a screen": ["EGYM Biceps Curl"],
  "seated biceps curl": ["Matrix Biceps Curl"],
  "plate-loaded biceps curl": ["Hammer Strength Seated Bicep"],
  "triceps extension": ["Nautilus Inspiration Triceps Extension"],
  "triceps press": ["Matrix Triceps Press", "Tricep Dip/Press Machine"],
  "ab crunch": ["Nautilus Inspiration Abdominal", "Ab Crunch Machine"],
  "ab crunch with a screen": ["EGYM Abdominal Crunch"],
  "ab coaster": ["Ab Coaster"],
  "ball-throw ab trainer": ["AbSolo Ab Trainer"],
  "vertical crunch": ["The Vertical Crunch", "Vertical Crunch Machine"],
  "back extension": ["Nautilus Inspiration Back Extension"],
  "back extension with a high seat": ["Matrix Back Extension"],
  "back extension with a screen": ["EGYM Back Extension"],
  "rotary torso": ["Nautilus Inspiration Rotary Torso", "Rotary Torso"],
  "kneeling rotary torso": ["Matrix Rotary Torso"],
  "seated cable press": ["Freemotion Multi-Plane Chest", "Freemotion Multi-Plane Shoulder"],
  "seated cable pulldown": ["Freemotion Lat"],
  "seated cable row": ["Freemotion Row"],
  "cable biceps curl": ["Freemotion Biceps"],
  "cable triceps extension": ["Freemotion Triceps"],
  "cable step": ["Freemotion Step"],
  "cable lift platform": ["Freemotion Multi-Plane Lift"],
  "standing cable leg curl": ["Freemotion Total Glute Hamstring"],
  "dual cable cross": ["Freemotion Dual Cable Cross"],
  "cable station with a seat": ["Nautilus HumanSport Chest"],
  "cable station with a platform": ["Nautilus HumanSport Pull"],
  "cable station with a bench": ["Nautilus HumanSport Total Delts"],
  "cable station with high arms": ["Nautilus HumanSport Station (placard not photographed)"],
  "cable wall": ["Technogym Kinesis"],
  "cable column": ["Cybex Prestige Cable Column"],
  "functional trainer": ["Matrix Dual Adjustable Pulley", "Matrix Functional Trainer", "Cable Crossover Station 1"],
  "twin-tower functional trainer": ["Cybex Bravo Functional Trainer"],
  "Smith machine": ["Cybex Smith Machine", "Star Trac Max Rack", "Dual Axis Smith Machine"],
  "half rack": ["Nautilus Half Rack"],
  "power rack": ["Hammer Strength Power Rack", "Squat Rack 1"],
  "rack rig": ["Hammer Strength Rack Rig"],
  "incline bench press": ["Matrix Olympic Incline Bench"],
  "flat bench press": ["TRUE Olympic Flat Bench", "Flat Bench Press 1"],
  "flat bench": ["Flat Bench"],
  "adjustable bench": ["Adjustable Bench", "Incline Bench 1"],
  "utility bench": ["Upright Utility Bench"],
  "decline bench": ["Decline / Ab Bench"],
  "preacher curl bench": ["Preacher Curl Bench", "Star Trac Preacher Curl Bench"],
  "45 degree back extension": [
    "45° Back Extension Bench", "Nautilus 45° Back Extension", "Star Trac 45° Back Extension", "Hyperextension Bench 1",
  ],
  "glute-ham bench": ["Nautilus Glute/Ham Developer", "UCS Glute-Ham Developer"],
  "plate-loaded hip thrust": ["Nautilus Glute Drive", "Hip Thrust Bench 1"],
  "dumbbell rack": ["Dumbbell Rack"],
  "dumbbell cart": ["Hampton Neoprene Dumbbell Cart"],
  "kettlebell rack": ["Kettlebell Rack"],
  "barbell rack": ["Fixed Straight Barbell Rack", "Barbell Rack 1"],
  "curl bar rack": ["Fixed EZ-Curl Bar Rack"],
  "hex bar": ["Hex / Trap Bar"],
  "barbell holder": ["Olympic Bar Storage"],
  "plate tree": ["Plate Tree"],
  "ball rack": ["Medicine Ball and Stability Ball Rack"],
  "mat rack": ["Exercise Mat Rack"],
  "cable attachment rack": ["Cable Attachment Rack"],
  "accessory tower": ["Accessory Storage Tower"],
  "accessory rack": ["Accessory Storage Rack"],
  "accessory cart": ["Accessory Cart"],
  "battle rope": ["Battle Rope"],
  "rope trainer": ["Marpo Rope Trainer"],
  "push sled": ["TANK Push Sled"],
  "tire flip trainer": ["Tire Flip Trainer"],
  trampoline: ["Fitness Trampoline"],
  "boxing station": ["BoxMaster Boxing Station"],
  "set of plyo boxes": ["Plyo Box", "Plyo Box Set"],
  "set of soft plyo boxes": ["Soft Plyo Box", "Soft Plyo Box Set"],
  "training rig": ["Life Fitness SYNRGY360"],
  "pull-up tower": [
    "Nautilus Pull-Up / Dip / Vertical Knee Raise", "Pull-Up / Dip / Vertical Knee Raise Tower", "Captain's Chair 1",
  ],
  "assisted pull-up and dip machine": ["Matrix Assisted Chin / Dip", "Assisted Dip/Chin"],
  "assisted pull-up and dip machine with four steps": ["Nautilus Impact Chin / Dip Assist"],
  "massage chair": ["Full-Body Massage Chair"],
  "massage recliner": ["Massage Recliner"],
  "pair of leg sleeves": ["Hyperice Normatec 3 Leg Sleeves"],
  "stretching bench": ["Stretching Bench"],
  "seated stretcher": ["Seated Stretching Machine"],
  "stretch stool": ["Kneeling Stretch Stool"],
  "stretch cage": ["TRUE Stretch"],
  "recovery station": ["Escape Fitness Recovery Station"],
  "fitness hub": ["EGYM Fitness Hub"],
};

describe("equipmentKind", () => {
  it.each(EQUIPMENT_KINDS)("recognizes every %s in the gym", (kind) => {
    expect(NAMES[kind].map((name) => [name, equipmentKind(name)])).toEqual(NAMES[kind].map((name) => [name, kind]));
  });

  it("reads a numbered copy like the machine it copies, in any case", () => {
    expect(equipmentKind("Precor Treadmill #5")).toBe("treadmill");
    expect(equipmentKind("HAMMER STRENGTH LEG PRESS #2")).toBe("legs");
    expect(equipmentKind("")).toBe("machine");
  });

  it("gives every kind a label and its family's color", () => {
    for (const kind of EQUIPMENT_KINDS) expect(kindLabel(kind)).toBeTruthy();
    expect(kindColor("bike")).toBe(FAMILY_COLOR.cardio);
    expect(kindColor("storage")).toBe(FAMILY_COLOR.storage);
    expect(new Set(Object.values(FAMILY_COLOR)).size).toBe(6);
  });
});

describe("equipmentPicture", () => {
  const pictures = Object.keys(PICTURES) as EquipmentPicture[];

  it("gives every machine in the gym the drawing of its own type", () => {
    const expected = pictures.flatMap((picture) => PICTURE_NAMES[picture].map((name) => [name, picture]));
    expect(expected.map(([name]) => [name, equipmentPicture(name)])).toEqual(expected);
    // Both lists hold the same machines, and no drawing is left over.
    expect(expected.map(([name]) => name).sort()).toEqual(Object.values(NAMES).flat().sort());
    expect(pictures.filter((picture) => !PICTURE_NAMES[picture].length)).toEqual([]);
  });

  it("reads a numbered copy like the machine it copies, in any case", () => {
    expect(equipmentPicture("Matrix Leg Press #2")).toBe("leg press");
    expect(equipmentPicture("HAMMER STRENGTH LEG PRESS #2")).toBe("plate-loaded leg press");
  });

  it.each([
    ["", "chest press"],
    ["Vertical Press", "chest press"],
    ["Lunge Machine", "leg press"],
    ["Ab Roller", "ab crunch"],
    ["Freemotion Genesis", "functional trainer"],
    ["Dip Station", "pull-up tower"],
    ["Recovery Lounge", "stretching bench"],
    ["Towel Holder", "accessory rack"],
  ])("draws a machine it doesn't know (%p) like others of its kind", (name, picture) => {
    expect(equipmentPicture(name)).toBe(picture);
  });

  it.each([
    ["Bar Rack", "barbell rack"],
    ["Push Sleds", "push sled"],
    ["Incline Bench Press", "incline bench press"],
    ["Plate Loaded Leg Press", "plate-loaded leg press"],
    ["Hammer Strength Plate-Loaded Lateral Raise", "plate-loaded lateral raise"],
  ])("also understands %s", (name, picture) => {
    expect(equipmentPicture(name)).toBe(picture);
  });

  it("only draws what the app's SVG library knows, in the app's flat greens", () => {
    const shapes = ["svg", "g", "path", "rect", "circle", "ellipse"];
    const colors = [
      "none", "#EDF3EF", "#8AA39B", "#A3B6AF", "#3E5D54", "#29443E", "#2B7661", "#C5D6CF", "#D9E5DF", "#CEDDD7", "#F3F9F6",
    ];
    for (const picture of pictures) {
      const xml = wrapPicture(picture);
      expect(() => parse(xml)).not.toThrow();
      const used = (words: RegExp) => [...xml.matchAll(words)].map(([, word]) => word);
      const wrong = [
        ...used(/<(\w+)/g).filter((shape) => !shapes.includes(shape)),
        ...used(/(?:fill|stroke)="([^"]*)"/g).filter((color) => !colors.includes(color)),
        ...used(/(undefined|NaN)/g),
        // Loose text between the shapes: React Native can't draw it there.
        ...used(/>\s*([^<\s][^<]*)</g),
      ];
      expect([picture, wrong]).toEqual([picture, []]);
    }
  });

  it("says what a picture shows", () => {
    expect((["recumbent bike", "air bike", "upright bike", "utility bench", "V-squat"] as const).map(pictureLabel)).toEqual([
      "Drawing of a recumbent bike", "Drawing of an air bike", "Drawing of an upright bike", "Drawing of a utility bench",
      "Drawing of a V-squat",
    ]);
  });
});
