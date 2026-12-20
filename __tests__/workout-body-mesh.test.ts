import { bodyDrawRanges, bodyIndices, bodyRegions, bodyVertices } from "@/components/workout/body-mesh";
import Figure, { faceMuscles, percentLabel } from "@/components/workout/muscle-share-figure";
import { workoutColors } from "@/components/workout/palette";

jest.mock("expo-gl", () => ({ GLView: "GLView" }));

it("keeps the indexed surface in frame for every rotation angle", () => {
  let fits = true;
  for (let i = 0; i < bodyVertices.length; i += 7) {
    const [x, y, z] = bodyVertices.subarray(i, i + 3);
    fits &&= Math.hypot(x, z) < 54 && y > 0 && y < 253;
  }
  expect(fits).toBe(true);
  expect(bodyIndices.every(index => index < bodyVertices.length / 7)).toBe(true);
  expect(bodyDrawRanges.reduce((sum, region) => sum + region.count, 0)).toBe(bodyIndices.length);
});

it.each(["front", "back"] as const)("keeps percentages and selected materials aligned on the %s", side => {
  const degrees = side === "front" ? 0 : 180;
  for (const muscle of faceMuscles[side]) {
    const props = { degrees, side, shares: new Map([[muscle, 0.125]]), selected: null };
    const [model, overlay] = Figure(props).props.children;
    const [selected] = Figure({ ...props, selected: muscle }).props.children;
    const index = bodyRegions.indexOf(muscle);
    const marker = overlay.props.children.at(-1).find((entry: { key: string }) => entry.key === muscle);
    expect(marker.props.children[1].props.children).toBe(percentLabel(0.125));
    expect(bodyDrawRanges[index].count).toBeGreaterThan(0);
    expect(model.props.colors[index]).not.toBe(workoutColors.forest);
    expect(selected.props.colors[index]).toBe(workoutColors.forest);
  }
});
