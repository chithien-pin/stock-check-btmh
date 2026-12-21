import { WEIGHT_CHECK } from '@/config/appConfig';
import { UNITS, UNIT_ORDER, type WeightUnit } from '@/config/units';
import { convertWeight, formatNumber, toGram } from './weight';

export type IssueSeverity = 'error' | 'warn';

export interface WeightIssue {
  severity: IssueSeverity;
  code:
    | 'not_positive'
    | 'over_capacity'
    | 'too_small'
    | 'too_large'
    | 'differs_from_book'
    | 'unit_mixup';
  message: string;
}

export interface WeightCheckInput {
  value: number;
  unit: WeightUnit;
  /** Khối lượng theo sổ sách (chỉ), nếu biết. */
  expectedChi?: number | null;
}

export function expectedTolerance(expectedChi: number): number {
  return Math.max(
    WEIGHT_CHECK.expectedAbsoluteToleranceChi,
    Math.abs(expectedChi) * WEIGHT_CHECK.expectedRelativeTolerance,
  );
}

/**
 * Kiểm tra số bất thường. `error` chặn lưu; `warn` yêu cầu người dùng xác nhận lại.
 */
export function checkWeight({ value, unit, expectedChi }: WeightCheckInput): WeightIssue[] {
  const issues: WeightIssue[] = [];
  if (!Number.isFinite(value) || value <= 0) {
    return [{ severity: 'error', code: 'not_positive', message: 'Trọng lượng phải lớn hơn 0.' }];
  }

  const gram = toGram(value, unit);
  if (gram > WEIGHT_CHECK.scaleMaxGram) {
    issues.push({
      severity: 'warn',
      code: 'over_capacity',
      message: `Vượt tải tối đa của cân (${WEIGHT_CHECK.scaleMaxGram} g). Kiểm tra lại đơn vị hoặc số đọc.`,
    });
  }

  const hasExpected = expectedChi != null && Number.isFinite(expectedChi) && expectedChi > 0;
  if (hasExpected) {
    const chi = convertWeight(value, unit, 'chi');
    const tolerance = expectedTolerance(expectedChi);
    const diff = chi - expectedChi;
    if (Math.abs(diff) > tolerance) {
      issues.push({
        severity: 'warn',
        code: 'differs_from_book',
        message: `Lệch ${diff > 0 ? '+' : ''}${formatNumber(diff, 4)} chỉ so với sổ sách (${formatNumber(expectedChi, 4)} chỉ).`,
      });
      for (const other of UNIT_ORDER) {
        if (other === unit) continue;
        const asOther = convertWeight(value, other, 'chi');
        if (Math.abs(asOther - expectedChi) <= tolerance) {
          issues.push({
            severity: 'warn',
            code: 'unit_mixup',
            message: `Số này khớp sổ sách nếu tính theo ${UNITS[other].label.toLowerCase()}. Có thể bạn chọn nhầm đơn vị.`,
          });
          break;
        }
      }
    }
  } else {
    if (gram < WEIGHT_CHECK.suspiciousMinGram) {
      issues.push({
        severity: 'warn',
        code: 'too_small',
        message: 'Trọng lượng rất nhỏ (dưới 0,01 g). Hàng đã đặt lên cân chưa?',
      });
    } else if (gram > WEIGHT_CHECK.suspiciousMaxGram) {
      issues.push({
        severity: 'warn',
        code: 'too_large',
        message: `Trọng lượng lớn bất thường (trên ${WEIGHT_CHECK.suspiciousMaxGram} g) cho trang sức.`,
      });
    }
  }
  return issues;
}

export function hasBlockingIssue(issues: WeightIssue[]): boolean {
  return issues.some((issue) => issue.severity === 'error');
}
