import React, { useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Alert, Linking } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useAppDispatch, useAppSelector } from '../hooks/useStore';
import { fetchProfile } from '../store/profileSlice';
import { logoutUser } from '../store/authSlice';
import { useThemeMode } from '../theme/useThemeColors';
import { getPalette, SPACING, RADIUS } from '../theme/designSystem';
import { Typography } from '../theme/typography';
import { Skeleton, Button, Card, VerifiedBadge } from '../components/ui';
import { APP_CONFIG, LEGAL_URLS, PROFILE_HUB_ROUTES, PROFILE_HUB_SECTIONS } from '../utils/constants';
import branding from '../config/branding';

const PROFILE_ROUTE_LABELS: Record<(typeof PROFILE_HUB_ROUTES)[number], string> = {
  Conversations: 'Messages',
  Notifications: 'Notifications',
  SupportTickets: 'Support tickets',
  RecentlyViewed: 'Recently viewed',
  Following: 'Following',
  Collections: 'Collections',
  Comparison: 'Compare ads',
  Alerts: 'Alerts',
  TrustProfile: 'Trust Profile',
  Reviews: 'Reviews',
  Verification: 'Verification',
  Disputes: 'Disputes',
  Orders: 'Orders',
  Cart: 'Cart',
  Store: 'Storefront',
  StoreDashboard: 'Store Dashboard',
  Inventory: 'Inventory',
  SellerAnalytics: 'Seller Analytics',
  SellerPromotion: 'Promotions',
  SellerCoupons: 'Coupons',
  CampaignDashboard: 'Campaigns',
  RevenueAnalytics: 'Revenue',
  LanguageSettings: 'Language',
  MarketplaceAssistant: 'AI Assistant',
  SellerInsights: 'AI Insights',
};

