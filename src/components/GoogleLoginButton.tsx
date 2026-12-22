import * as AuthSession from 'expo-auth-session';
import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';

import { GoogleLogo } from '@/components/GoogleLogo';
import { Button } from '@/components/ui';
import { ENV } from '@/config/env';
import { sheetsApi } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import { useSettingsStore } from '@/store/settingsStore';
import { userMessage } from '@/utils/errors';

WebBrowser.maybeCompleteAuthSession();

function googleErrorMessage(message: string | undefined): string {
  const text = (message || '').trim();
  if (!text) return 'Đăng nhập Google thất bại.';
  if (/popup window was blocked|failed to open/i.test(text)) {
    return 'Trình duyệt chặn cửa sổ đăng nhập Google. Cho phép popup rồi thử lại.';
  }
  return text;
}

async function idTokenFromResult(
  result: AuthSession.AuthSessionResult,
  request: AuthSession.AuthRequest,
): Promise<string> {
  if (result.type !== 'success') return '';
  if (result.params.id_token) return result.params.id_token;
  if (!result.params.code) return '';

  const token = await AuthSession.exchangeCodeAsync(
    {
      clientId: request.clientId,
      code: result.params.code,
      redirectUri: request.redirectUri,
      extraParams: { code_verifier: request.codeVerifier ?? '' },
    },
    Google.discovery,
  );
  return token.idToken ?? '';
}

export function GoogleLoginButton({
  disabled,
  onError,
  onBrand,
}: {
  disabled?: boolean;
  onError: (message: string) => void;
  onBrand?: boolean;
}) {
  const login = useAuthStore((s) => s.login);
  const setInspectorName = useSettingsStore((s) => s.setInspectorName);
  const [busy, setBusy] = useState(false);

  const [request, , promptAsync] = Google.useIdTokenAuthRequest({
    webClientId: ENV.googleWebClientId || undefined,
    iosClientId: ENV.googleIosClientId || ENV.googleWebClientId || undefined,
    androidClientId: ENV.googleAndroidClientId || ENV.googleWebClientId || undefined,
    selectAccount: true,
  });

  const onPress = async () => {
    if (!request) return;
    onError('');
    setBusy(true);
    try {
      const result = await promptAsync();
      if (result.type === 'cancel' || result.type === 'dismiss') return;
      if (result.type === 'error') {
        onError(googleErrorMessage(result.error?.message));
        return;
      }
      if (result.type !== 'success') return;

      const idToken = await idTokenFromResult(result, request);
      if (!idToken) {
        onError('Google không trả về id_token.');
        return;
      }

      const loginResult = await sheetsApi.loginWithGoogle(idToken);
      setInspectorName(loginResult.ten);
      login(loginResult.ten, { email: loginResult.email, method: 'google' });
    } catch (error) {
      onError(googleErrorMessage(userMessage(error)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button
      title="Đăng nhập bằng Google"
      leading={<GoogleLogo />}
      variant={onBrand ? 'light' : 'secondary'}
      style={onBrand ? { borderRadius: 999, alignSelf: 'stretch' } : undefined}
      loading={busy}
      disabled={disabled || !request}
      onPress={() => {
        void onPress();
      }}
    />
  );
}
