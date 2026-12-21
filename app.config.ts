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
    // Bản web là file JS công khai: không nhúng token, mỗi máy nhập token hoặc mở link cài đặt.
    sheetsApiToken: process.env.WEB_BUILD === '1' ? '' : (process.env.SHEETS_API_TOKEN ?? ''),
  },
});
