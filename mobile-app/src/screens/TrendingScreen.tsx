import React from 'react';
import { useThemedStyles } from '../theme/useThemeColors';
import { View, Text, StyleSheet, FlatList } from 'react-native';
import branding from '../config/branding';

interface TrendingItem {
  query: string;
  today_count?: number;
  growth?: number;
}

interface Props {
  keywords?: TrendingItem[];
  categories?: { category: string; ad_count: number }[];
}

export default function TrendingScreen({ keywords = [], categories = [] }: Props) {
  const styles = useThemedStyles((colors) => StyleSheet.create({
    container: { flex: 1, padding: 16, backgroundColor: colors.backgroundSecondary },
    brand: { fontSize: 14, color: colors.primary, fontWeight: '600' },
    title: { fontSize: 22, fontWeight: '700', marginVertical: 12 },
    section: { fontSize: 16, fontWeight: '600', marginTop: 12, marginBottom: 8 },
    row: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: colors.card, borderRadius: 8, padding: 12, marginBottom: 6 },
    query: { fontSize: 15, fontWeight: '600' },
    growth: { fontSize: 13, color: colors.success },
    cat: { fontSize: 14, color: colors.textSecondary, marginBottom: 4 },
    empty: { color: colors.textSecondary, padding: 8 }
  }));


  return (
    <View style={styles.container} testID="trending-screen">
      <Text style={styles.brand}>{branding.appName}</Text>
      <Text style={styles.title}>Trending Discovery</Text>
      <Text style={styles.section}>Hot Searches</Text>
      <FlatList
        data={keywords}
        keyExtractor={(item) => item.query}
        renderItem={({ item }) => (
          <View style={styles.row} testID={`trending-${item.query}`}>
            <Text style={styles.query}>{item.query}</Text>
            {item.growth != null ? <Text style={styles.growth}>+{item.growth}</Text> : null}
          </View>
        )}
        ListEmptyComponent={<Text style={styles.empty}>No trending data yet</Text>}
      />
      {categories.length > 0 ? (
        <>
          <Text style={styles.section}>Trending Categories</Text>
          {categories.map((c, i) => (
            <Text key={i} style={styles.cat}>{c.category} ({c.ad_count})</Text>
          ))}
        </>
      ) : null}
    </View>
  );
}
