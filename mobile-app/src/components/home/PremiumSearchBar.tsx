import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useThemeMode } from '../../theme/useThemeColors';
import { getHomeTheme, HOME_LAYOUT, shadowStyle } from './homeLayout';

const S = HOME_LAYOUT.search;
const G = HOME_LAYOUT.glass.search;

type Props = {
  onPress?: () => void;
  onFilterPress?: () => void;
  placeholder?: string;
};

export default function PremiumSearchBar({
  onPress,
  onFilterPress,
  placeholder = 'ابحث عن إعلان، منتج، أو خدمة...',
}: Props) {
  const { isDark } = useThemeMode();
  const theme = getHomeTheme(isDark);
  const sh = shadowStyle(isDark);

  const styles = StyleSheet.create({
    wrap: {
      marginTop: S.marginTop,
      paddingHorizontal: S.marginH,
    },
    bar: {
      flexDirection: 'row-reverse',
      alignItems: 'center',
      height: S.height,
      backgroundColor: theme.colors.glass,
      borderRadius: S.radius,
      paddingHorizontal: S.padding,
      borderWidth: G.borderWidth,
      borderColor: theme.colors.glassBorder,
      ...sh,
    },
    filterBtn: {
      width: S.filter.size,
      height: S.filter.size,
      borderRadius: S.filter.radius,
      backgroundColor: theme.colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    filterIcon: { color: theme.colors.card, fontSize: S.filter.iconSize, fontWeight: '700' },
    inputArea: {
      flex: 1,
      flexDirection: 'row-reverse',
      alignItems: 'center',
      gap: S.iconGap,
      paddingHorizontal: S.iconGap,
    },
    searchIcon: { fontSize: S.searchIcon.size, opacity: S.searchIcon.opacity },
    placeholder: {
      flex: 1,
      fontSize: S.placeholder.size,
      fontWeight: S.placeholder.weight,
      color: theme.colors.textSecondary,
      textAlign: 'right',
      writingDirection: 'rtl',
    },
  });

  return (
    <View style={styles.wrap}>
      <TouchableOpacity style={styles.bar} onPress={onPress} activeOpacity={0.96}>
        <TouchableOpacity style={styles.filterBtn} onPress={onFilterPress} activeOpacity={0.88}>
          <Text style={styles.filterIcon}>☰</Text>
        </TouchableOpacity>
        <View style={styles.inputArea}>
          <Text style={styles.searchIcon}>🔍</Text>
          <Text style={styles.placeholder} numberOfLines={1}>
            {placeholder}
          </Text>
        </View>
      </TouchableOpacity>
    </View>
  );
}
