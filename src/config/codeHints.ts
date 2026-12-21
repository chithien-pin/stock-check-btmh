import type { ProductType } from '@/types';

/**
 * Gợi ý thông tin sản phẩm từ mã hàng (chỉ là gợi ý, người dùng luôn sửa được).
 * Mã hàng mẫu: BTN1V10KDH-511002-056, PYBTV18CZH-602011-001, 24CHV49KD0-510008-055.
 * Chỉnh các bảng dưới đây cho khớp quy ước mã của đơn vị.
 */
export interface CodeHints {
  nhom_hang?: string;
  loai?: ProductType;
  tuoi?: string;
}

/** Tiền tố mã -> nhóm hàng (so khớp theo tiền tố dài nhất). */
export const GROUP_BY_PREFIX: Record<string, string> = {
  PY: 'Trang sức phong cách ý',
  PH: 'Trang sức phong cách Hàn Quốc',
  BT: 'Bộ sưu tập',
  VT: 'Trang sức Vàng tây đá màu',
  '24C': 'Trang sức Vàng 24K không đá',
  '24N': 'Trang sức Vàng 24K không đá',
};

/** Ký hiệu tuổi vàng trong mã (ví dụ V10 = 10K) -> hàm lượng (%). */
export const KARAT_TOKEN_TO_PURITY: Record<string, string> = {
  V10: '41.7',
  V14: '58.3',
  V18: '75',
  V24: '99.9',
};

/** Gợi ý tuổi vàng / độ tinh khiết theo loại để chọn nhanh. */
export const PURITY_SUGGESTIONS: Record<ProductType, string[]> = {
  vang: ['41.7', '58.3', '75', '99.9', '99.99'],
  bac: ['925', '999'],
  da_quy: [],
};

export const GROUP_SUGGESTIONS: string[] = Object.values(GROUP_BY_PREFIX);

export function inferHintsFromCode(code: string): CodeHints {
  const upper = code.toUpperCase();
  const hints: CodeHints = {};

  const prefixes = Object.keys(GROUP_BY_PREFIX).sort((a, b) => b.length - a.length);
  const prefix = prefixes.find((p) => upper.startsWith(p));
  if (prefix) hints.nhom_hang = GROUP_BY_PREFIX[prefix];

  const head = upper.split('-')[0] ?? '';
  const token = Object.keys(KARAT_TOKEN_TO_PURITY).find((t) => head.includes(t));
  if (token) {
    hints.loai = 'vang';
    hints.tuoi = KARAT_TOKEN_TO_PURITY[token];
  } else if (head.startsWith('24C') || head.startsWith('24N')) {
    hints.loai = 'vang';
    hints.tuoi = '99.9';
  }
  return hints;
}
