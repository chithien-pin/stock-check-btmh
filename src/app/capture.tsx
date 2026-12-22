import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CameraPermissionGate } from '@/components/CameraPermissionGate';
import { AppText, Button, IconButton } from '@/components/ui';
import { SPACING } from '@/config/theme';
import { useDesktopLayout } from '@/hooks/useDesktopLayout';
import { compressAndStoreImage, deleteImageFile } from '@/services/imageService';
import { useDraftStore } from '@/store/draftStore';
import { useSettingsStore } from '@/store/settingsStore';
import { userMessage } from '@/utils/errors';
import { showDialog } from '@/utils/dialog';

export default function CaptureScreen() {
  const insets = useSafeAreaInsets();
  const desktop = useDesktopLayout();
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView>(null);
  const recordId = useDraftStore((s) => s.recordId);
  const preset = useSettingsStore((s) => s.imagePreset);

  const [ready, setReady] = useState(false);
  const [torch, setTorch] = useState(false);
  const [shot, setShot] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const takePicture = async () => {
    if (!cameraRef.current || busy) return;
    setBusy(true);
    try {
      const picture = await cameraRef.current.takePictureAsync({ quality: 0.9, exif: false });
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      setShot(picture.uri);
    } catch (error) {
      showDialog('Không chụp được ảnh', userMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const acceptPhoto = async () => {
    if (!shot || !recordId) return;
    setBusy(true);
    try {
      const previous = useDraftStore.getState().photoUri;
      const result = await compressAndStoreImage(shot, `draft-${recordId}`, preset);
      if (previous && previous !== result.uri) deleteImageFile(previous);
      useDraftStore.getState().setPhoto(result.uri);
      router.back();
    } catch (error) {
      showDialog('Không xử lý được ảnh', userMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const close = () => router.back();

  if (shot) {
    return (
      <View style={styles.dark}>
        <Image source={{ uri: shot }} style={StyleSheet.absoluteFill} contentFit="contain" />
        <View style={[styles.previewBar, { paddingBottom: insets.bottom + SPACING.lg }]}>
          <AppText style={styles.previewHint}>
            Kiểm tra ảnh: phải thấy rõ sản phẩm và số trên màn hình cân.
          </AppText>
          <View style={styles.row}>
            <Button
              title="Chụp lại"
              icon="refresh-outline"
              variant="secondary"
              style={styles.flex}
              disabled={busy}
              onPress={() => setShot(null)}
            />
            <Button
              title="Dùng ảnh này"
              icon="checkmark"
              style={styles.flex}
              loading={busy}
              onPress={acceptPhoto}
            />
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.dark}>
      <CameraPermissionGate permission={permission} onRequest={requestPermission}>
        <CameraView
          ref={cameraRef}
          style={StyleSheet.absoluteFill}
          facing="back"
          autofocus="on"
          enableTorch={torch}
          animateShutter
          onCameraReady={() => setReady(true)}
        />
        <View style={[styles.topBar, { paddingTop: insets.top + SPACING.sm }]}>
          <IconButton icon="close" label="Đóng camera" tone="overlay" onPress={close} />
          <IconButton
            icon={torch ? 'flash' : 'flash-outline'}
            label={torch ? 'Tắt đèn flash' : 'Bật đèn flash'}
            active={torch}
            tone="overlay"
            onPress={() => setTorch((v) => !v)}
          />
        </View>
        <View pointerEvents="none" style={styles.tipWrap}>
          <AppText style={styles.tip}>Chụp sao cho thấy cả sản phẩm và màn hình cân điện tử</AppText>
        </View>
        <View style={[styles.bottomBar, { paddingBottom: insets.bottom + SPACING.lg }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Chụp ảnh"
            disabled={!ready || busy}
            onPress={takePicture}
            style={[styles.shutterOuter, { opacity: ready && !busy ? 1 : 0.5 }]}>
            <View style={styles.shutterInner} />
          </Pressable>
        </View>
      </CameraPermissionGate>
      {permission && !permission.granted ? (
        <View style={[styles.closeFallback, desktop && styles.closeFallbackDesktop, { paddingBottom: insets.bottom + SPACING.lg }]}>
          <Button title="Đóng" variant="secondary" style={desktop ? styles.closeFallbackButtonDesktop : undefined} onPress={close} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  dark: { flex: 1, backgroundColor: '#000000' },
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: SPACING.md },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
  },
  tipWrap: { position: 'absolute', top: 110, left: 0, right: 0, alignItems: 'center', paddingHorizontal: SPACING.lg },
  tip: {
    color: '#FFFFFF',
    backgroundColor: 'rgba(0,0,0,0.55)',
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
    borderRadius: 20,
    overflow: 'hidden',
    textAlign: 'center',
  },
  bottomBar: { position: 'absolute', bottom: 0, left: 0, right: 0, alignItems: 'center' },
  shutterOuter: {
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: { width: 62, height: 62, borderRadius: 31, backgroundColor: '#FFFFFF' },
  previewBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: SPACING.lg,
    gap: SPACING.md,
    backgroundColor: 'rgba(0,0,0,0.65)',
  },
  previewHint: { color: '#FFFFFF', textAlign: 'center' },
  closeFallback: { padding: SPACING.lg },
  closeFallbackDesktop: { alignItems: 'center' },
  closeFallbackButtonDesktop: { alignSelf: 'center' },
});
