import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { DEFAULT_IMAGE_PRESET, DEFAULTS, type ImageQualityPreset } from '@/config/appConfig';
import { ENV } from '@/config/env';
import type { WeightUnit } from '@/config/units';
import { secureStorage } from '@/services/secureStorage';

const TOKEN_KEY = 'sheets_api_token';

export type ThemeMode = 'system' | 'light' | 'dark';

interface SettingsState {
  /** URL Apps Script do người dùng nhập; rỗng thì dùng giá trị trong .env. */
  apiUrl: string;
  /** Token do người dùng nhập (SecureStore trên điện thoại, localStorage trên web; không persist qua AsyncStorage). */
  apiToken: string;
  tokenLoaded: boolean;
  inspectorName: string;
  defaultUnit: WeightUnit;
  /** Đơn vị hiển thị trên cân điện tử, dùng khi OCR không nhận ra đơn vị. */
  scaleDisplayUnit: WeightUnit;
  enabledUnits: WeightUnit[];
  /** Tự đọc trọng lượng từ ảnh ngay sau khi chụp. */
  autoOcr: boolean;
  imagePreset: ImageQualityPreset['key'];
  themeMode: ThemeMode;

  setApiUrl: (url: string) => void;
  setApiToken: (token: string) => Promise<void>;
  loadToken: () => Promise<void>;
  setInspectorName: (name: string) => void;
  setDefaultUnit: (unit: WeightUnit) => void;
  setScaleDisplayUnit: (unit: WeightUnit) => void;
  setEnabledUnits: (units: WeightUnit[]) => void;
  setAutoOcr: (enabled: boolean) => void;
  setImagePreset: (preset: ImageQualityPreset['key']) => void;
  setThemeMode: (mode: ThemeMode) => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set, get) => ({
      apiUrl: '',
      apiToken: '',
      tokenLoaded: false,
      inspectorName: '',
      defaultUnit: DEFAULTS.unit,
      scaleDisplayUnit: DEFAULTS.scaleDisplayUnit,
      enabledUnits: DEFAULTS.enabledUnits,
      autoOcr: true,
      imagePreset: DEFAULT_IMAGE_PRESET,
      themeMode: 'system',

      setApiUrl: (url) => set({ apiUrl: url.trim() }),
      setApiToken: async (token) => {
        const trimmed = token.trim();
        set({ apiToken: trimmed });
        if (trimmed) await secureStorage.setItem(TOKEN_KEY, trimmed);
        else await secureStorage.removeItem(TOKEN_KEY);
      },
      loadToken: async () => {
        if (get().tokenLoaded) return;
        try {
          const token = await secureStorage.getItem(TOKEN_KEY);
          set({ apiToken: token ?? '', tokenLoaded: true });
        } catch {
          set({ tokenLoaded: true });
        }
      },
      setInspectorName: (name) => set({ inspectorName: name.trim() }),
      setDefaultUnit: (unit) => set({ defaultUnit: unit }),
      setScaleDisplayUnit: (unit) => set({ scaleDisplayUnit: unit }),
      setEnabledUnits: (units) => {
        const next = units.length ? units : DEFAULTS.enabledUnits;
        const current = get().defaultUnit;
        set({ enabledUnits: next, defaultUnit: next.includes(current) ? current : next[0] });
      },
      setAutoOcr: (enabled) => set({ autoOcr: enabled }),
      setImagePreset: (preset) => set({ imagePreset: preset }),
      setThemeMode: (mode) => set({ themeMode: mode }),
    }),
    {
      name: 'settings-v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        apiUrl: state.apiUrl,
        inspectorName: state.inspectorName,
        defaultUnit: state.defaultUnit,
        scaleDisplayUnit: state.scaleDisplayUnit,
        enabledUnits: state.enabledUnits,
        autoOcr: state.autoOcr,
        imagePreset: state.imagePreset,
        themeMode: state.themeMode,
      }),
    },
  ),
);

export interface ApiConfig {
  url: string;
  token: string;
}

/** Cấu hình hiệu lực: giá trị người dùng nhập ưu tiên hơn `.env`. */
export function getApiConfig(): ApiConfig {
  const state = useSettingsStore.getState();
  return {
    url: state.apiUrl || ENV.sheetsApiUrl,
    token: state.apiToken || ENV.sheetsApiToken,
  };
}
