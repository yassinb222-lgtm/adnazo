import React, { useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Animated } from 'react-native';
import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useThemeMode } from '../../theme/useThemeColors';
import { SHADOW } from '../../theme/designSystem';
import { getHomeTheme, HOME_LAYOUT, shadowStyle } from './homeLayout';

const T = HOME_LAYOUT.tabBar;
const A = HOME_LAYOUT.animation;
const G = HOME_LAYOUT.glass.tabBar;

function TabItem({
  focused,
  isDark,
  tab,
  onPress,
  styles,
  theme,
}: {
  focused: boolean;
  isDark: boolean;
  tab: (typeof T.tabs)[number];
  onPress: () => void;
  styles: ReturnType<typeof StyleSheet.create>;
  theme: ReturnType<typeof getHomeTheme>;
}) {
  const glow = useRef(new Animated.Value(focused ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(glow, {
      toValue: focused ? 1 : 0,
      duration: A.tabChangeDuration,
      useNativeDriver: false,
    }).start();
  }, [focused, glow]);

  const glowShadow = glow.interpolate({
    inputRange: [0, 1],
    outputRange: [0, isDark ? SHADOW.dark.opacity : SHADOW.light.opacity],
  });

  return (
    <TouchableOpacity style={styles.tab} onPress={onPress} accessibilityRole="button" activeOpacity={0.85}>
      <Animated.View
        style={[
          styles.tabGlow,
          {
            shadowOpacity: glowShadow,
            backgroundColor: focused ? `${theme.colors.primary}14` : 'transparent',
          },
        ]}
      >
        <Text style={styles.icon}>{tab.icon}</Text>
      </Animated.View>
      <Text
        style={[
          styles.label,
          { color: focused ? theme.colors.primary : theme.colors.inactive },
        ]}
      >
        {tab.label}
      </Text>
    </TouchableOpacity>
  );
}

export default function CustomTabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { isDark } = useThemeMode();
  const theme = getHomeTheme(isDark);
  const sh = shadowStyle(isDark);
  const centerScale = useRef(new Animated.Value(1)).current;
  const CS = T.center.shadow;

  const styles = StyleSheet.create({
    wrap: {
      position: 'absolute',
      left: T.marginH,
      right: T.marginH,
      bottom: Math.max(insets.bottom, 8),
      height: T.height,
      flexDirection: 'row-reverse',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      backgroundColor: theme.colors.glass,
      borderRadius: T.radius,
      paddingHorizontal: T.paddingH,
      borderWidth: G.borderWidth,
      borderColor: theme.colors.glassBorder,
      ...sh,
    },
    tab: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingBottom: T.paddingH,
    },
    tabGlow: {
      paddingHorizontal: T.paddingH * 2,
      paddingVertical: T.paddingH,
      borderRadius: T.radius / 2,
      shadowColor: theme.colors.primary,
      shadowOffset: { width: 0, height: 0 },
      shadowRadius: T.radius / 3,
      elevation: 0,
    },
    icon: { fontSize: T.icon.size, marginBottom: T.icon.marginBottom },
    label: { fontSize: T.label.size, fontWeight: T.label.weight, writingDirection: 'rtl' },
    centerTab: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
    centerOuter: { marginTop: T.center.lift, alignItems: 'center' },
    centerBtn: {
      width: T.center.size,
      height: T.center.size,
      borderRadius: T.center.radius,
      overflow: 'hidden',
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: T.center.border,
      borderColor: theme.colors.background,
      shadowColor: T.center.color,
      shadowOffset: { width: 0, height: CS.offsetY },
      shadowOpacity: CS.opacity,
      shadowRadius: CS.radius,
      elevation: CS.elevation,
    },
    gradientBase: { ...StyleSheet.absoluteFillObject, backgroundColor: T.center.gradientBase },
    gradientTop: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      height: '55%',
      backgroundColor: T.center.gradientTop,
      opacity: 0.95,
    },
    centerIcon: { color: T.center.iconColor, fontSize: T.center.iconSize, fontWeight: '300' as const, marginTop: -2 },
    centerLabel: { fontSize: T.label.size, fontWeight: T.label.weight, marginTop: T.paddingH },
  });

  return (
    <View style={styles.wrap}>
      {T.tabs.map((tab) => {
        const routeIndex = state.routes.findIndex((r) => r.name === tab.key);
        if (routeIndex < 0) return null;
        const focused = state.index === routeIndex;

        if (tab.isCenter) {
          return (
            <View key={tab.key} style={styles.centerTab}>
              <TouchableOpacity
                style={styles.centerOuter}
                onPressIn={() =>
                  Animated.timing(centerScale, {
                    toValue: A.centerPressScale,
                    duration: A.centerPressDuration,
                    useNativeDriver: true,
                  }).start()
                }
                onPressOut={() =>
                  Animated.timing(centerScale, {
                    toValue: 1,
                    duration: A.centerPressDuration,
                    useNativeDriver: true,
                  }).start()
                }
                onPress={() => navigation.navigate(tab.key)}
                accessibilityRole="button"
                activeOpacity={1}
              >
                <Animated.View style={[styles.centerBtn, { transform: [{ scale: centerScale }] }]}>
                  <View style={styles.gradientBase} />
                  <View style={styles.gradientTop} />
                  <Text style={styles.centerIcon}>{tab.icon}</Text>
                </Animated.View>
                <Text style={[styles.centerLabel, { color: focused ? theme.colors.primary : theme.colors.inactive }]}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            </View>
          );
        }

        return (
          <TabItem
            key={tab.key}
            tab={tab}
            focused={focused}
            isDark={isDark}
            onPress={() => navigation.navigate(tab.key)}
            styles={styles}
            theme={theme}
          />
        );
      })}
    </View>
  );
}
