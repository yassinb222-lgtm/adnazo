import React, { useState } from 'react';
import { useThemedStyles } from '../theme/useThemeColors';
import { View, Text, StyleSheet, TextInput, FlatList, TouchableOpacity } from 'react-native';
import branding from '../config/branding';

interface Result {
  id: number;
  title: string;
  price?: number;
}

interface Props {
  onSearch?: (query: string) => Promise<Result[]>;
  suggestions?: string[];
}

export default function SmartSearchScreen({ onSearch, suggestions = ['iPhone', 'Laptop', 'Car', 'Apartment'] }: Props) {
  const styles = useThemedStyles((colors) => StyleSheet.create({
    container: { flex: 1, padding: 16, backgroundColor: colors.backgroundSecondary },
    brand: { fontSize: 14, color: colors.primary, fontWeight: '600' },
    input: { backgroundColor: colors.card, borderRadius: 10, padding: 14, fontSize: 16, marginVertical: 12 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
    chip: { backgroundColor: colors.primaryLight, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
    chipText: { color: colors.primary, fontSize: 13 },
    loading: { color: colors.textSecondary, marginBottom: 8 },
    row: { backgroundColor: colors.card, borderRadius: 8, padding: 12, marginBottom: 8, flexDirection: 'row', justifyContent: 'space-between' },
    rowTitle: { fontSize: 15, fontWeight: '500', flex: 1 },
    price: { color: colors.primary, fontWeight: '700' },
    empty: { textAlign: 'center', color: colors.textSecondary, marginTop: 40 }
  }));


  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Result[]>([]);
  const [loading, setLoading] = useState(false);

  const search = async (q: string) => {
    setQuery(q);
    setLoading(true);
    try {
      const r = onSearch ? await onSearch(q) : [];
      setResults(r);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container} testID="smart-search-screen">
      <Text style={styles.brand}>{branding.appName} AI Search</Text>
      <TextInput
        style={styles.input}
        value={query}
        onChangeText={setQuery}
        placeholder="Try: find phones under $500"
        onSubmitEditing={() => search(query)}
        testID="smart-search-input"
      />
      <View style={styles.chips}>
        {suggestions.map(s => (
          <TouchableOpacity key={s} style={styles.chip} onPress={() => search(s)} testID={`suggestion-${s}`}>
            <Text style={styles.chipText}>{s}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {loading ? <Text style={styles.loading}>Searching...</Text> : null}
      <FlatList
        data={results}
        keyExtractor={item => String(item.id)}
        renderItem={({ item }) => (
          <View style={styles.row}>
            <Text style={styles.rowTitle}>{item.title}</Text>
            {item.price != null ? <Text style={styles.price}>${item.price}</Text> : null}
          </View>
        )}
        ListEmptyComponent={query && !loading ? <Text style={styles.empty}>No results yet</Text> : null}
      />
    </View>
  );
}
