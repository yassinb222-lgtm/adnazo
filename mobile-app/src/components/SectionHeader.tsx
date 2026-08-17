import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useThemedStyles } from '../theme/useThemeColors';

interface Props {
  title: string;
}

export default function SectionHeader({ title }: Props) {
  const styles = useThemedStyles((c) => StyleSheet.create({
    container: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8 },
    title: { fontSize: 18, fontWeight: '700', color: c.textPrimary }
  }));

  return (
    <View style={styles.container} testID={`section-${title}`}>
      <Text style={styles.title}>{title}</Text>
    </View>
  );
}
