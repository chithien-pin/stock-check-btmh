import { randomUUID } from 'expo-crypto';

import { outboxStore } from '@/db/outboxStore';
import { listOrphanPendingRecords, listStaleRecordTabs, setSessionRecordsTab } from '@/db/recordsRepo';
import type { CountRecord } from '@/types';

import { imageExists } from './imageService';

/** Dữ liệu gửi Apps Script cho một bản ghi kiểm kê (xem saveCountRecord_ trong apps-script/Code.gs). */
export function recordToPayload(record: CountRecord): Record<string, unknown> {
  return {
    id: record.id,
    tab: record.tab,
    allow_append: record.allow_append,
    row_hint: record.row_hint,
    session_id: record.session_id,
    dot_kiem_ke: record.dot_kiem_ke,
    kho_quay: record.kho_quay,
    product_code: record.product_code,
    ten_san_pham: record.ten_san_pham,
    nhom_hang: record.nhom_hang,
    trong_luong_g: record.trong_luong_g,
    trong_luong_chi: record.trong_luong_chi,
    don_vi: record.don_vi,
    gia_tri_nhap: record.gia_tri_nhap,
    so_luong: record.so_luong,
    dau_dong: record.dau_dong,
    tem_vi: record.tem_vi,
    mau_ma: record.mau_ma,
    ngoai_quan: record.ngoai_quan,
    chi_tiet_khong_dat: record.chi_tiet_khong_dat,
    ghi_chu: record.ghi_chu,
    nguon_trong_luong: record.nguon_trong_luong,
    anh_url: record.anh_url ?? '',
    nguoi_kiem: record.nguoi_kiem,
    thiet_bi: record.thiet_bi,
    thoi_gian: record.thoi_gian,
  };
}

/**
 * Đưa bản ghi vào hàng đợi. Ảnh chỉ cần upload khi chưa có `anh_url`.
 * `id` bản ghi là idempotency key: Apps Script ghi theo kiểu upsert theo id.
 */
export async function enqueueSaveRecord(record: CountRecord): Promise<void> {
  const needsUpload = !record.anh_url && imageExists(record.anh_local);
  await outboxStore.enqueue(
    {
      id: randomUUID(),
      kind: 'save_record',
      refId: record.id,
      payload: recordToPayload(record),
      imagePath: needsUpload ? record.anh_local : null,
    },
    Date.now(),
  );
}

/** Xóa bản ghi: hủy lần lưu đang chờ rồi gửi lệnh xóa (idempotent). */
export async function enqueueDeleteRecord(record: Pick<CountRecord, 'id' | 'tab' | 'product_code'>): Promise<void> {
  await outboxStore.removeByRef('save_record', record.id);
  await outboxStore.enqueue(
    {
      id: randomUUID(),
      kind: 'delete_record',
      refId: record.id,
      payload: { id: record.id, tab: record.tab, product_code: record.product_code },
    },
    Date.now(),
  );
}

/** Tạo lại dòng hàng đợi cho bản ghi chưa đồng bộ nhưng bị mất dòng (app bị tắt giữa chừng). */
export async function reconcileOutbox(): Promise<number> {
  const orphans = await listOrphanPendingRecords();
  for (const record of orphans) await enqueueSaveRecord(record);
  return orphans.length;
}

/**
 * Đổi tab Sheet của một đợt: bản ghi trên máy và các mục chưa gửi trong hàng đợi đều chuyển sang
 * tab mới và được gửi lại ngay (kể cả mục đang lỗi vì tab cũ không còn).
 */
export async function retargetSessionTab(sessionId: string, oldTab: string, newTab: string): Promise<number> {
  if (!newTab || oldTab === newTab) return 0;
  await setSessionRecordsTab(sessionId, newTab);
  const now = Date.now();
  let moved = 0;
  for (const item of await outboxStore.list()) {
    const p = item.payload;
    const mine = p.session_id === sessionId || (item.kind === 'delete_record' && !!oldTab && p.tab === oldTab);
    if (!mine || item.status === 'syncing' || p.tab === newTab) continue;
    await outboxStore.update(
      item.id,
      { payload: { ...p, tab: newTab }, status: 'pending', attempts: 0, lastError: null, nextAttemptAt: 0 },
      now,
    );
    moved += 1;
  }
  return moved + (await reconcileOutbox());
}

/** Khi mở app: bản ghi / mục chờ gửi còn mang tab cũ (đợt đã đổi tab) được chuyển sang tab hiện tại của đợt. */
export async function repairSessionTabs(sessions: { id: string; tab: string }[]): Promise<number> {
  let moved = 0;
  for (const s of sessions) {
    if (!s.tab) continue;
    const stale = await listStaleRecordTabs(s.id, s.tab);
    for (const oldTab of stale.length ? stale : ['']) moved += await retargetSessionTab(s.id, oldTab, s.tab);
  }
  return moved;
}
