import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';
import vm from 'vm';

/* Môi trường giả lập tối thiểu của Google Apps Script để chạy Code.gs trong Node. */

type Cell = string | number | boolean | Date | null;

const pad = (n: number) => String(n).padStart(2, '0');

export class FakeSheet {
  grid: Cell[][] = [];
  formats = new Map<string, string>();
  notes = new Map<string, string>();
  links = new Map<string, string>();
  formulas = new Map<string, string>();

  constructor(
    public name: string,
    public id: number,
  ) {}

  private ensure(row: number, col: number) {
    while (this.grid.length < row) this.grid.push([]);
    const r = this.grid[row - 1];
    while (r.length < col) r.push('');
  }

  private isEmpty(v: Cell | undefined) {
    return v === '' || v === undefined || v === null;
  }

  cell(row: number, col: number): Cell {
    return this.grid[row - 1]?.[col - 1] ?? '';
  }

  getName() {
    return this.name;
  }
  getLastRow() {
    for (let i = this.grid.length; i > 0; i--) if (this.grid[i - 1].some((v) => !this.isEmpty(v))) return i;
    return 0;
  }
  getLastColumn() {
    let max = 0;
    for (const r of this.grid) for (let c = r.length; c > 0; c--) if (!this.isEmpty(r[c - 1])) max = Math.max(max, c);
    return max;
  }
  getMaxRows() {
    return Math.max(1000, this.grid.length);
  }
  getSheetId() {
    return this.id;
  }

  private shiftMap(map: Map<string, string>, fromRow: number, delta = 1) {
    const next = new Map<string, string>();
    for (const [key, value] of map) {
      const [r, c] = key.split(':').map(Number);
      if (delta < 0 && r === fromRow) continue;
      next.set(`${r >= fromRow + (delta < 0 ? 1 : 0) ? r + delta : r}:${c}`, value);
    }
    return next;
  }

  private shiftAll(fromRow: number, delta: number) {
    this.formats = this.shiftMap(this.formats, fromRow, delta);
    this.notes = this.shiftMap(this.notes, fromRow, delta);
    this.links = this.shiftMap(this.links, fromRow, delta);
    this.formulas = this.shiftMap(this.formulas, fromRow, delta);
  }

  insertRowBefore(row: number) {
    this.ensure(row, 1);
    this.grid.splice(row - 1, 0, []);
    this.shiftAll(row, 1);
  }
  insertRowAfter(row: number) {
    this.insertRowBefore(row + 1);
  }
  deleteRow(row: number) {
    this.grid.splice(row - 1, 1);
    this.shiftAll(row, -1);
  }

