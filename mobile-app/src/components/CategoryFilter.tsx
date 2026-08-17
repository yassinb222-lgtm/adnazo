import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { useThemedStyles } from '../theme/useThemeColors';

interface Props {
  categories: string[];
  selected: string | null;
  onSelect: (category: string | null) => void;
}

export default function CategoryFilter({ categories, selected, onSelect }: Props) {
  const styles = useThemedStyles((c) => StyleSheet.create({
    container: { paddingHorizontal: 12, marginBottom: 8 },
    chip: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 20,
      backgroundColor: c.backgroundSecondary,
      marginRight: 8
    },
    chipActive: { backgroundColor: c.primary },
    chipText: { fontSize: 13, color: c.textSecondary },
    chipTextActive: { color: c.white, fontWeight: '600' }
  }));

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.container}
      testID="category-filter"
    >
      <FilterChip label="All" active={!selected} onPress={() => onSelect(null)} styles={styles} />
      {categories.map((cat) => (
        <FilterChip
          key={cat}
          label={cat}
          active={selected === cat}
          onPress={() => onSelect(cat)}
          styles={styles}
        />
      ))}
    </ScrollView>
  );
}

function FilterChip({
  label,
  active,
  onPress,
  styles
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  styles: ReturnType<typeof StyleSheet.create>;
}) {
  return (
    <TouchableOpacity
      style={[styles.chip, active && styles.chipActive]}
      onPress={onPress}
      testID={`filter-${label}`}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </TouchableOpacity>
  );
}
