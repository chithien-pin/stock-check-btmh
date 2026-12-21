import { AppState } from 'react-native';
import * as Network from 'expo-network';

import { SYNC } from '@/config/appConfig';
import { outboxStore } from '@/db/outboxStore';
import { markRecordSynced, setRecordSyncStatus } from '@/db/recordsRepo';
import { useSessionStore } from '@/store/sessionStore';
import { getApiConfig } from '@/store/settingsStore';
import { useSyncStore } from '@/store/syncStore';

import { sheetsApi } from './api';
import { readImageBase64 } from './imageService';
import { isOnline } from './network';
import { reconcileOutbox, repairSessionTabs } from './outboxOps';
import { SyncEngine, type SyncSummary } from './syncEngine';

export const syncEngine = new SyncEngine({
  store: outboxStore,
  api: sheetsApi,
  readImageBase64,
  isOnline,
  isConfigured: () => {
    const { url, token } = getApiConfig();
    return Boolean(url && token);
  },
  onItemSynced: async (item) => {
    if (item.kind === 'save_record') {
      const url = typeof item.payload.anh_url === 'string' && item.payload.anh_url ? item.payload.anh_url : null;
      await markRecordSynced(item.refId, url, item.id);
    }
  },
  onItemFailed: async (item) => {
    if (item.kind === 'save_record') await setRecordSyncStatus(item.refId, 'failed');
  },
});

export async function refreshSyncCounts(): Promise<void> {
  const counts = await outboxStore.counts();
  useSyncStore.getState().setCounts({
    pending: counts.pending + counts.syncing,
    failed: counts.failed,
  });
}

/** Chạy một lượt đồng bộ và cập nhật trạng thái hiển thị. An toàn khi gọi nhiều lần. */
export async function triggerSync(): Promise<SyncSummary> {
  const store = useSyncStore.getState();
  store.setRunning(true);
  try {
    const summary = await syncEngine.runOnce();
    useSyncStore
      .getState()
      .setLastRun(Date.now(), summary.status === 'not_configured' ? 'Chưa cấu hình Apps Script.' : null);
    return summary;
  } finally {
    useSyncStore.getState().setRunning(false);
    await refreshSyncCounts();
  }
}

export async function retryOutbox(id: string | null): Promise<void> {
  await outboxStore.retry(id, Date.now());
  await refreshSyncCounts();
  await triggerSync();
}

export async function startSyncRuntime(): Promise<() => void> {
  await outboxStore.resetStuck(Date.now());
  await repairSessionTabs(useSessionStore.getState().sessions);
  await reconcileOutbox();
  await refreshSyncCounts();

  const online = await isOnline();
  useSyncStore.getState().setOnline(online);
  void triggerSync();

  const unsubscribeEngine = syncEngine.subscribe(() => {
    void refreshSyncCounts();
  });

  const networkSub = Network.addNetworkStateListener((state) => {
    const nowOnline = Boolean(state.isConnected) && state.isInternetReachable !== false;
    useSyncStore.getState().setOnline(nowOnline);
    if (nowOnline) void triggerSync();
  });

  const appStateSub = AppState.addEventListener('change', (status) => {
    if (status === 'active') void triggerSync();
  });

  const interval = setInterval(() => {
    if (useSyncStore.getState().pending > 0) void triggerSync();
  }, SYNC.pollIntervalMs);

  return () => {
    unsubscribeEngine();
    networkSub.remove();
    appStateSub.remove();
    clearInterval(interval);
  };
}
