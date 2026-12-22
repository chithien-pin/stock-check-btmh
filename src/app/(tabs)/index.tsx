import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CameraPermissionGate } from '@/components/CameraPermissionGate';
import { AppText, Button, Field, IconButton } from '@/components/ui';
import { BARCODE_TYPES, SCAN } from '@/config/appConfig';
import { SPACING } from '@/config/theme';
import { useColors } from '@/hooks/useColors';
import { useDesktopLayout } from '@/hooks/useDesktopLayout';
import { useTabBarInset } from '@/hooks/useTabBarInset';
import { selectCurrentSession, useSessionStore } from '@/store/sessionStore';
import { useSyncStore } from '@/store/syncStore';
import { formatDateVi } from '@/utils/date';
import { isPlausibleProductCode, normalizeProductCode } from '@/utils/productCode';
import { createScanGate } from '@/utils/scanGate';

const FRAME_W = 300;
const FRAME_H = 190;

export default function ScanScreen() {
  const router = useRouter();
  const colors = useColors();
  const desktop = useDesktopLayout();
  const insets = useSafeAreaInsets();
  const tabInset = useTabBarInset();
  const [permission, requestPermission] = useCameraPermissions();
  const session = useSessionStore(selectCurrentSession);
  const pending = useSyncStore((s) => s.pending);
  const failed = useSyncStore((s) => s.failed);
  const online = useSyncStore((s) => s.online);

  const [focused, setFocused] = useState(false);
  const [torch, setTorch] = useState(false);
  const [zoomIndex, setZoomIndex] = useState(0);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualText, setManualText] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);

  const gate = useMemo(() => createScanGate(), []);
  const lockRef = useRef(false);

  useFocusEffect(
    useCallback(() => {
      lockRef.current = false;
      gate.reset();
      setFocused(true);
      return () => {
        setFocused(false);
        setTorch(false);
      };
    }, [gate]),
  );

  const openLookup = useCallback(
    (code: string) => {
      if (lockRef.current) return;
      lockRef.current = true;
      router.push({ pathname: '/lookup', params: { code } });
    },
    [router],
  );

  const onScanned = useCallback(
    (result: BarcodeScanningResult) => {
      if (lockRef.current) return;
      const code = gate.accept(result.type, result.data);
      if (!code) return;
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      openLookup(code);
    },
    [gate, openLookup],
  );

  const submitManual = () => {
    const code = normalizeProductCode(manualText);
    if (!isPlausibleProductCode(code)) {
      setManualError('Mã quá ngắn hoặc không hợp lệ.');
      return;
    }
    setManualOpen(false);
    setManualText('');
    setManualError(null);
    openLookup(code);
  };

  const scanning = focused && permission?.granted === true && !manualOpen;
  const zoom = SCAN.zoomLevels[zoomIndex] ?? 0;

  return (
    <View style={[styles.root, { backgroundColor: desktop ? colors.card : colors.background }]}>
      <CameraPermissionGate permission={permission} onRequest={requestPermission}>
        <View style={styles.root}>
          {focused ? (
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              autofocus="on"
              zoom={zoom}
              enableTorch={torch}
              barcodeScannerSettings={{ barcodeTypes: [...BARCODE_TYPES] }}
              onBarcodeScanned={scanning ? onScanned : undefined}
            />
          ) : null}

          {/* Vùng ngắm */}
          <View pointerEvents="none" style={styles.frameWrap}>
            <View style={styles.frame}>
              <View style={[styles.corner, styles.tl]} />
              <View style={[styles.corner, styles.tr]} />
              <View style={[styles.corner, styles.bl]} />
              <View style={[styles.corner, styles.br]} />
            </View>
            <AppText style={styles.hint}>Đưa mã vạch / QR trên tem vào khung</AppText>
          </View>

          {/* Thông tin đợt */}
          <View style={[styles.top, { paddingTop: insets.top + SPACING.sm }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Đợt kiểm kê ${session?.ten ?? ''}`}
              onPress={() => router.push('/session-form')}
              style={styles.sessionChip}>
              <Ionicons name="folder-open-outline" size={18} color="#FFFFFF" />
              <View style={styles.flex}>
                <AppText style={styles.sessionTitle} numberOfLines={1}>
                  {session?.ten}
                </AppText>
                <AppText style={styles.sessionSub} numberOfLines={1}>
                  {session ? `${formatDateVi(session.ngay)} · ${session.kho_quay} · ${session.tab || 'chưa chọn tab'}` : ''}
                </AppText>
              </View>
              {pending + failed > 0 ? (
                <View style={[styles.pill, { backgroundColor: failed > 0 ? colors.dangerFill : colors.primaryFill }]}>
                  <AppText style={styles.pillText}>{pending + failed} chờ gửi</AppText>
                </View>
              ) : null}
              {!online ? (
                <View style={[styles.pill, { backgroundColor: '#555' }]}>
                  <AppText style={styles.pillText}>Offline</AppText>
                </View>
              ) : null}
            </Pressable>
          </View>

          {/* Điều khiển */}
          <View style={[styles.controls, { paddingBottom: SPACING.lg + tabInset }]}>
            <View style={styles.controlRow}>
              <IconButton
                icon={torch ? 'flash' : 'flash-outline'}
                label={torch ? 'Tắt đèn flash' : 'Bật đèn flash'}
                active={torch}
                tone="overlay"
                onPress={() => setTorch((v) => !v)}
              />
              <IconButton
                icon="search-outline"
                label={`Thu phóng ${zoomIndex + 1}/${SCAN.zoomLevels.length}`}
                active={zoomIndex > 0}
                tone="overlay"
                onPress={() => setZoomIndex((i) => (i + 1) % SCAN.zoomLevels.length)}
              />
              <Button
                title="Nhập mã tay"
                icon="create-outline"
                variant="light"
                style={[styles.manualButton, desktop && styles.manualButtonDesktop]}
                onPress={() => setManualOpen(true)}
              />
            </View>
          </View>
        </View>
      </CameraPermissionGate>

      {/* Quyền camera bị từ chối vẫn cho nhập tay */}
      {permission && !permission.granted ? (
        <View style={[styles.manualFallback, desktop && styles.manualFallbackDesktop, { paddingBottom: SPACING.lg + tabInset }]}>
          <Button
            title="Nhập mã tay"
            icon="create-outline"
            variant="secondary"
            style={desktop ? styles.manualFallbackButtonDesktop : undefined}
            onPress={() => setManualOpen(true)}
          />
        </View>
      ) : null}

      <Modal visible={manualOpen} transparent animationType="fade" onRequestClose={() => setManualOpen(false)}>
        <View style={[styles.modalBackdrop, { backgroundColor: colors.overlay }]}>
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <AppText variant="heading">Nhập mã sản phẩm</AppText>
            <AppText muted>Dùng khi tem bị hỏng hoặc không quét được. Giữ nguyên số 0 ở đầu nếu có.</AppText>
            <Field
              label="Mã sản phẩm"
              value={manualText}
              onChangeText={(t) => {
                setManualText(t);
                setManualError(null);
              }}
              autoFocus
              autoCapitalize="characters"
              autoCorrect={false}
              onSubmitEditing={submitManual}
              error={manualError ?? undefined}
              placeholder="Ví dụ: 1011855547"
            />
            <View style={styles.modalActions}>
              <Button title="Hủy" variant="secondary" style={styles.flex} onPress={() => setManualOpen(false)} />
              <Button title="Tra cứu" icon="search" style={styles.flex} onPress={submitManual} />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const CORNER = 34;
const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  frameWrap: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  frame: { width: FRAME_W, height: FRAME_H },
  corner: { position: 'absolute', width: CORNER, height: CORNER, borderColor: '#FFFFFF' },
  tl: { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 10 },
  tr: { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 10 },
  bl: { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 10 },
  br: { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 10 },
  hint: {
    color: '#FFFFFF',
    marginTop: SPACING.lg,
    backgroundColor: 'rgba(28,28,30,0.72)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    overflow: 'hidden',
    fontSize: 15,
    fontWeight: '500',
  },
  top: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: SPACING.lg },
  sessionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: 'rgba(28,28,30,0.72)',
    borderRadius: 14,
    minHeight: 44,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
  },
  sessionTitle: { color: '#FFFFFF', fontWeight: '600', fontSize: 17 },
  sessionSub: { color: '#D8D4CA', fontSize: 13 },
  pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  pillText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  controls: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: SPACING.lg },
  controlRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  manualButton: { flex: 1 },
  manualButtonDesktop: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', alignSelf: 'center' },
  manualFallback: { padding: SPACING.lg },
  manualFallbackDesktop: { alignItems: 'center' },
  manualFallbackButtonDesktop: { alignSelf: 'center' },
  modalBackdrop: { flex: 1, justifyContent: 'center', padding: SPACING.lg },
  modalCard: { width: '100%', maxWidth: 420, alignSelf: 'center', borderRadius: 14, padding: SPACING.lg, gap: SPACING.md },
  modalActions: { flexDirection: 'row', gap: SPACING.md },
});
