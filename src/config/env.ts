import Constants from 'expo-constants';
import { Platform } from 'react-native';

interface ExtraConfig {
  sheetsApiUrl?: string;
  sheetsApiToken?: string;
  googleWebClientId?: string;
  googleIosClientId?: string;
  googleAndroidClientId?: string;
}

const extra = (Constants.expoConfig?.extra ?? {}) as ExtraConfig;

/**
 * Cấu hình đọc từ `.env` lúc build
 * (qua `app.config.ts` -> `expo-constants`).
 */
export const ENV = {
  sheetsApiUrl: (extra.sheetsApiUrl ?? '').trim(),
  sheetsApiToken: (extra.sheetsApiToken ?? '').trim(),
  googleWebClientId: (extra.googleWebClientId ?? '').trim(),
  googleIosClientId: (extra.googleIosClientId ?? '').trim(),
  googleAndroidClientId: (extra.googleAndroidClientId ?? '').trim(),
};

export function isGoogleLoginConfigured(): boolean {
  if (Platform.OS === 'ios') return Boolean(ENV.googleIosClientId || ENV.googleWebClientId);
  if (Platform.OS === 'android') return Boolean(ENV.googleAndroidClientId || ENV.googleWebClientId);
  return Boolean(ENV.googleWebClientId);
}
