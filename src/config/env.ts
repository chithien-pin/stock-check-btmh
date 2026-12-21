import Constants from 'expo-constants';

interface ExtraConfig {
  sheetsApiUrl?: string;
  sheetsApiToken?: string;
}

const extra = (Constants.expoConfig?.extra ?? {}) as ExtraConfig;

/**
 * Giá trị mặc định đọc từ `.env` (qua `app.config.ts` -> `expo-constants`).
 * Người dùng có thể ghi đè trong màn hình Cài đặt.
 */
export const ENV = {
  sheetsApiUrl: (extra.sheetsApiUrl ?? '').trim(),
  sheetsApiToken: (extra.sheetsApiToken ?? '').trim(),
};
