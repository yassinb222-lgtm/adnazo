import { useRef, useCallback } from 'react';
import { Animated, Easing } from 'react-native';

const DEFAULT_DURATION = 250;

export function usePressScale(toScale: number, duration = DEFAULT_DURATION) {
  const scale = useRef(new Animated.Value(1)).current;

  const pressIn = useCallback(() => {
    Animated.timing(scale, {
      toValue: toScale,
      duration,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [scale, toScale, duration]);

  const pressOut = useCallback(() => {
    Animated.timing(scale, {
      toValue: 1,
      duration,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [scale, duration]);

  return { scale, pressIn, pressOut };
}
