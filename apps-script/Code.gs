/**
 * Backend mỏng cho app Kiểm kê vàng bạc đá quý (Google Apps Script Web App).
 *
 * GHI THẲNG VÀO TAB BIÊN BẢN MẪU ("BB KIỂM KÊ"): app chọn tên tab cho từng đợt kiểm kê.
 * - Script tìm hàng tiêu đề có chữ "STT" ở cột A; dữ liệu bắt đầu ngay sau 2 hàng tiêu đề và
 *   kết thúc trước hàng "Tổng cộng".
 * - Quét mã -> tìm dòng có Mã hàng đó -> điền Thực tế (số lượng, trọng lượng chỉ), Chênh lệch
 *   (nếu có Sổ sách), dấu "x" vào cột Đạt / Không đạt của 4 tiêu chí, Chi tiết "Không đạt".
 * - Không thêm cột: ID bản ghi, người kiểm, thời gian, số cân gốc, ghi chú nằm trong NOTE của ô
 *   Mã hàng; link ảnh được gắn vào chính ô Mã hàng (bấm vào mã để mở ảnh).
 * - Quét mã chưa có trong biên bản: tra tab "Data" (theo Mã hàng hoặc Mã vạch) rồi điền ngay một dòng
 *   (Nhóm hàng = "Tên nhóm lớn", Mã hàng, Tên hàng, SL/TL sổ sách = "SL C.Kỳ"/"TT.Lượng") vào biên bản,
 *   ngay dưới dòng cuối cùng cùng nhóm hàng; sau đó app ghi kết quả kiểm vào dòng đó như bình thường.
 * - Mã không có cả trong biên bản lẫn Data: chỉ thêm dòng mới khi app gửi `allow_append` (người kiểm đã đồng ý).
 * - Ô có công thức (ví dụ Chênh lệch, STT) không bao giờ bị ghi đè hay xóa.
 *
 * KHÔNG chứa secret trong mã. Token/khóa nằm trong Script Properties:
 *     API_TOKEN        (bắt buộc)  token dài, app gửi trong body mỗi request
 *     DRIVE_FOLDER_ID  (bắt buộc cho ảnh) thư mục Drive chứa ảnh kiểm kê
 *     PIN_SALT         (đăng nhập PIN) chuỗi ngẫu nhiên để băm PIN nhân viên
 *     GOOGLE_CLIENT_IDS (đăng nhập Google) các OAuth client ID, cách nhau dấu phẩy
 *     GEMINI_API_KEY   (tùy chọn) bật tính năng "Đọc số từ ảnh"
 *     GEMINI_MODEL     (tùy chọn) một hoặc nhiều model, cách nhau dấu phẩy, thử lần lượt khi model trước hết quota/lỗi
 *                      (mặc định gemini-2.5-flash-lite,gemini-3.1-flash-lite,gemini-3.5-flash-lite)
 *     OPENROUTER_API_KEY / OPENROUTER_MODELS  (tùy chọn) dự phòng cuối chuỗi: model có đuôi ":free" trên OpenRouter, cách nhau dấu phẩy
 *     SPREADSHEET_ID   (tùy chọn) chỉ cần khi script không gắn với Sheet
 *     DATA_TAB         (tùy chọn) tên tab danh mục hàng hóa, mặc định "Data"
 *   Chạy hàm `initProperties()` một lần để tự tạo API_TOKEN, PIN_SALT, DRIVE_FOLDER_ID.
 * Mọi lệnh ghi đi qua LockService nên nhiều người kiểm kê cùng lúc không ghi đè nhau.
 * Ghi theo kiểu upsert theo `id` bản ghi (idempotency key do app tạo, lưu trong note),
 * nên gửi lại cùng một bản ghi nhiều lần không tạo dòng trùng.
 */

var VERSION = '2.4.0';

var CONFIG = {
  tabs: {
    employees: 'NhanVien'
  },

  columns: {
    employees: {
      ten: 'ten',
      pin_hash: 'pin_hash',
      vai_tro: 'vai_tro',
      hoat_dong: 'hoat_dong',
      email: 'email'
    }
  },
  textColumns: { employees: ['pin_hash'] },
  dateColumns: { employees: [] },
  dateFormat: 'dd/MM/yyyy HH:mm:ss',

  // Bố cục tab biên bản mẫu (số cột tính từ 1: A = 1).
  template: {
    headerLabel: 'STT',
    headerRows: 2,
    totalLabel: 'Tổng cộng',
    conclusionText: 'SẢN PHẨM ĐƯỢC KIỂM ĐẠT CHẤT LƯỢNG ĐỂ BÁN',
    inspectorPrefix: '- Ông/Bà:',
    width: 19,
    cols: {
      stt: 1,
      nhom_hang: 2,
      product_code: 3,
      ten_san_pham: 4,
      sl_thuc_te: 5,
      tl_thuc_te: 6,
      sl_so_sach: 7,
      tl_so_sach: 8,
      sl_chenh_lech: 9,
      tl_chenh_lech: 10,
      chi_tiet: 19
    },
    // Cột "Đạt" của từng tiêu chí; cột "Không đạt" nằm ngay bên phải.
    qcCols: { dau_dong: 11, tem_vi: 13, mau_ma: 15, ngoai_quan: 17 },
    mark: 'x'
  },

  // Tab danh mục hàng hóa xuất từ phần mềm (tìm cột theo tên tiêu đề, không phân biệt hoa thường).
  data: {
    tab: 'Data',
    headers: {
      product_code: 'Mã hàng',
      barcode: 'Mã vạch',
      barcode_old: 'Mã vạch cũ',
      ten_san_pham: 'Tên hàng',
      so_luong: 'SL C.Kỳ',
      trong_luong: 'TT.Lượng',
      nhom_hang: 'Tên nhóm lớn',
      hamluong: 'HamLKL'
    },
    headerScanRows: 30
  },

  shareImages: true, // chia sẻ ảnh "bất kỳ ai có link đều xem được" để mở link từ Sheet
  lockWaitMs: 25000
};

var NOTE = {
  id: 'ID: ',
  inspector: 'Người kiểm: ',
  time: 'Lúc: ',
  weight: 'Cân: ',
  device: 'Thiết bị: ',
  session: 'Đợt: ',
  image: 'Ảnh: ',
  remark: 'Ghi chú: ',
  appended: '(Dòng do app thêm)'
};

/* ====================================================================== */
/* Entry points                                                            */
/* ====================================================================== */

function doGet(e) {
  // Health check không cần token và không trả dữ liệu nhạy cảm.
  return json_({ ok: true, data: { service: 'stockcheck-btmh', version: VERSION, time: new Date().toISOString() } });
}

function doPost(e) {
  var out;
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    authorize_(body.token);
    var handler = ACTIONS[body.action];
    if (!handler) throw err_('VALIDATION', 'Action không hợp lệ: ' + body.action);
    out = { ok: true, data: handler(body.payload || {}) };
  } catch (ex) {
    out = { ok: false, error: { code: ex.code || 'SERVER', message: String((ex && ex.message) || ex) } };
    if (!ex || !ex.code) console.error((ex && ex.stack) || ex);
  }
  return json_(out);
}

var ACTIONS = {
  ping: ping_,
  listTabs: listTabs_,
  getEmployees: getEmployees_,
  loginWithGoogle: loginWithGoogle_,
  findByCode: findByCode_,
  createProduct: noopProduct_,
  updateProduct: noopProduct_,
  saveCountRecord: saveCountRecord_,
  deleteCountRecord: deleteCountRecord_,
  uploadImage: uploadImage_,
  ocrWeight: ocrWeight_,
  buildReport: buildReport_
};

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function err_(code, message) {
  var e = new Error(message);
  e.code = code;
  return e;
}

function prop_(key) {
  return PropertiesService.getScriptProperties().getProperty(key) || '';
}

