import React, { useCallback, useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';

/** Mount only once restoration is complete; reveal the laid-out screen under the splash. */
export function StartupReveal({ children }: { children: React.ReactNode }) {
  const opacity = useRef(new Animated.Value(0)).current;
  const started = useRef(false);
  const mounted = useRef(true);
  const frame = useRef<number | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      opacity.stopAnimation();
    };
  }, [opacity]);

  const reveal = useCallback(async () => {
    if (started.current) return;
    started.current = true;
    const reduceMotion = await AccessibilityInfo.isReduceMotionEnabled().catch(() => false);
    if (!mounted.current) return;
    // Give the native navigation tree a frame to lay out before uncovering it.
    frame.current = requestAnimationFrame(() => {
      if (reduceMotion) opacity.setValue(1);
      void SplashScreen.hideAsync().catch(error => console.warn('Unable to hide splash screen', error));
      if (!reduceMotion) {
        Animated.timing(opacity, {
          toValue: 1,
          duration: 800,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }).start();
      }
    });
  }, [opacity]);

  return <Animated.View testID="startup-reveal" onLayout={reveal}
    style={[styles.fill, { opacity, transform: [{ translateY: opacity.interpolate({
      inputRange: [0, 1], outputRange: [6, 0],
    }) }] }]}>
    {children}
  </Animated.View>;
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
