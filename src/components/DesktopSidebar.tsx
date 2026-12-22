import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { usePathname, useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View, type PressableStateCallbackType } from 'react-native';

import { AppText } from '@/components/ui';
import { DESKTOP_SIDEBAR_WIDTH, FONT } from '@/config/theme';
import { useColors } from '@/hooks/useColors';
import { useAuthStore } from '@/store/authStore';
import { selectCurrentSession, useSessionStore } from '@/store/sessionStore';
import { useSyncStore } from '@/store/syncStore';

const LOGO = require('../../assets/images/logo.png');

type IconName = keyof typeof Ionicons.glyphMap;

interface NavItem {
  href: '/' | '/history' | '/queue' | '/settings';
  label: string;
  icon: IconName;
  match: (pathname: string) => boolean;
}

const GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Kiểm kê',
    items: [
      {
        href: '/',
        label: 'Quét',
        icon: 'scan-outline',
        match: (path) =>
          path === '/' ||
          path.startsWith('/lookup') ||
          path.startsWith('/count') ||
          path.startsWith('/capture') ||
          path.startsWith('/product-form'),
      },
      {
        href: '/history',
        label: 'Lịch sử',
        icon: 'list-outline',
        match: (path) => path.startsWith('/history') || path.startsWith('/record'),
      },
    ],
  },
  {
    title: 'Đồng bộ',
    items: [
      {
        href: '/queue',
        label: 'Hàng đợi',
        icon: 'cloud-upload-outline',
        match: (path) => path.startsWith('/queue'),
      },
    ],
  },
  {
    title: 'Hệ thống',
    items: [
      {
        href: '/settings',
        label: 'Cài đặt',
        icon: 'settings-outline',
        match: (path) => path.startsWith('/settings') || path.startsWith('/session-form'),
      },
    ],
  },
];

export function DesktopSidebar() {
  const colors = useColors();
  const router = useRouter();
  const pathname = usePathname();
  const user = useAuthStore((s) => s.currentUser);
  const session = useSessionStore(selectCurrentSession);
  const queued = useSyncStore((s) => s.pending + s.failed);

  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel="Điều hướng chính"
      style={[
        styles.sidebar,
        { backgroundColor: colors.background, borderRightColor: colors.separator },
      ]}>
      <View style={styles.brand}>
        <Image source={LOGO} style={styles.logo} contentFit="cover" accessibilityLabel="Logo Kiểm kê BTMH" />
        <View style={styles.brandText}>
          <AppText style={styles.brandTitle}>Kiểm kê BTMH</AppText>
          <AppText variant="caption" muted>
            Bảo Tín Mạnh Hải
          </AppText>
        </View>
      </View>

      <ScrollView style={styles.nav} contentContainerStyle={styles.navContent}>
        {GROUPS.map((group) => (
          <View key={group.title} style={styles.group}>
            <AppText variant="caption" muted style={styles.groupTitle}>
              {group.title}
            </AppText>
            {group.items.map((item) => {
              const selected = item.match(pathname);
              const badge = item.href === '/queue' && queued > 0 ? queued : null;
              return (
                <Pressable
                  key={item.href}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  accessibilityLabel={badge != null ? `${item.label}, ${badge}` : item.label}
                  {...(selected ? ({ 'aria-current': 'page' } as object) : null)}
                  onPress={() => router.push(item.href)}
                  style={(state) => {
                    const hovered = Boolean((state as PressableStateCallbackType & { hovered?: boolean }).hovered);
                    return [
                      styles.item,
                      {
                        backgroundColor: selected
                          ? colors.primaryFill
                          : hovered || state.pressed
                            ? colors.fill
                            : 'transparent',
                      },
                    ];
                  }}>
                  <Ionicons name={item.icon} size={18} color={selected ? colors.onPrimary : colors.primary} />
                  <AppText
                    style={[
                      styles.itemLabel,
                      { color: selected ? colors.onPrimary : colors.text, fontWeight: selected ? '600' : '500' },
                    ]}>
                    {item.label}
                  </AppText>
                  {badge != null ? (
                    <View style={[styles.badge, { backgroundColor: selected ? 'rgba(255,255,255,0.24)' : colors.dangerFill }]}>
                      <AppText style={styles.badgeText}>{badge}</AppText>
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        ))}
      </ScrollView>

      <View style={[styles.footer, { borderTopColor: colors.separator }]}>
        <AppText variant="footnote" numberOfLines={1}>
          {user ?? 'Chưa đăng nhập'}
        </AppText>
        <AppText variant="caption" muted numberOfLines={2}>
          {session ? session.ten : 'Chưa chọn đợt kiểm kê'}
        </AppText>
      </View>
    </View>
  );
}

const fontFamily = FONT ? { fontFamily: FONT } : null;

const styles = StyleSheet.create({
  sidebar: {
    width: DESKTOP_SIDEBAR_WIDTH,
    flexShrink: 0,
    borderRightWidth: StyleSheet.hairlineWidth,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 20,
    paddingBottom: 16,
  },
  logo: { width: 36, height: 36, borderRadius: 10 },
  brandText: { flex: 1, gap: 1 },
  brandTitle: { ...fontFamily, fontSize: 15, fontWeight: '700' },
  nav: { flex: 1 },
  navContent: { paddingHorizontal: 10, paddingBottom: 16, gap: 18 },
  group: { gap: 4 },
  groupTitle: { ...fontFamily, paddingHorizontal: 10, marginBottom: 2, textTransform: 'uppercase', letterSpacing: 0.4 },
  item: {
    minHeight: 44,
    borderRadius: 10,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  itemLabel: { ...fontFamily, flex: 1, fontSize: 14 },
  badge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 2,
  },
});