function safeEqual_(a, b) {
  if (a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function authorize_(token) {
  var expected = prop_('API_TOKEN');
  if (!expected) throw err_('AUTH', 'Chưa đặt API_TOKEN trong Script Properties (chạy initProperties()).');
  if (!safeEqual_(String(token || ''), expected)) throw err_('AUTH', 'Token không đúng.');
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(CONFIG.lockWaitMs)) throw err_('LOCKED', 'Sheet đang bận, thử lại sau.');
  try {
    var result = fn();
    SpreadsheetApp.flush();
    return result;
  } finally {
    lock.releaseLock();
  }
}

/* ====================================================================== */
/* Bảng có tiêu đề ở hàng 1 (tab NhanVien)                                 */
/* ====================================================================== */

function spreadsheet_() {
  var id = prop_('SPREADSHEET_ID');
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
}

function normalizeHeader_(s) {
  return String(s == null ? '' : s).trim().toLowerCase();
}

function table_(tabKey, createIfMissing) {
  var ss = spreadsheet_();
  var name = CONFIG.tabs[tabKey];
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    if (!createIfMissing) throw err_('NOT_FOUND', 'Không thấy tab "' + name + '". Hãy chạy setup() trong Apps Script.');
    sheet = ss.insertSheet(name);
  }
  return loadTable_(tabKey, sheet);
}

function loadTable_(tabKey, sheet) {
  var map = CONFIG.columns[tabKey];
  var keys = Object.keys(map);
  var lastCol = Math.max(sheet.getLastColumn(), 1);
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(normalizeHeader_);
  var index = {};
  keys.forEach(function (key) {
    var pos = headers.indexOf(normalizeHeader_(map[key]));
    if (pos >= 0) index[key] = pos + 1;
  });
  return { tabKey: tabKey, sheet: sheet, map: map, keys: keys, index: index, width: lastCol };
}

function ensureColumns_(tabKey, createTab, forceFormat) {
  var t = table_(tabKey, createTab);
  var added = false;
  var next = t.sheet.getLastColumn();
  var headerEmpty = next === 0 || t.sheet.getRange(1, 1, 1, next).getValues()[0].every(function (c) { return String(c).trim() === ''; });
  if (headerEmpty) next = 0;
  t.keys.forEach(function (key) {
    if (!t.index[key]) {
      next += 1;
      t.sheet.getRange(1, next).setValue(t.map[key]);
      added = true;
    }
  });
  if (added) {
    t.sheet.getRange(1, 1, 1, next).setFontWeight('bold').setBackground('#f3f3f3');
    t.sheet.setFrozenRows(1);
    t = table_(tabKey, false);
  }
  if (added || forceFormat) applyColumnFormats_(t);
  return t;
}

function applyColumnFormats_(t) {
  var rows = Math.max(t.sheet.getMaxRows() - 1, 1);
  (CONFIG.textColumns[t.tabKey] || []).forEach(function (key) {
    if (t.index[key]) t.sheet.getRange(2, t.index[key], rows, 1).setNumberFormat('@');
  });
  (CONFIG.dateColumns[t.tabKey] || []).forEach(function (key) {
    if (t.index[key]) t.sheet.getRange(2, t.index[key], rows, 1).setNumberFormat(CONFIG.dateFormat);
  });
}

function rowToObject_(t, values) {
  var obj = {};
  t.keys.forEach(function (key) {
    obj[key] = t.index[key] ? values[t.index[key] - 1] : '';
  });
  return obj;
}

function readAllRows_(t) {
  var last = Math.max(t.sheet.getLastRow(), 1);
  if (last < 2) return [];
  var width = Math.max(t.sheet.getLastColumn(), 1);
  var values = t.sheet.getRange(2, 1, last - 1, width).getValues();
  return values.map(function (row, i) {
    return { row: i + 2, values: row, obj: rowToObject_(t, row) };
  });
}

function findRow_(t, key, value, norm) {
  var last = Math.max(t.sheet.getLastRow(), 1);
  if (!t.index[key] || last < 2) return -1;
  var values = t.sheet.getRange(2, t.index[key], last - 1, 1).getValues();
  var target = norm(value);
  for (var i = 0; i < values.length; i++) {
    if (norm(values[i][0]) === target) return i + 2;
  }
  return -1;
}

function writeObject_(t, row, obj) {
  var width = Math.max(t.sheet.getLastColumn(), 1);
  var range = t.sheet.getRange(row, 1, 1, width);
  var values = range.getValues()[0];
  t.keys.forEach(function (key) {
    if (!t.index[key] || !Object.prototype.hasOwnProperty.call(obj, key)) return;
    values[t.index[key] - 1] = obj[key];
  });
  (CONFIG.textColumns[t.tabKey] || []).forEach(function (key) {
    if (t.index[key]) t.sheet.getRange(row, t.index[key]).setNumberFormat('@');
  });
  range.setValues([values]);
}

function appendObject_(t, obj) {
  var row = Math.max(t.sheet.getLastRow(), 1) + 1;
  writeObject_(t, row, obj);
  return row;
}

/* ====================================================================== */
/* Chuẩn hóa / chuyển đổi giá trị                                          */
/* ====================================================================== */

function normalizeCode_(raw) {
  var s = String(raw == null ? '' : raw);
  try { s = s.normalize('NFKC'); } catch (e) { /* bỏ qua */ }
  s = s.replace(/[\u200B-\u200D\uFEFF\u2060]/g, '').replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ');
  s = s.replace(/[\u2010-\u2015\u2212]/g, '-').replace(/\s+/g, '');
  if (/[A-Za-z]/.test(s)) s = s.toUpperCase();
  return s;
}

function stripLeadingZeros_(s) {
  return /^\d+$/.test(s) ? s.replace(/^0+(?=\d)/, '') : s;
}

function num_(v) {
  if (v === '' || v == null) return null;
  var n = typeof v === 'number' ? v : Number(String(v).replace(',', '.'));
  return isFinite(n) ? n : null;
}

function str_(v) {
  return v == null ? '' : String(v);
}

function toDate_(v) {
  if (v instanceof Date) return v;
  if (!v) return null;
  var d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
}

function round_(n, digits) {
  var f = Math.pow(10, digits);
  return Math.round(n * f) / f;
}

function isBlank_(v) {
  return v === '' || v == null;
}

/* ====================================================================== */
/* Tab biên bản mẫu                                                        */
/* ====================================================================== */

function templateSheet_(name) {
  name = str_(name).trim();
  if (!name) throw err_('VALIDATION', 'Đợt kiểm kê chưa chọn tab Sheet. Sửa đợt kiểm kê trong app.');
  var sheet = spreadsheet_().getSheetByName(name);
  if (!sheet) throw err_('NOT_FOUND', 'Không thấy tab "' + name + '" trong Sheet.');
  return sheet;
}

/** Xác định vùng dữ liệu: sau 2 hàng tiêu đề (bắt đầu bằng "STT") đến trước hàng "Tổng cộng". */
function layout_(sheet) {
  var T = CONFIG.template;
  var last = sheet.getLastRow();
  var colA = last > 0 ? sheet.getRange(1, 1, last, 1).getValues() : [];
  var header = -1;
  var total = -1;
  var headerKey = normalizeHeader_(T.headerLabel);
  var totalKey = normalizeHeader_(T.totalLabel);
  for (var i = 0; i < colA.length; i++) {
    var v = normalizeHeader_(colA[i][0]);
    if (header < 0) {
      if (v === headerKey) header = i + 1;
    } else if (v.indexOf(totalKey) === 0) {
      total = i + 1;
      break;
    }
  }
  if (header < 0) {
    throw err_('VALIDATION', 'Tab "' + sheet.getName() + '" không đúng mẫu biên bản: không thấy ô "' + T.headerLabel + '" ở cột A.');
  }
  var first = header + T.headerRows;
  var hasTotal = total > 0;
  if (!hasTotal) total = Math.max(last, first - 1) + 1;
  return { sheet: sheet, header: header, first: first, total: total, hasTotal: hasTotal, count: total - first, colA: colA };
}

function noteField_(note, prefix) {
  var lines = str_(note).split('\n');
  for (var i = 0; i < lines.length; i++) {
    if (lines[i].indexOf(prefix) === 0) return lines[i].slice(prefix.length).trim();
  }
  return '';
}

