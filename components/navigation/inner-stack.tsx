import { createStackNavigator, type StackNavigationEventMap, type StackNavigationOptions } from "@react-navigation/stack";
import type { ParamListBase, StackNavigationState } from "@react-navigation/native";
import { withLayoutContext } from "expo-router";
import { forwardRef, type ComponentProps } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";

const { Navigator } = createStackNavigator();
const RoutedStack = withLayoutContext<
  StackNavigationOptions,
  typeof Navigator,
  StackNavigationState<ParamListBase>,
  StackNavigationEventMap
>(Navigator);

/** Shared gesture host and retained closing cards for every tab's inner pages. */
export const InnerStack = Object.assign(
  forwardRef<unknown, ComponentProps<typeof RoutedStack>>(function InnerStack(props, ref) {
    return <GestureHandlerRootView style={{ flex: 1 }}>
      <RoutedStack detachInactiveScreens={false} {...props} ref={ref} />
    </GestureHandlerRootView>;
  }),
  { Screen: RoutedStack.Screen, Protected: RoutedStack.Protected },
);
