import React, { useCallback, useState } from 'react';
import { View, Text, TextInput, Alert } from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useNavigation } from '@react-navigation/native';
import { createSavedSearch, deleteSavedSearch, listSavedSearches, SavedSearch } from '../api/saved-searches';
import { useThemeMode } from '../theme/useThemeColors';
import { getPalette } from '../theme/designSystem';
import { Typography } from '../theme/typography';
import ScreenState from '../components/ScreenState';
import { Button } from '../components/ui';
import { listScreenStyles } from '../theme/listStyles';
import { useAsyncLoad } from '../hooks/useAsyncLoad';
import { MainStackParamList } from '../types';

export default function SavedSearchesScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<MainStackParamList>>();
  const { isDark } = useThemeMode();
  const palette = getPalette(isDark);
  const styles = listScreenStyles(palette);
  const [name, setName] = useState('');
  const [query, setQuery] = useState('');
  const loader = useCallback(() => listSavedSearches(), []);
  const { data: items, loading, error, reload } = useAsyncLoad(loader, [] as SavedSearch[]);

  return (
    <View style={styles.container} testID="saved-searches-screen">
      <TextInput style={styles.input} placeholder="Name" value={name} onChangeText={setName} placeholderTextColor={palette.textSecondary} />
      <TextInput style={styles.input} placeholder="Query" value={query} onChangeText={setQuery} placeholderTextColor={palette.textSecondary} />
      <Button
        label="Save search"
        rtl={false}
        onPress={async () => {
          if (!name.trim() || !query.trim()) return;
          try {
            await createSavedSearch(name.trim(), query.trim());
            setName(''); setQuery('');
            reload();
          } catch (err) {
            Alert.alert('Saved search', err instanceof Error ? err.message : 'Could not save');
          }
        }}
      />
      <ScreenState
        loading={loading}
        error={error}
        empty={!loading && items.length === 0}
        emptyTitle="No saved searches"
        emptyDescription="Save a search to reuse it later."
        onRetry={reload}
      >
        {items.map((item) => (
          <View key={item.id} style={styles.row}>
            <Text style={Typography.body(palette.text, false)}>{item.name || item.query}</Text>
            <Text style={Typography.caption(palette.textSecondary, false)}>{item.query}</Text>
            <View style={styles.actions}>
              <Button label="Search" variant="secondary" rtl={false} onPress={() => navigation.navigate('SearchResults', { query: item.query })} />
              <Button label="Delete" variant="danger" rtl={false} onPress={async () => { await deleteSavedSearch(item.id); reload(); }} />
            </View>
          </View>
        ))}
      </ScreenState>
    </View>
  );
}
