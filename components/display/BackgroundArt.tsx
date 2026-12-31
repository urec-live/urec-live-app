import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, Path, Polygon, RadialGradient, Stop } from 'react-native-svg';
import { BackgroundPattern } from '@/constants/displayTheme';

/** Static, non-interactive artwork shared by the canvas and settings previews. */
export function BackgroundArt({ pattern, color, dark, preview = false }: {
  pattern: BackgroundPattern; color: string; dark: boolean; preview?: boolean;
}) {
  if (pattern === 'none') return null;
  return <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={StyleSheet.absoluteFill}>
    <Svg width="100%" height="100%" viewBox="0 0 400 850" preserveAspectRatio="xMidYMid slice">
      <Defs><RadialGradient id="haze"><Stop offset="0" stopColor={color} stopOpacity="0.7" />
        <Stop offset="1" stopColor={color} stopOpacity="0" /></RadialGradient></Defs>
      <G opacity={preview ? 0.24 : dark ? 0.085 : 0.065}>
        {pattern === 'soft' && <G fill={color}>
          <Path d="M280 -40 C420 -30 470 180 340 240 C230 290 170 190 210 100 C230 50 200 -30 280 -40Z" />
          <Ellipse cx="12" cy="600" rx="130" ry="180" transform="rotate(-30 12 600)" />
          <Circle cx="360" cy="820" r="110" />
        </G>}
        {pattern === 'geometry' && <G stroke={color} strokeWidth="2" fill="none">
          <Polygon points="260,-30 450,80 360,255 170,145" />
          <Polygon points="280,0 420,85 350,220 210,135" />
          <Circle cx="-10" cy="520" r="120" /><Circle cx="-10" cy="520" r="95" />
          <Path d="M270 710 L410 570 L550 710 L410 850Z M290 710 L410 590" />
        </G>}
        {pattern === 'stars' && <G>
          <Circle cx="320" cy="130" r="170" fill="url(#haze)" />
          <Circle cx="50" cy="650" r="160" fill="url(#haze)" />
          <G fill={color}>{[[310,120,17],[65,300,10],[340,470,12],[95,660,20],[260,790,9],[180,60,7]].map(([x,y,r], i) =>
            <Path key={i} d={`M${x} ${y-r} Q${x+2} ${y-2} ${x+r} ${y} Q${x+2} ${y+2} ${x} ${y+r} Q${x-2} ${y+2} ${x-r} ${y} Q${x-2} ${y-2} ${x} ${y-r}Z`} />)}</G>
        </G>}
        {pattern === 'petals' && <G fill={color}>
          {[0,72,144,216,288].map(angle => <Ellipse key={angle} cx="340" cy="95" rx="38" ry="100" transform={`rotate(${angle} 340 185)`} />)}
          {[0,72,144,216,288].map(angle => <Ellipse key={angle} cx="15" cy="640" rx="32" ry="85" transform={`rotate(${angle} 15 715)`} />)}
        </G>}
        {pattern === 'contours' && <G fill="none" stroke={color} strokeWidth="1.5">
          {[0,1,2,3,4,5].map(i => <Path key={i} d={`M${220+i*22} -20 C${120+i*22} 160 ${440+i*22} 170 ${320+i*22} 340 S${150+i*22} 520 ${300+i*22} 600 S${410+i*22} 800 ${260+i*22} 900`} />)}
        </G>}
      </G>
    </Svg>
  </View>;
}
