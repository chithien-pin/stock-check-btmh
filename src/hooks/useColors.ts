import { useColorScheme } from 'react-native';

import { DARK, LIGHT, type ThemeColors } from '@/config/theme';
import { useSettingsStore } from '@/store/settingsStore';

/** Bảng màu hiện tại, theo cài đặt (Hệ thống / Sáng / Tối). */
export function useColors(): ThemeColors {
  const system = useColorScheme();
  const mode = useSettingsStore((s) => s.themeMode);
  const scheme = mode === 'system' ? system : mode;
  return scheme === 'dark' ? DARK : LIGHT;
}

export function useIsDark(): boolean {
  const system = useColorScheme();
  const mode = useSettingsStore((s) => s.themeMode);
  return (mode === 'system' ? system : mode) === 'dark';
}
