import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { Employee } from '@/types';

export type LoginMethod = 'pin' | 'google';

interface AuthState {
  employees: Employee[];
  /** Salt dùng khi băm PIN (do Apps Script cung cấp). */
  salt: string;
  employeesUpdatedAt: string | null;
  /** Tên người đang đăng nhập (null = chưa đăng nhập). */
  currentUser: string | null;
  currentEmail: string | null;
  loginMethod: LoginMethod | null;

  setEmployees: (employees: Employee[], salt: string) => void;
  login: (name: string, extras?: { email?: string | null; method?: LoginMethod }) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      employees: [],
      salt: '',
      employeesUpdatedAt: null,
      currentUser: null,
      currentEmail: null,
      loginMethod: null,

      setEmployees: (employees, salt) =>
        set({ employees, salt, employeesUpdatedAt: new Date().toISOString() }),
      login: (name, extras) =>
        set({
          currentUser: name.trim(),
          currentEmail: extras?.email?.trim() || null,
          loginMethod: extras?.method ?? 'google',
        }),
      logout: () => set({ currentUser: null, currentEmail: null, loginMethod: null }),
    }),
    {
      name: 'auth-v1',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);
