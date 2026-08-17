import React from 'react';
import { FlashList, FlashListProps, ListRenderItemInfo, FlashListRef } from '@shopify/flash-list';

export type AppFlashListProps<T> = FlashListProps<T>;

/**
 * Thin FlashList wrapper — FlashList v2 auto-measures item sizes.
 * Optional `drawDistance` can be passed for scroll buffer tuning.
 */
function AppFlashListInner<T>(
  { drawDistance = 250, ...rest }: AppFlashListProps<T>,
  ref: React.Ref<FlashListRef<T>>
) {
  return <FlashList ref={ref} drawDistance={drawDistance} {...rest} />;
}

const AppFlashList = React.forwardRef(AppFlashListInner) as <T>(
  props: AppFlashListProps<T> & { ref?: React.Ref<FlashListRef<T>> }
) => React.ReactElement;

export default AppFlashList;
export type { ListRenderItemInfo, FlashListRef };