  getRange(row: number, col: number, numRows = 1, numCols = 1) {
    const sheet = this;
    const each = (fn: (r: number, c: number) => void) => {
      for (let r = 0; r < numRows; r++) for (let c = 0; c < numCols; c++) fn(row + r, col + c);
    };
    const impl = {
      __pos: { row, col, numRows, numCols },
      copyTo(dest: { __pos: { row: number; col: number } }, opts?: { formatOnly?: boolean }) {
        if (opts?.formatOnly) return proxy;
        for (let r = 0; r < numRows; r++)
          for (let c = 0; c < numCols; c++) {
            const formula = sheet.formulas.get(`${row + r}:${col + c}`);
            const target = `${dest.__pos.row + r}:${dest.__pos.col + c}`;
            sheet.write(dest.__pos.row + r, dest.__pos.col + c, formula ?? sheet.cell(row + r, col + c));
            if (formula) sheet.formulas.set(target, formula);
          }
        return proxy;
      },
      getValues() {
        const out: Cell[][] = [];
        for (let r = 0; r < numRows; r++) {
          const line: Cell[] = [];
          for (let c = 0; c < numCols; c++) line.push(sheet.cell(row + r, col + c));
          out.push(line);
        }
        return out;
      },
      getValue() {
        return sheet.cell(row, col);
      },
      getFormulas() {
        const out: string[][] = [];
        for (let r = 0; r < numRows; r++) {
          const line: string[] = [];
          for (let c = 0; c < numCols; c++) line.push(sheet.formulas.get(`${row + r}:${col + c}`) ?? '');
          out.push(line);
        }
        return out;
      },
      getNotes() {
        const out: string[][] = [];
        for (let r = 0; r < numRows; r++) {
          const line: string[] = [];
          for (let c = 0; c < numCols; c++) line.push(sheet.notes.get(`${row + r}:${col + c}`) ?? '');
          out.push(line);
        }
        return out;
      },
      setValues(values: Cell[][]) {
        values.forEach((line, r) => line.forEach((v, c) => sheet.write(row + r, col + c, v)));
        return proxy;
      },
      setValue(v: Cell) {
        sheet.write(row, col, v);
        sheet.links.delete(`${row}:${col}`);
        return proxy;
      },
      setFormula(f: string) {
        sheet.write(row, col, f);
        return proxy;
      },
      setNumberFormat(format: string) {
        each((r, c) => sheet.formats.set(`${r}:${c}`, format));
        return proxy;
      },
      setNote(note: string) {
        sheet.notes.set(`${row}:${col}`, note);
        return proxy;
      },
      clearNote() {
        each((r, c) => sheet.notes.delete(`${r}:${c}`));
        return proxy;
      },
      clearContent() {
        each((r, c) => {
          if (sheet.grid[r - 1]) sheet.grid[r - 1][c - 1] = '';
          sheet.links.delete(`${r}:${c}`);
          sheet.formulas.delete(`${r}:${c}`);
        });
        return proxy;
      },
      setRichTextValue(rich: { text: string; url: string }) {
        sheet.write(row, col, rich.text);
        sheet.links.set(`${row}:${col}`, rich.url);
        return proxy;
      },
    } as Record<string, unknown>;
    const proxy: unknown = new Proxy(impl, {
      get: (target, prop: string) => (prop in target ? target[prop] : () => proxy),
    });
    return proxy as Record<string, (...args: unknown[]) => unknown>;
  }

  /** Giống Google Sheets: chuỗi toàn số tự chuyển thành số trừ khi ô có định dạng văn bản "@"; chuỗi "=..." là công thức. */
  write(row: number, col: number, v: Cell) {
    this.ensure(row, col);
    if (typeof v === 'string' && v.startsWith('=')) this.formulas.set(`${row}:${col}`, v);
    else this.formulas.delete(`${row}:${col}`);
    const fmt = this.formats.get(`${row}:${col}`);
    this.grid[row - 1][col - 1] = typeof v === 'string' && fmt !== '@' && /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v;
  }

  setFrozenRows() {}
  setColumnWidth() {}
}

