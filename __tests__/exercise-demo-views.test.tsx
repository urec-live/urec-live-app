import { act, fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";

import ExerciseDemoViews from "@/components/exercise/ExerciseDemoViews";
import type { ExerciseDemo } from "@/services/exerciseAPI";
import { BACKEND_ORIGIN } from "@/services/networkConfig";

// expo-image as a plain view that keeps its props and exposes the animation controls
const mockStart = jest.fn(() => Promise.resolve());
const mockStop = jest.fn(() => Promise.resolve());
const mockPrefetch = jest.fn((_urls: string[]) => Promise.resolve(true));
jest.mock("expo-image", () => {
  const { Component, createElement } = jest.requireActual("react");
  const { View } = jest.requireActual("react-native");
  class Image extends Component<Record<string, unknown>> {
    static prefetch = (urls: string[]) => mockPrefetch(urls);
    startAnimating = mockStart;
    stopAnimating = mockStop;
    render() {
      return createElement(View, this.props);
    }
  }
  return { Image };
});

// What the screen does when it gains focus, and when it loses it
let mockFocus: (() => void | (() => void)) | undefined;
jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  return {
    useFocusEffect: (effect: () => void | (() => void)) => {
      mockFocus = effect;
      useEffect(effect, [effect]);
    },
  };
});

let mockReduceMotion = false;
jest.mock("react-native-reanimated", () => ({ useReducedMotion: () => mockReduceMotion }));
jest.mock("@expo/vector-icons", () => ({ MaterialCommunityIcons: () => null }));

const path = (file: string) => `/api/exercise-demos/barbell-back-squat/${file}.webp`;
const url = (file: string) => `${BACKEND_ORIGIN}${path(file)}`;
const demo: ExerciseDemo = {
  lead: "side",
  loopMs: 7000,
  views: ["Front", "Side", "Back"].map(label => ({
    view: label.toLowerCase(),
    label,
    url: path(`${label.toLowerCase()}-loop`),
    posterUrl: path(`${label.toLowerCase()}-still`),
  })),
};

const show = (props: Partial<React.ComponentProps<typeof ExerciseDemoViews>> = {}) =>
  <ExerciseDemoViews demo={demo} name="Squat" {...props} />;
const loops = () => screen.queryAllByTestId("demo-loop").map(image => image.props.source.uri);
const stills = () => screen.queryAllByTestId("demo-still").map(image => image.props.source.uri);
const waiting = () => screen.queryAllByTestId("demo-still-waiting").map(image => image.props.source.uri);
const tab = (label: string) => screen.getByRole("tab", { name: `${label} view` });
const button = (name: string) => screen.queryByRole("button", { name });

