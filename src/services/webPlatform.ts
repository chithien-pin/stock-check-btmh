import { Platform } from 'react-native';

import { useSettingsStore } from '@/store/settingsStore';

/*
 * Tiện ích chỉ dùng trên bản web:
 * - Link cài đặt `https://<app>/#setup=<...>` để máy mới nhận sẵn URL Apps Script + token.
 *   Dùng phần `#` nên giá trị không bị gửi lên máy chủ web hay ghi vào log.
 * - Service worker để mở lại app khi mất mạng.
 */

const SETUP_PARAM = 'setup';

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(value: string): string {
  const b64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
}

export function buildSetupLink(url: string, token: string): string | null {
  if (Platform.OS !== 'web' || !globalThis.location) return null;
  return `${globalThis.location.origin}/#${SETUP_PARAM}=${toBase64Url(JSON.stringify({ u: url, t: token }))}`;
}

/** Đọc link cài đặt (nếu có) rồi xóa khỏi thanh địa chỉ. Trả về true nếu đã áp dụng. */
export async function applySetupFromLocation(): Promise<boolean> {
  if (Platform.OS !== 'web' || !globalThis.location) return false;
  const match = globalThis.location.hash.match(new RegExp(`[#&]${SETUP_PARAM}=([^&]+)`));
  if (!match) return false;
  globalThis.history?.replaceState(null, '', globalThis.location.pathname + globalThis.location.search);
  try {
    const data = JSON.parse(fromBase64Url(match[1])) as { u?: string; t?: string };
    const settings = useSettingsStore.getState();
    if (data.u) settings.setApiUrl(data.u);
    if (data.t) await settings.setApiToken(data.t);
    return Boolean(data.u || data.t);
  } catch {
    return false;
  }
}

export function registerServiceWorker(): void {
  if (Platform.OS !== 'web' || __DEV__) return;
  const nav = globalThis.navigator as Navigator | undefined;
  if (!nav?.serviceWorker) return;
  nav.serviceWorker.register('/sw.js').catch(() => undefined);
}