export default function ProfileScreen() {
  const navigation = useNavigation();
  const dispatch = useAppDispatch();
  const { isDark } = useThemeMode();
  const palette = getPalette(isDark);
  const { user, devices, activeSessions, isLoading } = useAppSelector((s) => s.profile);
  const authUser = useAppSelector((s) => s.auth.user);
  const { unreadCount } = useAppSelector((s) => s.notifications);

  useEffect(() => {
    dispatch(fetchProfile());
  }, [dispatch]);

  const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: palette.backgroundSecondary },
    header: { alignItems: 'center', padding: SPACING.xxl, backgroundColor: palette.card },
    avatar: {
      width: SPACING.xxxl * 2,
      height: SPACING.xxxl * 2,
      borderRadius: SPACING.xxxl,
      backgroundColor: palette.primary,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: SPACING.md,
    },
    avatarText: Typography.display(palette.white, false),
    name: { ...Typography.title(palette.text, false), textAlign: 'center' },
    email: { ...Typography.bodySm(palette.textSecondary, false), marginTop: SPACING.xxs, textAlign: 'center' },
    roleRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs, marginTop: SPACING.xxs },
    role: Typography.caption(palette.primary, false),
    stats: {
      flexDirection: 'row',
      justifyContent: 'space-around',
      padding: SPACING.xl,
      backgroundColor: palette.card,
      marginTop: SPACING.xs,
    },
    statItem: { alignItems: 'center' },
    statValue: Typography.titleSm(palette.text, false),
    statLabel: { ...Typography.caption(palette.textSecondary, false), marginTop: SPACING.xxs },
    sectionTitle: {
      marginHorizontal: SPACING.xl,
      marginTop: SPACING.lg,
      marginBottom: SPACING.xs,
      ...Typography.caption(palette.textSecondary, false),
      textTransform: 'uppercase',
      letterSpacing: 0.6,
    },
    navButton: {
      marginHorizontal: SPACING.xl,
      marginBottom: SPACING.xs,
      backgroundColor: palette.card,
      borderRadius: RADIUS.lg,
      padding: SPACING.md,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    navButtonText: Typography.body(palette.text, false),
    navChevron: Typography.bodyLg(palette.textSecondary, false),
    logoutWrap: { margin: SPACING.xl, marginBottom: SPACING.sm },
    version: {
      ...Typography.caption(palette.textSecondary, false),
      textAlign: 'center',
      marginBottom: SPACING.xxl,
    },
  });

  const handleLogout = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign Out', style: 'destructive', onPress: () => dispatch(logoutUser()) },
    ]);
  };

  const openLegal = (url: string) => {
    Linking.openURL(url).catch(() => Alert.alert('Link', 'Unable to open this page right now.'));
  };

  if (isLoading && !user) {
    return (
      <View style={styles.container}>
        <Skeleton height={SPACING.xxxl * 6} radius={0} />
        <View style={{ padding: SPACING.lg, gap: SPACING.sm }}>
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} height={SPACING.xxxl + SPACING.sm} radius={RADIUS.lg} />
          ))}
        </View>
      </View>
    );
  }

  const displayUser = user || authUser;

  return (
    <ScrollView style={styles.container} testID="profile-screen">
      <View style={styles.header}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {(displayUser?.full_name || displayUser?.email || 'U').charAt(0).toUpperCase()}
          </Text>
        </View>
        <Text style={styles.name} testID="profile-name">{displayUser?.full_name || 'User'}</Text>
        <Text style={styles.email} testID="profile-email">{displayUser?.email}</Text>
        <View style={styles.roleRow}>
          <Text style={styles.role}>{displayUser?.role}</Text>
          {displayUser?.role === 'seller' || displayUser?.role === 'admin' ? (
            <VerifiedBadge kind="seller" compact rtl={false} />
          ) : null}
        </View>
      </View>

      <View style={styles.stats}>
        <StatItem label="Devices" value={String(devices)} styles={styles} />
        <StatItem label="Sessions" value={String(activeSessions)} styles={styles} />
        <StatItem label="Notifications" value={String(unreadCount)} styles={styles} />
      </View>

      {unreadCount === 0 ? (
        <Card variant="default" padding="md" style={{ marginHorizontal: SPACING.xl, marginTop: SPACING.md, marginBottom: SPACING.sm }}>
          <Text style={Typography.bodySm(palette.textSecondary, false)}>No new notifications</Text>
        </Card>
      ) : null}

      {PROFILE_HUB_SECTIONS.map((section) => (
        <View key={section.title}>
          <Text style={styles.sectionTitle}>{section.title}</Text>
          {section.routes.map((route) => (
            <TouchableOpacity
              key={route}
              style={styles.navButton}
              onPress={() => navigation.navigate(route as never)}
              testID={`profile-nav-${route.toLowerCase()}`}
            >
              <Text style={styles.navButtonText}>{PROFILE_ROUTE_LABELS[route]}</Text>
              <Text style={styles.navChevron}>›</Text>
            </TouchableOpacity>
          ))}
        </View>
      ))}

      <Text style={styles.sectionTitle}>Legal</Text>
      <TouchableOpacity style={styles.navButton} onPress={() => openLegal(LEGAL_URLS.privacy)} testID="profile-nav-privacy">
        <Text style={styles.navButtonText}>Privacy Policy</Text>
        <Text style={styles.navChevron}>›</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.navButton} onPress={() => openLegal(LEGAL_URLS.terms)} testID="profile-nav-terms">
        <Text style={styles.navButtonText}>Terms of Service</Text>
        <Text style={styles.navChevron}>›</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.navButton} onPress={() => openLegal(LEGAL_URLS.cookies)} testID="profile-nav-cookies">
        <Text style={styles.navButtonText}>Cookie Policy</Text>
        <Text style={styles.navChevron}>›</Text>
      </TouchableOpacity>

      <View style={styles.logoutWrap}>
        <Button label="Sign Out" variant="ghost" onPress={handleLogout} testID="logout-button" />
      </View>
      <Text style={styles.version} testID="app-version">
        {branding.appName} {APP_CONFIG.APP_VERSION} ({APP_CONFIG.BUILD_NUMBER})
      </Text>
    </ScrollView>
  );
}

function StatItem({
  label,
  value,
  styles,
}: {
  label: string;
  value: string;
  styles: ReturnType<typeof StyleSheet.create>;
}) {
  return (
    <View style={styles.statItem} testID={`stat-${label.toLowerCase()}`}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}