function readRows_(L) {
  if (L.count <= 0) return [];
  var C = CONFIG.template.cols;
  var values = L.sheet.getRange(L.first, 1, L.count, CONFIG.template.width).getValues();
  var notes = L.sheet.getRange(L.first, C.product_code, L.count, 1).getNotes();
  return values.map(function (v, i) {
    var note = str_(notes[i][0]);
    return {
      row: L.first + i,
      values: v,
      note: note,
      code: normalizeCode_(v[C.product_code - 1]),
      id: noteField_(note, NOTE.id),
      appended: note.indexOf(NOTE.appended) >= 0
    };
  });
}

function counted_(r) {
  var C = CONFIG.template.cols;
  return !isBlank_(r.values[C.sl_thuc_te - 1]) || !isBlank_(r.values[C.tl_thuc_te - 1]);
}

/**
 * Dòng chưa dùng: không có note và mọi ô đều trống, trừ STT (mẫu đánh số sẵn) và Chênh lệch
 * (thường là công thức nên hiện 0 cả ở dòng trống).
 */
function rowIsFree_(r) {
  var C = CONFIG.template.cols;
  var skip = [C.stt - 1, C.sl_chenh_lech - 1, C.tl_chenh_lech - 1];
  return !r.note && r.values.every(function (v, i) { return skip.indexOf(i) >= 0 || isBlank_(v); });
}

/** Ghi cả dòng nhưng giữ nguyên các ô đang có công thức. */
function writeRowKeepFormulas_(sheet, row, values) {
  var W = values.length;
  var range = sheet.getRange(row, 1, 1, W);
  var formulas = range.getFormulas()[0] || [];
  range.setValues([values.map(function (v, i) { return formulas[i] ? formulas[i] : v; })]);
}

/** Xóa nội dung các cột đã cho của một dòng, bỏ qua ô có công thức. */
function clearKeepFormulas_(sheet, row, cols) {
  var W = CONFIG.template.width;
  var formulas = sheet.getRange(row, 1, 1, W).getFormulas()[0] || [];
  cols.forEach(function (c) {
    if (!formulas[c - 1]) sheet.getRange(row, c).clearContent();
  });
}

/** Các dòng có mã trùng khớp; mã toàn số được so thêm khi Sheet làm mất số 0 đầu. */
function matchRows_(rows, code) {
  var exact = rows.filter(function (r) { return r.code === code; });
  if (exact.length || !/^\d+$/.test(code)) return exact;
  var stripped = stripLeadingZeros_(code);
  return rows.filter(function (r) { return /^\d+$/.test(r.code) && stripLeadingZeros_(r.code) === stripped; });
}

/** Thời gian trong note ("dd/MM/yyyy HH:mm:ss") -> ISO. */
function noteTimeIso_(note) {
  var m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(noteField_(note, NOTE.time));
  if (!m) return '';
  var d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), Number(m[4]), Number(m[5]), Number(m[6] || 0));
  return isNaN(d.getTime()) ? '' : d.toISOString();
}

function productFromRow_(r) {
  var C = CONFIG.template.cols;
  var v = r.values;
  return {
    product_code: str_(v[C.product_code - 1]).trim(),
    ten_san_pham: str_(v[C.ten_san_pham - 1]).trim(),
    nhom_hang: str_(v[C.nhom_hang - 1]).trim(),
    loai: '',
    tuoi_vang_hoac_do_tinh_khiet: '',
    nha_phan_phoi: '',
    kl_so_sach_chi: num_(v[C.tl_so_sach - 1]),
    so_luong_so_sach: num_(v[C.sl_so_sach - 1]),
    ghi_chu: ''
  };
}

function groupKey_(v) {
  return str_(v).normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ');
}

/** Nhóm hàng của dòng có mã giống nhất (tiền tố chung dài nhất, tối thiểu 2 ký tự). */
function groupForCode_(rows, code) {
  var C = CONFIG.template.cols;
  var best = '';
  var bestLen = 1;
  rows.forEach(function (r) {
    var group = str_(r.values[C.nhom_hang - 1]).trim();
    if (!group || !r.code) return;
    var n = 0;
    while (n < r.code.length && n < code.length && r.code[n] === code[n]) n++;
    if (n > bestLen) { bestLen = n; best = group; }
  });
  return best;
}

/** Dòng cuối cùng (theo thứ tự trong tab) thuộc nhóm hàng đã cho. */
function lastRowOfGroup_(rows, group) {
  var key = groupKey_(group);
  if (!key) return null;
  var C = CONFIG.template.cols;
  var last = null;
  rows.forEach(function (r) {
    if (!rowIsFree_(r) && groupKey_(r.values[C.nhom_hang - 1]) === key) last = r;
  });
  return last;
}

/** Cộng `delta` vào các STT dạng số (không phải công thức) từ dòng `fromRow` đến hết vùng dữ liệu. */
function shiftStt_(L, fromRow, delta) {
  var C = CONFIG.template.cols;
  var n = L.total - fromRow;
  if (n <= 0) return;
  var range = L.sheet.getRange(fromRow, C.stt, n, 1);
  var values = range.getValues();
  var formulas = range.getFormulas();
  var changed = false;
  var out = values.map(function (line, i) {
    if (formulas[i][0]) return [formulas[i][0]];
    var v = line[0];
    if (typeof v === 'number') { changed = true; return [v + delta]; }
    return [v];
  });
  if (changed) range.setValues(out);
}

/**
 * Lấy dòng để ghi mã chưa có dòng trống:
 * - có `anchor` (dòng cuối của mã / nhóm hàng): dùng dòng trống ngay dưới nó, hoặc chèn dòng mới
 *   ngay dưới nó và đánh lại STT các dòng phía sau;
 * - không có: dòng trống đầu tiên, hoặc chèn ngay trên "Tổng cộng".
 */
function appendRow_(L, rows, anchor) {
  var C = CONFIG.template.cols;
  var W = CONFIG.template.width;
  var maxUsed = 0;
  var maxAll = 0;
  rows.forEach(function (r) {
    var n = num_(r.values[C.stt - 1]);
    if (n == null) return;
    if (n > maxAll) maxAll = n;
    if (!rowIsFree_(r) && n > maxUsed) maxUsed = n;
  });
  var values = [];
  for (var c = 0; c < W; c++) values.push('');
  var blank = function (row, stt) {
    values[C.stt - 1] = stt == null ? '' : stt;
    return { row: row, values: values, note: '', code: '', id: '', appended: true };
  };

  if (anchor) {
    var anchorStt = num_(anchor.values[C.stt - 1]);
    var below = null;
    rows.forEach(function (r) { if (r.row === anchor.row + 1) below = r; });
    if (below && rowIsFree_(below)) {
      var presetBelow = num_(below.values[C.stt - 1]);
      return blank(below.row, presetBelow != null ? presetBelow : (anchorStt != null ? anchorStt + 1 : maxUsed + 1));
    }
    var row = anchor.row + 1;
    L.sheet.insertRowAfter(anchor.row);
    L.sheet.getRange(anchor.row, 1, 1, W).copyTo(L.sheet.getRange(row, 1, 1, W), { formatOnly: true });
    var anchorFormulas = L.sheet.getRange(anchor.row, 1, 1, W).getFormulas()[0] || [];
    anchorFormulas.forEach(function (f, i) {
      if (f && i !== C.stt - 1) L.sheet.getRange(anchor.row, i + 1).copyTo(L.sheet.getRange(row, i + 1));
    });
    L.total += 1;
    L.count += 1;
    if (anchorStt != null) shiftStt_(L, row + 1, 1);
    return blank(row, anchorStt != null ? anchorStt + 1 : null);
  }

  var free = null;
  for (var i = 0; i < rows.length; i++) {
    if (rowIsFree_(rows[i])) { free = rows[i]; break; }
  }
  if (free) {
    var preset = num_(free.values[C.stt - 1]);
    return blank(free.row, preset != null ? preset : maxUsed + 1);
  }
  var end = L.total;
  if (L.hasTotal) {
    L.sheet.insertRowBefore(end);
    if (end - 1 >= L.first) {
      L.sheet.getRange(end - 1, 1, 1, W).copyTo(L.sheet.getRange(end, 1, 1, W), { formatOnly: true });
    }
  }
  L.total += 1;
  L.count += 1;
  return blank(end, maxAll + 1);
}

