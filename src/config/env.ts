import Constants from 'expo-constants';

interface ExtraConfig {
  sheetsApiUrl?: string;
  sheetsApiToken?: string;
}

const extra = (Constants.expoConfig?.extra ?? {}) as ExtraConfig;

/**
 * URL và token Apps Script đọc từ `.env` lúc build
 * (qua `app.config.ts` -> `expo-constants`). App dùng thẳng các giá trị này.
 */
export const ENV = {
  sheetsApiUrl: (extra.sheetsApiUrl ?? '').trim(),
  sheetsApiToken: (extra.sheetsApiToken ?? '').trim(),
};
