import type { CountRecord, RecordSyncStatus } from '@/types';

import { getDb } from './database';

type Row = Omit<
  CountRecord,
  'don_vi' | 'dau_dong' | 'tem_vi' | 'mau_ma' | 'ngoai_quan' | 'nguon_trong_luong' | 'sync_status' | 'allow_append'
> & {
  allow_append: number;
  don_vi: string;
  dau_dong: string;
  tem_vi: string;
  mau_ma: string;
  ngoai_quan: string;
  nguon_trong_luong: string;
  sync_status: string;
};

function toRecord(row: Row): CountRecord {
  return { ...(row as unknown as CountRecord), allow_append: !!row.allow_append };
}

const COLUMNS = [
  'id',
  'session_id',
  'tab',
  'allow_append',
  'row_hint',
  'dot_kiem_ke',
  'kho_quay',
  'product_code',
  'ten_san_pham',
  'nhom_hang',
  'trong_luong_chi',
  'trong_luong_g',
  'don_vi',
  'gia_tri_nhap',
  'so_luong',
  'dau_dong',
  'tem_vi',
  'mau_ma',
  'ngoai_quan',
  'chi_tiet_khong_dat',
  'ghi_chu',
  'nguon_trong_luong',
  'anh_local',
  'anh_url',
  'nguoi_kiem',
  'thiet_bi',
  'thoi_gian',
  'sync_status',
  'created_at',
  'updated_at',
] as const;

export async function upsertRecord(record: CountRecord): Promise<void> {
  const db = await getDb();
  const placeholders = COLUMNS.map(() => '?').join(', ');
  const values = COLUMNS.map((column) => {
    const value = record[column];
    if (typeof value === 'boolean') return value ? 1 : 0;
    return value ?? null;
  });
  await db.runAsync(
    `INSERT OR REPLACE INTO records (${COLUMNS.join(', ')}) VALUES (${placeholders})`,
    values,
  );
}

export async function getRecord(id: string): Promise<CountRecord | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<Row>('SELECT * FROM records WHERE id = ?', [id]);
  return row ? toRecord(row) : null;
}

export async function listRecordsBySession(
  sessionId: string,
  search?: string,
): Promise<CountRecord[]> {
  const db = await getDb();
  const term = search?.trim();
  if (term) {
    const like = `%${term.replace(/[%_]/g, (m) => `\\${m}`)}%`;
    const rows = await db.getAllAsync<Row>(
      `SELECT * FROM records
       WHERE session_id = ? AND (product_code LIKE ? ESCAPE '\\' OR ten_san_pham LIKE ? ESCAPE '\\')
       ORDER BY thoi_gian DESC`,
      [sessionId, like, like],
    );
    return rows.map(toRecord);
  }
  const rows = await db.getAllAsync<Row>(
    'SELECT * FROM records WHERE session_id = ? ORDER BY thoi_gian DESC',
    [sessionId],
  );
  return rows.map(toRecord);
}

export async function findRecordsBySessionAndCode(
  sessionId: string,
  productCode: string,
): Promise<CountRecord[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>(
    'SELECT * FROM records WHERE session_id = ? AND product_code = ? ORDER BY thoi_gian DESC',
    [sessionId, productCode],
  );
  return rows.map(toRecord);
}

export async function deleteRecordRow(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM records WHERE id = ?', [id]);
}

export async function countRecordsBySession(sessionId: string): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ n: number }>(
    'SELECT COUNT(*) AS n FROM records WHERE session_id = ?',
    [sessionId],
  );
  return row?.n ?? 0;
}

/** Chuyển các bản ghi của đợt đang ở tab khác sang tab mới; bản ghi lỗi gửi được đưa về `pending` để gửi lại. */
export async function setSessionRecordsTab(sessionId: string, tab: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `UPDATE records SET tab = ?, sync_status = CASE WHEN sync_status = 'failed' THEN 'pending' ELSE sync_status END
     WHERE session_id = ? AND tab != ?`,
    [tab, sessionId, tab],
  );
}

/** Các tên tab cũ còn sót trên bản ghi của đợt (khác tab hiện tại của đợt). */
export async function listStaleRecordTabs(sessionId: string, tab: string): Promise<string[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ tab: string }>(
    `SELECT DISTINCT tab FROM records WHERE session_id = ? AND tab != ? AND tab != ''`,
    [sessionId, tab],
  );
  return rows.map((r) => r.tab);
}

export async function setRecordSyncStatus(id: string, status: RecordSyncStatus): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE records SET sync_status = ? WHERE id = ?', [status, id]);
}

/**
 * Đánh dấu đã đồng bộ, trừ khi còn một lần lưu mới hơn đang chờ trong hàng đợi
 * (ví dụ người dùng sửa bản ghi trong lúc đang gửi).
 */
export async function markRecordSynced(
  id: string,
  anhUrl: string | null,
  exceptOutboxId: string,
): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `UPDATE records
       SET anh_url = COALESCE(?, anh_url),
           sync_status = CASE
             WHEN EXISTS (SELECT 1 FROM outbox WHERE kind = 'save_record' AND ref_id = records.id AND id != ?)
             THEN sync_status ELSE 'synced' END
     WHERE id = ?`,
    [anhUrl, exceptOutboxId, id],
  );
}

/** Các bản ghi đang `pending` nhưng không còn dòng hàng đợi tương ứng (ví dụ app bị tắt giữa chừng). */
export async function listOrphanPendingRecords(): Promise<CountRecord[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>(
    `SELECT * FROM records r
     WHERE r.sync_status = 'pending'
       AND NOT EXISTS (SELECT 1 FROM outbox o WHERE o.kind = 'save_record' AND o.ref_id = r.id)`,
  );
  return rows.map(toRecord);
}

export async function listSyncedRecordsWithLocalImage(): Promise<CountRecord[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>(
    `SELECT * FROM records WHERE sync_status = 'synced' AND anh_local IS NOT NULL AND anh_url IS NOT NULL`,
  );
  return rows.map(toRecord);
}

export async function clearLocalImage(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE records SET anh_local = NULL WHERE id = ?', [id]);
}