function weightLine_(p) {
  var unitLabel = { g: 'g', chi: 'chỉ', luong: 'lượng' }[str_(p.don_vi)] || str_(p.don_vi);
  var input = num_(p.gia_tri_nhap);
  var parts = [];
  if (input != null) parts.push(input + ' ' + unitLabel);
  parts.push('= ' + round_(num_(p.trong_luong_chi), 4) + ' chỉ / ' + round_(num_(p.trong_luong_g), 3) + ' g');
  if (str_(p.nguon_trong_luong) === 'ocr') parts.push('(đọc từ ảnh, đã xác nhận)');
  return parts.join(' ');
}

function buildNote_(p, previousNote, appended) {
  var tz = Session.getScriptTimeZone();
  var when = toDate_(p.thoi_gian) || new Date();
  var image = str_(p.anh_url) || noteField_(previousNote, NOTE.image);
  var lines = [
    NOTE.id + str_(p.id).trim(),
    NOTE.inspector + str_(p.nguoi_kiem),
    NOTE.time + Utilities.formatDate(when, tz, CONFIG.dateFormat),
    NOTE.weight + weightLine_(p)
  ];
  if (str_(p.thiet_bi)) lines.push(NOTE.device + str_(p.thiet_bi));
  if (str_(p.dot_kiem_ke)) lines.push(NOTE.session + str_(p.dot_kiem_ke));
  if (image) lines.push(NOTE.image + image);
  if (str_(p.ghi_chu)) lines.push(NOTE.remark + str_(p.ghi_chu));
  if (appended) lines.push(NOTE.appended);
  return lines.join('\n');
}

function writeCount_(L, target, p) {
  var T = CONFIG.template;
  var C = T.cols;
  var sheet = L.sheet;
  var v = target.values.slice();
  while (v.length < T.width) v.push('');
  var code = normalizeCode_(p.product_code);

  if (target.appended) {
    v[C.product_code - 1] = code;
    v[C.nhom_hang - 1] = str_(p.nhom_hang);
    v[C.ten_san_pham - 1] = str_(p.ten_san_pham);
  } else {
    if (isBlank_(v[C.nhom_hang - 1]) && str_(p.nhom_hang)) v[C.nhom_hang - 1] = str_(p.nhom_hang);
    if (isBlank_(v[C.ten_san_pham - 1]) && str_(p.ten_san_pham)) v[C.ten_san_pham - 1] = str_(p.ten_san_pham);
  }

  var qty = num_(p.so_luong) == null ? 1 : num_(p.so_luong);
  var chi = round_(num_(p.trong_luong_chi), 4);
  v[C.sl_thuc_te - 1] = qty;
  v[C.tl_thuc_te - 1] = chi;
  var bookQty = num_(v[C.sl_so_sach - 1]);
  var bookChi = num_(v[C.tl_so_sach - 1]);
  if (bookQty != null) v[C.sl_chenh_lech - 1] = qty - bookQty;
  if (bookChi != null) v[C.tl_chenh_lech - 1] = round_(chi - bookChi, 4);

  Object.keys(T.qcCols).forEach(function (key) {
    var col = T.qcCols[key];
    var ok = str_(p[key]) !== 'khong_dat';
    v[col - 1] = ok ? T.mark : '';
    v[col] = ok ? '' : T.mark;
  });
  v[C.chi_tiet - 1] = str_(p.chi_tiet_khong_dat);

  // Ô mã hàng phải là văn bản TRƯỚC khi ghi để không mất số 0 đầu.
  sheet.getRange(target.row, C.product_code).setNumberFormat('@');
  writeRowKeepFormulas_(sheet, target.row, v);

  var codeCell = sheet.getRange(target.row, C.product_code);
  var codeText = str_(v[C.product_code - 1]);
  var image = str_(p.anh_url) || noteField_(target.note, NOTE.image);
  if (image && codeText) {
    codeCell.setRichTextValue(SpreadsheetApp.newRichTextValue().setText(codeText).setLinkUrl(image).build());
  }
  codeCell.setNote(buildNote_(p, target.note, target.appended));
}

/* ====================================================================== */
/* Actions                                                                 */
/* ====================================================================== */

function isTemplateSheet_(sheet) {
  try {
    layout_(sheet);
    return true;
  } catch (e) {
    return false;
  }
}

function listTabs_() {
  var ss = spreadsheet_();
  var tabs = ss.getSheets()
    .filter(function (s) { return s.getName() !== CONFIG.tabs.employees; })
    .map(function (s) { return { name: s.getName(), template: isTemplateSheet_(s) }; });
  return { tabs: tabs };
}

function ping_() {
  var ss = spreadsheet_();
  return {
    service: 'stockcheck-btmh',
    version: VERSION,
    time: new Date().toISOString(),
    tabs: listTabs_().tabs.map(function (t) { return t.name; }),
    employeesTab: !!ss.getSheetByName(CONFIG.tabs.employees),
    ocrConfigured: !!(prop_('GEMINI_API_KEY') || prop_('OPENROUTER_API_KEY')),
    driveConfigured: !!prop_('DRIVE_FOLDER_ID'),
    dataTab: !!dataSheet_()
  };
}

function getEmployees_() {
  var ss = spreadsheet_();
  var salt = prop_('PIN_SALT');
  if (!ss.getSheetByName(CONFIG.tabs.employees)) return { employees: [], salt: salt };
  var t = table_('employees', false);
  var employees = readAllRows_(t)
    .map(function (r) { return r.obj; })
    .filter(function (o) {
      var active = normalizeHeader_(o.hoat_dong);
      return str_(o.ten).trim() !== '' && ['0', 'false', 'no', 'khong', 'không'].indexOf(active) < 0;
    })
    .map(function (o) {
      return {
        ten: str_(o.ten).trim(),
        pin_hash: str_(o.pin_hash).trim(),
        vai_tro: str_(o.vai_tro),
        email: str_(o.email).trim().toLowerCase()
      };
    });
  return { employees: employees, salt: salt };
}

function googleClientIds_() {
  return prop_('GOOGLE_CLIENT_IDS').split(',').map(function (id) { return id.trim(); }).filter(function (id) { return id; });
}

function verifyGoogleIdToken_(idToken) {
  if (!idToken) throw err_('AUTH', 'Thiếu id_token Google.');
  var allowed = googleClientIds_();
  if (!allowed.length) throw err_('AUTH', 'Chưa cấu hình GOOGLE_CLIENT_IDS trong Script Properties.');
  var res;
  try {
    res = UrlFetchApp.fetch(
      'https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken),
      { muteHttpExceptions: true }
    );
  } catch (e) {
    throw err_('AUTH', 'Không xác thực được tài khoản Google.');
  }
  if (res.getResponseCode() !== 200) throw err_('AUTH', 'Google từ chối phiên đăng nhập.');
  var info;
  try {
    info = JSON.parse(res.getContentText() || '{}');
  } catch (e) {
    throw err_('AUTH', 'Phản hồi xác thực Google không hợp lệ.');
  }
  var iss = String(info.iss || '');
  if (iss !== 'accounts.google.com' && iss !== 'https://accounts.google.com') {
    throw err_('AUTH', 'Token Google không hợp lệ.');
  }
  if (allowed.indexOf(String(info.aud || '')) < 0) throw err_('AUTH', 'Token Google không dành cho app này.');
  var verified = info.email_verified === true || String(info.email_verified) === 'true';
  if (!verified) throw err_('AUTH', 'Email Google chưa được xác minh.');
  var email = str_(info.email).trim().toLowerCase();
  if (!email) throw err_('AUTH', 'Tài khoản Google không có email.');
  return { email: email, name: str_(info.name).trim() };
}

