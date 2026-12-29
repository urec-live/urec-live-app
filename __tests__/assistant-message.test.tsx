import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import AssistantMessage from "@/components/assistant/AssistantMessage";
import { createEntityMatcher, type AssistantEntity } from "@/utils/assistantEntities";
import { assistantDisplayText } from "@/utils/assistantDisplayText";

it("hides internal evidence footers and their markers while preserving website citations and formatting", () => {
  expect(assistantDisplayText("Try **Bench Press**. [2] [3]\n[2] Exercise catalog (checked 2026-12-26T23:06:03Z)\n[3] Connected gym equipment (checked 2026-12-26T23:06:03Z)"))
    .toBe("Try **Bench Press**.");
  expect(assistantDisplayText("See the UREC hours [1]." )).toBe("See the UREC hours [1].");
});

it("hides passage markers and available labels while retaining admin warnings and links", () => {
  expect(assistantDisplayText("Matrix Chest Press (Available) [2.1]\nCable Station (Temporarily out of order) [2.4]"))
    .toBe("Matrix Chest Press\nCable Station (Temporarily out of order)");
  expect(assistantDisplayText("[Bench Press](urecliveapp:///exercise/4) uses 3 sets of 10."))
    .toBe("[Bench Press](urecliveapp:///exercise/4) uses 3 sets of 10.");
});

const entities: AssistantEntity[] = [
  { id: 3, kind: "exercise", name: "Dumbbell Bench Press", aliases: ["DB bench press"] },
  { id: 4, kind: "exercise", name: "Bench Press" },
  { id: 12, kind: "machine", name: "Cable Station" },
];

it("matches full names and aliases, prefers longer names, and avoids ambiguous or partial words", () => {
  const match = createEntityMatcher([...entities,
    { id: 13, kind: "machine", name: "Bench Press" },
  ]);
  expect(match("Dumbbell Bench Press, DB BENCH PRESS and Cable Station.").map(m => m.entity.id)).toEqual([3, 3, 12]);
  expect(match("Bench Press or Cable Stationary")).toEqual([]);
  expect(match("Cable Station")).toHaveLength(1);
  expect(match("Cable Station")).toHaveLength(1);
});

it("renders bold, italic, lists and code while linking exercises and equipment", () => {
  const explore = jest.fn();
  render(<AssistantMessage content={"### Try these\n\n**Dumbbell Bench Press** and *slow reps*.\n\n- Cable Station\n- `Bench Press`"}
    entities={entities} onExplore={explore} />);
  const bold = screen.getByText("Dumbbell Bench Press");
  // The link is nested inside Markdown's strong text, preserving its weight.
  expect(screen.UNSAFE_getAllByType(require("react-native").Text).some(node =>
    StyleSheet.flatten(node.props.style)?.fontWeight === "bold" ||
    StyleSheet.flatten(node.props.style)?.fontWeight === "700")).toBe(true);
  expect(screen.UNSAFE_getAllByType(require("react-native").Text).some(node =>
    StyleSheet.flatten(node.props.style)?.fontStyle === "italic")).toBe(true);
  fireEvent.press(bold);
  expect(explore).toHaveBeenLastCalledWith(entities[0]);
  fireEvent.press(screen.getByRole("link", { name: "Explore equipment: Cable Station" }));
  expect(explore).toHaveBeenLastCalledWith(entities[2]);
  expect(screen.queryByRole("link", { name: "Explore exercise: Bench Press" })).toBeNull();
  expect(screen.queryByText(/\*\*/)).toBeNull();
});

it("resolves a Markdown link label using the catalog instead of a model-invented destination", () => {
  const explore = jest.fn();
  render(<AssistantMessage content="[Dumbbell Bench Press](urecliveapp:///exercise/99999)"
    entities={entities} onExplore={explore} />);
  fireEvent.press(screen.getByRole("link", { name: "Explore exercise: Dumbbell Bench Press" }));
  expect(explore).toHaveBeenCalledWith(entities[0]);
});
