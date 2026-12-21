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
import { Animated, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RADIUS, SPACING } from '@/config/theme';
import { useColors } from '@/hooks/useColors';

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

  const show = useCallback(
    (text: string, kind: ToastKind = 'info') => {
      counter.current += 1;
      setMessage({ id: counter.current, text, kind });
      if (timer.current) clearTimeout(timer.current);
      opacity.setValue(0);
      Animated.timing(opacity, { toValue: 1, duration: 160, useNativeDriver: true }).start();
      timer.current = setTimeout(() => {
        Animated.timing(opacity, { toValue: 0, duration: 240, useNativeDriver: true }).start(({ finished }) => {
          if (finished) setMessage(null);
        });
      }, DURATION_MS);
    },
    [opacity],
  );

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const api = useMemo<ToastApi>(() => ({ show }), [show]);
  const background =
    message?.kind === 'success' ? colors.success : message?.kind === 'error' ? colors.danger : colors.text;
  const foreground = message?.kind === 'error' ? colors.onDanger : colors.background;
  const icon = message?.kind === 'success' ? 'checkmark-circle' : message?.kind === 'error' ? 'alert-circle' : 'information-circle';

  return (
    <ToastContext.Provider value={api}>
      {children}
      {message ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.wrap, { bottom: insets.bottom + 96, opacity }]}
          accessibilityLiveRegion="polite">
          <View style={[styles.toast, { backgroundColor: background }]}>
            <Ionicons name={icon} size={22} color={message.kind === 'success' ? '#FFFFFF' : foreground} />
            <Text style={[styles.text, { color: message.kind === 'success' ? '#FFFFFF' : foreground }]}>
              {message.text}
            </Text>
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
    paddingVertical: SPACING.md,
    borderRadius: RADIUS.md,
    maxWidth: 520,
  },
  text: { fontSize: 16, fontWeight: '600', flexShrink: 1 },
});
