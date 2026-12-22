import { use } from 'react';
import { BottomTabBarHeightContext } from 'expo-router/js-tabs';

/** Chiều cao thanh tab nổi; 0 khi màn hình không nằm trong tab navigator. */
export function useTabBarInset(): number {
  return use(BottomTabBarHeightContext) ?? 0;
}