/** Xác thực Google ID token rồi khớp email với tab NhanVien. */
function loginWithGoogle_(payload) {
  ensureColumns_('employees', true);
  var google = verifyGoogleIdToken_(str_(payload.id_token).trim());
  var employees = getEmployees_().employees;
  var match = null;
  for (var i = 0; i < employees.length; i++) {
    if (employees[i].email && employees[i].email === google.email) {
      match = employees[i];
      break;
    }
  }
  if (!match) {
    throw err_('AUTH', 'Email ' + google.email + ' chưa được gắn với nhân viên. Thêm email vào tab NhanVien.');
  }
  return { ten: match.ten, email: google.email, vai_tro: match.vai_tro || '' };
}

/* ---------------------------------------------------------------------- */
/* Tab Data (danh mục hàng hóa)                                            */
/* ---------------------------------------------------------------------- */

function dataSheet_() {
  return spreadsheet_().getSheetByName(prop_('DATA_TAB') || CONFIG.data.tab);
}

/** Tìm sản phẩm trong tab Data theo Mã hàng, hoặc Mã vạch / Mã vạch cũ. Không thấy -> null. */
function findDataProduct_(code) {
  var sheet = dataSheet_();
  if (!sheet) return null;
  var last = sheet.getLastRow();
  var width = sheet.getLastColumn();
  if (last < 2 || width < 1) return null;
  var D = CONFIG.data;
  var scan = Math.min(D.headerScanRows, last);
  var head = sheet.getRange(1, 1, scan, width).getValues();
  var codeKey = normalizeHeader_(D.headers.product_code);
  var headerRow = -1;
  for (var i = 0; i < head.length && headerRow < 0; i++) {
    for (var j = 0; j < head[i].length; j++) {
      if (normalizeHeader_(head[i][j]) === codeKey) { headerRow = i; break; }
    }
  }
  if (headerRow < 0 || headerRow + 1 >= last) return null;
  var col = {};
  head[headerRow].forEach(function (h, idx) {
    var key = normalizeHeader_(h);
    Object.keys(D.headers).forEach(function (k) {
      if (col[k] == null && key === normalizeHeader_(D.headers[k])) col[k] = idx;
    });
  });
  var get = function (r, k) { return col[k] == null ? '' : r[col[k]]; };
  var digits = /^\d+$/.test(code) ? stripLeadingZeros_(code) : null;
  var sameBarcode = function (v) {
    var b = normalizeCode_(v);
    if (!b) return false;
    return b === code || (digits != null && /^\d+$/.test(b) && stripLeadingZeros_(b) === digits);
  };
  var values = sheet.getRange(headerRow + 2, 1, last - headerRow - 1, width).getValues();
  for (var r = 0; r < values.length; r++) {
    var row = values[r];
    var rowCode = normalizeCode_(get(row, 'product_code'));
    if (!rowCode) continue; // dòng tổng của nhóm
    if (rowCode === code || sameBarcode(get(row, 'barcode')) || sameBarcode(get(row, 'barcode_old'))) {
      var tl = num_(get(row, 'trong_luong'));
      return {
        code: rowCode,
        product_code: str_(get(row, 'product_code')).trim(),
        ten_san_pham: str_(get(row, 'ten_san_pham')).trim(),
        nhom_hang: str_(get(row, 'nhom_hang')).trim(),
        so_luong: num_(get(row, 'so_luong')),
        trong_luong_chi: tl == null ? null : round_(tl, 4),
        hamluong: str_(get(row, 'hamluong')).trim()
      };
    }
  }
  return null;
}

/** Điền thông tin sản phẩm từ Data vào một dòng biên bản (ngay dưới dòng cuối cùng cùng nhóm hàng). */
function fillFromData_(L, rows, d) {
  var C = CONFIG.template.cols;
  var target = appendRow_(L, rows, lastRowOfGroup_(rows, d.nhom_hang));
  var v = target.values.slice();
  v[C.nhom_hang - 1] = d.nhom_hang;
  v[C.product_code - 1] = d.code;
  v[C.ten_san_pham - 1] = d.ten_san_pham;
  v[C.sl_so_sach - 1] = d.so_luong == null ? '' : d.so_luong;
  v[C.tl_so_sach - 1] = d.trong_luong_chi == null ? '' : d.trong_luong_chi;
  L.sheet.getRange(target.row, C.product_code).setNumberFormat('@');
  writeRowKeepFormulas_(L.sheet, target.row, v);
  return { row: target.row, values: v, note: '', code: d.code, id: '', appended: false };
}

/**
 * Tra mã trong tab biên bản. Chưa có thì tra tab Data; thấy thì điền ngay một dòng thông tin
 * vào biên bản để lần lưu kết quả sau đó ghi vào đúng dòng này.
 */
function findByCode_(p) {
  var code = normalizeCode_(p.product_code);
  if (!code) throw err_('VALIDATION', 'Thiếu product_code.');
  var sheet = templateSheet_(p.tab);
  var matches = matchRows_(readRows_(layout_(sheet)), code);
  var filledRow = null;
  if (!matches.length) {
    var d = findDataProduct_(code);
    if (d) {
      var res = withLock_(function () {
        var L = layout_(sheet);
        var rows = readRows_(L);
        var existing = matchRows_(rows, d.code);
        if (existing.length) return { matches: existing, filled: null };
        var t = fillFromData_(L, rows, d);
        return { matches: [t], filled: t.row };
      });
      matches = res.matches;
      filledRow = res.filled;
    }
  }
  var C = CONFIG.template.cols;
  return {
    found: matches.length > 0,
    product: matches.length ? productFromRow_(matches[0]) : null,
    counts: matches.filter(counted_).map(function (r) {
      return {
        id: r.id,
        row: r.row,
        trong_luong_chi: num_(r.values[C.tl_thuc_te - 1]),
        thoi_gian: noteTimeIso_(r.note),
        nguoi_kiem: noteField_(r.note, NOTE.inspector)
      };
    }),
    freeRows: matches.filter(function (r) { return !counted_(r) && !r.id; }).length,
    filledFromData: filledRow != null,
    filledRow: filledRow
  };
}

/** Sản phẩm không còn lưu ở tab riêng; giữ action để hàng đợi cũ trên máy không bị kẹt. */
function noopProduct_(p) {
  return { created: false, product: { product_code: normalizeCode_(p.product_code), ten_san_pham: str_(p.ten_san_pham) } };
}

function saveCountRecord_(p) {
  var id = str_(p.id).trim();
  var code = normalizeCode_(p.product_code);
  if (!id) throw err_('VALIDATION', 'Thiếu id bản ghi.');
  if (!code) throw err_('VALIDATION', 'Thiếu product_code.');
  var chi = num_(p.trong_luong_chi);
  var gram = num_(p.trong_luong_g);
  if (chi == null || gram == null || chi <= 0) throw err_('VALIDATION', 'Trọng lượng không hợp lệ.');

  return withLock_(function () {
    var L = layout_(templateSheet_(p.tab));
    var rows = readRows_(L);
    var target = null;
    var mode = 'inserted';

    // 1. Bản ghi đã ghi trước đó (gửi lại / sửa): tìm theo id trong note.
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].id === id) { target = rows[i]; mode = 'updated'; break; }
    }
    var matches = matchRows_(rows, code);
    // 2. Ghi đè một dòng cụ thể app đã thấy khi tra cứu.
    var hint = num_(p.row_hint);
    if (!target && hint) {
      matches.forEach(function (r) { if (!target && r.row === hint) target = r; });
    }
    // 3. Dòng đầu tiên có mã này mà chưa kiểm.
    if (!target) {
      matches.forEach(function (r) { if (!target && !counted_(r) && !r.id) target = r; });
    }
    // 4. Mã chưa có trong biên bản (ví dụ quét lúc offline): lấy từ tab Data. Quét Mã vạch thì đổi sang Mã hàng.
    if (!target && !matches.length) {
      var d = findDataProduct_(code);
      if (d) {
        if (d.code !== code) {
          code = d.code;
          p = Object.assign({}, p, { product_code: d.product_code });
          matches = matchRows_(rows, code);
          matches.forEach(function (r) { if (!target && !counted_(r) && !r.id) target = r; });
        }
        if (!target && !matches.length) target = fillFromData_(L, rows, d);
      }
    }
    // 5. Thêm dòng: lần đếm thêm của mã đã có, hoặc mã ngoài danh sách khi người kiểm đã đồng ý.
    if (!target) {
      if (!matches.length && !p.allow_append) {
        throw err_('NOT_IN_LIST', 'Mã ' + code + ' không có trong danh sách tab "' + L.sheet.getName() + '".');
      }
      // Lần đếm thêm: ngay dưới dòng cuối của mã đó. Mã mới: ngay dưới dòng cuối cùng nhóm hàng.
      var anchor = matches.length ? matches[matches.length - 1] : null;
      if (!anchor) {
        var group = str_(p.nhom_hang).trim() || groupForCode_(rows, code);
        anchor = lastRowOfGroup_(rows, group);
        if (group && !str_(p.nhom_hang).trim()) p = Object.assign({}, p, { nhom_hang: group });
      }
      target = appendRow_(L, rows, anchor);
    }

    writeCount_(L, target, p);
    return { id: id, mode: mode, row: target.row, appended: !!target.appended };
  });
}

