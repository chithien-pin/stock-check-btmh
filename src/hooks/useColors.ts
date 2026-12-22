import { useColorScheme } from 'react-native';

import { DARK, LIGHT, type ThemeColors } from '@/config/theme';

/** Bảng màu hiện tại, luôn theo giao diện sáng/tối của máy. */
export function useColors(): ThemeColors {
  return useColorScheme() === 'dark' ? DARK : LIGHT;
}

export function useIsDark(): boolean {
  return useColorScheme() === 'dark';
}
