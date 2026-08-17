import React, { useState } from 'react';
import { useThemedStyles } from '../theme/useThemeColors';
import { View, Text, StyleSheet, TextInput, FlatList, TouchableOpacity } from 'react-native';
import branding from '../config/branding';

interface Suggestion {
  text: string;
  source?: string;
}

interface Props {
  suggestions?: Suggestion[];
  recentSearches?: { query: string }[];
  onSearch?: (query: string) => void;
  onSuggestionPress?: (text: string) => void;
}

export default function AdvancedSearchScreen({
  suggestions = [],
  recentSearches = [],
  onSearch,
  onSuggestionPress
}: Props) {
  const styles = useThemedStyles((colors) => StyleSheet.create({
    container: { flex: 1, padding: 16, backgroundColor: colors.backgroundSecondary },
    brand: { fontSize: 14, color: colors.primary, fontWeight: '600', marginBottom: 8 },
    input: { backgroundColor: colors.card, borderRadius: 10, padding: 14, fontSize: 16, marginBottom: 12 },
    section: { fontSize: 14, fontWeight: '600', color: colors.textSecondary, marginVertical: 8 },
    suggestion: { padding: 10, fontSize: 15, color: colors.textPrimary },
    recent: { padding: 8, fontSize: 14, color: colors.primary },
    empty: { color: colors.textSecondary, padding: 8 }
  }));


  const [query, setQuery] = useState('');

  return (
    <View style={styles.container} testID="advanced-search-screen">
      <Text style={styles.brand}>{branding.appName}</Text>
      <TextInput
        style={styles.input}
        placeholder="Search ads, stores, categories..."
        value={query}
        onChangeText={setQuery}
        onSubmitEditing={() => onSearch?.(query)}
        testID="search-input"
        accessibilityLabel="Search input"
      />
      <Text style={styles.section}>Suggestions</Text>
      <FlatList
        data={suggestions}
        keyExtractor={(item, i) => `${item.text}-${i}`}
        renderItem={({ item }) => (
          <TouchableOpacity onPress={() => onSuggestionPress?.(item.text)} testID={`suggestion-${item.text}`}>
            <Text style={styles.suggestion}>{item.text}</Text>
          </TouchableOpacity>
        )}
        ListEmptyComponent={<Text style={styles.empty}>Type to see suggestions</Text>}
      />
      {recentSearches.length > 0 ? (
        <>
          <Text style={styles.section}>Recent</Text>
          {recentSearches.map((r, i) => (
            <TouchableOpacity key={i} onPress={() => onSuggestionPress?.(r.query)}>
              <Text style={styles.recent}>{r.query}</Text>
            </TouchableOpacity>
          ))}
        </>
      ) : null}
    </View>
  );
}
