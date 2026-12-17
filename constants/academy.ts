export const academyLevels = ["Basics", "Build on It", "Advanced"] as const;

type Lesson = { title: string; text: string };
type AcademySection = {
  id: string;
  title: string;
  lessons: Record<(typeof academyLevels)[number], readonly Lesson[]>;
};

export const academySections: readonly AcademySection[] = [
  {
    id: "body",
    title: "The Body",
    lessons: {
      Basics: [
        { title: "Major muscle groups", text: "The quads straighten the knees, the hamstrings bend them, and the glutes help extend the hips. The chest and shoulders contribute to pushing, the back helps with pulling, and the trunk muscles stabilize the torso." },
      ],
      "Build on It": [
        { title: "Movement patterns", text: "A squat bends the hips and knees together. A hinge emphasizes motion at the hips. Pushes and pulls move resistance away from or toward you, and carries train you to stay steady while walking with a load." },
      ],
      Advanced: [
        { title: "How training changes the body", text: "Early strength gains often come from better coordination. Repeated resistance training can also build muscle over time. Adaptation is specific to what you practice, so training for a heavier lift and training for a longer run emphasize different skills." },
      ],
    },
  },
  {
    id: "workouts",
    title: "Workouts",
    lessons: {
      Basics: [
        { title: "Warm-ups, sets, and reps", text: "Start with easy movement and rehearse the lifts with light resistance. A rep is one repetition. A set is a group of reps, followed by a rest." },
        { title: "Sample full-body strength session", text: "After warming up, try two sets of eight controlled reps each of a chair squat, incline push-up, and dumbbell row. Rest between sets and choose a variation that leaves a few reps in reserve." },
        { title: "Sample cardio session", text: "Walk easily for five minutes, pick up the pace for ten minutes while keeping it comfortable enough to talk, then slow down for five minutes." },
      ],
      "Build on It": [
        { title: "Progressive overload", text: "When your current sets feel manageable with steady form, add a rep or a small amount of weight. Change one variable at a time so you can see how you respond." },
      ],
      Advanced: [
        { title: "Training blocks", text: "Give several weeks a shared focus, such as building muscle or practicing heavier lifts. Adjust the number of sets and the weight to match that goal, then review your training log before choosing the next focus." },
      ],
    },
  },
  {
    id: "equipment",
    title: "Equipment",
    lessons: {
      Basics: [
        { title: "Dumbbells", text: "Use dumbbells for presses, rows, and carries. Start light enough to control the full movement and keep your wrists aligned with your forearms." },
        { title: "Treadmill", text: "Use a treadmill for walking or running. Follow the machine instructions, attach the safety clip if provided, and start at a slow speed before adjusting the pace or incline." },
      ],
      "Build on It": [
        { title: "Cable station", text: "Cables work well for movements such as rows and pulldowns. Check that the attachment is clipped in and the weight pin is seated, then adjust the pulley height to match the movement." },
        { title: "Leg press", text: "The leg press trains the quads and glutes. Set the seat so you can lower the platform with your feet flat and hips supported. Follow the machine instructions for engaging the stops." },
      ],
      Advanced: [
        { title: "How resistance changes through a rep", text: "Dumbbells pull downward with gravity. Cable resistance acts along the cable, so changing pulley height or where you stand changes where a rep feels hardest." },
      ],
    },
  },
  {
    id: "nutrition",
    title: "Nutrition",
    lessons: {
      Basics: [
        { title: "Build balanced meals", text: "Combine a protein source, fruits or vegetables, and a carbohydrate source such as whole grains or potatoes. Include foods with unsaturated fats, such as nuts or olive oil. Protein supports tissue repair, and carbohydrates provide energy for activity." },
      ],
      "Build on It": [
        { title: "Plan for hydration", text: "Keep water available during training. Heat, longer sessions, and heavy sweating can change how much fluid you need." },
      ],
      Advanced: [
        { title: "Fit meals around training", text: "Before a session, choose a familiar meal or snack that feels comfortable while you move. After training, a regular meal with protein and carbohydrates can support recovery. Use timing that suits your schedule and appetite." },
      ],
    },
  },
  {
    id: "recovery",
    title: "Recovery",
    lessons: {
      Basics: [
        { title: "Make time for sleep and rest", text: "Keep a consistent sleep schedule when you can. Space out demanding sessions and use rest days for downtime or easy movement such as a relaxed walk." },
      ],
      "Build on It": [
        { title: "Spot accumulating fatigue", text: "Track how sessions feel alongside your performance. If familiar loads feel harder or your performance drops across several sessions, review recent changes in training, sleep, and daily stress." },
      ],
      Advanced: [
        { title: "Adjust the workload", text: "Try a lighter week with fewer sets or lower loads while keeping familiar movements. Use your next sessions to judge how much work you can recover from before building back up." },
      ],
    },
  },
];
