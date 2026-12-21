import { Ionicons } from '@expo/vector-icons';
import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';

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
        headerStyle: { backgroundColor: colors.card },
        headerTintColor: colors.text,
        headerTitleStyle: { fontWeight: '700' },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.border, height: 64, paddingTop: 4 },
        tabBarLabelStyle: { fontSize: 13, fontWeight: '600', marginBottom: 6 },
        sceneStyle: { backgroundColor: colors.background },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Quét',
          headerShown: false,
          tabBarIcon: ({ color, size }) => <Ionicons name="scan-outline" size={size + 2} color={String(color)} />,
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: 'Lịch sử',
          tabBarIcon: ({ color, size }) => <Ionicons name="list-outline" size={size + 2} color={String(color)} />,
        }}
      />
      <Tabs.Screen
        name="queue"
        options={{
          title: 'Hàng đợi',
          tabBarBadge: queued > 0 ? queued : undefined,
          tabBarIcon: ({ color, size }) => <Ionicons name="cloud-upload-outline" size={size + 2} color={String(color)} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Cài đặt',
          tabBarIcon: ({ color, size }) => <Ionicons name="settings-outline" size={size + 2} color={String(color)} />,
        }}
      />
    </Tabs>
  );
}
