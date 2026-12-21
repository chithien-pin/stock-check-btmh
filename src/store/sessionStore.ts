import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { Session } from '@/types';
import { localDateString } from '@/utils/date';

interface SessionState {
  sessions: Session[];
  currentId: string | null;

  createSession: (input: { ten: string; ngay: string; kho_quay: string; tab: string }) => Session;
  updateSession: (id: string, input: Partial<Pick<Session, 'ten' | 'ngay' | 'kho_quay' | 'tab'>>) => void;
  setCurrent: (id: string) => void;
  removeSession: (id: string) => void;
}

export const useSessionStore = create<SessionState>()(
  persist(
    (set, get) => ({
      sessions: [],
      currentId: null,

      createSession: ({ ten, ngay, kho_quay, tab }) => {
        const session: Session = {
          id: randomUUID(),
          ten: ten.trim(),
          ngay: ngay || localDateString(),
          kho_quay: kho_quay.trim(),
          tab: tab.trim(),
          created_at: new Date().toISOString(),
        };
        set({ sessions: [session, ...get().sessions], currentId: session.id });
        return session;
      },
      updateSession: (id, input) =>
        set({
          sessions: get().sessions.map((s) => (s.id === id ? { ...s, ...input } : s)),
        }),
      setCurrent: (id) => set({ currentId: id }),
      removeSession: (id) => {
        const sessions = get().sessions.filter((s) => s.id !== id);
        const currentId = get().currentId === id ? (sessions[0]?.id ?? null) : get().currentId;
        set({ sessions, currentId });
      },
    }),
    {
      name: 'sessions-v1',
      storage: createJSONStorage(() => AsyncStorage),
      version: 1,
      // Đợt tạo từ bản cũ chưa có tên tab Sheet.
      migrate: (persisted) => {
        const state = persisted as Pick<SessionState, 'sessions' | 'currentId'>;
        return {
          ...state,
          sessions: (state.sessions ?? []).map((s) => ({ ...s, tab: s.tab ?? '' })),
        } as SessionState;
      },
    },
  ),
);

export function selectCurrentSession(state: SessionState): Session | null {
  return state.sessions.find((s) => s.id === state.currentId) ?? null;
}
