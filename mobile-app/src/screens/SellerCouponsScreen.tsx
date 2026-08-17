import React, { useCallback, useState } from 'react';
import { View, Text, TextInput, Alert } from 'react-native';
import { createCoupon, deleteCoupon, listCoupons, updateCoupon, validateCoupon, SellerCoupon } from '../api/coupons';
import { useThemeMode } from '../theme/useThemeColors';
import { getPalette } from '../theme/designSystem';
import { Typography } from '../theme/typography';
import ScreenState from '../components/ScreenState';
import { Button } from '../components/ui';
import { listScreenStyles } from '../theme/listStyles';
import { useAsyncLoad } from '../hooks/useAsyncLoad';

export default function SellerCouponsScreen() {
  const { isDark } = useThemeMode();
  const palette = getPalette(isDark);
  const styles = listScreenStyles(palette);
  const [code, setCode] = useState('');
  const [value, setValue] = useState('10');
  const [type, setType] = useState<'percentage' | 'fixed'>('percentage');
  const loader = useCallback(() => listCoupons(), []);
  const { data: items, loading, error, reload } = useAsyncLoad(loader, [] as SellerCoupon[]);

  return (
    <View style={styles.container} testID="seller-coupons-screen">
      <TextInput style={styles.input} placeholder="CODE" autoCapitalize="characters" value={code} onChangeText={setCode} placeholderTextColor={palette.textSecondary} />
      <TextInput style={styles.input} placeholder="Value" value={value} onChangeText={setValue} keyboardType="decimal-pad" placeholderTextColor={palette.textSecondary} />
      <Button label={type === 'percentage' ? 'Type: %' : 'Type: fixed'} variant="ghost" rtl={false} onPress={() => setType(type === 'percentage' ? 'fixed' : 'percentage')} />
      <Button
        label="Create coupon"
        rtl={false}
        onPress={async () => {
          try {
            await createCoupon({ code: code.trim(), discount_type: type, discount_value: Number(value) });
            setCode('');
            reload();
          } catch (err) {
            Alert.alert('Coupons', err instanceof Error ? err.message : 'Could not create');
          }
        }}
      />
      <ScreenState
        loading={loading}
        error={error}
        empty={!loading && items.length === 0}
        emptyTitle="No coupons"
        emptyDescription="Create a seller coupon to offer discounts."
        onRetry={reload}
      >
        {items.map((item) => (
          <View key={item.id} style={styles.row}>
            <Text style={Typography.body(palette.text, false)}>{item.code} · {item.discount_type} {item.discount_value}</Text>
            <Text style={Typography.caption(palette.textSecondary, false)}>{item.active ? 'active' : 'disabled'}</Text>
            <View style={styles.actions}>
              <Button label={item.active ? 'Disable' : 'Enable'} variant="secondary" rtl={false} onPress={async () => { await updateCoupon(item.id, { active: !item.active }); reload(); }} />
              <Button label="Validate" variant="ghost" rtl={false} onPress={async () => {
                const res = await validateCoupon(item.code);
                Alert.alert('Validate', res.valid ? 'Valid' : (res.error || 'Invalid'));
              }} />
              <Button label="Delete" variant="danger" rtl={false} onPress={async () => { await deleteCoupon(item.id); reload(); }} />
            </View>
          </View>
        ))}
      </ScreenState>
    </View>
  );
}
