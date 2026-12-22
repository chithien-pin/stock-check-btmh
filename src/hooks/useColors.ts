import { useColorScheme } from 'react-native';

import { DARK, DESKTOP_DARK, DESKTOP_LIGHT, LIGHT, type ThemeColors } from '@/config/theme';
import { useDesktopLayout } from '@/hooks/useDesktopLayout';

/** Bảng màu hiện tại. Desktop web dùng nền trung tính; điện thoại giữ tint thương hiệu. */
export function useColors(): ThemeColors {
  const dark = useColorScheme() === 'dark';
  const desktop = useDesktopLayout();
  if (desktop) return dark ? DESKTOP_DARK : DESKTOP_LIGHT;
  return dark ? DARK : LIGHT;
}

export function useIsDark(): boolean {
  return useColorScheme() === 'dark';
}
