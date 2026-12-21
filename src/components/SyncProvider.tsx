import { useEffect, type ReactNode } from 'react';

import { startSyncRuntime } from '@/services/syncRuntime';

/** Khởi động đồng bộ nền: theo dõi mạng, app quay lại foreground và chu kỳ thử lại. */
export function SyncProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    let cancelled = false;
    let stop: (() => void) | undefined;
    startSyncRuntime()
      .then((cleanup) => {
        if (cancelled) cleanup();
        else stop = cleanup;
      })
      .catch(() => {
        // Lỗi khởi động đồng bộ không được làm sập app; hàng đợi vẫn nằm trong SQLite.
      });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, []);

  return <>{children}</>;
}
