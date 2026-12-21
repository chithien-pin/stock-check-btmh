import { inferHintsFromCode } from '@/config/codeHints';
import {
  isPlausibleProductCode,
  normalizeProductCode,
  sameProductCode,
} from '@/utils/productCode';

describe('normalizeProductCode', () => {
  it('giữ nguyên số 0 đầu và luôn trả về chuỗi', () => {
    expect(normalizeProductCode('0001234567')).toBe('0001234567');
    expect(typeof normalizeProductCode('1011855547')).toBe('string');
    expect(normalizeProductCode('1011855547')).toBe('1011855547');
  });

  it('bỏ khoảng trắng, ký tự điều khiển và zero-width', () => {
    expect(normalizeProductCode('  1011 855 547\r\n')).toBe('1011855547');
    expect(normalizeProductCode('\uFEFF1011855547\u200B')).toBe('1011855547');
    expect(normalizeProductCode('10118\t55547')).toBe('1011855547');
  });

  it('đổi mã có chữ sang chữ hoa và chuẩn hóa dấu gạch', () => {
    expect(normalizeProductCode('btn1v10kdh-511002-056')).toBe('BTN1V10KDH-511002-056');
    expect(normalizeProductCode('BTN1V10KDH–511002–056')).toBe('BTN1V10KDH-511002-056');
  });

  it('chuyển ký tự full-width về ASCII', () => {
    expect(normalizeProductCode('１０１１８５５５４７')).toBe('1011855547');
  });

  it('trích mã dạng có gạch nối từ văn bản dài (QR)', () => {
    expect(normalizeProductCode('Mã: BTN1V10KDH-511002-056 (Nhẫn)')).toBe('BTN1V10KDH-511002-056');
    expect(normalizeProductCode('{"code":"PYBTV18CZH-602011-001"}')).toBe('PYBTV18CZH-602011-001');
  });

  it('lấy mã từ URL', () => {
    expect(normalizeProductCode('https://example.com/p?code=btn1v10kdh-511002-056&x=1')).toBe(
      'BTN1V10KDH-511002-056',
    );
    expect(normalizeProductCode('https://example.com/san-pham/0012345')).toBe('0012345');
  });

  it('xử lý đầu vào rỗng', () => {
    expect(normalizeProductCode('')).toBe('');
    expect(normalizeProductCode(null)).toBe('');
    expect(normalizeProductCode(undefined)).toBe('');
    expect(normalizeProductCode('   ')).toBe('');
  });
});

describe('isPlausibleProductCode / sameProductCode', () => {
  it('loại mã quá ngắn hoặc quá dài', () => {
    expect(isPlausibleProductCode('123')).toBe(false);
    expect(isPlausibleProductCode('1234')).toBe(true);
    expect(isPlausibleProductCode('1'.repeat(65))).toBe(false);
  });

  it('so khớp sau chuẩn hóa', () => {
    expect(sameProductCode(' btn1v10kdh-511002-056', 'BTN1V10KDH-511002-056')).toBe(true);
    expect(sameProductCode('0123', '123')).toBe(false);
    expect(sameProductCode('', '')).toBe(false);
  });
});

describe('inferHintsFromCode', () => {
  it('gợi ý nhóm hàng, loại và tuổi vàng từ mã', () => {
    expect(inferHintsFromCode('BTN1V10KDH-511002-056')).toEqual({
      nhom_hang: 'Bộ sưu tập',
      loai: 'vang',
      tuoi: '41.7',
    });
    expect(inferHintsFromCode('PYBTV18CZH-602011-001')).toMatchObject({
      nhom_hang: 'Trang sức phong cách ý',
      tuoi: '75',
    });
    expect(inferHintsFromCode('24CHV49KD0-510008-055')).toMatchObject({
      nhom_hang: 'Trang sức Vàng 24K không đá',
      loai: 'vang',
      tuoi: '99.9',
    });
  });

  it('không gợi ý khi không nhận ra', () => {
    expect(inferHintsFromCode('1011855547')).toEqual({});
  });
});