function deleteCountRecord_(p) {
  var id = str_(p.id).trim();
  if (!id) throw err_('VALIDATION', 'Thiếu id bản ghi.');
  return withLock_(function () {
    var name = str_(p.tab).trim();
    if (!name || !spreadsheet_().getSheetByName(name)) return { deleted: false };
    var L = layout_(templateSheet_(name));
    var rows = readRows_(L);
    var target = null;
    rows.forEach(function (r) { if (!target && r.id === id) target = r; });
    if (!target) return { deleted: false };

    var T = CONFIG.template;
    var C = T.cols;
    var sheet = L.sheet;
    var codeCell = sheet.getRange(target.row, C.product_code);
    var inMiddle = target.appended && rows.some(function (r) { return r.row > target.row && !rowIsFree_(r); });
    if (inMiddle) {
      // Dòng app chèn giữa danh sách: xóa hẳn dòng và đánh lại STT phía sau.
      var hadStt = num_(target.values[C.stt - 1]) != null;
      sheet.deleteRow(target.row);
      L.total -= 1;
      if (hadStt) shiftStt_(L, target.row, -1);
      return { deleted: true, row: target.row };
    }
    if (target.appended) {
      // Giữ STT để dòng trở lại thành dòng trống đánh số sẵn.
      var all = [];
      for (var c = 2; c <= T.width; c++) all.push(c);
      clearKeepFormulas_(sheet, target.row, all);
    } else {
      var code = str_(target.values[C.product_code - 1]);
      var cols = [C.sl_thuc_te, C.tl_thuc_te, C.sl_chenh_lech, C.tl_chenh_lech, C.chi_tiet];
      Object.keys(T.qcCols).forEach(function (key) { cols.push(T.qcCols[key], T.qcCols[key] + 1); });
      clearKeepFormulas_(sheet, target.row, cols);
      codeCell.setValue(code); // bỏ link ảnh
    }
    codeCell.clearNote();
    return { deleted: true, row: target.row };
  });
}

function imageFolder_() {
  var id = prop_('DRIVE_FOLDER_ID');
  if (!id) throw err_('VALIDATION', 'Chưa đặt DRIVE_FOLDER_ID trong Script Properties (chạy initProperties()).');
  try {
    return DriveApp.getFolderById(id);
  } catch (e) {
    throw err_('VALIDATION', 'Không mở được thư mục Drive DRIVE_FOLDER_ID: ' + e.message);
  }
}

function uploadImage_(p) {
  var id = str_(p.id).trim();
  var b64 = str_(p.base64);
  if (!id || !b64) throw err_('VALIDATION', 'Thiếu id hoặc dữ liệu ảnh.');
  var mime = str_(p.mimeType) || 'image/jpeg';
  var code = normalizeCode_(p.product_code).replace(/[^A-Za-z0-9._-]/g, '_');
  var name = (code ? code + '_' : '') + id + '.jpg';

  var folder = imageFolder_();
  // Idempotent: nếu đã có file cùng tên (lần gửi trước) thì thay bằng ảnh mới.
  var existing = folder.getFilesByName(name);
  while (existing.hasNext()) existing.next().setTrashed(true);

  var blob = Utilities.newBlob(Utilities.base64Decode(b64), mime, name);
  var file = folder.createFile(blob);
  if (CONFIG.shareImages) {
    try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { /* chính sách tổ chức có thể chặn */ }
  }
  return { url: file.getUrl(), fileId: file.getId() };
}

var OCR_DEFAULT_GEMINI_MODELS = 'gemini-2.5-flash-lite,gemini-3.1-flash-lite,gemini-3.5-flash-lite';
/** Nghỉ model hết quota / đã gỡ (429, 404). */
var OCR_COOLDOWN_SECONDS = 600;
/** Nghỉ model lỗi tạm thời, quá chậm hoặc trả về rác. */
var OCR_SHORT_COOLDOWN_SECONDS = 180;
/** Không bắt đầu thử model mới khi đã dùng quá thời gian này (app chờ tối đa 90 giây). */
var OCR_TIME_BUDGET_MS = 45000;
/** Câu trả lời chỉ là một JSON ngắn; giới hạn để model không sinh chuỗi dài vô tận. */
var OCR_MAX_OUTPUT_TOKENS = 512;

var OCR_PROMPT =
  'Ảnh chụp sản phẩm trang sức đặt trên cân điện tử. Hãy đọc con số đang hiển thị trên màn hình LCD của cân ' +
  '(chữ số 7 đoạn). Quy tắc:\n' +
  '- "display": đúng chuỗi chữ số thấy trên màn hình, giữ nguyên dấu thập phân (ví dụ "0.04080").\n' +
  '- "value": số đó dưới dạng số thực.\n' +
  '- "unit": đơn vị nếu thấy ký hiệu trên màn hình: "g" (gram), "luong" nếu thấy "TL" hoặc "lượng", ' +
  '"chi" nếu thấy "CT" hoặc "chỉ". Nếu không thấy ký hiệu đơn vị thì để null.\n' +
  '- "confidence": 0..1.\n' +
  'Không suy đoán. Nếu không đọc được màn hình thì trả value = null và display = "".\n' +
  'Chỉ trả về một đối tượng JSON dạng {"display": string, "value": number|null, "unit": string|null, "confidence": number|null}.';

function splitList_(v) {
  return str_(v).split(',').map(function (x) { return x.trim(); }).filter(function (x) { return x; });
}

/** Lỗi tạm thời/cạn quota/kết quả hỏng của riêng model đó: thử model kế tiếp. Key sai, ảnh sai (400/401/403) thì dừng. */
function ocrShouldFallback_(status) {
  return status === 0 || status === 429 || status === 404 || status === 408 || status >= 500;
}

function ocrCache_() {
  return typeof CacheService !== 'undefined' ? CacheService.getScriptCache() : null;
}

function ocrCooling_(id) {
  var c = ocrCache_();
  return !!(c && c.get('ocr_cool_' + id));
}

function ocrCoolDown_(id, seconds) {
  var c = ocrCache_();
  if (c) c.put('ocr_cool_' + id, '1', seconds);
}

/** Gọi HTTP; lỗi mạng/timeout của UrlFetch trả về status 0 thay vì ném lỗi. */
function ocrFetch_(url, options) {
  try {
    var res = UrlFetchApp.fetch(url, options);
    return { status: res.getResponseCode(), text: res.getContentText() };
  } catch (e) {
    return { status: 0, text: String(e && e.message || e) };
  }
}

