import { Ionicons } from '@expo/vector-icons';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AccessibilityInfo, Animated, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FONT, SPACING } from '@/config/theme';
import { useColors } from '@/hooks/useColors';
import { useDesktopLayout } from '@/hooks/useDesktopLayout';

type ToastKind = 'success' | 'error' | 'info';

interface ToastMessage {
  id: number;
  text: string;
  kind: ToastKind;
}

interface ToastApi {
  show: (text: string, kind?: ToastKind) => void;
}

const ToastContext = createContext<ToastApi>({ show: () => undefined });

export function useToast(): ToastApi {
  return useContext(ToastContext);
}

const DURATION_MS = 2600;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<ToastMessage | null>(null);
  const [opacity] = useState(() => new Animated.Value(0));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const counter = useRef(0);
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const desktop = useDesktopLayout();
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then(setReduceMotion)
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => sub.remove();
  }, []);

  const show = useCallback(
    (text: string, kind: ToastKind = 'info') => {
      counter.current += 1;
      setMessage({ id: counter.current, text, kind });
      if (timer.current) clearTimeout(timer.current);
      if (reduceMotion) {
        opacity.setValue(1);
      } else {
        opacity.setValue(0);
        Animated.timing(opacity, { toValue: 1, duration: 160, useNativeDriver: true }).start();
      }
      timer.current = setTimeout(() => {
        if (reduceMotion) {
          opacity.setValue(0);
          setMessage(null);
          return;
        }
        Animated.timing(opacity, { toValue: 0, duration: 240, useNativeDriver: true }).start(({ finished }) => {
          if (finished) setMessage(null);
        });
      }, DURATION_MS);
    },
    [opacity, reduceMotion],
  );

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const api = useMemo<ToastApi>(() => ({ show }), [show]);
  const background = colors.card;
  const foreground = colors.text;
  const iconColor = message?.kind === 'success' ? colors.success : message?.kind === 'error' ? colors.danger : colors.primary;
  const icon = message?.kind === 'success' ? 'checkmark-circle' : message?.kind === 'error' ? 'alert-circle' : 'information-circle';

  return (
    <ToastContext.Provider value={api}>
      {children}
      {message ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.wrap, { bottom: desktop ? 24 : insets.bottom + 108, opacity }]}
          accessibilityLiveRegion="polite">
          <View style={[styles.toast, { backgroundColor: background, borderColor: colors.separator }]}>
            <Ionicons name={icon} size={20} color={iconColor} />
            <Text style={[styles.text, { color: foreground, fontFamily: FONT }]}>{message.text}</Text>
          </View>
        </Animated.View>
      ) : null}
    </ToastContext.Provider>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: SPACING.lg, right: SPACING.lg, alignItems: 'center' },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    maxWidth: 520,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  text: { fontSize: 15, fontWeight: '500', flexShrink: 1 },
});
