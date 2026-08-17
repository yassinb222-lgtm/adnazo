/**
 * Ad Recovery — Adnazo Discovery Mobile (Phase 17.2 / Phase 5)
 *
 * Natural-language recovery backed by POST /api/discovery/recover (Meilisearch + NLU).
 */
import React, { useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useThemedStyles } from '../theme/useThemeColors';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  ActivityIndicator
} from 'react-native';
import branding from '../config/branding';
import { DiscoveryAd, recoverAd } from '../api/discovery';
import { MainStackParamList } from '../types';

interface RankedAd {
  ad: Partial<DiscoveryAd>;
  score: number;
  reasons: string[];
}

const ARABIC_EXAMPLES = [
  'اعلان سيارة شاهدته الأسبوع الماضي',
  'اعلان هاتف سامسونج',
  'اعلان عقار في الرباط'
];

const EN_EXAMPLES = [
  'red jacket Casablanca women fashion',
  'Samsung phone ad Rabat',
  'real estate ad last week'
];

type Nav = NativeStackNavigationProp<MainStackParamList, 'DiscoverySearchResults'>;

export default function AdRecoveryScreen() {
  const navigation = useNavigation<Nav>();
  const styles = useThemedStyles((colors) => StyleSheet.create({
    container: { flex: 1, padding: 16, backgroundColor: colors.backgroundSecondary },
    brand: { fontSize: 14, color: colors.primary, fontWeight: '600', marginBottom: 8 },
    title: { fontSize: 20, fontWeight: '700', color: colors.textPrimary, marginBottom: 4 },
    subtitle: { fontSize: 13, color: colors.textSecondary, marginBottom: 12 },
    exampleRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
    exampleChip: {
      backgroundColor: colors.card,
      borderRadius: 16,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderWidth: 1,
      borderColor: colors.border
    },
    exampleText: { fontSize: 12, color: colors.textSecondary },
    input: {
      minHeight: 80,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      padding: 12,
      fontSize: 15,
      backgroundColor: colors.card,
      textAlignVertical: 'top'
    },
    button: {
      backgroundColor: colors.primary,
      borderRadius: 8,
      padding: 14,
      alignItems: 'center',
      marginTop: 12
    },
    buttonText: { color: colors.white, fontWeight: '700', fontSize: 15 },
    resultRow: {
      backgroundColor: colors.card,
      borderRadius: 8,
      padding: 12,
      marginBottom: 8
    },
    resultTitle: { fontSize: 15, fontWeight: '600', color: colors.textPrimary },
    resultMeta: { fontSize: 12, color: colors.textSecondary, marginTop: 4 },
    providerBadge: { fontSize: 11, color: colors.primary, marginTop: 4, fontWeight: '600' },
    score: { fontSize: 12, color: colors.primary, marginTop: 4, fontWeight: '600' },
    empty: { textAlign: 'center', color: colors.textSecondary, marginTop: 32 },
    loader: { marginTop: 20 }
  }));

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<RankedAd[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runRecovery = async (text?: string) => {
    const trimmed = (text ?? query).trim();
    if (!trimmed) return;
    setQuery(trimmed);
    setLoading(true);
    setError(null);
    try {
      const res = await recoverAd({ query: trimmed, limit: 20 });
      setResults((res.results || []) as RankedAd[]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Recovery request failed');
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  const openResult = (item: RankedAd) => {
    if (item.ad?.id) {
      navigation.navigate('DiscoverySearchResults', {
        adId: item.ad.id,
        query: item.ad.ad_title || query
      });
      return;
    }
    navigation.navigate('DiscoverySearchResults', {
      query: item.ad?.ad_title || item.ad?.advertiser_name || query,
      provider: item.ad?.source_platform
    });
  };

  return (
    <View style={styles.container} testID="ad-recovery-screen">
      <Text style={styles.brand}>{branding.appName} Recovery</Text>
      <Text style={styles.title}>Describe the ad you saw</Text>
      <Text style={styles.subtitle}>
        Arabic or English — we parse intent and search legally imported ads.
      </Text>

      <View style={styles.exampleRow}>
        {[...ARABIC_EXAMPLES, ...EN_EXAMPLES].map((ex) => (
          <TouchableOpacity
            key={ex}
            style={styles.exampleChip}
            onPress={() => runRecovery(ex)}
            testID={`recovery-example-${ex.slice(0, 8)}`}
          >
            <Text style={styles.exampleText}>{ex}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <TextInput
        style={styles.input}
        value={query}
        onChangeText={setQuery}
        placeholder="e.g. اعلان هاتف سامسونج / Samsung phone ad Rabat..."
        placeholderTextColor="#999"
        multiline
        testID="recovery-input"
      />

      <TouchableOpacity
        style={styles.button}
        onPress={() => runRecovery()}
        disabled={loading}
        testID="recovery-submit"
      >
        <Text style={styles.buttonText}>{loading ? 'Recovering...' : 'Recover'}</Text>
      </TouchableOpacity>

      {loading ? (
        <ActivityIndicator style={styles.loader} testID="recovery-loader" />
      ) : (
        <FlatList
          data={results}
          keyExtractor={(item, idx) => `${item.ad?.external_id || item.ad?.id || idx}`}
          style={{ marginTop: 16 }}
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.resultRow} onPress={() => openResult(item)}>
              <Text style={styles.resultTitle}>{item.ad?.ad_title || 'Untitled ad'}</Text>
              <Text style={styles.resultMeta}>
                {[item.ad?.advertiser_name, item.ad?.category, item.ad?.city, item.ad?.country]
                  .filter(Boolean)
                  .join(' · ') || 'No metadata'}
              </Text>
              {item.ad?.source_platform ? (
                <Text style={styles.providerBadge}>Provider: {item.ad.source_platform}</Text>
              ) : null}
              <Text style={styles.score}>Score: {item.score?.toFixed(2) ?? 'N/A'}</Text>
            </TouchableOpacity>
          )}
          ListEmptyComponent={
            error ? (
              <Text style={styles.empty}>Error: {error}</Text>
            ) : (
              <Text style={styles.empty}>No results yet — describe an ad to recover</Text>
            )
          }
        />
      )}
    </View>
  );
}
