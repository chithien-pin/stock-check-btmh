import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { Employee } from '@/types';

interface AuthState {
  employees: Employee[];
  /** Salt dùng khi băm PIN (do Apps Script cung cấp). */
  salt: string;
  employeesUpdatedAt: string | null;
  /** Tên người đang đăng nhập (null = chưa đăng nhập). */
  currentUser: string | null;

  setEmployees: (employees: Employee[], salt: string) => void;
  login: (name: string) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      employees: [],
      salt: '',
      employeesUpdatedAt: null,
      currentUser: null,

      setEmployees: (employees, salt) =>
        set({ employees, salt, employeesUpdatedAt: new Date().toISOString() }),
      login: (name) => set({ currentUser: name.trim() }),
      logout: () => set({ currentUser: null }),
    }),
    {
      name: 'auth-v1',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);
