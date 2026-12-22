import { createHash } from 'crypto';

import { pinHashInput } from '@/services/auth';

import { addDiffFormulas, buildData, buildTemplate, createHarness, type FakeSheet } from './helpers/appsScriptHarness';

const TAB = 'kiemke1';

const ITEMS = [
  { nhom: 'Trang sức phong cách ý', code: 'PYLTV10CZH-509007-003', ten: 'Lắc tay phong cách ý.' },
  { nhom: 'Bộ sưu tập', code: 'BTBTV10KDH-511001-045', ten: 'Bông tai', slSoSach: 1, tlSoSach: 1.5 },
  { nhom: 'Nhẫn', code: '0012345', ten: 'Nhẫn trơn' },
  { nhom: 'Bộ sưu tập', code: 'BTBTV10KDH-606008-032', ten: 'Bông tai' },
  { nhom: 'Bộ sưu tập', code: 'BTBTV10KDH-606008-032', ten: 'Bông tai (dòng trùng mã)' },
];

const record = (over: Record<string, unknown> = {}) => ({
  id: 'rec-1',
  tab: TAB,
  session_id: 'S1',
  dot_kiem_ke: 'Đợt 1',
  product_code: 'BTBTV10KDH-511001-045',
  ten_san_pham: 'Bông tai',
  nhom_hang: 'Bộ sưu tập',
  trong_luong_chi: 1.53,
  trong_luong_g: 5.738,
  don_vi: 'luong',
  gia_tri_nhap: 0.153,
  so_luong: 1,
  dau_dong: 'dat',
  tem_vi: 'dat',
  mau_ma: 'dat',
  ngoai_quan: 'dat',
  nguoi_kiem: 'An',
  thiet_bi: 'Pixel',
  thoi_gian: '2026-12-20T03:00:00.000Z',
  ...over,
});

function setup() {
  const h = createHarness();
  const sheet = buildTemplate(h, TAB, ITEMS);
  return { h, sheet };
}

/** Giá trị cột (A = 1) của một hàng. */
const at = (sheet: FakeSheet, row: number, col: number) => sheet.cell(row, col);

