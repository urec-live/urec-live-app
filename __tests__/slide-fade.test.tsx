import { act, render, screen } from "@testing-library/react-native";
import { Animated, StyleSheet } from "react-native";
import type { StackCardInterpolationProps } from "@react-navigation/stack";
import { slideFadeCardStyleInterpolator, slideFadeTransition } from "../components/navigation/slide-fade";

function setup(covered = false) {
  const progress = new Animated.Value(covered ? 1 : 0);
  const nextProgress = new Animated.Value(0);
  const props = {
    current: { progress }, next: covered ? { progress: nextProgress } : undefined,
    inverted: new Animated.Value(1), layouts: { screen: { width: 400, height: 850 } },
  } as unknown as StackCardInterpolationProps;
  const style = slideFadeCardStyleInterpolator(props).cardStyle;
  render(<Animated.View testID="card" style={style} />);
  const values = () => StyleSheet.flatten(screen.getByTestId("card").props.style);
  return { progress, nextProgress, values };
}

it("uses one progress for fade and slide on entry, exit, and cancelled swipes", () => {
  const { progress, values } = setup();
  const opening: number[] = [];
  const closing: number[] = [];
  for (const p of [0, 0.25, 0.5, 0.75, 1]) {
    act(() => progress.setValue(p));
    opening.push(values().opacity as number);
  }
  expect(opening).toEqual([0, 0.25, 0.5, 0.75, 1]);
  for (const p of [1, 0.75, 0.5, 0.25, 0]) {
    act(() => progress.setValue(p));
    closing.push(values().opacity as number);
  }
  expect(closing).toEqual([...opening].reverse());
  act(() => progress.setValue(0.5));
  expect(values().transform).toEqual([{ translateX: 12 }]);
  expect(values().opacity).toBe(0.5);
  act(() => progress.setValue(1));
  expect(values().opacity).toBe(1);
  expect(values().transform).toEqual([{ translateX: 0 }]);
  expect(slideFadeTransition.transitionSpec?.open).toBe(slideFadeTransition.transitionSpec?.close);
});

it("swipes back on iOS only, so Android's carousels can be swiped", () => {
  expect(slideFadeTransition.gestureEnabled).toBe(true);

  jest.isolateModules(() => {
    jest.requireActual("react-native").Platform.OS = "android";
    expect(jest.requireActual("../components/navigation/slide-fade").slideFadeTransition.gestureEnabled).toBe(false);
  });
});

it("keeps the underlying card opaque during the page transition", () => {
  const { nextProgress, values } = setup(true);
  for (const p of [0, 0.5, 1]) {
    act(() => nextProgress.setValue(p));
    expect(values().opacity).toBe(1);
  }
  expect(values().transform).toEqual([{ translateX: -6 }]);
});
