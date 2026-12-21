import { GRAMS_PER_CHI, UNITS } from '@/config/units';
import {
  convertWeight,
  countDecimals,
  describeWeight,
  formatNumber,
  formatWeight,
  normalizeWeight,
  parseDecimal,
  roundTo,
  toGram,
} from '@/utils/weight';
import { checkWeight, hasBlockingIssue } from '@/utils/weightChecks';

describe('hằng số quy đổi', () => {
  it('1 chỉ = 3,75 g và 1 lượng = 10 chỉ = 37,5 g', () => {
    expect(GRAMS_PER_CHI).toBe(3.75);
    expect(UNITS.chi.gramsPerUnit).toBe(3.75);
    expect(UNITS.luong.gramsPerUnit).toBe(37.5);
  });
});

describe('parseDecimal', () => {
  it('chấp nhận dấu phẩy và dấu chấm', () => {
    expect(parseDecimal('1,530')).toBe(1.53);
    expect(parseDecimal('1.530')).toBe(1.53);
    expect(parseDecimal(' 0.04080 ')).toBe(0.0408);
    expect(parseDecimal('.5')).toBe(0.5);
    expect(parseDecimal('12')).toBe(12);
  });

  it('từ chối giá trị không hợp lệ', () => {
    for (const bad of ['', ' ', 'abc', '1.2.3', '1,2,3', '-1', '1e3', '--', '.']) {
      expect(parseDecimal(bad)).toBeNull();
    }
    expect(parseDecimal(null)).toBeNull();
  });

  it('đếm số chữ số thập phân', () => {
    expect(countDecimals('1,530')).toBe(3);
    expect(countDecimals('12')).toBe(0);
    expect(countDecimals('0.04080')).toBe(5);
  });
});

describe('quy đổi đơn vị', () => {
  it('đổi qua lại giữa g, chỉ, lượng', () => {
    expect(toGram(1, 'chi')).toBe(3.75);
    expect(toGram(1, 'luong')).toBe(37.5);
    expect(convertWeight(3.75, 'g', 'chi')).toBeCloseTo(1, 10);
    expect(convertWeight(1, 'luong', 'chi')).toBeCloseTo(10, 10);
    expect(convertWeight(2, 'g', 'g')).toBe(2);
  });

  it('ví dụ từ ảnh cân: 0.04080 lượng = 1.530 g = 0.408 chỉ', () => {
    const w = normalizeWeight(0.0408, 'luong');
    expect(w.gram).toBe(1.53);
    expect(w.chi).toBe(0.408);
    expect(w.luong).toBe(0.0408);
  });

  it('giữ nguyên giá trị chỉ nhập vào (4 số thập phân) như biên bản', () => {
    const w = normalizeWeight(0.4744, 'chi');
    expect(w.chi).toBe(0.4744);
    expect(w.gram).toBe(1.779);
  });

  it('làm tròn gram về 3 số thập phân và chỉ về 4', () => {
    const w = normalizeWeight(1.2345, 'g');
    expect(w.gram).toBe(1.235);
    expect(w.chi).toBe(0.3292);
    expect(roundTo(1.005, 2)).toBe(1.01);
  });
});

describe('định dạng', () => {
  it('bỏ số 0 thừa', () => {
    expect(formatNumber(1.5, 3)).toBe('1.5');
    expect(formatNumber(2, 3)).toBe('2');
    expect(formatNumber(0.40800001, 4)).toBe('0.408');
    expect(formatWeight(0.0408, 'luong')).toBe('0.0408 lượng');
    expect(describeWeight(1.53, 'g')).toBe('0.408 chỉ · 1.53 g · 0.0408 lượng');
  });
});

describe('checkWeight', () => {
  it('chặn giá trị không dương', () => {
    const issues = checkWeight({ value: 0, unit: 'g' });
    expect(hasBlockingIssue(issues)).toBe(true);
  });

  it('không cảnh báo khi khớp sổ sách', () => {
    expect(checkWeight({ value: 0.5114, unit: 'chi', expectedChi: 0.5114 })).toEqual([]);
    expect(checkWeight({ value: 0.5116, unit: 'chi', expectedChi: 0.5114 })).toEqual([]);
  });

  it('cảnh báo lệch sổ sách và gợi ý nhầm đơn vị', () => {
    const issues = checkWeight({ value: 0.5114, unit: 'g', expectedChi: 0.5114 * 3.75 });
    // 0.5114 g tính theo chỉ mới khớp sổ sách (0.5114 chỉ * 3.75 = 1.918 g): đây là nhầm đơn vị.
    expect(issues.map((i) => i.code)).toContain('differs_from_book');
    const mixup = checkWeight({ value: 0.5114, unit: 'g', expectedChi: 0.5114 });
    expect(mixup.map((i) => i.code)).toEqual(['differs_from_book', 'unit_mixup']);
    expect(hasBlockingIssue(mixup)).toBe(false);
  });

  it('cảnh báo vượt tải cân và số nhỏ/lớn bất thường khi không có sổ sách', () => {
    expect(checkWeight({ value: 600, unit: 'g' }).map((i) => i.code)).toContain('over_capacity');
    expect(checkWeight({ value: 0.001, unit: 'g' }).map((i) => i.code)).toEqual(['too_small']);
    expect(checkWeight({ value: 250, unit: 'g' }).map((i) => i.code)).toEqual(['too_large']);
    expect(checkWeight({ value: 1.53, unit: 'g' })).toEqual([]);
  });
});