describe('Apps Script Code.gs: ghi thẳng vào tab biên bản mẫu', () => {
  it('từ chối khi sai token, thiếu action hoặc chưa đặt API_TOKEN', () => {
    const { h } = setup();
    expect(h.call('ping', {}, 'sai').error?.code).toBe('AUTH');
    expect(h.call('khongTonTai').error?.code).toBe('VALIDATION');
    expect(createHarness({ API_TOKEN: '' }).call('ping').error?.code).toBe('AUTH');
  });

  it('listTabs nhận ra tab đúng mẫu và bỏ qua NhanVien', () => {
    const { h } = setup();
    h.spreadsheet.insertSheet('Ghi chú linh tinh');
    h.spreadsheet.insertSheet('NhanVien');
    const tabs = h.call('listTabs').data.tabs;
    expect(tabs).toEqual([
      { name: TAB, template: true },
      { name: 'Ghi chú linh tinh', template: false },
    ]);
  });

  it('findByCode đọc thông tin sản phẩm và sổ sách từ dòng có sẵn', () => {
    const { h } = setup();
    const res = h.call('findByCode', { product_code: 'btbtv10kdh-511001-045', tab: TAB });
    expect(res.data).toMatchObject({
      found: true,
      product: { product_code: 'BTBTV10KDH-511001-045', ten_san_pham: 'Bông tai', nhom_hang: 'Bộ sưu tập', kl_so_sach_chi: 1.5 },
      counts: [],
      freeRows: 1,
    });
    expect(h.call('findByCode', { product_code: 'KHONGCO', tab: TAB }).data.found).toBe(false);
  });

  it('findByCode báo lỗi khi thiếu tab hoặc tab không đúng mẫu', () => {
    const { h } = setup();
    h.spreadsheet.insertSheet('Trống');
    expect(h.call('findByCode', { product_code: 'X' }).error?.code).toBe('VALIDATION');
    expect(h.call('findByCode', { product_code: 'X', tab: 'Không có' }).error?.code).toBe('NOT_FOUND');
    expect(h.call('findByCode', { product_code: 'X', tab: 'Trống' }).error?.code).toBe('VALIDATION');
  });

  it('saveCountRecord điền đúng các cột của dòng có mã, tính chênh lệch và gắn note', () => {
    const { h, sheet } = setup();
    const res = h.call('saveCountRecord', record({ tem_vi: 'khong_dat', chi_tiet_khong_dat: 'mất tem', ghi_chu: 'trầy nhẹ' }));
    expect(res.data).toMatchObject({ id: 'rec-1', mode: 'inserted', row: 16, appended: false });

    expect(at(sheet, 16, 3)).toBe('BTBTV10KDH-511001-045');
    expect(at(sheet, 16, 5)).toBe(1); // SL thực tế
    expect(at(sheet, 16, 6)).toBe(1.53); // TL thực tế (chỉ)
    expect(at(sheet, 16, 9)).toBe(0); // chênh lệch SL
    expect(at(sheet, 16, 10)).toBe(0.03); // chênh lệch TL
    expect([11, 12, 13, 14, 15, 16, 17, 18].map((c) => at(sheet, 16, c))).toEqual(['x', '', '', 'x', 'x', '', 'x', '']);
    expect(at(sheet, 16, 19)).toBe('mất tem');

    const note = sheet.notes.get('16:3')!;
    expect(note).toContain('ID: rec-1');
    expect(note).toContain('Người kiểm: An');
    expect(note).toContain('0.153 lượng = 1.53 chỉ / 5.738 g');
    expect(note).toContain('Ghi chú: trầy nhẹ');
  });

  it('gửi lại cùng id chỉ cập nhật đúng dòng đó (idempotent)', () => {
    const { h, sheet } = setup();
    h.call('saveCountRecord', record());
    const again = h.call('saveCountRecord', record({ trong_luong_chi: 1.6, trong_luong_g: 6 }));
    expect(again.data).toMatchObject({ mode: 'updated', row: 16 });
    expect(at(sheet, 16, 6)).toBe(1.6);
    expect(sheet.getLastRow()).toBe(15 + ITEMS.length + 3 + 6 - 1);
  });

  it('giữ số 0 đầu của mã và tìm được cả khi quét thiếu số 0', () => {
    const { h, sheet } = setup();
    expect(h.call('findByCode', { product_code: '12345', tab: TAB }).data.found).toBe(true);
    h.call('saveCountRecord', record({ id: 'r0', product_code: '0012345' }));
    expect(at(sheet, 17, 3)).toBe('0012345');
    expect(at(sheet, 17, 6)).toBe(1.53);
  });

  it('mã trùng trong danh sách: lần lưu thứ hai điền vào dòng trùng còn trống', () => {
    const { h } = setup();
    const a = h.call('saveCountRecord', record({ id: 'a', product_code: 'BTBTV10KDH-606008-032' }));
    const b = h.call('saveCountRecord', record({ id: 'b', product_code: 'BTBTV10KDH-606008-032' }));
    expect([a.data.row, b.data.row]).toEqual([18, 19]);
  });

  it('ghi đè một dòng đã kiểm theo row_hint (kể cả dòng nhập tay không có id)', () => {
    const { h, sheet } = setup();
    sheet.getRange(15, 5, 1, 2).setValues([[1, 2.2]]); // dòng đã được điền tay trên Sheet
    const found = h.call('findByCode', { product_code: 'PYLTV10CZH-509007-003', tab: TAB }).data;
    expect(found.counts).toEqual([{ id: '', row: 15, trong_luong_chi: 2.2, thoi_gian: '', nguoi_kiem: '' }]);

    const res = h.call('saveCountRecord', record({ id: 'new', product_code: 'PYLTV10CZH-509007-003', row_hint: 15 }));
    expect(res.data.row).toBe(15);
    expect(at(sheet, 15, 6)).toBe(1.53);
  });

  it('mã ngoài danh sách: từ chối nếu chưa đồng ý, thêm vào dòng trống khi allow_append', () => {
    const { h, sheet } = setup();
    const rejected = h.call('saveCountRecord', record({ id: 'n1', product_code: 'MOI-001', ten_san_pham: 'Dây chuyền' }));
    expect(rejected.error?.code).toBe('NOT_IN_LIST');

    const ok = h.call('saveCountRecord', record({ id: 'n1', product_code: 'MOI-001', ten_san_pham: 'Dây chuyền', nhom_hang: 'Dây', allow_append: true }));
    expect(ok.data).toMatchObject({ row: 20, appended: true });
    expect([1, 2, 3, 4].map((c) => at(sheet, 20, c))).toEqual([6, 'Dây', 'MOI-001', 'Dây chuyền']);
    expect(sheet.notes.get('20:3')).toContain('(Dòng do app thêm)');

    // gửi lại không thêm dòng mới
    expect(h.call('saveCountRecord', record({ id: 'n1', product_code: 'MOI-001', allow_append: true })).data.row).toBe(20);
  });

  it('mã không rõ nhóm: dùng dòng trống đánh số STT sẵn ngay sau danh sách, giữ STT; xóa thì trả lại dòng trống', () => {
    const h = createHarness();
    const sheet = buildTemplate(h, TAB, ITEMS, 5, 3);
    // dữ liệu: hàng 15-19 (STT 1-5), dòng đánh số sẵn: hàng 20-22 (STT 6-8), dòng trống hẳn: 23-27
    const free = { nhom_hang: '', allow_append: true };
    const res = h.call('saveCountRecord', record({ id: 'a1', product_code: 'MOI-003', ten_san_pham: 'Nhẫn', ...free }));
    expect(res.data).toMatchObject({ row: 20, appended: true });
    expect([1, 3, 4].map((c) => at(sheet, 20, c))).toEqual([6, 'MOI-003', 'Nhẫn']);

    const res2 = h.call('saveCountRecord', record({ id: 'a2', product_code: 'XYZ-004', ...free }));
    expect(res2.data.row).toBe(21);
    expect(at(sheet, 21, 1)).toBe(7);

    h.call('deleteCountRecord', { id: 'a2', tab: TAB });
    expect(at(sheet, 21, 1)).toBe(7);
    expect(at(sheet, 21, 3)).toBe('');
    // dòng vừa trả lại được dùng lại cho mã ngoài danh sách tiếp theo
    expect(h.call('saveCountRecord', record({ id: 'a3', product_code: 'XYZ-005', ...free })).data.row).toBe(21);
  });

  it('mã mới điền vào dòng trống đầu tiên, không chèn giữa danh sách khi vẫn còn dòng trống', () => {
    const h = createHarness();
    const sheet = buildTemplate(h, TAB, ITEMS, 2, 2);
    // 15 PY (1), 16 BST (2), 17 Nhẫn (3), 18 BST (4), 19 BST (5), 20-21 STT 6-7, 22-23 trống, 24 Tổng cộng
    const res = h.call('saveCountRecord', record({
      id: 'g1', product_code: 'PYNHV10CZH-700001-001', ten_san_pham: 'Nhẫn ý', nhom_hang: 'trang sức  phong cách Ý', allow_append: true,
    }));
    expect(res.data).toMatchObject({ row: 20, appended: true });
    expect([1, 2, 3, 4].map((c) => at(sheet, 20, c))).toEqual([6, 'trang sức  phong cách Ý', 'PYNHV10CZH-700001-001', 'Nhẫn ý']);
    expect(at(sheet, 16, 3)).toBe('BTBTV10KDH-511001-045');
    expect(at(sheet, 24, 1)).toBe('Tổng cộng');
    expect(h.call('saveCountRecord', record({ id: 'g2' })).data).toMatchObject({ row: 16, appended: false });

    expect(h.call('deleteCountRecord', { id: 'g1', tab: TAB }).data.deleted).toBe(true);
    expect(at(sheet, 20, 1)).toBe(6);
    expect(at(sheet, 20, 3)).toBe('');
    expect(h.call('saveCountRecord', record({
      id: 'g4', product_code: 'PYNHV10CZH-700001-002', ten_san_pham: 'Nhẫn ý 2', nhom_hang: 'trang sức  phong cách Ý', allow_append: true,
    })).data.row).toBe(20);
  });

  it('dòng phía trên bị xóa thì lần ghi sau lấp lại dòng trống đầu tiên, không nhảy STT', () => {
    const h = createHarness();
    const sheet = buildTemplate(h, TAB, [], 2, 8);
    const saveNew = (id: string, code: string) =>
      h.call('saveCountRecord', record({ id, product_code: code, ten_san_pham: 'Nhẫn', nhom_hang: 'Nhẫn', allow_append: true }));

    expect(saveNew('h1', 'HOLE-001').data.row).toBe(15);
    expect(saveNew('h2', 'HOLE-002').data.row).toBe(16);
    expect(saveNew('h3', 'HOLE-003').data.row).toBe(17);
    expect(at(sheet, 17, 1)).toBe(3);

    // giả lập xóa tay hai dòng đầu: xóa nội dung nhưng để sót note
    sheet.getRange(15, 2, 2, 18).clearContent();
    sheet.getRange(16, 2, 1, 18).clearContent();
    expect(saveNew('h4', 'HOLE-004').data).toMatchObject({ row: 15, appended: true });
    expect([1, 3].map((c) => at(sheet, 15, c))).toEqual([1, 'HOLE-004']);
    expect(sheet.notes.get('15:3')).toContain('ID: h4');
    expect(at(sheet, 16, 3)).toBe('');
    expect(saveNew('h5', 'HOLE-005').data.row).toBe(16);
  });

  it('không nhập Nhóm hàng thì suy ra từ mã giống nhất và điền luôn cột Nhóm hàng', () => {
    const { h, sheet } = setup();
    const res = h.call('saveCountRecord', record({ id: 'g3', product_code: 'BTNHV10KDH-700002-001', nhom_hang: '', allow_append: true }));
    // dòng trống đầu tiên sau danh sách mẫu
    expect(res.data.row).toBe(20);
    expect([1, 2].map((c) => at(sheet, 20, c))).toEqual([6, 'Bộ sưu tập']);
    expect(at(sheet, 23, 1)).toBe('Tổng cộng');
  });

  it('đếm thêm một mã đã kiểm hết: ghi vào dòng trống đầu tiên, không chèn giữa danh sách', () => {
    const { h, sheet } = setup();
    h.call('saveCountRecord', record({ id: 'p1', product_code: 'PYLTV10CZH-509007-003' }));
    const res = h.call('saveCountRecord', record({ id: 'p2', product_code: 'PYLTV10CZH-509007-003' }));
    expect(res.data).toMatchObject({ row: 20, appended: true });
    expect([1, 3].map((c) => at(sheet, 20, c))).toEqual([6, 'PYLTV10CZH-509007-003']);
    expect(at(sheet, 16, 3)).toBe('BTBTV10KDH-511001-045');
  });

  it('STT dạng công thức không bị ghi đè khi hết dòng trống phải chèn dòng mới', () => {
    const h = createHarness();
    const sheet = buildTemplate(h, TAB, ITEMS, 0);
    sheet.getRange(18, 1).setFormula('=A17+1');
    h.call('saveCountRecord', record({ id: 'f1', product_code: 'PYNEW-1', nhom_hang: 'Trang sức phong cách ý', allow_append: true }));
    expect(sheet.formulas.get('19:1')).toBe('=A17+1');
    expect(at(sheet, 16, 1)).toBe(2);
    expect(at(sheet, 16, 3)).toBe('PYNEW-1');
  });

  it('hết dòng trống thì chèn dòng mới ngay trên "Tổng cộng"', () => {
    const h = createHarness();
    const sheet = buildTemplate(h, TAB, ITEMS.slice(0, 1), 0);
    const res = h.call('saveCountRecord', record({ id: 'x', product_code: 'MOI-002', allow_append: true }));
    expect(res.data.row).toBe(16);
    expect(at(sheet, 17, 1)).toBe('Tổng cộng');
  });

  it('link ảnh gắn vào ô mã hàng và được giữ khi lần gửi sau không kèm link', () => {
    const { h, sheet } = setup();
    h.call('saveCountRecord', record({ anh_url: 'https://drive/x' }));
    expect(sheet.links.get('16:3')).toBe('https://drive/x');
    h.call('saveCountRecord', record({ ghi_chu: 'sửa' }));
    expect(sheet.links.get('16:3')).toBe('https://drive/x');
    expect(sheet.notes.get('16:3')).toContain('Ảnh: https://drive/x');
  });

  it('findByCode trả lần kiểm trước để app cảnh báo trùng', () => {
    const { h } = setup();
    h.call('saveCountRecord', record());
    const counts = h.call('findByCode', { product_code: 'BTBTV10KDH-511001-045', tab: TAB }).data.counts;
    expect(counts).toHaveLength(1);
    expect(counts[0]).toMatchObject({ id: 'rec-1', row: 16, trong_luong_chi: 1.53, nguoi_kiem: 'An' });
    expect(new Date(counts[0].thoi_gian).toISOString()).toBe('2026-12-20T03:00:00.000Z');
  });

  it('deleteCountRecord xóa kết quả nhưng giữ thông tin dòng mẫu; dòng do app thêm bị xóa trắng (giữ STT)', () => {
    const { h, sheet } = setup();
    h.call('saveCountRecord', record({ anh_url: 'https://drive/x' }));
    h.call('saveCountRecord', record({ id: 'n1', product_code: 'MOI-001', allow_append: true }));

    expect(h.call('deleteCountRecord', { id: 'rec-1', tab: TAB }).data.deleted).toBe(true);
    expect([2, 3, 4].map((c) => at(sheet, 16, c))).toEqual(['Bộ sưu tập', 'BTBTV10KDH-511001-045', 'Bông tai']);
    expect([5, 6, 11, 19].map((c) => at(sheet, 16, c))).toEqual(['', '', '', '']);
    expect(sheet.notes.has('16:3')).toBe(false);
    expect(sheet.links.has('16:3')).toBe(false);

    h.call('deleteCountRecord', { id: 'n1', tab: TAB });
    expect(sheet.grid[19].slice(1).every((v) => v === '')).toBe(true);
    expect(sheet.grid[19][0]).toBe(6);

    expect(h.call('deleteCountRecord', { id: 'rec-1', tab: TAB }).data.deleted).toBe(false);
  });

  it('saveCountRecord kiểm tra dữ liệu bắt buộc', () => {
    const { h } = setup();
    expect(h.call('saveCountRecord', record({ id: '' })).error?.code).toBe('VALIDATION');
    expect(h.call('saveCountRecord', record({ trong_luong_chi: 0 })).error?.code).toBe('VALIDATION');
    expect(h.call('saveCountRecord', record({ product_code: '' })).error?.code).toBe('VALIDATION');
    expect(h.call('saveCountRecord', record({ tab: '' })).error?.code).toBe('VALIDATION');
  });

  it('buildReport điền công thức Tổng cộng, kết luận và người kiểm còn trống', () => {
    const { h, sheet } = setup();
    h.call('saveCountRecord', record());
    h.call('saveCountRecord', record({ id: 'r2', product_code: '0012345', so_luong: 2, nguoi_kiem: 'Bình', mau_ma: 'khong_dat', chi_tiet_khong_dat: 'sai mẫu' }));

    const res = h.call('buildReport', { tab: TAB });
    expect(res.data).toMatchObject({ sheetName: TAB, rows: 2, passed: 1 });
    const totalRow = 15 + ITEMS.length + 3;
    expect(at(sheet, totalRow, 1)).toBe('Tổng cộng');
    expect(at(sheet, totalRow, 5)).toBe(`=SUM(E15:E${totalRow - 1})`);
    expect(at(sheet, totalRow, 6)).toBe(`=SUM(F15:F${totalRow - 1})`);
    expect(at(sheet, totalRow + 4, 1)).toBe('TỔNG 1 SẢN PHẨM ĐƯỢC KIỂM ĐẠT CHẤT LƯỢNG ĐỂ BÁN');
    expect(at(sheet, 10, 1)).toBe('- Ông/Bà: Võ Thị Xuân Mai');
    expect(at(sheet, 11, 1)).toBe('- Ông/Bà: An');
  });

  it('uploadImage thay file cùng tên thay vì tạo bản trùng', () => {
    const { h } = setup();
    const args = { id: 'rec-1', product_code: '0012345', base64: Buffer.from('abc').toString('base64'), mimeType: 'image/jpeg' };
    h.call('uploadImage', args);
    h.call('uploadImage', args);
    const live = h.driveFiles.filter((f) => !f.trashed);
    expect(live.map((f) => f.name)).toEqual(['0012345_rec-1.jpg']);
    expect(h.call('uploadImage', { id: 'x' }).error?.code).toBe('VALIDATION');
  });

  it('getEmployees lọc nhân viên ngưng hoạt động và trả salt', () => {
    const h = createHarness({ PIN_SALT: 'salt123' });
    const sheet = h.spreadsheet.insertSheet('NhanVien');
    sheet.getRange(1, 1, 3, 4).setValues([
      ['ten', 'pin_hash', 'vai_tro', 'hoat_dong'],
      ['An', 'abc', 'kiem_ke', 'TRUE'],
      ['Bình', '', 'kiem_ke', 'FALSE'],
    ]);
    const res = h.call('getEmployees');
    expect(res.data.salt).toBe('salt123');
    expect(res.data.employees.map((e: { ten: string }) => e.ten)).toEqual(['An']);
  });

  it('loginWithGoogle khớp email đã xác minh với nhân viên', () => {
    const h = createHarness({
      PIN_SALT: 'salt123',
      GOOGLE_CLIENT_IDS: 'web-client.apps.googleusercontent.com',
    });
    const sheet = h.spreadsheet.insertSheet('NhanVien');
    sheet.getRange(1, 1, 2, 5).setValues([
      ['ten', 'pin_hash', 'vai_tro', 'hoat_dong', 'email'],
      ['An', 'abc', 'kiem_ke', 'TRUE', 'An@BaoTin.vn'],
    ]);
    (h.context as Record<string, unknown>).UrlFetchApp = {
      fetch: () => ({
        getResponseCode: () => 200,
        getContentText: () =>
          JSON.stringify({
            iss: 'https://accounts.google.com',
            aud: 'web-client.apps.googleusercontent.com',
            email: 'an@baotin.vn',
            email_verified: 'true',
            name: 'An Nguyen',
          }),
      }),
    };
    const res = h.call('loginWithGoogle', { id_token: 'good-token' });
    expect(res.ok).toBe(true);
    expect(res.data).toMatchObject({ ten: 'An', email: 'an@baotin.vn' });
  });

  it('loginWithGoogle từ chối email chưa gắn nhân viên hoặc token sai audience', () => {
    const h = createHarness({ GOOGLE_CLIENT_IDS: 'web-client.apps.googleusercontent.com' });
    const sheet = h.spreadsheet.insertSheet('NhanVien');
    sheet.getRange(1, 1, 2, 5).setValues([
      ['ten', 'pin_hash', 'vai_tro', 'hoat_dong', 'email'],
      ['An', 'abc', 'kiem_ke', 'TRUE', 'an@baotin.vn'],
    ]);
    (h.context as Record<string, unknown>).UrlFetchApp = {
      fetch: () => ({
        getResponseCode: () => 200,
        getContentText: () =>
          JSON.stringify({
            iss: 'https://accounts.google.com',
            aud: 'other-client.apps.googleusercontent.com',
            email: 'an@baotin.vn',
            email_verified: true,
          }),
      }),
    };
    expect(h.call('loginWithGoogle', { id_token: 'bad-aud' }).error?.code).toBe('AUTH');

    (h.context as Record<string, unknown>).UrlFetchApp = {
      fetch: () => ({
        getResponseCode: () => 200,
        getContentText: () =>
          JSON.stringify({
            iss: 'https://accounts.google.com',
            aud: 'web-client.apps.googleusercontent.com',
            email: 'khac@baotin.vn',
            email_verified: true,
          }),
      }),
    };
    expect(h.call('loginWithGoogle', { id_token: 'unknown-email' }).error?.message).toMatch(/chưa được gắn/);
  });

  it('hashPin_ trong Apps Script khớp với chuỗi băm của app', () => {
    const h = createHarness();
    const hashPin = (h.context as unknown as { hashPin_: (s: string, n: string, p: string) => string }).hashPin_;
    const expected = createHash('sha256').update(pinHashInput('salt', ' An ', '1234')).digest('hex');
    expect(hashPin('salt', ' An ', '1234')).toBe(expected);
  });
});

