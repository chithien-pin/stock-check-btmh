import { usePathname } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { DesktopSidebar } from '@/components/DesktopSidebar';
import { LOGIN_BG } from '@/config/theme';
import { useColors } from '@/hooks/useColors';
import { useDesktopLayout } from '@/hooks/useDesktopLayout';
import { useAuthStore } from '@/store/authStore';

/** Desktop web: sidebar + nội dung. Điện thoại và login giữ layout cũ. */
export function WebAppFrame({ children }: { children: ReactNode }) {
  const colors = useColors();
  const pathname = usePathname();
  const desktop = useDesktopLayout();
  const user = useAuthStore((s) => s.currentUser);
  const onLogin = pathname === '/login';
  const showSidebar = desktop && Boolean(user) && !onLogin;
  const canvasColor = onLogin ? LOGIN_BG : showSidebar ? colors.card : colors.background;

  if (!showSidebar) {
    return <View style={[styles.fill, { backgroundColor: canvasColor }]}>{children}</View>;
  }

  return (
    <View style={[styles.dashboard, { backgroundColor: colors.background }]}>
      <DesktopSidebar />
      <View accessibilityRole="main" style={[styles.main, { backgroundColor: colors.card }]}>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  dashboard: { flex: 1, flexDirection: 'row' },
  main: { flex: 1, minWidth: 0 },
});
