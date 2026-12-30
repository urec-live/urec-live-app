import { BackgroundArt } from '@/components/display/BackgroundArt';
import { useDisplay } from '@/contexts/DisplayContext';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';

/** Crop the shared screen canvas instead of restarting its artwork inside each panel. */
export function PanelBackdrop({ style }: { style?: StyleProp<ViewStyle> }) {
  const { colors, preferences, dark } = useDisplay();
  const { width, height } = useWindowDimensions();
  const frame = useRef<View>(null);
  const [origin, setOrigin] = useState({ x: 0, y: 0 });

  return (
    <View ref={frame} onLayout={() => {
      frame.current?.measureInWindow((x, y) => {
        setOrigin(previous => previous.x === x && previous.y === y ? previous : { x, y });
      });
    }} pointerEvents="none" accessible={false} accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants" style={[styles.clip, style]}>
      <LinearGradient colors={colors.canvasGradient} locations={[0, 0.48, 1]}
        start={{ x: 0, y: 0 }} end={{ x: 0.85, y: 1 }}
        style={{ position: 'absolute', width, height, left: -origin.x, top: -origin.y }}>
        <BackgroundArt pattern={preferences.background} color={colors.green} dark={dark} />
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { ...StyleSheet.absoluteFillObject, borderRadius: 18, overflow: 'hidden' },
});
