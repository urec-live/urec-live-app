import { CanvasArtwork } from '@/components/display/BackgroundCanvas';
import React from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

/** Crop the root canvas without restarting artwork inside the panel. */
export function PanelBackdrop({ style }: { style?: StyleProp<ViewStyle> }) {
  return <CanvasArtwork style={[styles.clip, style]} />;
}

const styles = StyleSheet.create({
  clip: { borderRadius: 18 },
});