describe('Tra tab Data khi quét rồi điền vào biên bản', () => {
  const BB = 'BIEN_BAN_KIEM_KE';
  const DATA = [
    { code: '24BTV49KD0-208020-0016', barcode: '101117241', ten: 'Bông tai hoa', nhom: 'Trang sức Vàng 24K không đá', tt: 1.2522 },
    { code: 'PYN1V10CZH-510077-024', barcode: '101175858', ten: 'Nhẫn phong cách ý.', nhom: 'Trang sức Phong cách ý', tt: 0.9871, tlVang: 0.8 },
    { code: '24N1V49KD0-607039-008', barcode: '101115667', ten: 'Nhẫn hoa', nhom: 'Trang sức Vàng 24K không đá', tt: 1.5, sl: 2 },
  ];

  function setupBB() {
    const h = createHarness();
    // biên bản trống: 10 dòng đánh số sẵn (hàng 15-24) + 2 dòng trống, Chênh lệch là công thức
    const sheet = buildTemplate(h, BB, [], 2, 10);
    addDiffFormulas(sheet, 15, 26);
    buildData(h, DATA);
    return { h, sheet };
  }
  const save = (over: Record<string, unknown>) =>
    record({ tab: BB, nhom_hang: '', ten_san_pham: '', ...over });

  it('quét mã có trong Data: điền ngay Nhóm hàng, Mã hàng, Tên hàng, SL/TL sổ sách (TT.Lượng) vào dòng trống đầu tiên', () => {
    const { h, sheet } = setupBB();
    const res = h.call('findByCode', { product_code: '24btv49kd0-208020-0016', tab: BB });
    expect(res.data).toMatchObject({
      found: true,
      filledFromData: true,
      filledRow: 15,
      counts: [],
      freeRows: 1,
      product: { product_code: '24BTV49KD0-208020-0016', ten_san_pham: 'Bông tai hoa', nhom_hang: 'Trang sức Vàng 24K không đá', kl_so_sach_chi: 1.2522, so_luong_so_sach: 1 },
    });
    expect([1, 2, 3, 4, 7, 8].map((c) => at(sheet, 15, c))).toEqual([1, 'Trang sức Vàng 24K không đá', '24BTV49KD0-208020-0016', 'Bông tai hoa', 1, 1.2522]);
    expect(sheet.formulas.get('15:9')).toBe('=E15-G15');
    expect(sheet.formulas.get('15:10')).toBe('=F15-H15');

    // quét lại không điền thêm dòng
    expect(h.call('findByCode', { product_code: '24BTV49KD0-208020-0016', tab: BB }).data.filledFromData).toBe(false);
    expect(at(sheet, 16, 3)).toBe('');

    // lưu kết quả ghi vào đúng dòng đó, không đụng công thức Chênh lệch
    const saved = h.call('saveCountRecord', save({ id: 'd1', product_code: '24BTV49KD0-208020-0016', trong_luong_chi: 1.25, trong_luong_g: 4.6875 }));
    expect(saved.data).toMatchObject({ row: 15, appended: false, mode: 'inserted' });
    expect([5, 6].map((c) => at(sheet, 15, c))).toEqual([1, 1.25]);
    expect(sheet.formulas.get('15:9')).toBe('=E15-G15');
    expect(sheet.formulas.get('15:10')).toBe('=F15-H15');
    expect(sheet.notes.get('15:3')).not.toContain('(Dòng do app thêm)');

    // xóa bản ghi: giữ thông tin từ Data và công thức
    h.call('deleteCountRecord', { id: 'd1', tab: BB });
    expect([3, 5, 6, 8].map((c) => at(sheet, 15, c))).toEqual(['24BTV49KD0-208020-0016', '', '', 1.2522]);
    expect(sheet.formulas.get('15:10')).toBe('=F15-H15');
  });

  it('quét Mã vạch: trả về Mã hàng thật; lưu bằng mã vạch (quét lúc offline) vẫn ghi đúng dòng', () => {
    const { h, sheet } = setupBB();
    const found = h.call('findByCode', { product_code: '101175858', tab: BB }).data;
    expect(found.product.product_code).toBe('PYN1V10CZH-510077-024');
    expect(found.product.kl_so_sach_chi).toBe(0.9871); // TT.Lượng, không phải TL Vàng

    const saved = h.call('saveCountRecord', save({ id: 'b1', product_code: '101175858' }));
    expect(saved.data.row).toBe(15);
    expect(at(sheet, 15, 3)).toBe('PYN1V10CZH-510077-024');
    expect(at(sheet, 15, 6)).toBe(1.53);
  });

  it('chưa quét (lưu từ hàng đợi offline) mà mã có trong Data: lấy thông tin từ Data lúc lưu, không cần allow_append', () => {
    const { h, sheet } = setupBB();
    const saved = h.call('saveCountRecord', save({ id: 'o1', product_code: '24N1V49KD0-607039-008' }));
    expect(saved.data).toMatchObject({ row: 15, appended: false });
    expect([2, 4, 7, 8].map((c) => at(sheet, 15, c))).toEqual(['Trang sức Vàng 24K không đá', 'Nhẫn hoa', 2, 1.5]);
  });

  it('mã mới từ Data điền lần lượt vào dòng trống tiếp theo, không chèn giữa các dòng đã có', () => {
    const { h, sheet } = setupBB();
    h.call('findByCode', { product_code: '24BTV49KD0-208020-0016', tab: BB }); // 24K -> 15
    h.call('findByCode', { product_code: 'PYN1V10CZH-510077-024', tab: BB }); // PY -> 16
    const third = h.call('findByCode', { product_code: '24N1V49KD0-607039-008', tab: BB }).data; // 24K -> 17
    expect(third.filledRow).toBe(17);
    expect([15, 16, 17].map((r) => at(sheet, r, 3))).toEqual(['24BTV49KD0-208020-0016', 'PYN1V10CZH-510077-024', '24N1V49KD0-607039-008']);
    expect([15, 16, 17, 18].map((r) => at(sheet, r, 1))).toEqual([1, 2, 3, 4]);
    expect(sheet.formulas.has('17:9')).toBe(true);
  });

  it('không có trong biên bản lẫn Data: báo không tìm thấy, không ghi gì', () => {
    const { h, sheet } = setupBB();
    const res = h.call('findByCode', { product_code: 'KHONGCO-1', tab: BB }).data;
    expect(res).toMatchObject({ found: false, filledFromData: false });
    expect(at(sheet, 15, 3)).toBe('');
    expect(h.call('saveCountRecord', save({ id: 'x', product_code: 'KHONGCO-1' })).error?.code).toBe('NOT_IN_LIST');
  });

  it('ping báo có tab Data', () => {
    const { h } = setupBB();
    expect(h.call('ping').data.dataTab).toBe(true);
  });
});

