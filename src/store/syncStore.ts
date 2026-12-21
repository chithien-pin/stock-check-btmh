import { create } from 'zustand';

interface SyncState {
  pending: number;
  failed: number;
  running: boolean;
  online: boolean;
  lastRunAt: number | null;
  lastError: string | null;
  setCounts: (counts: { pending: number; failed: number }) => void;
  setRunning: (running: boolean) => void;
  setOnline: (online: boolean) => void;
  setLastRun: (at: number, error: string | null) => void;
}

export const useSyncStore = create<SyncState>()((set) => ({
  pending: 0,
  failed: 0,
  running: false,
  online: true,
  lastRunAt: null,
  lastError: null,
  setCounts: ({ pending, failed }) => set({ pending, failed }),
  setRunning: (running) => set({ running }),
  setOnline: (online) => set({ online }),
  setLastRun: (lastRunAt, lastError) => set({ lastRunAt, lastError }),
}));
