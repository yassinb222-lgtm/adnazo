import React, { useCallback, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, Alert } from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useNavigation } from '@react-navigation/native';
import { createCollection, deleteCollection, listCollections, Collection } from '../api/collections';
import { useThemeMode } from '../theme/useThemeColors';
import { getPalette } from '../theme/designSystem';
import { Typography } from '../theme/typography';
import ScreenState from '../components/ScreenState';
import { Button } from '../components/ui';
import { listScreenStyles } from '../theme/listStyles';
import { useAsyncLoad } from '../hooks/useAsyncLoad';
import { MainStackParamList } from '../types';

export default function CollectionsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<MainStackParamList>>();
  const { isDark } = useThemeMode();
  const palette = getPalette(isDark);
  const styles = listScreenStyles(palette);
  const [name, setName] = useState('');
  const loader = useCallback(() => listCollections(), []);
  const { data: items, loading, error, reload } = useAsyncLoad(loader, [] as Collection[]);

  return (
    <View style={styles.container} testID="collections-screen">
      <TextInput
        style={styles.input}
        placeholder="Collection name"
        value={name}
        onChangeText={setName}
        placeholderTextColor={palette.textSecondary}
      />
      <Button
        label="Create"
        rtl={false}
        onPress={async () => {
          if (!name.trim()) return;
          try {
            await createCollection(name.trim());
            setName('');
            reload();
          } catch (err) {
            Alert.alert('Collections', err instanceof Error ? err.message : 'Could not create');
          }
        }}
      />
      <ScreenState
        loading={loading}
        error={error}
        empty={!loading && items.length === 0}
        emptyTitle="No collections"
        emptyDescription="Create a collection to save ads in one place."
        onRetry={reload}
      >
        {items.map((item) => (
          <TouchableOpacity
            key={item.id}
            style={styles.row}
            onPress={() => navigation.navigate('CollectionDetails', { collectionId: item.id })}
          >
            <Text style={Typography.body(palette.text, false)}>{item.name}</Text>
            <View style={styles.actions}>
              <Button
                label="Delete"
                variant="danger"
                rtl={false}
                onPress={async () => { await deleteCollection(item.id); reload(); }}
              />
            </View>
          </TouchableOpacity>
        ))}
      </ScreenState>
    </View>
  );
}
