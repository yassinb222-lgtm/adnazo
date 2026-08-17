/**
 * Discovery Search Results — Adnazo Discovery Mobile (Phase 17.2 / Phase 5)
 *
 * NLU-backed search with optional provider filter and ad detail view.
 */
import React, { useEffect, useState } from 'react';
import { useThemedStyles } from '../theme/useThemeColors';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity
} from 'react-native';
import branding from '../config/branding';
import { DiscoveryAd, getDiscoveryAdById, searchDiscovery } from '../api/discovery';

interface Props {
  route: { params?: { query?: string; keyword?: string; provider?: string; adId?: number } };
}

export default function DiscoverySearchResultsScreen({ route }: Props) {
  const query = route?.params?.query || route?.params?.keyword || '';
  const provider = route?.params?.provider;
  const adId = route?.params?.adId;
  const styles = useThemedStyles((colors) => StyleSheet.create({
    container: { flex: 1, padding: 16, backgroundColor: colors.backgroundSecondary },
    brand: { fontSize: 14, color: colors.primary, fontWeight: '600', marginBottom: 8 },
    title: { fontSize: 18, fontWeight: '700', color: colors.textPrimary, marginBottom: 4 },
    count: { fontSize: 13, color: colors.textSecondary, marginBottom: 16 },
    detailCard: {
      backgroundColor: colors.primaryLight,
      borderRadius: 8,
      padding: 14,
      marginBottom: 16
    },
    detailTitle: { fontSize: 16, fontWeight: '700', color: colors.textPrimary },
    detailMeta: { fontSize: 13, color: colors.textSecondary, marginTop: 6 },
    row: {
      backgroundColor: colors.card,
      borderRadius: 8,
      padding: 12,
      marginBottom: 8
    },
    adTitle: { fontSize: 15, fontWeight: '600', color: colors.textPrimary },
    advertiser: { fontSize: 13, color: colors.primary, marginTop: 2 },
    meta: { fontSize: 12, color: colors.textSecondary, marginTop: 4 },
    badge: { fontSize: 11, color: colors.primary, marginTop: 6 },
    empty: { textAlign: 'center', color: colors.textSecondary, marginTop: 40 },
    error: { textAlign: 'center', color: colors.textSecondary, marginTop: 16 },
    loader: { marginTop: 24 }
  }));

  const [rows, setRows] = useState<DiscoveryAd[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [focusedAd, setFocusedAd] = useState<DiscoveryAd | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      setFocusedAd(null);

      if (adId) {
        try {
          const res = await getDiscoveryAdById(adId);
          if (!cancelled && res.success && res.ad) {
            setFocusedAd(res.ad);
            setRows([res.ad]);
            setTotal(1);
          }
        } catch (e) {
          if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load ad');
        } finally {
          if (!cancelled) setLoading(false);
        }
        return;
      }

      if (!query) {
        setError('No query provided');
        setLoading(false);
        return;
      }

      searchDiscovery({
        keyword: query,
        limit: 50,
        nlu: true,
        discovery: true,
        provider: provider || undefined
      })
        .then((res) => {
          if (!cancelled) {
            setRows(res.rows || []);
            setTotal(res.total || 0);
          }
        })
        .catch((e) => {
          if (!cancelled) setError(e instanceof Error ? e.message : 'Search failed');
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }

    load();
    return () => { cancelled = true; };
  }, [query, provider, adId]);

  return (
    <View style={styles.container} testID="discovery-results-screen">
      <Text style={styles.brand}>{branding.appName} Discovery</Text>
      <Text style={styles.title}>
        {adId ? 'Ad detail' : `Results for "${query}"`}
      </Text>
      <Text style={styles.count}>
        {total} found{provider ? ` · provider: ${provider}` : ''}
      </Text>

      {focusedAd ? (
        <View style={styles.detailCard} testID="discovery-ad-detail">
          <Text style={styles.detailTitle}>{focusedAd.ad_title || 'Untitled'}</Text>
          <Text style={styles.detailMeta}>
            {[focusedAd.advertiser_name, focusedAd.category, focusedAd.city, focusedAd.country]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          <Text style={styles.badge}>
            Source: {focusedAd.source_platform} · {focusedAd.attribution}
          </Text>
          {focusedAd.ad_description ? (
            <Text style={[styles.detailMeta, { marginTop: 8 }]}>{focusedAd.ad_description}</Text>
          ) : null}
        </View>
      ) : null}

      {loading ? (
        <ActivityIndicator style={styles.loader} testID="discovery-results-loader" />
      ) : (
        <FlatList
          data={adId ? [] : rows}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.row} testID={`discovery-result-${item.id}`}>
              <Text style={styles.adTitle}>{item.ad_title || 'Untitled'}</Text>
              {item.advertiser_name ? (
                <Text style={styles.advertiser}>{item.advertiser_name}</Text>
              ) : null}
              <Text style={styles.meta}>
                {[item.category, item.city, item.country, item.publication_date]
                  .filter(Boolean)
                  .join(' · ') || 'No location metadata'}
              </Text>
              <Text style={styles.badge}>
                Source: {item.source_platform} · {item.attribution}
              </Text>
            </TouchableOpacity>
          )}
          ListEmptyComponent={
            error ? (
              <Text style={styles.error}>Error: {error}</Text>
            ) : adId ? null : (
              <Text style={styles.empty}>No ads found for "{query}"</Text>
            )
          }
        />
      )}
    </View>
  );
}
