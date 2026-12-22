import { Platform, useWindowDimensions } from 'react-native';

import { DESKTOP_BREAKPOINT } from '@/config/theme';

/** Dashboard sidebar chỉ dùng trên web rộng; điện thoại giữ tab bar. */
export function useDesktopLayout(): boolean {
  const { width } = useWindowDimensions();
  return Platform.OS === 'web' && width >= DESKTOP_BREAKPOINT;
}
