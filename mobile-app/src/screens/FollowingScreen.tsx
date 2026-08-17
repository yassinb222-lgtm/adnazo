import React, { useCallback, useEffect } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useNavigation } from '@react-navigation/native';
import { useAppDispatch, useAppSelector } from '../hooks/useStore';
import { fetchFollowing, toggleFollow } from '../store/socialSlice';
import { useThemeMode } from '../theme/useThemeColors';
import { getPalette } from '../theme/designSystem';
import { Typography } from '../theme/typography';
import ScreenState from '../components/ScreenState';
import { Button } from '../components/ui';
import { listScreenStyles } from '../theme/listStyles';
import { MainStackParamList } from '../types';

export default function FollowingScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<MainStackParamList>>();
  const dispatch = useAppDispatch();
  const { followingIds: ids, isLoading, error } = useAppSelector((s) => s.social);
  const { isDark } = useThemeMode();
  const palette = getPalette(isDark);
  const styles = listScreenStyles(palette);

  const load = useCallback(() => { dispatch(fetchFollowing()); }, [dispatch]);
  useEffect(() => { load(); }, [load]);

  return (
    <View style={styles.container} testID="following-screen">
      <ScreenState
        loading={isLoading && ids.length === 0}
        error={error}
        empty={!isLoading && ids.length === 0}
        emptyTitle="Not following anyone"
        emptyDescription="Follow sellers from ads and storefronts to see them here."
        onRetry={load}
      >
        {ids.map((item) => (
          <View key={item} style={styles.rowBetween}>
            <TouchableOpacity onPress={() => navigation.navigate('Store', { advertiserId: item })}>
              <Text style={Typography.body(palette.text, false)}>Advertiser #{item}</Text>
            </TouchableOpacity>
            <Button label="Unfollow" variant="ghost" rtl={false} onPress={() => dispatch(toggleFollow(item))} />
          </View>
        ))}
      </ScreenState>
    </View>
  );
}