function ocrGemini_(model, key, b64, mime) {
  var body = {
    contents: [{ parts: [{ text: OCR_PROMPT }, { inline_data: { mime_type: mime, data: b64 } }] }],
    generationConfig: {
      temperature: 0,
      maxOutputTokens: OCR_MAX_OUTPUT_TOKENS,
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: {
          display: { type: 'STRING' },
          value: { type: 'NUMBER', nullable: true },
          unit: { type: 'STRING', nullable: true },
          confidence: { type: 'NUMBER', nullable: true }
        },
        required: ['display']
      }
    }
  };
  var r = ocrFetch_('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-goog-api-key': key },
    payload: JSON.stringify(body),
    muteHttpExceptions: true
  });
  if (r.status < 200 || r.status >= 300) return { status: r.status, error: r.text.slice(0, 200) };
  try {
    var cand = JSON.parse(r.text).candidates[0];
    var text = (cand.content.parts || [])
      .filter(function (part) { return !part.thought && typeof part.text === 'string'; })
      .map(function (part) { return part.text; })
      .join('');
    return { status: r.status, text: text, finish: str_(cand.finishReason) };
  } catch (e) {
    return { status: 502, error: 'Phản hồi không hợp lệ' };
  }
}

function ocrOpenRouter_(model, key, b64, mime) {
  var body = {
    model: model,
    temperature: 0,
    max_tokens: OCR_MAX_OUTPUT_TOKENS,
    messages: [{
      role: 'user',
      content: [
        { type: 'text', text: OCR_PROMPT },
        { type: 'image_url', image_url: { url: 'data:' + mime + ';base64,' + b64 } }
      ]
    }]
  };
  var r = ocrFetch_('https://openrouter.ai/api/v1/chat/completions', {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + key },
    payload: JSON.stringify(body),
    muteHttpExceptions: true
  });
  if (r.status < 200 || r.status >= 300) return { status: r.status, error: r.text.slice(0, 200) };
  try {
    var choice = JSON.parse(r.text).choices[0];
    return { status: r.status, text: str_(choice.message.content), finish: str_(choice.finish_reason) };
  } catch (e) {
    return { status: 502, error: 'Phản hồi không hợp lệ' };
  }
}

function parseOcrJson_(text) {
  var t = str_(text).replace(/^\s*```(?:json)?/i, '').replace(/```\s*$/, '').trim();
  var m = t.match(/\{[\s\S]*\}/);
  return JSON.parse(m ? m[0] : t);
}

function ocrWeight_(p) {
  var geminiKey = prop_('GEMINI_API_KEY');
  var routerKey = prop_('OPENROUTER_API_KEY');
  if (!geminiKey && !routerKey) throw err_('OCR_NOT_CONFIGURED', 'Chưa đặt GEMINI_API_KEY (hoặc OPENROUTER_API_KEY) trong Script Properties.');
  var b64 = str_(p.base64);
  if (!b64) throw err_('VALIDATION', 'Thiếu dữ liệu ảnh.');
  var mime = str_(p.mimeType) || 'image/jpeg';

  // Chuỗi thử lần lượt: các model Gemini rồi tới các model OpenRouter (nếu có cấu hình).
  var chain = [];
  if (geminiKey) {
    splitList_(prop_('GEMINI_MODEL') || OCR_DEFAULT_GEMINI_MODELS).forEach(function (m) {
      chain.push({ id: 'gemini:' + m, run: function () { return ocrGemini_(m, geminiKey, b64, mime); } });
    });
  }
  if (routerKey) {
    splitList_(prop_('OPENROUTER_MODELS')).forEach(function (m) {
      chain.push({ id: 'openrouter:' + m, run: function () { return ocrOpenRouter_(m, routerKey, b64, mime); } });
    });
  }
  if (!chain.length) throw err_('OCR_NOT_CONFIGURED', 'Chưa cấu hình model nào (OPENROUTER_MODELS trống).');

  // Bỏ qua tạm các model vừa lỗi; nếu tất cả đều đang nghỉ thì vẫn thử lại hết.
  var active = chain.filter(function (c) { return !ocrCooling_(c.id); });
  if (!active.length) active = chain;

  var started = Date.now();
  var attempts = [];
  var parsed = null;
  var used = '';
  for (var i = 0; i < active.length; i++) {
    if (i > 0 && Date.now() - started > OCR_TIME_BUDGET_MS) break;
    var t0 = Date.now();
    var r = active[i].run();
    var attempt = { model: active[i].id, status: r.status, ms: Date.now() - t0 };
    attempts.push(attempt);

    if (r.text != null) {
      try {
        parsed = parseOcrJson_(r.text);
        used = active[i].id;
        break;
      } catch (e) {
        // Model trả về chuỗi không phải JSON (thường do sinh dài tới giới hạn token): coi như lỗi tạm thời.
        attempt.status = 502;
        attempt.error = 'Kết quả không phải JSON' + (r.finish ? ' (' + r.finish + ')' : '');
        ocrCoolDown_(active[i].id, OCR_SHORT_COOLDOWN_SECONDS);
        continue;
      }
    }

    attempt.error = str_(r.error).slice(0, 120);
    if (!ocrShouldFallback_(r.status)) {
      throw err_('SERVER', 'Dịch vụ đọc số lỗi (' + r.status + ', ' + active[i].id + '): ' + str_(r.error));
    }
    ocrCoolDown_(active[i].id, r.status === 429 || r.status === 404 ? OCR_COOLDOWN_SECONDS : OCR_SHORT_COOLDOWN_SECONDS);
  }

  if (!parsed) {
    var summary = attempts.map(function (a) { return a.model + ' → ' + a.status + ' (' + Math.round(a.ms / 1000) + 's)'; }).join('; ');
    throw err_('SERVER', 'Chưa đọc được số từ ảnh (' + (summary || 'không có model nào được thử') + '). Hãy nhập tay.');
  }

  var display = str_(parsed.display);
  if (display.toLowerCase() === 'null') display = '';
  var unit = str_(parsed.unit).toLowerCase();
  if (unit === 'tl') unit = 'luong';
  if (unit === 'ct') unit = 'chi';
  if (['g', 'chi', 'luong'].indexOf(unit) < 0) unit = null;
  var value = num_(parsed.value);
  if (value == null && display) value = num_(display.replace(/[^0-9.,]/g, ''));
  return {
    value: value,
    unit: unit,
    display: display,
    confidence: num_(parsed.confidence),
    model: used,
    ms: Date.now() - started,
    attempts: attempts
  };
}

/* ====================================================================== */
/* Hoàn thiện biên bản: dòng Tổng cộng, kết luận, người kiểm               */
/* ====================================================================== */

function columnLetter_(n) {
  var s = '';
  while (n > 0) {
    var m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - m) / 26);
  }
  return s;
}

function buildReport_(p) {
  return withLock_(function () {
    return finalizeReport_(templateSheet_(p.tab));
  });
}

