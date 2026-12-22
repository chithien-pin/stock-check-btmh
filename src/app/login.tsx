import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GoogleLoginButton } from '@/components/GoogleLoginButton';
import { AppText } from '@/components/ui';
import { isGoogleLoginConfigured } from '@/config/env';
import { FONT, LOGIN_BG } from '@/config/theme';

const LOGO = require('../../assets/images/splash-icon.png');

export default function LoginScreen() {
  const [error, setError] = useState<string | null>(null);
  const googleReady = isGoogleLoginConfigured();
  const onGoogleError = useCallback((message: string) => setError(message || null), []);

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <View pointerEvents="none" style={styles.shapes}>
        <View style={[styles.plane, styles.planeA]} />
        <View style={[styles.plane, styles.planeB]} />
        <View style={[styles.plane, styles.planeC]} />
        <View style={[styles.plane, styles.planeD]} />
        <View style={[styles.plane, styles.planeE]} />
      </View>

      <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          bounces={false}
          showsVerticalScrollIndicator={false}>
          <View style={styles.hero}>
            <Image
              source={LOGO}
              style={styles.logo}
              contentFit="contain"
              accessibilityLabel="Logo Kiểm kê BTMH"
            />
            <AppText style={styles.title}>Kiểm kê BTMH</AppText>
            <AppText style={styles.subtitle}>Bảo Tín Mạnh Hải · Vàng bạc đá quý</AppText>
          </View>

          <View style={styles.actions}>
            {error ? <AppText style={styles.error}>{error}</AppText> : null}
            {googleReady ? (
              <GoogleLoginButton onBrand onError={onGoogleError} />
            ) : (
              <AppText style={styles.hint}>
                Chưa cấu hình đăng nhập Google. Điền GOOGLE_WEB_CLIENT_ID rồi build lại.
              </AppText>
            )}
            <AppText style={styles.footer}>Dùng tài khoản Google đã gắn với nhân viên</AppText>
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const fontFamily = FONT ? { fontFamily: FONT } : null;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: LOGIN_BG },
  shapes: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  plane: { position: 'absolute' },
  planeA: {
    width: 420,
    height: 420,
    backgroundColor: 'rgba(255,255,255,0.07)',
    top: -180,
    left: -160,
    transform: [{ rotate: '28deg' }],
  },
  planeB: {
    width: 280,
    height: 520,
    backgroundColor: 'rgba(0, 32, 92, 0.18)',
    top: -80,
    right: -140,
    transform: [{ rotate: '22deg' }],
  },
  planeC: {
    width: 360,
    height: 220,
    backgroundColor: 'rgba(255,255,255,0.06)',
    top: 210,
    left: -120,
    transform: [{ rotate: '-16deg' }],
  },
  planeD: {
    width: 300,
    height: 300,
    backgroundColor: 'rgba(0, 40, 110, 0.16)',
    bottom: 80,
    right: -90,
    transform: [{ rotate: '18deg' }],
  },
  planeE: {
    width: 260,
    height: 180,
    backgroundColor: 'rgba(255,255,255,0.05)',
    bottom: -40,
    left: -50,
    transform: [{ rotate: '-24deg' }],
  },
  safe: { flex: 1 },
  scroll: { flexGrow: 1, paddingHorizontal: 28, paddingBottom: 12 },
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingTop: 24, paddingBottom: 32 },
  logo: { width: 148, height: 148, marginBottom: 8 },
  title: { ...fontFamily, color: '#FFFFFF', fontSize: 32, fontWeight: '700', textAlign: 'center' },
  subtitle: { ...fontFamily, color: 'rgba(255,255,255,0.92)', fontSize: 17, textAlign: 'center' },
  actions: { gap: 14, paddingBottom: 8, width: '100%', maxWidth: 400, alignSelf: 'center' },
  error: { ...fontFamily, color: '#FFFFFF', fontSize: 15, textAlign: 'center' },
  hint: { ...fontFamily, color: '#FFFFFF', fontSize: 15, textAlign: 'center' },
  footer: { ...fontFamily, color: 'rgba(255,255,255,0.92)', fontSize: 13, textAlign: 'center' },
});
