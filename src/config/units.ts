/**
 * Đơn vị trọng lượng và hằng số quy đổi.
 * Chuẩn nội bộ: gram. Biên bản kiểm kê của đơn vị dùng CHỈ nên bản ghi luôn lưu cả hai.
 *
 * Sửa hằng số tại đây nếu quy ước của đơn vị khác (hiện: 1 chỉ = 3,75 g; 1 lượng = 10 chỉ).
 */
export type WeightUnit = 'g' | 'chi' | 'luong';

export interface UnitDefinition {
  key: WeightUnit;
  /** Nhãn đầy đủ hiển thị trên giao diện. */
  label: string;
  /** Nhãn ngắn dùng trên nút/chip. */
  short: string;
  /** Số gram trong 1 đơn vị. */
  gramsPerUnit: number;
  /** Số chữ số thập phân tối đa cho phép nhập/hiển thị. */
  decimals: number;
}

export const GRAMS_PER_CHI = 3.75;
export const CHI_PER_LUONG = 10;

export const UNITS: Record<WeightUnit, UnitDefinition> = {
  g: { key: 'g', label: 'Gram', short: 'g', gramsPerUnit: 1, decimals: 3 },
  chi: { key: 'chi', label: 'Chỉ', short: 'chỉ', gramsPerUnit: GRAMS_PER_CHI, decimals: 4 },
  luong: {
    key: 'luong',
    label: 'Lượng',
    short: 'lượng',
    gramsPerUnit: GRAMS_PER_CHI * CHI_PER_LUONG,
    decimals: 5,
  },
};

export const UNIT_ORDER: WeightUnit[] = ['chi', 'g', 'luong'];

/** Đơn vị dùng khi lưu vào biên bản (cột trọng lượng chuẩn). */
export const STORAGE_UNIT: WeightUnit = 'chi';

/** Số chữ số thập phân khi lưu: biên bản dùng 4 số thập phân cho chỉ, 3 cho gram. */
export const STORAGE_DECIMALS = { chi: 4, g: 3 } as const;
