import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { FONT, SPACING } from '@/config/theme';
import { useColors } from '@/hooks/useColors';
import { useDialogStore, type DialogButton } from '@/utils/dialog';

/** Hiển thị hộp thoại của `showDialog` trên web. Android/iOS dùng Alert hệ thống nên không render gì. */
export function DialogHost() {
  const colors = useColors();
  const current = useDialogStore((s) => s.queue[0]);
  const shift = useDialogStore((s) => s.shift);

  if (Platform.OS !== 'web' || !current) return null;

  const press = (button: DialogButton) => {
    shift();
    button.onPress?.();
  };

  const dismiss = () => {
    if (!current.cancelable) return;
    shift();
    const cancel = current.buttons.find((b) => b.style === 'cancel');
    if (cancel?.onPress) cancel.onPress();
    else current.onDismiss?.();
  };

  const ordered = [
    ...current.buttons.filter((b) => b.style !== 'cancel'),
    ...current.buttons.filter((b) => b.style === 'cancel'),
  ];

  return (
    <Modal transparent visible animationType="fade" onRequestClose={dismiss}>
      <Pressable style={[styles.backdrop, { backgroundColor: colors.overlay }]} onPress={dismiss} accessibilityLabel="Đóng hộp thoại">
        <Pressable
          style={[styles.card, { backgroundColor: colors.card }]}
          onPress={() => undefined}
          accessibilityRole="alert">
          <View style={styles.copy}>
            <Text style={[styles.title, { color: colors.text, fontFamily: FONT }]}>{current.title}</Text>
            {current.message ? (
              <ScrollView style={styles.messageBox}>
                <Text style={[styles.message, { color: colors.textMuted, fontFamily: FONT }]}>{current.message}</Text>
              </ScrollView>
            ) : null}
          </View>
          <View>
            {ordered.map((b, i) => {
              const color = b.style === 'destructive' ? colors.danger : colors.primary;
              return (
                <Pressable
                  key={`${current.id}-${i}`}
                  accessibilityRole="button"
                  accessibilityLabel={b.text}
                  onPress={() => press(b)}
                  style={({ pressed }) => [
                    styles.action,
                    { borderTopColor: colors.separator, backgroundColor: pressed ? colors.fill : 'transparent' },
                  ]}>
                  <Text
                    style={[
                      styles.actionText,
                      { color, fontFamily: FONT, fontWeight: b.style === 'cancel' ? '600' : '400' },
                    ]}>
                    {b.text}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  card: {
    width: '100%',
    maxWidth: 270,
    borderRadius: 14,
    overflow: 'hidden',
  },
  copy: { paddingHorizontal: SPACING.lg, paddingTop: 20, paddingBottom: SPACING.lg, gap: 6 },
  title: { fontSize: 17, fontWeight: '600', textAlign: 'center' },
  messageBox: { maxHeight: 240 },
  message: { fontSize: 13, lineHeight: 18, textAlign: 'center' },
  action: {
    minHeight: 44,
    borderTopWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.md,
  },
  actionText: { fontSize: 17 },
});
