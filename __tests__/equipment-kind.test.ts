import { EQUIPMENT_KINDS, equipmentKind, EquipmentKind, FAMILY_COLOR, kindColor, kindLabel } from "@/utils/equipmentKind";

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