function finalizeReport_(sheet) {
  var T = CONFIG.template;
  var C = T.cols;
  var L = layout_(sheet);
  var rows = readRows_(L).filter(counted_);

  var passed = 0;
  var inspectors = [];
  rows.forEach(function (r) {
    var ok = Object.keys(T.qcCols).every(function (key) { return isBlank_(r.values[T.qcCols[key]]); });
    if (ok) passed += num_(r.values[C.sl_thuc_te - 1]) == null ? 1 : num_(r.values[C.sl_thuc_te - 1]);
    var name = noteField_(r.note, NOTE.inspector);
    if (name && inspectors.indexOf(name) < 0) inspectors.push(name);
  });

  // Dòng Tổng cộng: công thức SUM cho các cột số lượng / trọng lượng.
  if (L.hasTotal && L.count > 0) {
    var lastData = L.total - 1;
    [C.sl_thuc_te, C.tl_thuc_te, C.sl_so_sach, C.tl_so_sach, C.sl_chenh_lech, C.tl_chenh_lech].forEach(function (c) {
      var col = columnLetter_(c);
      sheet.getRange(L.total, c).setFormula('=SUM(' + col + L.first + ':' + col + lastData + ')');
    });
  }

  // Kết luận và người kiểm (chỉ điền dòng "- Ông/Bà:" đang trống).
  var last = sheet.getLastRow();
  var colA = sheet.getRange(1, 1, last, 1).getValues();
  var conclusionKey = normalizeHeader_(T.conclusionText);
  var prefix = normalizeHeader_(T.inspectorPrefix);
  var queue = inspectors.slice();
  var existingNames = [];
  for (var i = 0; i < colA.length; i++) {
    var text = normalizeHeader_(colA[i][0]);
    if (text.indexOf(prefix) === 0 && text.length > prefix.length) existingNames.push(text.slice(prefix.length).trim());
  }
  queue = queue.filter(function (n) { return existingNames.indexOf(normalizeHeader_(n)) < 0; });
  for (var j = 0; j < colA.length; j++) {
    var raw = str_(colA[j][0]);
    var t = normalizeHeader_(raw);
    if (j + 1 > L.total && t.indexOf('tổng') === 0 && t.indexOf(conclusionKey) >= 0) {
      sheet.getRange(j + 1, 1).setValue('TỔNG ' + passed + ' ' + T.conclusionText);
    } else if (j + 1 < L.header && t === prefix && queue.length) {
      sheet.getRange(j + 1, 1).setValue(T.inspectorPrefix + ' ' + queue.shift());
    }
  }

  return {
    sheetName: sheet.getName(),
    url: spreadsheet_().getUrl() + '#gid=' + sheet.getSheetId(),
    rows: rows.length,
    passed: passed
  };
}

/* ====================================================================== */
/* Thiết lập (chạy từ trình soạn thảo Apps Script hoặc menu "Kiểm kê")     */
/* ====================================================================== */

function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu('Kiểm kê')
      .addItem('Thiết lập (tab NhanVien)', 'setup')
      .addItem('Khởi tạo token / thư mục ảnh', 'initProperties')
      .addItem('Đặt PIN nhân viên', 'setEmployeePin')
      .addItem('Gắn email Google cho nhân viên', 'setEmployeeEmail')
      .addItem('Cập nhật tổng & kết luận cho tab đang mở', 'buildReportFromMenu')
      .addToUi();
  } catch (e) {
    // chạy ngoài ngữ cảnh Sheet: bỏ qua
  }
}

function alert_(message) {
  try {
    SpreadsheetApp.getUi().alert(message);
  } catch (e) {
    Logger.log(message);
  }
}

/** Tạo tab NhanVien (đăng nhập PIN) và liệt kê các tab đúng mẫu biên bản. An toàn khi chạy nhiều lần. */
function setup() {
  ensureColumns_('employees', true, true);
  var templates = listTabs_().tabs.filter(function (t) { return t.template; }).map(function (t) { return t.name; });
  var message = 'Đã thiết lập tab ' + CONFIG.tabs.employees + '.\n' +
    (templates.length
      ? 'Các tab đúng mẫu biên bản (chọn trong app khi tạo đợt): ' + templates.join(', ')
      : 'Chưa thấy tab nào đúng mẫu biên bản (cần ô "STT" ở cột A của hàng tiêu đề).');
  alert_(message);
  return message;
}

/** Tạo API_TOKEN, PIN_SALT, DRIVE_FOLDER_ID nếu chưa có. Token được hiển thị một lần. */
function initProperties() {
  var props = PropertiesService.getScriptProperties();
  var lines = [];
  function randomHex() { return Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, ''); }

  if (!props.getProperty('API_TOKEN')) {
    var token = randomHex();
    props.setProperty('API_TOKEN', token);
    lines.push('API_TOKEN mới (dán vào app/.env): ' + token);
  } else {
    lines.push('API_TOKEN đã có (xem trong Project Settings > Script Properties).');
  }
  if (!props.getProperty('PIN_SALT')) {
    props.setProperty('PIN_SALT', randomHex());
    lines.push('Đã tạo PIN_SALT.');
  }
  if (!props.getProperty('DRIVE_FOLDER_ID')) {
    var folder = DriveApp.createFolder('KiemKe_Anh');
    props.setProperty('DRIVE_FOLDER_ID', folder.getId());
    lines.push('Đã tạo thư mục Drive "KiemKe_Anh": ' + folder.getUrl());
  } else {
    lines.push('DRIVE_FOLDER_ID đã có.');
  }
  var message = lines.join('\n');
  Logger.log(message);
  alert_(message);
  return message;
}

function hashPin_(salt, name, pin) {
  var input = salt + ':' + String(name).trim().toLowerCase() + ':' + pin;
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, input, Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + (b < 0 ? b + 256 : b).toString(16)).slice(-2); }).join('');
}

/** Thêm/cập nhật nhân viên và PIN (lưu băm SHA-256 + salt, không lưu PIN gốc). */
function setEmployeePin() {
  var ui = SpreadsheetApp.getUi();
  var salt = prop_('PIN_SALT');
  if (!salt) { alert_('Chưa có PIN_SALT. Hãy chạy "Khởi tạo token / thư mục ảnh" trước.'); return; }
  var nameRes = ui.prompt('Đặt PIN nhân viên', 'Tên nhân viên (hiển thị trong app):', ui.ButtonSet.OK_CANCEL);
  if (nameRes.getSelectedButton() !== ui.Button.OK) return;
  var name = nameRes.getResponseText().trim();
  if (!name) return;
  var pinRes = ui.prompt('Đặt PIN nhân viên', 'PIN (4-8 chữ số) cho "' + name + '":', ui.ButtonSet.OK_CANCEL);
  if (pinRes.getSelectedButton() !== ui.Button.OK) return;
  var pin = pinRes.getResponseText().trim();
  if (!/^\d{4,8}$/.test(pin)) { alert_('PIN phải gồm 4-8 chữ số.'); return; }

  withLock_(function () {
    var t = ensureColumns_('employees', true);
    var row = findRow_(t, 'ten', name, function (v) { return normalizeHeader_(v); });
    var cells = { ten: name, pin_hash: hashPin_(salt, name, pin), hoat_dong: 'TRUE' };
    if (row > 0) writeObject_(t, row, cells);
    else appendObject_(t, cells);
  });
  alert_('Đã lưu PIN cho "' + name + '".');
}

/** Gắn email Google với nhân viên để đăng nhập bằng Google. */
function setEmployeeEmail() {
  var ui = SpreadsheetApp.getUi();
  var nameRes = ui.prompt('Gắn email Google', 'Tên nhân viên (khớp cột ten):', ui.ButtonSet.OK_CANCEL);
  if (nameRes.getSelectedButton() !== ui.Button.OK) return;
  var name = nameRes.getResponseText().trim();
  if (!name) return;
  var emailRes = ui.prompt('Gắn email Google', 'Email Google của "' + name + '":', ui.ButtonSet.OK_CANCEL);
  if (emailRes.getSelectedButton() !== ui.Button.OK) return;
  var email = emailRes.getResponseText().trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    alert_('Email không hợp lệ.');
    return;
  }
  withLock_(function () {
    var t = ensureColumns_('employees', true);
    var row = findRow_(t, 'ten', name, function (v) { return normalizeHeader_(v); });
    var cells = { ten: name, email: email, hoat_dong: 'TRUE' };
    if (row > 0) writeObject_(t, row, cells);
    else appendObject_(t, cells);
  });
  alert_('Đã gắn ' + email + ' cho "' + name + '".');
}

function buildReportFromMenu() {
  var sheet = SpreadsheetApp.getActiveSheet();
  var out = withLock_(function () { return finalizeReport_(sheet); });
  alert_('Đã cập nhật tab "' + out.sheetName + '": ' + out.rows + ' sản phẩm đã kiểm, ' + out.passed + ' đạt.');
}

/** Kiểm tra nhanh cấu hình: chạy trong trình soạn thảo, xem kết quả ở Execution log. */
function checkConfig() {
  var info = ping_();
  info.hasToken = !!prop_('API_TOKEN');
  info.hasSalt = !!prop_('PIN_SALT');
  Logger.log(JSON.stringify(info, null, 2));
  return info;
}
