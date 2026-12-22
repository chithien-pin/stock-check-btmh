import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { DEFAULT_IMAGE_PRESET, DEFAULTS, type ImageQualityPreset } from '@/config/appConfig';
import { ENV } from '@/config/env';
import type { WeightUnit } from '@/config/units';

export type ThemeMode = 'system' | 'light' | 'dark';

interface SettingsState {
  inspectorName: string;
  defaultUnit: WeightUnit;
  /** Đơn vị hiển thị trên cân điện tử, dùng khi OCR không nhận ra đơn vị. */
  scaleDisplayUnit: WeightUnit;
  enabledUnits: WeightUnit[];
  /** Tự đọc trọng lượng từ ảnh ngay sau khi chụp. */
  autoOcr: boolean;
  imagePreset: ImageQualityPreset['key'];
  themeMode: ThemeMode;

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
      inspectorName: '',
      defaultUnit: DEFAULTS.unit,
      scaleDisplayUnit: DEFAULTS.scaleDisplayUnit,
      enabledUnits: DEFAULTS.enabledUnits,
      autoOcr: true,
      imagePreset: DEFAULT_IMAGE_PRESET,
      themeMode: 'system',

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

/** Cấu hình Apps Script lấy từ biến môi trường lúc build. */
export function getApiConfig(): ApiConfig {
  return {
    url: ENV.sheetsApiUrl,
    token: ENV.sheetsApiToken,
  };
}