describe("3D exercise demo", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockReduceMotion = false;
  });

  it("opens playing on the view that shows the movement best, over its still picture", () => {
    render(show());

    expect(loops()).toEqual([url("side-loop")]);
    expect(stills()).toEqual([url("side-still")]);
    expect(screen.getByTestId("demo-loop").props.autoplay).toBe(true);
    expect(tab("Side")).toBeSelected();
    expect(screen.getByLabelText("Squat demonstration, side view")).toBeTruthy();
    expect(screen.getByText("Side view")).toBeTruthy();
  });

  it("opens on the first view when the best one isn't among them", () => {
    render(show({ demo: { ...demo, lead: "top" } }));

    expect(loops()).toEqual([url("front-loop")]);
    expect(tab("Front")).toBeSelected();
  });

  it("fetches the other views once this one plays, and only once", () => {
    render(show());
    expect(mockPrefetch).not.toHaveBeenCalled();
    expect(waiting()).toEqual([]);

    fireEvent(screen.getByTestId("demo-loop"), "load");
    expect(mockPrefetch).toHaveBeenCalledWith([url("front-loop"), url("back-loop")]);
    // Their stills are ready under the loop, so a tap shows the new view at once
    expect(waiting()).toEqual([url("front-still"), url("back-still")]);
    expect(stills()).toEqual([url("side-still")]);

    fireEvent.press(tab("Front"));
    expect(stills()).toEqual([url("front-still")]);
    expect(waiting()).toEqual([url("side-still"), url("back-still")]);
    fireEvent(screen.getByTestId("demo-loop"), "load");
    expect(mockPrefetch).toHaveBeenCalledTimes(1);
  });

  it("switches views by tapping, one loop at a time", () => {
    render(show());

    fireEvent.press(tab("Front"));
    expect(loops()).toEqual([url("front-loop")]);
    expect(stills()).toEqual([url("front-still")]);
    expect(tab("Front")).toBeSelected();
    expect(tab("Side")).not.toBeSelected();
    expect(screen.getByText("Front view")).toBeTruthy();

    fireEvent.press(tab("Back"));
    expect(loops()).toEqual([url("back-loop")]);
  });

  it("freezes on the pose when paused and plays again", () => {
    render(show());

    fireEvent.press(button("Pause demonstration")!);
    expect(mockStop).toHaveBeenCalledTimes(1);
    expect(loops()).toEqual([url("side-loop")]);
    expect(button("Pause demonstration")).toBeNull();

    // Tapping the view it's on leaves the pose alone
    fireEvent.press(tab("Side"));
    expect(loops()).toEqual([url("side-loop")]);

    fireEvent.press(button("Play demonstration")!);
    expect(mockStart).toHaveBeenCalledTimes(1);
    expect(button("Pause demonstration")).toBeTruthy();
  });

  it("doesn't start by itself when it was paused while loading", () => {
    render(show());
    fireEvent.press(button("Pause demonstration")!);

    expect(screen.getByTestId("demo-loop").props.autoplay).toBe(false);
  });

  it("stays paused on another view, showing its still", () => {
    render(show());
    fireEvent.press(button("Pause demonstration")!);

    fireEvent.press(tab("Front"));
    expect(loops()).toEqual([]);
    expect(stills()).toEqual([url("front-still")]);

    fireEvent.press(button("Play demonstration")!);
    expect(loops()).toEqual([url("front-loop")]);
    expect(screen.getByTestId("demo-loop").props.autoplay).toBe(true);
    expect(mockStart).not.toHaveBeenCalled();
  });

  it("starts paused, without loading a loop, when the phone reduces motion", () => {
    mockReduceMotion = true;
    render(show());
    expect(loops()).toEqual([]);
    expect(stills()).toEqual([url("side-still")]);

    fireEvent.press(tab("Front"));
    expect(loops()).toEqual([]);

    fireEvent.press(button("Play demonstration")!);
    expect(loops()).toEqual([url("front-loop")]);
  });

  // ── In a carousel ─────────────────────────────────────────────────────────

  it("plays only on the slide on screen and keeps the chosen view", () => {
    render(show());
    fireEvent(screen.getByTestId("demo-loop"), "load");
    fireEvent.press(tab("Front"));

    screen.rerender(show({ slidesAway: 1 }));
    expect(loops()).toEqual([]);
    expect(stills()).toEqual([url("front-still")]);
    expect(waiting()).toEqual([]);

    screen.rerender(show({ slidesAway: 2 }));
    expect(loops()).toEqual([]);
    expect(stills()).toEqual([]);

    screen.rerender(show({ slidesAway: 0 }));
    expect(loops()).toEqual([url("front-loop")]);
  });

  it("comes back to the still when it was paused on the slide", () => {
    render(show());
    fireEvent.press(button("Pause demonstration")!);

    screen.rerender(show({ slidesAway: 1 }));
    screen.rerender(show({ slidesAway: 0 }));

    expect(loops()).toEqual([]);
    expect(stills()).toEqual([url("side-still")]);
    expect(button("Play demonstration")).toBeTruthy();
  });

  it("stops while another screen covers it", () => {
    render(show());

    let blur: void | (() => void);
    act(() => { blur = mockFocus!(); });
    act(() => { if (blur) blur(); });
    expect(loops()).toEqual([]);
    expect(stills()).toEqual([url("side-still")]);

    act(() => { mockFocus!(); });
    expect(loops()).toEqual([url("side-loop")]);
  });

  // ── Without a connection ──────────────────────────────────────────────────

  it("shows the still and a retry for a view that fails, and the other views still work", () => {
    render(show());

    fireEvent(screen.getByTestId("demo-loop"), "error", { error: "404" });
    expect(loops()).toEqual([]);
    expect(stills()).toEqual([url("side-still")]);
    expect(button("Pause demonstration")).toBeNull();

    fireEvent.press(tab("Back"));
    expect(loops()).toEqual([url("back-loop")]);
    expect(button("Retry demonstration")).toBeNull();

    fireEvent.press(tab("Side"));
    expect(loops()).toEqual([]);
    fireEvent.press(button("Retry demonstration")!);
    expect(loops()).toEqual([url("side-loop")]);
    expect(button("Retry demonstration")).toBeNull();
  });

  it("offers a retry when nothing loads at all", () => {
    render(show());
    fireEvent(screen.getByTestId("demo-still"), "error", { error: "offline" });
    expect(button("Retry demonstration")).toBeNull();

    fireEvent(screen.getByTestId("demo-loop"), "error", { error: "offline" });
    expect(stills()).toEqual([]);

    fireEvent.press(button("Retry demonstration")!);
    expect(stills()).toEqual([url("side-still")]);
    expect(loops()).toEqual([url("side-loop")]);
  });

  it("offers a retry when a paused demo's still fails", () => {
    mockReduceMotion = true;
    render(show());

    fireEvent(screen.getByTestId("demo-still"), "error", { error: "offline" });

    expect(button("Play demonstration")).toBeNull();
    fireEvent.press(button("Retry demonstration")!);
    expect(stills()).toEqual([url("side-still")]);
  });
});
