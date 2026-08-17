import React from 'react';
import { useThemedStyles } from '../theme/useThemeColors';
import { View, Text, StyleSheet, FlatList } from 'react-native';
import branding from '../config/branding';

interface Result {
  id: number;
  title: string;
  searchScore?: number;
  rankingScore?: number;
}

interface Props {
  query?: string;
  results?: Result[];
  total?: number;
}

export default function SearchResultsScreen({ query = '', results = [], total = 0 }: Props) {
  const styles = useThemedStyles((colors) => StyleSheet.create({
    container: { flex: 1, padding: 16, backgroundColor: colors.backgroundSecondary },
    brand: { fontSize: 14, color: colors.primary, fontWeight: '600' },
    query: { fontSize: 18, fontWeight: '700', marginVertical: 8 },
    count: { fontSize: 13, color: colors.textSecondary, marginBottom: 12 },
    row: { backgroundColor: colors.card, borderRadius: 8, padding: 12, marginBottom: 8 },
    title: { fontSize: 16, fontWeight: '600' },
    score: { fontSize: 12, color: colors.primary, marginTop: 4 },
    empty: { textAlign: 'center', color: colors.textSecondary, marginTop: 40 }
  }));


  return (
    <View style={styles.container} testID="search-results-screen">
      <Text style={styles.brand}>{branding.appName}</Text>
      <Text style={styles.query}>Results for "{query}"</Text>
      <Text style={styles.count}>{total} found</Text>
      <FlatList
        data={results}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => (
          <View style={styles.row} testID={`result-${item.id}`}>
            <Text style={styles.title}>{item.title}</Text>
            {item.rankingScore != null ? (
              <Text style={styles.score}>Score: {item.rankingScore.toFixed(2)}</Text>
            ) : null}
          </View>
        )}
        ListEmptyComponent={<Text style={styles.empty}>No results</Text>}
      />
    </View>
  );
}