export function createHarness(props: Record<string, string> = {}) {
  const sheets: FakeSheet[] = [];
  let nextId = 1;
  let activeSheet: FakeSheet | null = null;
  const spreadsheet = {
    getSheetByName: (name: string) => sheets.find((s) => s.name === name) ?? null,
    getSheets: () => sheets,
    insertSheet: (name: string) => {
      const s = new FakeSheet(name, nextId++);
      sheets.push(s);
      return s;
    },
    getUrl: () => 'https://docs.google.com/spreadsheets/d/FAKE/edit',
  };

  const driveFiles: { name: string; trashed: boolean; id: string }[] = [];
  const folder = {
    getFilesByName(name: string) {
      const matches = driveFiles.filter((f) => f.name === name && !f.trashed);
      let i = 0;
      return {
        hasNext: () => i < matches.length,
        next: () => ({ setTrashed: () => void (matches[i++].trashed = true) }),
      };
    },
    createFile(blob: { name: string }) {
      const f = { name: blob.name, trashed: false, id: `file${driveFiles.length + 1}` };
      driveFiles.push(f);
      return { setSharing() {}, getUrl: () => `https://drive.google.com/file/d/${f.id}/view`, getId: () => f.id };
    },
  };

  const properties: Record<string, string> = { API_TOKEN: 'secret-token', DRIVE_FOLDER_ID: 'folder1', ...props };
  let uuid = 0;

  const richText = () => {
    const state = { text: '', url: '' };
    const builder = {
      setText: (t: string) => ((state.text = t), builder),
      setLinkUrl: (u: string) => ((state.url = u), builder),
      build: () => ({ ...state }),
    };
    return builder;
  };

  const sandbox: Record<string, unknown> = {
    console,
    SpreadsheetApp: {
      getActiveSpreadsheet: () => spreadsheet,
      openById: () => spreadsheet,
      getActiveSheet: () => activeSheet,
      newRichTextValue: richText,
      flush() {},
      getUi: () => ({ createMenu: () => ({ addItem() { return this; }, addToUi() {} }), alert() {} }),
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k: string) => properties[k] ?? null,
        setProperty: (k: string, v: string) => void (properties[k] = v),
      }),
    },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    ContentService: {
      MimeType: { JSON: 'JSON' },
      createTextOutput: (content: string) => ({ content, setMimeType() { return this; } }),
    },
    DriveApp: {
      getFolderById: () => folder,
      Access: { ANYONE_WITH_LINK: 'A' },
      Permission: { VIEW: 'V' },
    },
    Utilities: {
      newBlob: (_bytes: unknown, _mime: string, name: string) => ({ name }),
      base64Decode: (s: string) => Buffer.from(s, 'base64'),
      DigestAlgorithm: { SHA_256: 'SHA_256' },
      Charset: { UTF_8: 'UTF_8' },
      computeDigest: (_alg: string, input: string) =>
        Array.from(createHash('sha256').update(input, 'utf8').digest()).map((b) => (b > 127 ? b - 256 : b)),
      getUuid: () => `uuid-${++uuid}`,
      formatDate: (d: Date) =>
        `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`,
    },
    Session: { getScriptTimeZone: () => 'Asia/Ho_Chi_Minh' },
    Logger: { log() {} },
  };

  const context = vm.createContext(sandbox);
  const source = fs.readFileSync(path.join(__dirname, '../../apps-script/Code.gs'), 'utf8');
  vm.runInContext(source, context, { filename: 'Code.gs' });

  const call = (action: string, payload: Record<string, unknown> = {}, token = 'secret-token') => {
    const out = (context as { doPost: (e: unknown) => { content: string } }).doPost({
      postData: { contents: JSON.stringify({ action, token, payload }) },
    });
    return JSON.parse(out.content) as { ok: boolean; data?: any; error?: { code: string; message: string } };
  };

  return {
    call,
    sheets,
    spreadsheet,
    driveFiles,
    properties,
    context,
    setActiveSheet: (s: FakeSheet) => {
      activeSheet = s;
    },
  };
}

/**
 * Dựng tab theo đúng mẫu "BB KIỂM KÊ": tiêu đề ở hàng 13-14, dữ liệu từ hàng 15,
 * vài dòng trống, "Tổng cộng", kết luận và chữ ký.
 */
export function buildTemplate(
  h: ReturnType<typeof createHarness>,
  name: string,
  items: { nhom: string; code: string; ten: string; slSoSach?: number; tlSoSach?: number }[],
  blankRows = 3,
  numberedBlanks = 0,
) {
  const sheet = h.spreadsheet.insertSheet(name) as FakeSheet;
  const W = 19;
  const row = (first: Cell, rest: Record<number, Cell> = {}) => {
    const r: Cell[] = Array(W).fill('');
    r[0] = first;
    for (const [k, v] of Object.entries(rest)) r[Number(k)] = v;
    return r;
  };
  const head = [
    row(''),
    row('Tên đơn vị: Công ty cổ phần VBĐQ Bảo Tín Mạnh Hải'),
    row('Điểm kinh doanh số 35'),
    row('Địa chỉ kho: MH045'),
    row(''),
    row('BIÊN BẢN KIỂM KÊ HÀNG HÓA CHỌN MẪU (ĐÁNH GIÁ CHẤT LƯỢNG SẢN PHẨM)'),
    row(''),
    row('Hôm nay, vào 14 giờ 16 ngày 17 tháng 12 năm 2026'),
    row('Chúng tôi gồm:'),
    row('- Ông/Bà: Võ Thị Xuân Mai'),
    row('- Ông/Bà:'),
    row(''),
    row('STT', { 1: 'Nhóm hàng', 2: 'Mã hàng', 3: 'Tên hàng', 4: 'Thực tế kiểm kê', 6: 'Sổ sách', 8: 'Chênh lệch' }),
    row('', { 4: 'Số lượng (cái)', 5: 'Trọng lượng (Chỉ)', 10: 'Đạt', 11: 'Không đạt' }),
  ];
  const data = items.map((it, i) =>
    row(i + 1, { 1: it.nhom, 2: it.code, 3: it.ten, 6: it.slSoSach ?? '', 7: it.tlSoSach ?? '' }),
  );
  const numbered = Array.from({ length: numberedBlanks }, (_, i) => row(items.length + i + 1));
  const blanks = [...numbered, ...Array.from({ length: blankRows }, () => row(''))];
  const tail = [
    row('Tổng cộng'),
    row(''),
    row('KẾT LUẬN SAU KHI KIỂM KÊ'),
    row('…………'),
    row('TỔNG 75  SẢN PHẨM ĐƯỢC KIỂM ĐẠT CHẤT LƯỢNG ĐỂ BÁN………….'),
    row('', { 1: 'Đại điện nhóm kiểm kê' }),
  ];
  const all = [...head, ...data, ...blanks, ...tail];
  // Cột mã hàng của mẫu đã là văn bản
  for (let r = 15; r < 15 + items.length + numberedBlanks + blankRows; r++) sheet.formats.set(`${r}:3`, '@');
  sheet.getRange(1, 1, all.length, W).setValues(all);
  return sheet;
}

