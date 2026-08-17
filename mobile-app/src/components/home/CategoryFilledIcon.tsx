import React from 'react';
import { View, StyleSheet } from 'react-native';

const ICON = '#FFFFFF';

function PhoneIcon() {
  return (
    <View style={styles.phone}>
      <View style={styles.phoneScreen} />
      <View style={styles.phoneButton} />
    </View>
  );
}

function CarIcon() {
  return (
    <View style={styles.carWrap}>
      <View style={styles.carBody} />
      <View style={styles.carWheelLeft} />
      <View style={styles.carWheelRight} />
    </View>
  );
}

function HomeIcon() {
  return (
    <View style={styles.houseWrap}>
      <View style={styles.roof} />
      <View style={styles.houseBody} />
    </View>
  );
}

function FashionIcon() {
  return (
    <View style={styles.shirtWrap}>
      <View style={styles.shirtNeck} />
      <View style={styles.shirtBody} />
      <View style={styles.shirtSleeveL} />
      <View style={styles.shirtSleeveR} />
    </View>
  );
}

function ServicesIcon() {
  return (
    <View style={styles.toolWrap}>
      <View style={styles.wrenchHead} />
      <View style={styles.wrenchHandle} />
    </View>
  );
}

function OtherIcon() {
  return (
    <View style={styles.gridWrap}>
      <View style={styles.gridDot} />
      <View style={styles.gridDot} />
      <View style={styles.gridDot} />
      <View style={styles.gridDot} />
    </View>
  );
}

const ICONS: Record<string, React.FC> = {
  electronics: PhoneIcon,
  cars: CarIcon,
  'real-estate': HomeIcon,
  fashion: FashionIcon,
  services: ServicesIcon,
  other: OtherIcon,
};

export default function CategoryFilledIcon({ categoryId }: { categoryId: string }) {
  const Icon = ICONS[categoryId] || OtherIcon;
  return <Icon />;
}

const styles = StyleSheet.create({
  phone: {
    width: 18,
    height: 28,
    borderRadius: 4,
    backgroundColor: ICON,
    alignItems: 'center',
    paddingTop: 3,
  },
  phoneScreen: {
    width: 12,
    height: 16,
    borderRadius: 2,
    backgroundColor: 'rgba(108,77,255,0.35)',
  },
  phoneButton: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(108,77,255,0.45)',
    marginTop: 3,
  },
  carWrap: { width: 30, height: 18, justifyContent: 'flex-end' },
  carBody: {
    width: 30,
    height: 12,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
    backgroundColor: ICON,
  },
  carWheelLeft: {
    position: 'absolute',
    left: 4,
    bottom: 0,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: ICON,
    borderWidth: 2,
    borderColor: 'rgba(59,130,246,0.5)',
  },
  carWheelRight: {
    position: 'absolute',
    right: 4,
    bottom: 0,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: ICON,
    borderWidth: 2,
    borderColor: 'rgba(59,130,246,0.5)',
  },
  houseWrap: { width: 28, height: 24, alignItems: 'center' },
  roof: {
    width: 0,
    height: 0,
    borderLeftWidth: 16,
    borderRightWidth: 16,
    borderBottomWidth: 12,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomColor: ICON,
  },
  houseBody: {
    width: 20,
    height: 12,
    backgroundColor: ICON,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
    marginTop: -1,
  },
  shirtWrap: { width: 26, height: 26, alignItems: 'center' },
  shirtNeck: {
    width: 8,
    height: 4,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
    backgroundColor: ICON,
  },
  shirtBody: {
    width: 16,
    height: 14,
    backgroundColor: ICON,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
  },
  shirtSleeveL: {
    position: 'absolute',
    left: 0,
    top: 8,
    width: 7,
    height: 12,
    backgroundColor: ICON,
    borderRadius: 2,
  },
  shirtSleeveR: {
    position: 'absolute',
    right: 0,
    top: 8,
    width: 7,
    height: 12,
    backgroundColor: ICON,
    borderRadius: 2,
  },
  toolWrap: { width: 26, height: 26 },
  wrenchHead: {
    position: 'absolute',
    top: 2,
    left: 2,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: ICON,
  },
  wrenchHandle: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 18,
    height: 6,
    borderRadius: 3,
    backgroundColor: ICON,
    transform: [{ rotate: '-35deg' }],
  },
  gridWrap: {
    width: 22,
    height: 22,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    justifyContent: 'center',
  },
  gridDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: ICON,
  },
});
