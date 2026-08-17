/**
 * Discovery Home — Adnazo Discovery Mobile (Phase 17.2)
 *
 * Landing screen for the Discovery feature. Shows a search bar, trending
 * categories, and a link to the recovery flow. Backed by the typed
 * discovery API client (mobile-app/src/api/discovery.ts).
 */
import React, { useEffect, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator
} from 'react-native';
import { useThemedStyles } from '../theme/useThemeColors';
import branding from '../config/branding';
import SearchBar from '../components/SearchBar';
import { MainStackParamList } from '../types';
import { getDiscoveryTrending } from '../api/discovery';

type Nav = NativeStackNavigationProp<MainStackParamList, 'DiscoverySearchResults'>;

export default function DiscoveryHomeScreen() {
  const navigation = useNavigation<Nav>();
  const styles = useThemedStyles((colors) => StyleSheet.create({
    container: { flex: 1, padding: 16, backgroundColor: colors.backgroundSecondary },
    brand: { fontSize: 14, color: colors.primary, fontWeight: '600', marginBottom: 8 },
    title: { fontSize: 24, fontWeight: '800', color: colors.textPrimary, marginBottom: 4 },
    subtitle: { fontSize: 14, color: colors.textSecondary, marginBottom: 16 },
    sectionTitle: { fontSize: 18, fontWeight: '700', color: colors.textPrimary, marginTop: 8, marginBottom: 8 },
    trendingRow: {
      backgroundColor: colors.card,
      borderRadius: 8,
      padding: 12,
      marginBottom: 8,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center'
    },
    trendingName: { fontSize: 15, color: colors.textPrimary, fontWeight: '600' },
    trendingCount: { fontSize: 12, color: colors.primary },
    recoveryCard: {
      backgroundColor: colors.primaryLight,
      borderRadius: 8,
      padding: 16,
      marginTop: 12,
      alignItems: 'center'
    },
    recoveryText: { color: colors.primary, fontSize: 16, fontWeight: '700' },
    empty: { textAlign: 'center', color: colors.textSecondary, marginTop: 24 },
    loader: { marginTop: 20 }
  }));

  const [query, setQuery] = useState('');
  const [trending, setTrending] = useState<Array<{ category: string; count: number }>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getDiscoveryTrending(10)
      .then((res) => {
        if (res.success) setTrending(res.trending);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <View style={styles.container} testID="discovery-home-screen">
      <Text style={styles.brand}>{branding.appName} Discovery</Text>
      <Text style={styles.title}>Find any ad</Text>
      <Text style={styles.subtitle}>
        Search the unified ad index from Adnazo, Meta, and Google.
      </Text>

      <SearchBar
        value={query}
        onChangeText={setQuery}
        onSubmit={() => {
          const trimmed = query.trim();
          if (trimmed) navigation.navigate('DiscoverySearchResults', { query: trimmed });
        }}
      />

      <TouchableOpacity
        style={styles.recoveryCard}
        onPress={() => navigation.navigate('AdRecovery')}
        testID="recovery-link"
        accessibilityRole="button"
      >
        <Text style={styles.recoveryText}>Ad Recovery — Arabic & English NLU</Text>
      </TouchableOpacity>

      <Text style={styles.sectionTitle}>Trending categories</Text>
      {loading ? (
        <ActivityIndicator style={styles.loader} testID="trending-loader" />
      ) : (
        <FlatList
          data={trending}
          keyExtractor={(item) => item.category}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.trendingRow}
              onPress={() => navigation.navigate('DiscoverySearchResults', { query: item.category })}
              testID={`trending-${item.category}`}
            >
              <Text style={styles.trendingName}>{item.category}</Text>
              <Text style={styles.trendingCount}>{item.count} ads</Text>
            </TouchableOpacity>
          )}
          ListEmptyComponent={<Text style={styles.empty}>No trending data yet</Text>}
        />
      )}
    </View>
  );
}