import { SCAN } from '@/config/appConfig';
import { isPlausibleProductCode, normalizeProductCode } from './productCode';

export interface ScanGateOptions {
  cooldownMs: number;
  confirmations1D: number;
  confirmationsQr: number;
  confirmWindowMs: number;
  minLength: number;
}

export const DEFAULT_SCAN_GATE_OPTIONS: ScanGateOptions = {
  cooldownMs: SCAN.cooldownMs,
  confirmations1D: SCAN.confirmations1D,
  confirmationsQr: SCAN.confirmationsQr,
  confirmWindowMs: SCAN.confirmWindowMs,
  minLength: SCAN.minLength,
};

export interface ScanGate {
  /** Trả về mã đã chuẩn hóa nếu chấp nhận lần quét này, ngược lại null. */
  accept(type: string, rawData: string): string | null;
  reset(): void;
}

/**
 * Chống quét lặp (cooldown) và chống đọc sai barcode 1D (cần đọc trùng nhau liên tiếp).
 * Thuần logic, nhận đồng hồ qua tham số `now` để dễ kiểm thử.
 */
export function createScanGate(
  options: ScanGateOptions = DEFAULT_SCAN_GATE_OPTIONS,
  now: () => number = Date.now,
): ScanGate {
  let lastAccepted: { code: string; at: number } | null = null;
  let candidate: { code: string; count: number; at: number } | null = null;

  return {
    accept(type, rawData) {
      const code = normalizeProductCode(rawData);
      if (!isPlausibleProductCode(code, options.minLength)) return null;

      const t = now();
      if (lastAccepted && lastAccepted.code === code && t - lastAccepted.at < options.cooldownMs) {
        return null;
      }

      const required = /qr/i.test(type) ? options.confirmationsQr : options.confirmations1D;
      if (required <= 1) {
        lastAccepted = { code, at: t };
        candidate = null;
        return code;
      }

      if (candidate && candidate.code === code && t - candidate.at <= options.confirmWindowMs) {
        candidate = { code, count: candidate.count + 1, at: t };
      } else {
        candidate = { code, count: 1, at: t };
      }

      if (candidate.count >= required) {
        lastAccepted = { code, at: t };
        candidate = null;
        return code;
      }
      return null;
    },
    reset() {
      lastAccepted = null;
      candidate = null;
    },
  };
}