describe('ocrWeight: fallback giữa các model', () => {
  const okGemini = (value = 0.0408) => ({
    getResponseCode: () => 200,
    getContentText: () =>
      JSON.stringify({
        candidates: [{ content: { parts: [{ text: JSON.stringify({ display: String(value), value, unit: 'luong', confidence: 0.9 }) }] } }],
      }),
  });
  const status = (code: number) => ({ getResponseCode: () => code, getContentText: () => 'err' });

  const setup = (props: Record<string, string>, responder: (url: string) => unknown) => {
    const h = createHarness({ GEMINI_API_KEY: 'k', ...props });
    const urls: string[] = [];
    (h.context as Record<string, unknown>).UrlFetchApp = {
      fetch: (url: string) => {
        urls.push(url);
        return responder(url);
      },
    };
    return { h, urls };
  };

  it('chưa cấu hình key nào -> OCR_NOT_CONFIGURED', () => {
    const h = createHarness();
    const res = h.call('ocrWeight', { base64: 'AAAA' });
    expect(res.error?.code).toBe('OCR_NOT_CONFIGURED');
  });

  it('model đầu hết quota (429) -> dùng model kế tiếp', () => {
    const { h, urls } = setup({ GEMINI_MODEL: 'm-a,m-b' }, (url) => (url.includes('m-a:') ? status(429) : okGemini()));
    const res = h.call('ocrWeight', { base64: 'AAAA' });
    expect(res.ok).toBe(true);
    expect(res.data.model).toBe('gemini:m-b');
    expect(res.data.value).toBeCloseTo(0.0408);
    expect(urls).toHaveLength(2);
  });

  it('model đã 404/429 được nghỉ tạm khi có CacheService', () => {
    const store = new Map<string, string>();
    const { h, urls } = setup({ GEMINI_MODEL: 'm-a,m-b' }, (url) => (url.includes('m-a:') ? status(429) : okGemini()));
    (h.context as Record<string, unknown>).CacheService = {
      getScriptCache: () => ({ get: (k: string) => store.get(k) ?? null, put: (k: string, v: string) => void store.set(k, v) }),
    };
    h.call('ocrWeight', { base64: 'AAAA' });
    h.call('ocrWeight', { base64: 'AAAA' });
    expect(urls.filter((u) => u.includes('m-a:'))).toHaveLength(1);
    expect(urls.filter((u) => u.includes('m-b:'))).toHaveLength(2);
  });

  it('lỗi 400/403 (key/ảnh sai) thì dừng, không thử model khác', () => {
    const { h, urls } = setup({ GEMINI_MODEL: 'm-a,m-b' }, () => status(403));
    const res = h.call('ocrWeight', { base64: 'AAAA' });
    expect(res.ok).toBe(false);
    expect(urls).toHaveLength(1);
  });

  it('Gemini hết sạch -> rơi sang OpenRouter, đọc được JSON trong khối ```', () => {
    const { h, urls } = setup({ GEMINI_MODEL: 'm-a', OPENROUTER_API_KEY: 'rk', OPENROUTER_MODELS: 'vendor/vision:free' }, (url) =>
      url.includes('openrouter.ai')
        ? {
            getResponseCode: () => 200,
            getContentText: () =>
              JSON.stringify({ choices: [{ message: { content: '```json\n{"display":"1.53","value":1.53,"unit":"chi"}\n```' } }] }),
          }
        : status(503),
    );
    const res = h.call('ocrWeight', { base64: 'AAAA' });
    expect(res.ok).toBe(true);
    expect(res.data).toMatchObject({ value: 1.53, unit: 'chi', model: 'openrouter:vendor/vision:free' });
    expect(urls).toHaveLength(2);
  });

  it('model trả về chuỗi không phải JSON (bị cắt ở giới hạn token) -> thử model kế, ghi lại từng lần thử', () => {
    const garbage = {
      getResponseCode: () => 200,
      getContentText: () =>
        JSON.stringify({ candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: '{"display": "0.0408' + ' '.repeat(50) }] } }] }),
    };
    const { h, urls } = setup({ GEMINI_MODEL: 'm-a,m-b' }, (url) => (url.includes('m-a:') ? garbage : okGemini(1.2)));
    const res = h.call('ocrWeight', { base64: 'AAAA' });
    expect(res.ok).toBe(true);
    expect(res.data.model).toBe('gemini:m-b');
    expect(res.data.attempts.map((a: { status: number }) => a.status)).toEqual([502, 200]);
    expect(urls).toHaveLength(2);
  });

  it('lỗi mạng/timeout của UrlFetch -> thử model kế thay vì làm hỏng cả request', () => {
    const { h } = setup({ GEMINI_MODEL: 'm-a,m-b' }, (url) => {
      if (url.includes('m-a:')) throw new Error('Timeout: generativelanguage.googleapis.com');
      return okGemini();
    });
    const res = h.call('ocrWeight', { base64: 'AAAA' });
    expect(res.ok).toBe(true);
    expect(res.data.attempts[0]).toMatchObject({ model: 'gemini:m-a', status: 0 });
  });

  it('bỏ qua phần "thought" và gửi giới hạn token cho Gemini', () => {
    let body: Record<string, any> = {};
    const h = createHarness({ GEMINI_API_KEY: 'k', GEMINI_MODEL: 'm-a' });
    (h.context as Record<string, unknown>).UrlFetchApp = {
      fetch: (_url: string, opts: { payload: string }) => {
        body = JSON.parse(opts.payload);
        return {
          getResponseCode: () => 200,
          getContentText: () =>
            JSON.stringify({
              candidates: [{ content: { parts: [{ thought: true, text: 'thinking...' }, { text: '{"display":"2.5","value":2.5,"unit":"g"}' }] } }],
            }),
        };
      },
    };
    const res = h.call('ocrWeight', { base64: 'AAAA' });
    expect(res.data).toMatchObject({ value: 2.5, unit: 'g' });
    expect(body.generationConfig.maxOutputTokens).toBeGreaterThan(0);
  });

  it('tất cả model lỗi tạm thời -> báo lỗi, app cho nhập tay', () => {
    const { h } = setup({ GEMINI_MODEL: 'm-a,m-b' }, () => status(429));
    const res = h.call('ocrWeight', { base64: 'AAAA' });
    expect(res.ok).toBe(false);
    expect(res.error?.message).toMatch(/Chưa đọc được số/);
  });
});
