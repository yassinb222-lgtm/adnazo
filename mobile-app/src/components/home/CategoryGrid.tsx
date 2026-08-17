import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, Animated } from 'react-native';
import { useThemeMode } from '../../theme/useThemeColors';
import CategoryFilledIcon from './CategoryFilledIcon';
import { usePressScale } from './usePressScale';
import { CATEGORY_COLORS, getPalette } from '../../theme/designSystem';
import { getHomeTheme, HOME_LAYOUT, shadowStyle } from './homeLayout';

const C = HOME_LAYOUT.categories;
const A = HOME_LAYOUT.animation;

export type HomeCategory = (typeof HOME_LAYOUT.categories.items)[number];

export const HOME_CATEGORIES = HOME_LAYOUT.categories.items;

type Props = {
  onCategoryPress?: (category: HomeCategory) => void;
};

export default function CategoryGrid({ onCategoryPress }: Props) {
  const { isDark } = useThemeMode();
  const theme = getHomeTheme(isDark);
  const sh = shadowStyle(isDark, 3);

  const styles = StyleSheet.create({
    section: { marginTop: C.marginTop },
    sectionTitle: {
      fontSize: C.sectionTitle.size,
      fontWeight: C.sectionTitle.weight,
      color: theme.colors.text,
      textAlign: 'right',
      writingDirection: 'rtl',
      paddingHorizontal: HOME_LAYOUT.screenPaddingH,
      marginBottom: C.sectionTitle.marginBottom,
    },
    scroll: { paddingHorizontal: HOME_LAYOUT.screenPaddingH - C.card.gap / 2 },
    card: {
      width: C.itemWidth,
      marginHorizontal: C.card.gap / 2,
      alignItems: 'center',
    },
    iconBox: {
      width: C.card.size,
      height: C.card.size,
      borderRadius: C.card.radius,
      alignItems: 'center',
      justifyContent: 'center',
      ...sh,
    },
    label: {
      fontSize: C.label.size,
      fontWeight: C.label.weight,
      color: theme.colors.text,
      textAlign: 'center',
      writingDirection: 'rtl',
      marginTop: C.label.marginTop,
    },
  });

  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{C.sectionTitle.text}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {HOME_CATEGORIES.map((cat) => (
          <CategoryCard
            key={cat.id}
            category={cat}
            onPress={() => onCategoryPress?.(cat)}
            styles={styles}
            isDark={isDark}
          />
        ))}
      </ScrollView>
    </View>
  );
}

function CategoryCard({
  category,
  onPress,
  styles,
  isDark,
}: {
  category: HomeCategory;
  onPress: () => void;
  styles: ReturnType<typeof StyleSheet.create>;
  isDark: boolean;
}) {
  const bg = CATEGORY_COLORS[category.colorKey];
  const { scale, pressIn, pressOut } = usePressScale(A.categoryPressScale, A.categoryPressDuration);

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <TouchableOpacity style={styles.card} onPress={onPress} onPressIn={pressIn} onPressOut={pressOut} activeOpacity={1}>
        <View
          style={[
            styles.iconBox,
            {
              backgroundColor: bg,
              borderWidth: isDark ? HOME_LAYOUT.glass.headerIcon.borderWidth : 0,
              borderColor: isDark ? getPalette(true).glassBorder : 'transparent',
            },
          ]}
        >
          <CategoryFilledIcon categoryId={category.id} />
        </View>
        <Text style={styles.label}>{category.label}</Text>
      </TouchableOpacity>
    </Animated.View>
  );
}
