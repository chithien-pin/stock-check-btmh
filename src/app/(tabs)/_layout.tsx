import { Ionicons } from '@expo/vector-icons';
import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';

import { FONT } from '@/config/theme';
import { useColors } from '@/hooks/useColors';
import { selectCurrentSession, useSessionStore } from '@/store/sessionStore';
import { useSyncStore } from '@/store/syncStore';

export default function TabsLayout() {
  const colors = useColors();
  const session = useSessionStore(selectCurrentSession);
  const queued = useSyncStore((s) => s.pending + s.failed);

  // Mọi bản ghi phải gắn vào một đợt kiểm kê.
  if (!session) return <Redirect href="/session-form" />;

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.primary,
        headerTitleStyle: { fontWeight: '600', color: colors.text, fontFamily: FONT },
        headerShadowVisible: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.separator,
          borderTopWidth: 0.5,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '500', fontFamily: FONT },
        sceneStyle: { backgroundColor: colors.background },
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
