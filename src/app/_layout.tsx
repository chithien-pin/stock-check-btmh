import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useMemo } from 'react';

import { DialogHost } from '@/components/DialogHost';
import { SyncProvider } from '@/components/SyncProvider';
import { ToastProvider } from '@/components/Toast';
import { EmptyState } from '@/components/ui';
import { WebAppFrame } from '@/components/WebAppFrame';
import { useAppReady } from '@/hooks/useAppReady';
import { FONT } from '@/config/theme';
import { useColors, useIsDark } from '@/hooks/useColors';
import { useDesktopLayout } from '@/hooks/useDesktopLayout';
import { useAuthStore } from '@/store/authStore';

SplashScreen.preventAutoHideAsync().catch(() => undefined);
WebBrowser.maybeCompleteAuthSession();

function RootNavigator() {
  const colors = useColors();
  const isDark = useIsDark();
  const desktop = useDesktopLayout();
  const user = useAuthStore((s) => s.currentUser);

  const navTheme = useMemo(() => {
    const base = isDark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        background: colors.background,
        card: colors.card,
        text: colors.text,
        border: colors.border,
        primary: colors.primary,
      },
    };
  }, [colors, isDark]);

  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: desktop ? colors.card : colors.background },
          headerTintColor: colors.primary,
          headerTitleStyle: { fontWeight: '600', color: colors.text, fontFamily: FONT },
          headerShadowVisible: false,
          headerLargeTitleEnabled: true,
          contentStyle: { backgroundColor: desktop ? colors.card : colors.background },
          headerBackTitle: 'Quay lại',
        }}>
        <Stack.Protected guard={Boolean(user)}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="lookup" options={{ title: 'Tra cứu sản phẩm', gestureEnabled: false }} />
          <Stack.Screen name="product-form" options={{ title: 'Sản phẩm' }} />
          <Stack.Screen name="count" options={{ title: 'Cân và chụp ảnh' }} />
          <Stack.Screen
            name="capture"
            options={{ headerShown: false, presentation: 'fullScreenModal', animation: 'fade' }}
          />
          <Stack.Screen name="record/[id]" options={{ title: 'Bản ghi kiểm kê' }} />
          <Stack.Screen name="session-form" options={{ title: 'Đợt kiểm kê', presentation: 'modal' }} />
        </Stack.Protected>
        <Stack.Protected guard={!user}>
          <Stack.Screen name="login" options={{ headerShown: false }} />
        </Stack.Protected>
      </Stack>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  const { ready, error } = useAppReady();

  useEffect(() => {
    if (ready || error) SplashScreen.hideAsync().catch(() => undefined);
  }, [ready, error]);

  if (error) {
    return (
      <WebAppFrame>
        <EmptyState
          icon="alert-circle-outline"
          title="Không khởi tạo được dữ liệu"
          message={`${error}. Hãy tắt hẳn app và mở lại.`}
        />
      </WebAppFrame>
    );
  }
  if (!ready) return null;

  return (
    <WebAppFrame>
      <ToastProvider>
        <SyncProvider>
          <RootNavigator />
          <DialogHost />
        </SyncProvider>
      </ToastProvider>
    </WebAppFrame>
  );
}
