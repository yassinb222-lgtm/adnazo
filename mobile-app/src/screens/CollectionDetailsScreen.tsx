import React, { useCallback, useState } from 'react';
import { View, TextInput, Alert } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useNavigation } from '@react-navigation/native';
import { addAdToCollection, getCollection, removeAdFromCollection, renameCollection } from '../api/collections';
import { Ad, MainStackParamList } from '../types';
import { useThemeMode } from '../theme/useThemeColors';
import { getPalette } from '../theme/designSystem';
import AdCard from '../components/AdCard';
import AppFlashList from '../components/AppFlashList';
import EmptyState from '../components/EmptyState';
import ScreenState from '../components/ScreenState';
import { Button } from '../components/ui';
import { listScreenStyles } from '../theme/listStyles';
import { useAsyncLoad } from '../hooks/useAsyncLoad';

type Props = NativeStackScreenProps<MainStackParamList, 'CollectionDetails'>;

export default function CollectionDetailsScreen({ route }: Props) {
  const { collectionId } = route.params;
  const navigation = useNavigation<NativeStackNavigationProp<MainStackParamList>>();
  const { isDark } = useThemeMode();
  const palette = getPalette(isDark);
  const styles = listScreenStyles(palette);
  const [name, setName] = useState('');
  const [adId, setAdId] = useState('');

  const loader = useCallback(async () => {
    const data = await getCollection(collectionId);
    setName(data.collection?.name || '');
    return (data.ads || []) as Ad[];
  }, [collectionId]);
  const { data: ads, loading, error, reload } = useAsyncLoad(loader, [] as Ad[]);

  return (
    <View style={styles.container} testID="collection-details-screen">
      <TextInput style={styles.input} value={name} onChangeText={setName} />
      <Button label="Rename" variant="secondary" rtl={false} onPress={async () => { await renameCollection(collectionId, name); reload(); }} />
      <TextInput style={styles.input} placeholder="Ad ID to add" value={adId} onChangeText={setAdId} keyboardType="number-pad" placeholderTextColor={palette.textSecondary} />
      <Button
        label="Add ad"
        rtl={false}
        onPress={async () => {
          const id = parseInt(adId, 10);
          if (!id) return;
          try {
            await addAdToCollection(collectionId, id);
            setAdId('');
            reload();
          } catch (err) {
            Alert.alert('Collection', err instanceof Error ? err.message : 'Could not add ad');
          }
        }}
      />
      <ScreenState loading={loading} error={error} onRetry={reload}>
        <AppFlashList
          data={ads}
          keyExtractor={(item) => String(item.id)}
          ListEmptyComponent={<EmptyState title="No ads in this collection" description="Add an ad ID above." rtl={false} />}
          renderItem={({ item }) => (
            <View>
              <AdCard ad={item} onPress={(ad) => navigation.navigate('AdDetails', { adId: ad.id })} />
              <Button label="Remove" variant="ghost" rtl={false} onPress={async () => { await removeAdFromCollection(collectionId, item.id); reload(); }} />
            </View>
          )}
        />
      </ScreenState>
    </View>
  );
}
