import React, { useEffect, useCallback, useMemo } from 'react';
import { ScrollView, StyleSheet, View, Text } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { CompositeNavigationProp } from '@react-navigation/native';
import { useAppDispatch, useAppSelector } from '../hooks/useStore';
import { fetchAllRecommendations } from '../store/recommendationsSlice';
import { useRefreshControl } from '../hooks/useRefreshControl';
import { MainStackParamList, MainTabParamList, Ad } from '../types';
import { useThemeMode } from '../theme/useThemeColors';
import { Typography } from '../theme/typography';
import HomeHeader from '../components/home/HomeHeader';
import PremiumSearchBar from '../components/home/PremiumSearchBar';
import CategoryGrid, { HomeCategory } from '../components/home/CategoryGrid';
import FeaturedAdCard from '../components/home/FeaturedAdCard';
import PremiumAdCard from '../components/home/PremiumAdCard';
import DarkAmbientBackground from '../components/home/DarkAmbientBackground';
import EmptyState from '../components/EmptyState';
import AppFlashList from '../components/AppFlashList';
import { HomeScreenSkeleton } from '../components/ui/Skeleton';
import { getHomeTheme, HOME_LAYOUT } from '../components/home/homeLayout';
import { measureScreenRender } from '../utils/performanceMetrics';

type HomeNav = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, 'Home'>,
  NativeStackNavigationProp<MainStackParamList>
>;

const L = HOME_LAYOUT.latest;

export default function HomeScreen() {
  const dispatch = useAppDispatch();
  const navigation = useNavigation<HomeNav>();
  const { isDark } = useThemeMode();
  const theme = getHomeTheme(isDark);
  const { personalized, trending, newAds, isLoading } = useAppSelector((s) => s.recommendations);

  const L = HOME_LAYOUT.latest;

  useEffect(() => {
    const end = measureScreenRender('Home');
    return end;
  }, []);

  const loadData = useCallback(() => {
    dispatch(fetchAllRecommendations());
  }, [dispatch]);

  const { refreshControl } = useRefreshControl(loadData, isLoading);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const featuredAds = useMemo(() => {
    const source = personalized.length ? personalized : trending;
    const featured = source.filter((a) => a.is_featured);
    if (featured.length) return featured.slice(0, 5);
    const fallback = source[0] || newAds[0];
    return fallback ? [fallback] : [];
  }, [personalized, trending, newAds]);

  const latestAds = useMemo(() => {
    const featuredIds = new Set(featuredAds.map((a) => a.id));
    const source = trending.length ? trending : (newAds.length ? newAds : personalized);
    return source.filter((ad) => !featuredIds.has(ad.id)).slice(0, 12);
  }, [trending, newAds, personalized, featuredAds]);

  const handleAdPress = useCallback(
    (ad: Ad) => navigation.navigate('AdDetails', { adId: ad.id }),
    [navigation]
  );
  const handleSearchPress = useCallback(() => navigation.navigate('Search'), [navigation]);
  const handleCategoryPress = useCallback(
    (_cat: HomeCategory) => navigation.navigate('Search'),
    [navigation]
  );

  const renderLatestItem = useCallback(
    ({ item, index }: { item: Ad; index: number }) => (
      <PremiumAdCard ad={item} index={index} onPress={handleAdPress} />
    ),
    [handleAdPress]
  );

  const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: theme.colors.background },
    section: { marginTop: L.marginTop },
    sectionTitle: {
      ...Typography.titleSm(theme.colors.text, true),
      textAlign: 'right',
      paddingHorizontal: HOME_LAYOUT.screenPaddingH,
      marginBottom: L.sectionTitle.marginBottom,
    },
    listPad: {
      paddingRight: HOME_LAYOUT.screenPaddingH - L.card.gap,
      paddingLeft: HOME_LAYOUT.screenPaddingH,
      paddingBottom: L.listPaddingBottom,
    },
  });

  if (isLoading && !personalized.length && !trending.length && !newAds.length) {
    return (
      <View style={styles.screen}>
        <DarkAmbientBackground />
        <ScrollView showsVerticalScrollIndicator={false}>
          <HomeHeader />
          <HomeScreenSkeleton />
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={styles.screen} testID="home-screen">
      <DarkAmbientBackground />
      <ScrollView showsVerticalScrollIndicator={false} refreshControl={refreshControl}>
        <HomeHeader />
        <PremiumSearchBar onPress={handleSearchPress} onFilterPress={handleSearchPress} />
        <CategoryGrid onCategoryPress={handleCategoryPress} />
        {featuredAds.length > 0 ? <FeaturedAdCard ads={featuredAds} onPress={handleAdPress} /> : null}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{L.sectionTitle.text}</Text>
          {latestAds.length > 0 ? (
            <AppFlashList
              horizontal
              inverted
              data={latestAds}
              keyExtractor={(item) => `latest-${item.id}`}
              renderItem={renderLatestItem}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.listPad}
            />
          ) : (
            <EmptyState
              icon="🏠"
              title="لا توجد إعلانات حالياً"
              description="اسحب للتحديث أو ابحث عن إعلانات جديدة"
              actionLabel="بحث"
              onAction={handleSearchPress}
            />
          )}
        </View>
      </ScrollView>
    </View>
  );
}
