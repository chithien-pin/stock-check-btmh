import { outboxStore } from '@/db/outboxStore';
import { deleteRecordRow, listRecordsBySession, upsertRecord } from '@/db/recordsRepo';
import { cacheProduct } from '@/db/productsCache';
import type { CountRecord, Product } from '@/types';

import { deleteImageFile } from './imageService';
import { enqueueDeleteRecord, enqueueSaveRecord } from './outboxOps';
import { refreshSyncCounts, triggerSync } from './syncRuntime';

/** Lưu bản ghi kiểm kê: ghi cục bộ trước (không bao giờ mất dữ liệu), rồi xếp hàng đồng bộ. */
export async function saveCountRecord(record: CountRecord): Promise<void> {
  const next: CountRecord = { ...record, sync_status: 'pending', updated_at: new Date().toISOString() };
  await upsertRecord(next);
  await enqueueSaveRecord(next);
  await refreshSyncCounts();
  void triggerSync();
}

export async function deleteCountRecord(record: CountRecord): Promise<void> {
  await deleteRecordRow(record.id);
  deleteImageFile(record.anh_local);
  await enqueueDeleteRecord(record);
  await refreshSyncCounts();
  void triggerSync();
}

/**
 * Xóa lịch sử của đợt trên máy (không đụng tới dữ liệu trên Google Sheet).
 * Mặc định chỉ xóa bản ghi đã gửi; `includeUnsynced` xóa cả bản ghi chưa gửi và hủy mục hàng đợi của chúng.
 */
export async function clearSessionHistory(sessionId: string, includeUnsynced: boolean): Promise<number> {
  const records = await listRecordsBySession(sessionId);
  const targets = includeUnsynced ? records : records.filter((r) => r.sync_status === 'synced');
  for (const record of targets) {
    if (record.sync_status !== 'synced') await outboxStore.removeByRef('save_record', record.id);
    await deleteRecordRow(record.id);
    deleteImageFile(record.anh_local);
  }
  await refreshSyncCounts();
  return targets.length;
}

/**
 * Lưu thông tin sản phẩm trên máy. Sản phẩm không còn tab riêng trên Sheet: tên và nhóm hàng
 * được ghi cùng bản ghi kiểm kê (chỉ vào dòng mới do app thêm hoặc ô đang trống).
 */
export async function saveProduct(product: Product): Promise<void> {
  await cacheProduct(product);
}