/** Dựng tab "Data" giống file xuất từ phần mềm: tiêu đề ở hàng 7, dòng nhóm (TT trống) xen giữa dòng hàng. */
export function buildData(
  h: ReturnType<typeof createHarness>,
  items: { code: string; barcode?: string; ten: string; nhom: string; sl?: number; tt?: number; tlVang?: number }[],
  name = 'Data',
) {
  const sheet = h.spreadsheet.insertSheet(name) as FakeSheet;
  const headers = ['TT', 'Mã nhóm', 'Mã hàng', 'Mã vạch', 'Mã vạch cũ', 'Tên hàng', 'Đ.Vị', 'SL C.Kỳ', 'Tiền C.Kỳ',
    'Lợi nhuận', 'Tỷ lệ (%)', 'Giá bán', 'Thành tiền', 'HamLKL', 'TT.Lượng', 'TL Vàng', 'TL Đá C', 'TL Đá P',
    'Tiền Công', 'Tiền Công NT', 'Tiền Đá', 'Tiền Đá NT', 'Giá bán TG', 'Mã QTTG', 'Mã VBTG', 'Giới tính', 'Màu sắc',
    'Đá chủ', 'Nhóm lớn', 'Tên nhóm lớn'];
  const W = headers.length;
  const blank = (): Cell[] => Array(W).fill('');
  const rows: Cell[][] = [
    ['Công ty Cổ phần Vàng Bạc Đá Quý Bảo Tín Mạnh Hải', ...Array(W - 1).fill('')],
    blank(), blank(), blank(),
    ['', 'Ngày 14/12/2026', ...Array(W - 2).fill('')],
    blank(),
    headers,
  ];
  let lastGroup = '';
  items.forEach((it, i) => {
    if (it.nhom !== lastGroup) {
      const g = blank();
      g[1] = `G-${i}`;
      g[5] = it.nhom;
      g[7] = 99;
      rows.push(g);
      lastGroup = it.nhom;
    }
    const r = blank();
    r[0] = i + 1;
    r[2] = it.code;
    r[3] = it.barcode ?? '';
    r[5] = `   ${it.ten}`;
    r[7] = it.sl ?? 1;
    r[13] = '41.7';
    r[14] = it.tt ?? '';
    r[15] = it.tlVang ?? it.tt ?? '';
    r[29] = it.nhom;
    rows.push(r);
  });
  sheet.getRange(1, 1, rows.length, W).setValues(rows);
  return sheet;
}

/** Đặt công thức Chênh lệch (I, J) cho các dòng dữ liệu, giá trị hiển thị là 0 như trên Sheet thật. */
export function addDiffFormulas(sheet: FakeSheet, fromRow: number, toRow: number) {
  for (let r = fromRow; r <= toRow; r++) {
    sheet.grid[r - 1][8] = 0;
    sheet.grid[r - 1][9] = 0;
    sheet.formulas.set(`${r}:9`, `=E${r}-G${r}`);
    sheet.formulas.set(`${r}:10`, `=F${r}-H${r}`);
  }
}
