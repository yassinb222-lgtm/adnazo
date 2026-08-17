import React, { useCallback } from 'react';
import { View, Text } from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useNavigation } from '@react-navigation/native';
import { clearComparison, getComparison, removeFromComparison, ComparisonItem } from '../api/comparison';
import { useAppDispatch } from '../hooks/useStore';
import { fetchComparison } from '../store/socialSlice';
import { useThemeMode } from '../theme/useThemeColors';
import { getPalette, SPACING } from '../theme/designSystem';
import { Typography } from '../theme/typography';
import ScreenState from '../components/ScreenState';
import { Button } from '../components/ui';
import { listScreenStyles } from '../theme/listStyles';
import { useAsyncLoad } from '../hooks/useAsyncLoad';
import { MainStackParamList } from '../types';

export default function ComparisonScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<MainStackParamList>>();
  const dispatch = useAppDispatch();
  const { isDark } = useThemeMode();
  const palette = getPalette(isDark);
  const styles = listScreenStyles(palette);

  const loader = useCallback(async () => {
    const data = await getComparison();
    dispatch(fetchComparison());
    return data.items;
  }, [dispatch]);
  const { data: items, loading, error, reload } = useAsyncLoad(loader, [] as ComparisonItem[]);

  return (
    <View style={styles.container} testID="comparison-screen">
      {items.length ? (
        <Button
          label="Clear comparison"
          variant="ghost"
          rtl={false}
          onPress={async () => { await clearComparison(); reload(); }}
        />
      ) : null}
      <ScreenState
        loading={loading}
        error={error}
        empty={!loading && items.length === 0}
        emptyTitle="No ads to compare"
        emptyDescription="Add ads from any listing card."
        onRetry={reload}
      >
        {items.map((item) => (
          <View key={item.ad_id} style={styles.row}>
            <Text style={Typography.titleSm(palette.text, false)}>{item.title || `Ad #${item.ad_id}`}</Text>
            <Text style={Typography.bodySm(palette.textSecondary, false)}>Price: {item.price ?? '—'}</Text>
            <Text style={Typography.bodySm(palette.textSecondary, false)}>Category: {item.category ?? '—'}</Text>
            <Text style={Typography.bodySm(palette.textSecondary, false)}>City: {item.city ?? '—'}</Text>
            <Text style={Typography.bodySm(palette.textSecondary, false)}>Condition: {item.condition ?? '—'}</Text>
            <View style={[styles.actions, { marginTop: SPACING.sm }]}>
              <Button label="Open" variant="secondary" rtl={false} onPress={() => navigation.navigate('AdDetails', { adId: item.ad_id })} />
              <Button label="Remove" variant="ghost" rtl={false} onPress={async () => { await removeFromComparison(item.ad_id); reload(); }} />
            </View>
          </View>
        ))}
      </ScreenState>
    </View>
  );
}
