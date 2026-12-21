import { z } from 'zod';

import { DEFAULTS } from '@/config/appConfig';
import { UNITS } from '@/config/units';

import { countDecimals, parseDecimal } from './weight';

const qc = z.enum(['dat', 'khong_dat']);

/** Lược đồ form kiểm kê (dùng cho màn hình Cân & chụp ảnh và màn hình sửa bản ghi). */
export const countSchema = z
  .object({
    weight: z
      .string()
      .trim()
      .min(1, 'Nhập trọng lượng')
      .refine((v) => parseDecimal(v) != null, 'Số không hợp lệ (ví dụ 1.530)'),
    unit: z.enum(['g', 'chi', 'luong']),
    quantity: z
      .string()
      .trim()
      .refine(
        (v) => /^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= DEFAULTS.maxQuantity,
        `Số lượng từ 1 đến ${DEFAULTS.maxQuantity}`,
      ),
    dau_dong: qc,
    tem_vi: qc,
    mau_ma: qc,
    ngoai_quan: qc,
    chi_tiet: z.string().trim(),
    ghi_chu: z.string().trim(),
  })
  .superRefine((values, ctx) => {
    const failed = [values.dau_dong, values.tem_vi, values.mau_ma, values.ngoai_quan].includes('khong_dat');
    if (failed && !values.chi_tiet) {
      ctx.addIssue({
        code: 'custom',
        path: ['chi_tiet'],
        message: 'Nhập chi tiết các mục "Không đạt" (ví dụ: mất tem)',
      });
    }
    const decimals = UNITS[values.unit].decimals;
    if (parseDecimal(values.weight) != null && countDecimals(values.weight) > decimals) {
      ctx.addIssue({
        code: 'custom',
        path: ['weight'],
        message: `Tối đa ${decimals} số thập phân cho đơn vị ${UNITS[values.unit].label.toLowerCase()}`,
      });
    }
  });

export type CountFormValues = z.infer<typeof countSchema>;
