import { use } from 'react';
import { BottomTabBarHeightContext } from 'expo-router/js-tabs';

import { useDesktopLayout } from '@/hooks/useDesktopLayout';

/** Chiều cao thanh tab nổi; 0 khi màn hình không nằm trong tab navigator hoặc đang dùng sidebar desktop. */
export function useTabBarInset(): number {
  const desktop = useDesktopLayout();
  const height = use(BottomTabBarHeightContext) ?? 0;
  return desktop ? 0 : height;
}
