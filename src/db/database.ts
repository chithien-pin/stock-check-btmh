import * as SQLite from 'expo-sqlite';
import { Platform } from 'react-native';

const DB_NAME = 'stockcheck.db';
const SCHEMA_VERSION = 2;

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function migrate(db: SQLite.SQLiteDatabase): Promise<void> {
  if (Platform.OS !== 'web') await db.execAsync('PRAGMA journal_mode = WAL;');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;
  if (current >= SCHEMA_VERSION) return;

  if (current < 1) {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS records (
        id TEXT PRIMARY KEY NOT NULL,
        session_id TEXT NOT NULL,
        dot_kiem_ke TEXT NOT NULL DEFAULT '',
        kho_quay TEXT NOT NULL DEFAULT '',
        product_code TEXT NOT NULL,
        ten_san_pham TEXT NOT NULL DEFAULT '',
        nhom_hang TEXT NOT NULL DEFAULT '',
        trong_luong_chi REAL NOT NULL,
        trong_luong_g REAL NOT NULL,
        don_vi TEXT NOT NULL,
        gia_tri_nhap REAL NOT NULL,
        so_luong INTEGER NOT NULL DEFAULT 1,
        dau_dong TEXT NOT NULL DEFAULT 'dat',
        tem_vi TEXT NOT NULL DEFAULT 'dat',
        mau_ma TEXT NOT NULL DEFAULT 'dat',
        ngoai_quan TEXT NOT NULL DEFAULT 'dat',
        chi_tiet_khong_dat TEXT NOT NULL DEFAULT '',
        ghi_chu TEXT NOT NULL DEFAULT '',
        nguon_trong_luong TEXT NOT NULL DEFAULT 'tay',
        anh_local TEXT,
        anh_url TEXT,
        nguoi_kiem TEXT NOT NULL DEFAULT '',
        thiet_bi TEXT NOT NULL DEFAULT '',
        thoi_gian TEXT NOT NULL,
        sync_status TEXT NOT NULL DEFAULT 'pending',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_records_session ON records (session_id, thoi_gian DESC);
      CREATE INDEX IF NOT EXISTS idx_records_code ON records (product_code);

      CREATE TABLE IF NOT EXISTS outbox (
        id TEXT PRIMARY KEY NOT NULL,
        kind TEXT NOT NULL,
        ref_id TEXT NOT NULL,
        payload TEXT NOT NULL,
        image_path TEXT,
        status TEXT NOT NULL DEFAULT 'pending',
        attempts INTEGER NOT NULL DEFAULT 0,
        last_error TEXT,
        next_attempt_at INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_outbox_status ON outbox (status, next_attempt_at);
      CREATE INDEX IF NOT EXISTS idx_outbox_ref ON outbox (kind, ref_id);

      CREATE TABLE IF NOT EXISTS products_cache (
        product_code TEXT PRIMARY KEY NOT NULL,
        data TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
    `);
  }

  if (current < 2) {
    await db.execAsync(`
      ALTER TABLE records ADD COLUMN tab TEXT NOT NULL DEFAULT '';
      ALTER TABLE records ADD COLUMN allow_append INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE records ADD COLUMN row_hint INTEGER;
    `);
  }

  await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION};`);
}

/** Mở (một lần) và migrate cơ sở dữ liệu cục bộ. */
export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await migrate(db);
      return db;
    })().catch((error) => {
      dbPromise = null;
      throw error;
    });
  }
  return dbPromise;
}
