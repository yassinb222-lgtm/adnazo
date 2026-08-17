import React from 'react';
import { useThemedStyles } from '../theme/useThemeColors';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import branding from '../config/branding';

interface Props {
  totalRevenue?: number;
  advertising?: number;
  subscriptions?: number;
  promotions?: number;
  ltv?: number;
  cac?: number;
  roi?: number;
}

export default function RevenueAnalyticsScreen({
  totalRevenue = 0, advertising = 0, subscriptions = 0, promotions = 0,
  ltv = 0, cac = 0, roi = 0
}: Props) {
  const styles = useThemedStyles((colors) => StyleSheet.create({
    container: { flex: 1, padding: 16, backgroundColor: colors.backgroundSecondary },
    brand: { fontSize: 14, color: colors.primary, fontWeight: '600' },
    title: { fontSize: 22, fontWeight: '700', marginVertical: 12 },
    hero: { backgroundColor: colors.primary, borderRadius: 12, padding: 20, marginBottom: 16 },
    heroLabel: { color: 'rgba(255,255,255,0.8)', fontSize: 14 },
    heroValue: { color: colors.white, fontSize: 32, fontWeight: '700', marginTop: 4 },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    metric: { backgroundColor: colors.card, borderRadius: 10, padding: 16, width: '47%', alignItems: 'center' },
    metricValue: { fontSize: 20, fontWeight: '700', color: colors.textPrimary },
    metricLabel: { fontSize: 12, color: colors.textSecondary, marginTop: 4 }
  }));


  return (
    <ScrollView style={styles.container} testID="revenue-analytics-screen">
      <Text style={styles.brand}>{branding.appName} Revenue</Text>
      <Text style={styles.title}>Revenue Analytics</Text>
      <View style={styles.hero}>
        <Text style={styles.heroLabel}>Total Revenue</Text>
        <Text style={styles.heroValue}>${totalRevenue.toFixed(2)}</Text>
      </View>
      <View style={styles.grid}>
        <Metric label="Advertising" value={advertising} styles={styles} />
        <Metric label="Subscriptions" value={subscriptions} styles={styles} />
        <Metric label="Promotions" value={promotions} styles={styles} />
        <Metric label="LTV" value={ltv} styles={styles} />
        <Metric label="CAC" value={cac} styles={styles} />
        <Metric label="ROI" value={roi} suffix="%" styles={styles} />
      </View>
    </ScrollView>
  );
}

function Metric({
  label,
  value,
  suffix = '',
  styles
}: {
  label: string;
  value: number;
  suffix?: string;
  styles: ReturnType<typeof StyleSheet.create>;
}) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricValue}>{suffix ? `${value}${suffix}` : `$${value.toFixed(2)}`}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  );
}
