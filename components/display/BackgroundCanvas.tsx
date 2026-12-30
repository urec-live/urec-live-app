import { BackgroundArt } from '@/components/display/BackgroundArt';
import { useDisplay } from '@/contexts/DisplayContext';
import { LinearGradient } from 'expo-linear-gradient';
import React, { createContext, useContext, useLayoutEffect, useRef, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

const CanvasContext = createContext<{
  frame: React.RefObject<View | null>;
  width: number;
  height: number;
} | null>(null);

/** All artwork is cropped from this measured canvas, including the safe areas. */
export function BackgroundCanvas({ children }: { children: React.ReactNode }) {
  const frame = useRef<View>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  return <View ref={frame} collapsable={false} style={styles.fill} onLayout={({ nativeEvent: { layout } }) => {
    setSize(previous => previous.width === layout.width && previous.height === layout.height
      ? previous : { width: layout.width, height: layout.height });
  }}>
    <CanvasContext.Provider value={{ frame, ...size }}>
      <CanvasArtwork style={StyleSheet.absoluteFill} />
      {children}
    </CanvasContext.Provider>
  </View>;
}

/** Layout coordinates deliberately exclude navigation and panel animation transforms. */
export function CanvasArtwork({ style }: { style?: StyleProp<ViewStyle> }) {
  const canvas = useContext(CanvasContext);
  const frame = useRef<View>(null);
  const [origin, setOrigin] = useState({ x: 0, y: 0 });
  const { colors, preferences, dark } = useDisplay();
  const canvasFrame = canvas?.frame;
  const measure = () => {
    if (canvasFrame?.current) {
      frame.current?.measureLayout(canvasFrame.current, (x, y) => {
        setOrigin(previous => previous.x === x && previous.y === y ? previous : { x, y });
      }, () => {});
    }
  };
  useLayoutEffect(measure, [canvasFrame, canvas?.width, canvas?.height]);
  return <View ref={frame} collapsable={false} onLayout={measure} pointerEvents="none"
    accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={[styles.clip, style]}>
    {canvas && <LinearGradient colors={colors.canvasGradient} locations={[0, 0.48, 1]}
      start={{ x: 0, y: 0 }} end={{ x: 0.85, y: 1 }}
      style={{ position: 'absolute', width: canvas.width, height: canvas.height, left: -origin.x, top: -origin.y }}>
      <BackgroundArt pattern={preferences.background} color={colors.green} dark={dark} />
    </LinearGradient>}
  </View>;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  clip: { ...StyleSheet.absoluteFillObject, overflow: 'hidden' },
});
