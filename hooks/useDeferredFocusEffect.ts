import { useFocusEffect } from "expo-router";
import { useNavigation, type ParamListBase } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useCallback, type EffectCallback } from "react";

/** Keep refreshes and their state updates out of an active navigation gesture. */
export function useDeferredFocusEffect(effect: EffectCallback) {
  const navigation = useNavigation<NativeStackNavigationProp<ParamListBase>>();
  useFocusEffect(useCallback(() => {
    let active = true;
    let started = false;
    let cleanup: ReturnType<EffectCallback>;
    const run = () => {
      if (!active || started) return;
      started = true;
      cleanup = effect();
    };
    // Initial/tab focus may have no native stack transition event. In that case
    // allow the native default transition window before refreshing cached UI.
    const timer = setTimeout(run, 600);
    const offStart = navigation.addListener("transitionStart", () => {
      clearTimeout(timer);
    });
    const offEnd = navigation.addListener("transitionEnd", ({ data }) => {
      if (!data.closing) {
        clearTimeout(timer);
        run();
      }
    });
    return () => {
      active = false;
      clearTimeout(timer);
      offStart();
      offEnd();
      cleanup?.();
    };
  }, [effect, navigation]));
}
