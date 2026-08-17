import React, { useCallback, useState } from 'react';
import { View, Text, TextInput, Alert } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { createReview, listReviews, Review } from '../api/reviews';
import { useAppSelector } from '../hooks/useStore';
import { useThemeMode } from '../theme/useThemeColors';
import { getPalette } from '../theme/designSystem';
import { Typography } from '../theme/typography';
import ScreenState from '../components/ScreenState';
import { Button } from '../components/ui';
import { listScreenStyles } from '../theme/listStyles';
import { useAsyncLoad } from '../hooks/useAsyncLoad';
import { MainStackParamList } from '../types';

type Props = NativeStackScreenProps<MainStackParamList, 'Reviews'>;

export default function ReviewsScreen({ route }: Props) {
  const sellerId = route.params?.userId || route.params?.sellerId;
  const authId = useAppSelector((s) => s.auth.user?.id);
  const id = sellerId || authId;
  const { isDark } = useThemeMode();
  const palette = getPalette(isDark);
  const styles = listScreenStyles(palette);
  const [rating, setRating] = useState('5');
  const [text, setText] = useState('');

  const loader = useCallback(async () => {
    if (!id) return { items: [] as Review[], average: undefined as number | undefined };
    return listReviews(id);
  }, [id]);
  const { data, loading, error, reload } = useAsyncLoad(loader, { items: [] as Review[], average: undefined as number | undefined });

  return (
    <View style={styles.container} testID="reviews-screen">
      <Text style={Typography.title(palette.text, false)}>Reviews</Text>
      {id ? <Text style={Typography.bodySm(palette.textSecondary, false)}>Seller #{id} · avg {data.average ?? '—'}</Text> : null}
      <TextInput style={styles.input} placeholder="Rating 1-5" value={rating} onChangeText={setRating} keyboardType="number-pad" placeholderTextColor={palette.textSecondary} />
      <TextInput style={styles.input} placeholder="Review" value={text} onChangeText={setText} placeholderTextColor={palette.textSecondary} />
      <Button
        label="Submit review"
        rtl={false}
        onPress={async () => {
          if (!id || !text.trim()) return;
          try {
            await createReview(id, Number(rating) || 5, text.trim());
            setText('');
            reload();
          } catch (err) {
            Alert.alert('Reviews', err instanceof Error ? err.message : 'Could not submit');
          }
        }}
      />
      <ScreenState
        loading={loading}
        error={error}
        empty={!loading && data.items.length === 0}
        emptyTitle="No reviews yet"
        emptyDescription="Be the first to leave a review."
        onRetry={reload}
      >
        {data.items.map((item) => (
          <View key={item.id} style={styles.row}>
            <Text style={Typography.body(palette.text, false)}>{'★'.repeat(item.rating || 0)}</Text>
            <Text style={Typography.bodySm(palette.textSecondary, false)}>{item.review_text}</Text>
          </View>
        ))}
      </ScreenState>
    </View>
  );
}
