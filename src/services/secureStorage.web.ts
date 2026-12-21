/*
 * Trình duyệt không có kho bảo mật như Keychain/Keystore: token nằm trong localStorage
 * của đúng tên miền web app. Ai dùng được trình duyệt đó thì đọc được token.
 */
const PREFIX = 'secure:';

export const secureStorage = {
  getItem: async (key: string) => globalThis.localStorage?.getItem(PREFIX + key) ?? null,
  setItem: async (key: string, value: string) => globalThis.localStorage?.setItem(PREFIX + key, value),
  removeItem: async (key: string) => globalThis.localStorage?.removeItem(PREFIX + key),
};
