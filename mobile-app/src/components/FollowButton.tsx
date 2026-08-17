import React from 'react';
import { Alert } from 'react-native';
import { useAppDispatch, useAppSelector } from '../hooks/useStore';
import { toggleFollow } from '../store/socialSlice';
import Button from './ui/Button';

export default function FollowButton({ advertiserId }: { advertiserId?: number | null }) {
  const dispatch = useAppDispatch();
  const following = useAppSelector((s) =>
    advertiserId ? s.social.followingIds.includes(advertiserId) : false
  );
  if (!advertiserId) return null;
  return (
    <Button
      label={following ? 'Unfollow' : 'Follow'}
      variant={following ? 'ghost' : 'secondary'}
      onPress={() => {
        dispatch(toggleFollow(advertiserId)).unwrap().catch((err) => {
          Alert.alert('Follow', err?.message || 'Could not update follow');
        });
      }}
      testID={`follow-advertiser-${advertiserId}`}
    />
  );
}
