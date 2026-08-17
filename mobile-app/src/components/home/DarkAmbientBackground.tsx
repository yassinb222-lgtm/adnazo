import React from 'react';
import { View, StyleSheet, Dimensions } from 'react-native';
import { useThemeMode } from '../../theme/useThemeColors';
import { AMBIENT_COLORS, getPalette } from '../../theme/designSystem';
import { HOME_LAYOUT } from './homeLayout';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
const A = HOME_LAYOUT.ambient;

export default function DarkAmbientBackground() {
  const { isDark } = useThemeMode();
  if (!isDark) return null;

  return (
    <>
      <View style={[styles.base, { backgroundColor: getPalette(true).background }]} pointerEvents="none" />
      <View
        style={[
          styles.orb,
          {
            top: A.purpleOrbTop.top,
            right: A.purpleOrbTop.right,
            width: A.purpleOrbTop.size,
            height: A.purpleOrbTop.size,
            borderRadius: A.purpleOrbTop.size / 2,
            backgroundColor: AMBIENT_COLORS.purple,
            opacity: A.purpleOrbTop.opacity,
          },
        ]}
        pointerEvents="none"
      />
      <View
        style={[
          styles.orb,
          {
            top: SCREEN_HEIGHT * A.blueOrbMid.topRatio,
            left: A.blueOrbMid.left,
            width: A.blueOrbMid.size,
            height: A.blueOrbMid.size,
            borderRadius: A.blueOrbMid.size / 2,
            backgroundColor: AMBIENT_COLORS.blue,
            opacity: A.blueOrbMid.opacity,
          },
        ]}
        pointerEvents="none"
      />
      <View
        style={[
          styles.orb,
          {
            bottom: A.purpleOrbBottom.bottom,
            right: A.purpleOrbBottom.right,
            width: A.purpleOrbBottom.size,
            height: A.purpleOrbBottom.size,
            borderRadius: A.purpleOrbBottom.size / 2,
            backgroundColor: AMBIENT_COLORS.purpleSoft,
            opacity: A.purpleOrbBottom.opacity,
          },
        ]}
        pointerEvents="none"
      />
    </>
  );
}

const styles = StyleSheet.create({
  base: { ...StyleSheet.absoluteFillObject },
  orb: { position: 'absolute' },
});
