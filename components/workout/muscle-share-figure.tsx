import { View } from "react-native";
import { MannequinGL } from "./mannequin-gl";
import { bodyRegions } from "./body-mesh";
import Svg, { Defs, Ellipse, G, RadialGradient, Rect, Stop, Text } from "react-native-svg";

import { workoutColors as c } from "@/components/workout/palette";
import type { WorkoutMuscle } from "@/utils/workout-muscle-share";

export type Side = "front" | "back";
export const faceMuscles: Record<Side, WorkoutMuscle[]> = {
  front: ["Shoulders", "Chest", "Biceps", "Core", "Quads", "Forearms"],
  back: ["Shoulders", "Back", "Triceps", "Core", "Glutes", "Hamstrings", "Calves", "Forearms"],
};

// Surface anchors rotate in model space. Labels stay upright in screen space.
const anchors: Record<WorkoutMuscle, [number, number, number]> = {
  Shoulders: [-24,53,6], Chest: [5,66,14], Biceps: [30,77,7], Forearms: [-37,104,4],
  Core: [3,96,11], Quads: [12,153,11], Back: [2,67,13], Triceps: [30,80,6],
  Glutes: [9,123,14], Hamstrings: [12,155,10], Calves: [12,201,10],
};

export function percentLabel(share: number) {
  return share > 0 && share < 0.01 ? "<1%" : Math.round(share * 100) + "%";
}

export function muscleShareColor(share: number) {
  if (share === 0) return "#BECEA9";
  if (share < 0.10) return "#C4E3AE";
  if (share < 0.25) return "#75B68F";
  return c.green;
}

export default function MuscleShareFigure({ degrees, side, shares, selected }: {
  degrees: number;
  side: Side;
  shares: ReadonlyMap<WorkoutMuscle, number>;
  selected: WorkoutMuscle | null;
}) {
  const radians = degrees * Math.PI / 180;
  const sin = Math.sin(radians), cos = Math.cos(radians);
  const screenX = (x: number, z: number) => x * cos + z * sin;
  const colors = bodyRegions.map(muscle => muscle && muscle === selected
    ? c.forest : muscleShareColor(muscle ? shares.get(muscle) ?? 0 : 0));
  return (
    <View pointerEvents="none" style={{ width: "100%", height: 246 }}>
      <MannequinGL degrees={degrees} colors={colors} />
      <Svg width="100%" height={246} viewBox="-54 0 108 253" accessible={false}>
        <Defs>
          <RadialGradient id="body-shadow">
            <Stop offset={0} stopColor="#071C15" stopOpacity={0.16} />
            <Stop offset={1} stopColor={c.forest} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={0} cy={247} rx={32} ry={4} fill="url(#body-shadow)" />
        {faceMuscles[side].map(muscle => {
          const [ax, y, az] = anchors[muscle];
          const z = side === "front" ? az : -az;
          // Use the near limb for bilateral regions as the camera circles.
          const x = Math.abs(sin) > 0.6 ? -Math.sign(sin) * Math.abs(ax) : ax;
          const px = screenX(x, z);
          return <G key={muscle}>
            <Rect x={px - 10} y={y - 5} width={20} height={11} rx={4} fill={c.paper} opacity={0.93} />
            <Text x={px} y={y + 3} textAnchor="middle" fontSize={8} fontWeight="bold" fill={c.forest}>
              {percentLabel(shares.get(muscle) ?? 0)}
            </Text>
          </G>;
        })}
      </Svg>
    </View>
  );
}
