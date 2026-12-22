import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { BottomTabBarHeightCallbackContext } from 'expo-router/js-tabs';
import { use, useEffect, useState } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { FONT } from '@/config/theme';
import { useColors, useIsDark } from '@/hooks/useColors';

const BAR_HEIGHT = 64;
const BAR_RADIUS = 32;
const ICON_SIZE = 24;

const TAB_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  index: 'scan',
  history: 'list',
  queue: 'cloud-upload',
  settings: 'settings',
};

export function TelegramTabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const colors = useColors();
  const isDark = useIsDark();
  const onHeightChange = use(BottomTabBarHeightCallbackContext);
  const [reduceTransparency, setReduceTransparency] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    let mounted = true;
    AccessibilityInfo.isReduceTransparencyEnabled()
      .then((enabled) => {
        if (mounted) setReduceTransparency(enabled);
      })
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceTransparencyChanged', setReduceTransparency);
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);

  const inactive = colors.textMuted;
  const active = colors.primary;
  const selectedFill = isDark ? 'rgba(255,255,255,0.14)' : 'rgba(120,120,128,0.18)';
  const glassFill = reduceTransparency
    ? colors.card
    : isDark
      ? 'rgba(28,28,30,0.72)'
      : 'rgba(255,255,255,0.72)';
  const glassBorder = isDark ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.7)';

  return (
    <View
      pointerEvents="box-none"
      onLayout={(event) => onHeightChange?.(event.nativeEvent.layout.height)}
      style={[
        styles.dock,
        {
          paddingBottom: Math.max(insets.bottom, 8) + 8,
          paddingLeft: Math.max(insets.left, 16),
          paddingRight: Math.max(insets.right, 16),
        },
      ]}>
      <View
        style={[
          styles.bar,
          {
            borderColor: glassBorder,
            backgroundColor: reduceTransparency || Platform.OS === 'android' ? glassFill : 'transparent',
          },
        ]}>
        {reduceTransparency ? null : (
          <BlurView
            intensity={Platform.OS === 'web' ? 48 : 64}
            tint={isDark ? 'dark' : 'light'}
            blurMethod={Platform.OS === 'android' ? 'dimezisBlurViewSdk31Plus' : undefined}
            style={StyleSheet.absoluteFill}
          />
        )}
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: glassFill }]} />
        <View style={styles.row} accessibilityRole="tablist">
          {state.routes.map((route, index) => {
            const focused = index === state.index;
            const { options } = descriptors[route.key];
            if ('href' in options && options.href === null) return null;

            const label =
              typeof options.tabBarLabel === 'string'
                ? options.tabBarLabel
                : (options.title ?? route.name);
            const color = focused ? active : inactive;
            const badge = options.tabBarBadge;
            const iconName = TAB_ICONS[route.name] ?? 'ellipse';

            const onPress = () => {
              const event = emitter.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!focused && !event.defaultPrevented) {
                void Haptics.selectionAsync();
                navigateToTab(route.key);
              }
            };

            return (
              <Pressable
                key={route.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={
                  badge != null ? `${label}, ${badge}` : `${label}, tab, ${index + 1} of ${state.routes.length}`
                }
                onPress={onPress}
                onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
                style={styles.item}>
                <View style={[styles.pill, focused && { backgroundColor: selectedFill }]}>
                  <View>
                    {options.tabBarIcon ? (
                      options.tabBarIcon({ focused, color, size: ICON_SIZE })
                    ) : (
                      <Ionicons name={iconName} size={ICON_SIZE} color={color} />
                    )}
                    {badge != null ? (
                      <View style={[styles.badge, { backgroundColor: colors.dangerFill }]}>
                        <Text style={styles.badgeText}>{String(badge)}</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.label,
                      FONT ? { fontFamily: FONT } : null,
                      { color, fontWeight: focused ? '600' : '500' },
                    ]}>
                    {label}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dock: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'transparent',
  },
  bar: {
    height: BAR_HEIGHT,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    borderRadius: BAR_RADIUS,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    ...Platform.select({
      web: { boxShadow: '0 8px 24px rgba(0,0,0,0.12)' },
      default: {
        shadowColor: '#000000',
        shadowOpacity: 0.14,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 6 },
        elevation: 10,
      },
    }),
  },
  row: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  item: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    minWidth: 64,
    minHeight: 52,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  label: {
    fontSize: 11,
    lineHeight: 13,
  },
  badge: {
    position: 'absolute',
    top: -5,
    right: -10,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    lineHeight: 13,
  },
});
