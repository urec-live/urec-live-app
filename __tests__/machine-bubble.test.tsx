import { fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";
import { StyleSheet } from "react-native";
import { SvgXml } from "react-native-svg";
import MachineBubble from "@/components/equipment/MachineBubble";
import { contrastRatio, createDisplayColors, DEFAULT_DISPLAY, ORIGINAL_ACCENT } from "@/constants/displayTheme";
import { PICTURE_BACKGROUND, wrapPicture } from "@/constants/equipmentPictures";
import { DisplayContext } from "@/contexts/DisplayContext";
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

it("draws the type of machine it is", () => {
  const drawing = () => screen.UNSAFE_getByType(SvgXml).props.xml;
  render(<MachineBubble {...base} />);
  expect(screen.getByLabelText("Drawing of a leg press")).toBeTruthy();
  expect(drawing()).toBe(wrapPicture("leg press"));
  screen.rerender(<MachineBubble {...base} machine={{ ...press, name: "EGYM Leg Press" }} />);
  expect(screen.getByLabelText("Drawing of a leg press with a screen")).toBeTruthy();
  expect(drawing()).toBe(wrapPicture("leg press with a screen"));
});

it("shows a drawing until staff add a picture, and again if the picture doesn't load", () => {
  render(<MachineBubble {...base} />);
  expect(screen.getByLabelText("Drawing of a leg press")).toBeTruthy();
  expect(screen.queryByTestId("photo")).toBeNull();

  const imageUrl = "/api/machines/7/photo?v=1";
  screen.rerender(<MachineBubble {...base} machine={{ ...press, imageUrl }} />);
  expect(screen.getByTestId("photo").props.source).toEqual({ uri: `${BACKEND_ORIGIN}${imageUrl}` });
  expect(screen.queryByLabelText("Drawing of a leg press")).toBeNull();
  fireEvent(screen.getByTestId("photo"), "error");
  expect(screen.queryByTestId("photo")).toBeNull();
  expect(screen.getByLabelText("Drawing of a leg press")).toBeTruthy();

  // A new upload has a new address and gets its own try; old seed pictures only hold a name label.
  screen.rerender(<MachineBubble {...base} machine={{ ...press, imageUrl: "/api/machines/7/photo?v=2" }} />);
  expect(screen.getByTestId("photo")).toBeTruthy();
  screen.rerender(<MachineBubble {...base} machine={{ ...press, imageUrl: "https://via.placeholder.com/300?text=Leg" }} />);
  expect(screen.queryByTestId("photo")).toBeNull();
});

it.each([
  ["light", ORIGINAL_ACCENT, false],
  ["dark", ORIGINAL_ACCENT, true],
  ["a custom accent", "#2D63FF", false],
  ["a pale custom accent", "#FFE600", false],
  ["a custom accent in the dark", "#7A1FA2", true],
])("is readable in %s, on a picture background that never changes", (_, accent, dark) => {
  const colors = createDisplayColors(accent, dark);
  render(
    <DisplayContext.Provider
      value={{
        preferences: DEFAULT_DISPLAY, colors, dark, ready: true, saveError: false,
        updatePreferences: jest.fn(), resetPreferences: jest.fn(), gymAccent: null,
      }}
    >
      <MachineBubble {...base} machine={{ ...press, status: "Out of Order" }} />
    </DisplayContext.Provider>,
  );
  const card = StyleSheet.flatten(screen.getByTestId("machine-bubble").props.style).backgroundColor;
  const button = StyleSheet.flatten(screen.getByRole("button", { name: "View equipment" }).props.style).backgroundColor;
  expect(card).toBe(colors.paper);
  for (const [text, background] of [
    ["Leg Press #2", card],
    ["Out of order", card],
    [/Calf Raise, Leg Press/, card],
    [/\+2 more/, card],
    ["Quads", colors.pale],
    ["View equipment", button],
  ] as const) {
    // The innermost match: "+2 more" sits inside the list of exercises.
    const { color } = StyleSheet.flatten(screen.getAllByText(text).at(-1)!.props.style);
    expect([text, contrastRatio(color as string, background as string) >= 4.5]).toEqual([text, true]);
  }
  expect(screen.getByTestId("machine-picture")).toHaveStyle({ backgroundColor: PICTURE_BACKGROUND });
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
