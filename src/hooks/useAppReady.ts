import { useEffect, useState } from 'react';

import { getDb } from '@/db/database';
import { applySetupFromLocation, registerServiceWorker } from '@/services/webPlatform';
import { useAuthStore } from '@/store/authStore';
import { useSessionStore } from '@/store/sessionStore';
import { useSettingsStore } from '@/store/settingsStore';

interface Persisted {
  persist: {
    hasHydrated: () => boolean;
    onFinishHydration: (fn: () => void) => () => void;
  };
}

function useHydrated(store: Persisted): boolean {
  const [hydrated, setHydrated] = useState(() => store.persist.hasHydrated());
  useEffect(() => store.persist.onFinishHydration(() => setHydrated(true)), [store]);
  return hydrated;
}

export interface AppReadyState {
  ready: boolean;
  error: string | null;
}

/** Chờ các store được nạp lại từ AsyncStorage, token và cơ sở dữ liệu SQLite. */
export function useAppReady(): AppReadyState {
  const settings = useHydrated(useSettingsStore);
  const auth = useHydrated(useAuthStore);
  const sessions = useHydrated(useSessionStore);
  const [resourcesReady, setResourcesReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await Promise.all([getDb(), useSettingsStore.getState().loadToken()]);
        await applySetupFromLocation();
        registerServiceWorker();
        if (!cancelled) setResourcesReady(true);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Không khởi tạo được dữ liệu.');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return { ready: settings && auth && sessions && resourcesReady, error };
}
