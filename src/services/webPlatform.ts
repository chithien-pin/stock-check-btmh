import { Platform } from 'react-native';

/** Service worker để mở lại app khi mất mạng. */
export function registerServiceWorker(): void {
  if (Platform.OS !== 'web' || __DEV__) return;
  const nav = globalThis.navigator as Navigator | undefined;
  if (!nav?.serviceWorker) return;
  nav.serviceWorker.register('/sw.js').catch(() => undefined);
}
