import React, { useState, useCallback, useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { searchAds, getCategories, getCountries } from '../api/search';
import { useRefreshControl } from '../hooks/useRefreshControl';
import { useThemeMode } from '../theme/useThemeColors';
import { getPalette, SPACING, RADIUS } from '../theme/designSystem';
import { Typography } from '../theme/typography';
import { Ad, MainStackParamList, SearchFilters } from '../types';
import SearchBar from '../components/SearchBar';
import CategoryFilter from '../components/CategoryFilter';
import AdCard from '../components/AdCard';
import EmptyState from '../components/EmptyState';
import AppFlashList from '../components/AppFlashList';
import NetworkErrorBanner from '../components/NetworkErrorBanner';
import { Skeleton } from '../components/ui/Skeleton';
import { sanitizeSearchQuery } from '../utils/validators';
import { APP_CONFIG, SEARCH_HUB_ROUTES } from '../utils/constants';
import { measureScreenRender, recordSearchLatency, startMeasure, endMeasure } from '../utils/performanceMetrics';

const SEARCH_ROUTE_LABELS: Record<(typeof SEARCH_HUB_ROUTES)[number], string> = {
  AdvancedSearch: 'Advanced',
  SearchResults: 'Results',
  Nearby: 'Nearby',
  Trending: 'Trending',
  SmartSearch: 'Smart Search',
  SavedSearches: 'Saved',
};

const AD_CARD_ESTIMATED_HEIGHT = SPACING.xxxl * 5 + SPACING.sm;

export default function SearchScreen() {
  const { isDark } = useThemeMode();
  const palette = getPalette(isDark);
  const navigation = useNavigation<NativeStackNavigationProp<MainStackParamList>>();
  const [query, setQuery] = useState('');
  const [ads, setAds] = useState<Ad[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [countries, setCountries] = useState<string[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedCountry, setSelectedCountry] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const loadingMoreRef = useRef(false);

  useEffect(() => {
    const end = measureScreenRender('Search');
    return end;
  }, []);

  useEffect(() => {
    Promise.all([
      getCategories().then((c) => setCategories(c.map((x) => x.name))),
      getCountries().then((c) => setCountries(c.map((x) => x.name))),
    ])
      .catch(() => {})
      .finally(() => setInitialLoading(false));
  }, []);

  const buildFilters = useCallback((): SearchFilters => {
    const filters: SearchFilters = {};
    if (selectedCategory) filters.category = selectedCategory;
    if (selectedCountry) filters.country = selectedCountry;
    return filters;
  }, [selectedCategory, selectedCountry]);

  const performSearch = useCallback(
    async (reset = true) => {
      const q = sanitizeSearchQuery(query);
      if (!q) return;

      const nextPage = reset ? 1 : page + 1;
      if (reset) {
        setIsLoading(true);
        setError(null);
      } else {
        setIsLoadingMore(true);
        loadingMoreRef.current = true;
      }

      startMeasure('search.request');
      try {
        const filters = buildFilters();
        const result = await searchAds(q, filters, nextPage, APP_CONFIG.DEFAULT_PAGE_SIZE);
        const latency = endMeasure('search.request');
        recordSearchLatency(q, latency, result.ads.length);

        setAds(reset ? result.ads : (prev) => [...prev, ...result.ads]);
        setTotal(result.adsTotal ?? result.total);
        setHasMore(Boolean(result.hasMore ?? result.ads.length >= APP_CONFIG.DEFAULT_PAGE_SIZE));
        setPage(nextPage);
      } catch (err) {
        endMeasure('search.request');
        const message = err instanceof Error ? err.message : 'Search failed';
        setError(message);
        if (reset) setAds([]);
      } finally {
        setIsLoading(false);
        setIsLoadingMore(false);
        loadingMoreRef.current = false;
      }
    },
    [query, buildFilters, page]
  );

  const refreshSearch = useCallback(async () => {
    if (sanitizeSearchQuery(query)) {
      await performSearch(true);
    }
  }, [query, performSearch]);

  const { refreshControl } = useRefreshControl(refreshSearch, isLoading);

  const loadMore = useCallback(() => {
    if (!isLoading && !isLoadingMore && !loadingMoreRef.current && hasMore && sanitizeSearchQuery(query)) {
      performSearch(false);
    }
  }, [isLoading, isLoadingMore, hasMore, query, performSearch]);

  const handleAdPress = useCallback(
    (ad: Ad) => navigation.navigate('AdDetails', { adId: ad.id }),
    [navigation]
  );

  const renderItem = useCallback(
    ({ item }: { item: Ad }) => <AdCard ad={item} onPress={handleAdPress} showFavorite />,
    [handleAdPress]
  );

  const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: palette.backgroundSecondary },
    countryRow: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: SPACING.sm, marginBottom: SPACING.xs },
    countryChip: {
      paddingHorizontal: SPACING.sm,
      paddingVertical: SPACING.xxs + 2,
      borderRadius: RADIUS.pill,
      backgroundColor: palette.backgroundSecondary,
      marginRight: SPACING.xxs + 2,
      marginBottom: SPACING.xxs + 2,
    },
    countryActive: { backgroundColor: palette.primaryLight },
    total: { ...Typography.bodySm(palette.textSecondary, false), paddingHorizontal: SPACING.md, marginBottom: SPACING.xs },
    hubRow: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: SPACING.sm, marginBottom: SPACING.xs },
    hubChip: {
      paddingHorizontal: SPACING.sm,
      paddingVertical: SPACING.xs,
      borderRadius: RADIUS.pill,
      backgroundColor: palette.card,
      marginRight: SPACING.xs,
      marginBottom: SPACING.xs,
      borderWidth: 1,
      borderColor: palette.border,
    },
    hubText: Typography.bodySm(palette.primary, false),
    list: { paddingHorizontal: SPACING.md, paddingBottom: SPACING.xl },
    loaderWrap: { padding: SPACING.md, gap: SPACING.sm },
  });

  if (initialLoading) {
    return (
      <View style={styles.container}>
        <View style={styles.loaderWrap}>
          <Skeleton height={SPACING.xxxl + SPACING.sm} radius={RADIUS.lg} />
          <Skeleton height={SPACING.xxxl * 4} radius={RADIUS.lg} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container} testID="search-screen">
      <SearchBar value={query} onChangeText={setQuery} onSubmit={() => performSearch(true)} />

      <View style={styles.hubRow} testID="search-hub-links">
        {SEARCH_HUB_ROUTES.map((route) => (
          <TouchableOpacity
            key={route}
            style={styles.hubChip}
            onPress={() => navigation.navigate(route as never)}
            testID={`search-nav-${route.toLowerCase()}`}
          >
            <Text style={styles.hubText}>{SEARCH_ROUTE_LABELS[route]}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <CategoryFilter categories={categories} selected={selectedCategory} onSelect={setSelectedCategory} />

      {countries.length > 0 && (
        <View style={styles.countryRow} testID="country-filter">
          {countries.slice(0, 5).map((country) => (
            <TouchableOpacity
              key={country}
              style={[styles.countryChip, selectedCountry === country && styles.countryActive]}
              onPress={() => setSelectedCountry(selectedCountry === country ? null : country)}
            >
              <Text style={Typography.caption(palette.textSecondary, false)}>{country}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {total > 0 && <Text style={styles.total} testID="search-total">{total} results</Text>}

      <AppFlashList
        data={ads}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderItem}
        refreshControl={refreshControl}
        onEndReached={loadMore}
        onEndReachedThreshold={0.4}
        ListHeaderComponent={
          error && !ads.length ? (
            <NetworkErrorBanner message={error} onRetry={() => performSearch(true)} />
          ) : null
        }
        ListEmptyComponent={
          !isLoading && !error ? (
            <EmptyState
              icon="🔍"
              title="ابحث عن إعلانات"
              description="أدخل كلمة مفتاحية للبدء"
              actionLabel="بحث متقدم"
              onAction={() => navigation.navigate('AdvancedSearch')}
            />
          ) : null
        }
        ListFooterComponent={
          isLoadingMore && ads.length > 0 ? (
            <Skeleton height={AD_CARD_ESTIMATED_HEIGHT} radius={RADIUS.lg} style={{ marginTop: SPACING.sm }} />
          ) : null
        }
        contentContainerStyle={styles.list}
      />
    </View>
  );
}
