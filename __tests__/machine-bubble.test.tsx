import { fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";
import { StyleSheet } from "react-native";
import MachineBubble from "@/components/equipment/MachineBubble";
import { BACKEND_ORIGIN } from "@/services/networkConfig";

jest.mock("@expo/vector-icons", () => ({ MaterialCommunityIcons: () => null }));
jest.mock("expo-image", () => {
  const { View } = require("react-native");
  return { Image: (p: object) => <View {...p} testID="photo" /> };
});

const press = {
  id: 7,
  code: "M7",
  name: "Leg Press #2",
  status: "No live status",
  exercise: "Leg Press",
  exerciseNames: ["Calf Raise", "Leg Press", "Single-leg Press", "Sumo Press", "Wide Press"],
  muscleGroups: ["Calves", "Quads"],
};
const base = { machine: press, width: 340, maxHeight: 220, badgeRadius: 22, onClose: jest.fn(), onView: jest.fn() };

it("shows the machine's name, muscle groups and first exercises, and its two buttons work", () => {
  render(<MachineBubble {...base} />);
  for (const text of ["Leg Press #2", "Calves", "Quads"]) expect(screen.getByText(text)).toBeTruthy();
  expect(screen.getByText(/Calf Raise, Leg Press, Single-leg Press\s+\+2 more/)).toBeTruthy();
  expect(screen.queryByText("Out of order")).toBeNull();
  expect(screen.queryByText(/report/i)).toBeNull();
  fireEvent.press(screen.getByLabelText("Close"));
  expect(base.onClose).toHaveBeenCalledTimes(1);
  fireEvent.press(screen.getByText("View equipment"));
  expect(base.onView).toHaveBeenCalledTimes(1);
});

it("never lets the card outgrow its height, and packs it tighter on a small phone", () => {
  const card = () => StyleSheet.flatten(screen.getByTestId("machine-bubble").props.style);
  const lines = () => screen.getByText("Leg Press #2").props.numberOfLines;
  render(<MachineBubble {...base} />);
  expect(card().maxHeight).toBe(220);
  expect(lines()).toBe(2);
  screen.rerender(<MachineBubble {...base} maxHeight={100} />);
  expect(card().maxHeight).toBe(100);
  expect(lines()).toBe(1);
  expect(screen.getByText("View equipment")).toBeTruthy();
});

it("shows a drawing until staff add a picture, and again if the picture doesn't load", () => {
  render(<MachineBubble {...base} />);
  expect(screen.getByLabelText("Drawing of a leg machine")).toBeTruthy();
  expect(screen.queryByTestId("photo")).toBeNull();

  const imageUrl = "/api/machines/7/photo?v=1";
  screen.rerender(<MachineBubble {...base} machine={{ ...press, imageUrl }} />);
  expect(screen.getByTestId("photo").props.source).toEqual({ uri: `${BACKEND_ORIGIN}${imageUrl}` });
  expect(screen.queryByLabelText("Drawing of a leg machine")).toBeNull();
  fireEvent(screen.getByTestId("photo"), "error");
  expect(screen.queryByTestId("photo")).toBeNull();
  expect(screen.getByLabelText("Drawing of a leg machine")).toBeTruthy();

  // A new upload has a new address and gets its own try; old seed pictures only hold a name label.
  screen.rerender(<MachineBubble {...base} machine={{ ...press, imageUrl: "/api/machines/7/photo?v=2" }} />);
  expect(screen.getByTestId("photo")).toBeTruthy();
  screen.rerender(<MachineBubble {...base} machine={{ ...press, imageUrl: "https://via.placeholder.com/300?text=Leg" }} />);
  expect(screen.queryByTestId("photo")).toBeNull();
});

it("says when a machine is out of order, and copes without muscle groups or exercises", () => {
  render(
    <MachineBubble
      {...base}
      machine={{ id: 8, code: "M8", name: "Accessory Storage", status: "Out of Order", exercise: "" }}
    />,
  );
  expect(screen.getByText("Out of order")).toBeTruthy();
  expect(screen.getByText("Storage")).toBeTruthy(); // what it is, in place of muscle groups
  expect(screen.getByText("View equipment")).toBeTruthy();
});
