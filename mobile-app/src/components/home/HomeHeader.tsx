import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useThemeMode } from '../../theme/useThemeColors';
import { getHomeTheme, HOME_LAYOUT, shadowStyle } from './homeLayout';

const H = HOME_LAYOUT.header;
const G = HOME_LAYOUT.glass.headerIcon;

type Props = {
  onNotificationsPress?: () => void;
};

export default function HomeHeader({ onNotificationsPress }: Props) {
  const insets = useSafeAreaInsets();
  const { isDark, toggleTheme } = useThemeMode();
  const theme = getHomeTheme(isDark);
  const sh = shadowStyle(isDark);

  const styles = StyleSheet.create({
    wrap: {
      paddingTop: insets.top + H.paddingTop,
      paddingHorizontal: H.paddingH,
      minHeight: insets.top + H.height,
      backgroundColor: 'transparent',
    },
    row: {
      flexDirection: 'row-reverse',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: H.height - H.paddingTop,
    },
    titleBlock: { flex: 1, alignItems: 'flex-end' },
    title: {
      fontSize: H.title.size,
      fontWeight: H.title.weight,
      lineHeight: H.title.lineHeight,
      color: theme.colors.text,
      textAlign: 'right',
      writingDirection: 'rtl',
    },
    subtitle: {
      marginTop: H.subtitle.marginTop,
      fontSize: H.subtitle.size,
      fontWeight: H.subtitle.weight,
      color: theme.colors.textSecondary,
      opacity: H.subtitle.opacity,
      textAlign: 'right',
      writingDirection: 'rtl',
    },
    actions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: H.actions.gap,
    },
    iconBtn: {
      width: H.actions.size,
      height: H.actions.size,
      borderRadius: H.actions.radius,
      backgroundColor: theme.colors.glass,
      borderWidth: G.borderWidth,
      borderColor: theme.colors.glassBorder,
      alignItems: 'center',
      justifyContent: 'center',
      ...sh,
    },
    bell: { fontSize: H.actions.iconBell },
    themeIcon: { fontSize: H.actions.iconTheme },
  });

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <View style={styles.titleBlock}>
          <Text style={styles.title}>{H.title.text}</Text>
          <Text style={styles.subtitle}>{H.subtitle.text}</Text>
        </View>
        <View style={styles.actions}>
          <TouchableOpacity style={styles.iconBtn} onPress={onNotificationsPress} accessibilityRole="button">
            <Text style={styles.bell}>🔔</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconBtn} onPress={toggleTheme} accessibilityRole="button">
            <Text style={styles.themeIcon}>{isDark ? '☀️' : '🌙'}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}
