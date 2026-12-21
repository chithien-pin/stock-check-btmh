import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui';
import { RADIUS, SPACING } from '@/config/theme';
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

  // Nút "cancel" luôn nằm cuối, giống thói quen trên điện thoại.
  const ordered = [
    ...current.buttons.filter((b) => b.style !== 'cancel'),
    ...current.buttons.filter((b) => b.style === 'cancel'),
  ];

  return (
    <Modal transparent visible animationType="fade" onRequestClose={dismiss}>
      <Pressable style={styles.backdrop} onPress={dismiss} accessibilityLabel="Đóng hộp thoại">
        <Pressable
          style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
          onPress={() => undefined}
          accessibilityRole="alert">
          <Text style={[styles.title, { color: colors.text }]}>{current.title}</Text>
          {current.message ? (
            <ScrollView style={styles.messageBox}>
              <Text style={[styles.message, { color: colors.text }]}>{current.message}</Text>
            </ScrollView>
          ) : null}
          <View style={styles.buttons}>
            {ordered.map((b, i) => (
              <Button
                key={`${current.id}-${i}`}
                title={b.text}
                variant={b.style === 'cancel' ? 'secondary' : b.style === 'destructive' ? 'danger' : 'primary'}
                onPress={() => press(b)}
              />
            ))}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    borderRadius: RADIUS.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  title: { fontSize: 18, fontWeight: '700' },
  messageBox: { maxHeight: 320 },
  message: { fontSize: 16, lineHeight: 22 },
  buttons: { gap: SPACING.sm },
});
