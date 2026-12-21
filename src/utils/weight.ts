import { STORAGE_DECIMALS, UNITS, type WeightUnit } from '@/config/units';

/**
 * Đọc số thập phân do người dùng nhập. Chấp nhận dấu `,` hoặc `.` làm dấu thập phân.
 * Trả về null nếu không hợp lệ (rỗng, có chữ, nhiều dấu thập phân...).
 */
export function parseDecimal(input: string | null | undefined): number | null {
  if (input == null) return null;
  const text = String(input).trim().replace(/\s+/g, '').replace(',', '.');
  if (!/^\d*\.?\d+$|^\d+\.$/.test(text)) return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

/** Số chữ số thập phân người dùng đã gõ. */
export function countDecimals(input: string): number {
  const text = input.trim().replace(',', '.');
  const index = text.indexOf('.');
  return index === -1 ? 0 : text.length - index - 1;
}

export function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function toGram(value: number, unit: WeightUnit): number {
  return value * UNITS[unit].gramsPerUnit;
}

export function fromGram(gram: number, unit: WeightUnit): number {
  return gram / UNITS[unit].gramsPerUnit;
}

export function convertWeight(value: number, from: WeightUnit, to: WeightUnit): number {
  if (from === to) return value;
  return fromGram(toGram(value, from), to);
}

export interface NormalizedWeight {
  /** Gram, làm tròn 3 số thập phân. */
  gram: number;
  /** Chỉ, làm tròn 4 số thập phân (khớp biên bản). */
  chi: number;
  /** Lượng, làm tròn 5 số thập phân. */
  luong: number;
}

/** Quy đổi giá trị người dùng nhập sang các đơn vị lưu trữ. */
export function normalizeWeight(value: number, unit: WeightUnit): NormalizedWeight {
  return {
    gram: roundTo(toGram(value, unit), STORAGE_DECIMALS.g),
    chi: roundTo(convertWeight(value, unit, 'chi'), STORAGE_DECIMALS.chi),
    luong: roundTo(convertWeight(value, unit, 'luong'), UNITS.luong.decimals),
  };
}

/** Định dạng số, bỏ các số 0 thừa ở cuối (tối đa `decimals` chữ số thập phân). */
export function formatNumber(value: number, decimals: number): string {
  if (!Number.isFinite(value)) return '';
  const fixed = roundTo(value, decimals).toFixed(decimals);
  return fixed.includes('.') ? fixed.replace(/0+$/, '').replace(/\.$/, '') : fixed;
}

export function formatWeight(value: number, unit: WeightUnit): string {
  return `${formatNumber(value, UNITS[unit].decimals)} ${UNITS[unit].short}`;
}

/** Ví dụ: "0.4744 chỉ ≈ 1.779 g". */
export function describeWeight(value: number, unit: WeightUnit): string {
  const n = normalizeWeight(value, unit);
  return `${formatNumber(n.chi, 4)} chỉ · ${formatNumber(n.gram, 3)} g · ${formatNumber(n.luong, 5)} lượng`;
}
