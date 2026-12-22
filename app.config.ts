import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Đọc biến môi trường từ `.env` (Expo CLI tự nạp) và đưa vào `extra`
 * để app đọc qua `expo-constants`. Xem `.env.example`.
 */
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...(config as ExpoConfig),
  extra: {
    ...config.extra,
    sheetsApiUrl: process.env.SHEETS_API_URL ?? '',
    sheetsApiToken: process.env.SHEETS_API_TOKEN ?? '',
    googleWebClientId: process.env.GOOGLE_WEB_CLIENT_ID ?? '',
    googleIosClientId: process.env.GOOGLE_IOS_CLIENT_ID ?? '',
    googleAndroidClientId: process.env.GOOGLE_ANDROID_CLIENT_ID ?? '',
  },
});
