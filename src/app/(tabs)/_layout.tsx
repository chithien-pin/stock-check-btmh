import { Ionicons } from '@expo/vector-icons';
import { Redirect } from 'expo-router';
import { BottomTabBarHeightCallbackContext, Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import { use, useEffect } from 'react';

import { TelegramTabBar } from '@/components/TelegramTabBar';
import { FONT } from '@/config/theme';
import { useColors } from '@/hooks/useColors';
import { useDesktopLayout } from '@/hooks/useDesktopLayout';
import { selectCurrentSession, useSessionStore } from '@/store/sessionStore';
import { useSyncStore } from '@/store/syncStore';

function HiddenTabBar(_props: BottomTabBarProps) {
  const onHeightChange = use(BottomTabBarHeightCallbackContext);
  useEffect(() => {
    onHeightChange?.(0);
  }, [onHeightChange]);
  return null;
}

export default function TabsLayout() {
  const colors = useColors();
  const desktop = useDesktopLayout();
  const session = useSessionStore(selectCurrentSession);
  const queued = useSyncStore((s) => s.pending + s.failed);

  // Mọi bản ghi phải gắn vào một đợt kiểm kê.
  if (!session) return <Redirect href="/session-form" />;

  return (
    <Tabs
      tabBar={(props) => (desktop ? <HiddenTabBar {...props} /> : <TelegramTabBar {...props} />)}
      screenOptions={{
        headerStyle: { backgroundColor: desktop ? colors.card : colors.background },
        headerTintColor: colors.primary,
        headerTitleStyle: { fontWeight: '600', color: colors.text, fontFamily: FONT },
        headerShadowVisible: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          position: 'absolute',
          backgroundColor: 'transparent',
          borderTopWidth: 0,
          elevation: 0,
        },
        sceneStyle: { backgroundColor: desktop ? colors.card : colors.background },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Quét',
          headerShown: false,
          tabBarIcon: ({ color, size }) => <Ionicons name="scan" size={size} color={String(color)} />,
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: 'Lịch sử',
          tabBarIcon: ({ color, size }) => <Ionicons name="list" size={size} color={String(color)} />,
        }}
      />
      <Tabs.Screen
        name="queue"
        options={{
          title: 'Hàng đợi',
          tabBarBadge: queued > 0 ? queued : undefined,
          tabBarIcon: ({ color, size }) => <Ionicons name="cloud-upload" size={size} color={String(color)} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Cài đặt',
          tabBarIcon: ({ color, size }) => <Ionicons name="settings" size={size} color={String(color)} />,
        }}
      />
    </Tabs>
  );
}
