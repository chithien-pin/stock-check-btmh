import type { OutboxItem, OutboxKind, OutboxStatus } from '@/types';
import type {
  NewOutboxItem,
  OutboxCounts,
  OutboxPatch,
  OutboxStore,
} from '@/services/syncEngine';

import { getDb } from './database';

interface OutboxRow {
  id: string;
  kind: OutboxKind;
  ref_id: string;
  payload: string;
  image_path: string | null;
  status: OutboxStatus;
  attempts: number;
  last_error: string | null;
  next_attempt_at: number;
  created_at: number;
  updated_at: number;
}

function parsePayload(text: string): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(text);
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function toItem(row: OutboxRow): OutboxItem {
  return {
    id: row.id,
    kind: row.kind,
    refId: row.ref_id,
    payload: parsePayload(row.payload),
    imagePath: row.image_path,
    status: row.status,
    attempts: row.attempts,
    lastError: row.last_error,
    nextAttemptAt: row.next_attempt_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Cài đặt hàng đợi offline trên expo-sqlite. */
export class SqliteOutboxStore implements OutboxStore {
  async enqueue(item: NewOutboxItem, now: number): Promise<OutboxItem> {
    const db = await getDb();
    await db.runAsync(
      `DELETE FROM outbox WHERE kind = ? AND ref_id = ? AND status != 'syncing'`,
      [item.kind, item.refId],
    );
    await db.runAsync(
      `INSERT INTO outbox (id, kind, ref_id, payload, image_path, status, attempts, last_error, next_attempt_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'pending', 0, NULL, 0, ?, ?)`,
      [
        item.id,
        item.kind,
        item.refId,
        JSON.stringify(item.payload),
        item.imagePath ?? null,
        now,
        now,
      ],
    );
    return {
      id: item.id,
      kind: item.kind,
      refId: item.refId,
      payload: item.payload,
      imagePath: item.imagePath ?? null,
      status: 'pending',
      attempts: 0,
      lastError: null,
      nextAttemptAt: 0,
      createdAt: now,
      updatedAt: now,
    };
  }

  async list(): Promise<OutboxItem[]> {
    const db = await getDb();
    const rows = await db.getAllAsync<OutboxRow>('SELECT * FROM outbox ORDER BY created_at ASC');
    return rows.map(toItem);
  }

  async listDue(now: number, limit: number): Promise<OutboxItem[]> {
    const db = await getDb();
    const rows = await db.getAllAsync<OutboxRow>(
      `SELECT * FROM outbox WHERE status = 'pending' AND next_attempt_at <= ?
       ORDER BY created_at ASC LIMIT ?`,
      [now, limit],
    );
    return rows.map(toItem);
  }

  async update(id: string, patch: OutboxPatch, now: number): Promise<void> {
    const sets: string[] = ['updated_at = ?'];
    const params: (string | number | null)[] = [now];
    if (patch.status !== undefined) {
      sets.push('status = ?');
      params.push(patch.status);
    }
    if (patch.attempts !== undefined) {
      sets.push('attempts = ?');
      params.push(patch.attempts);
    }
    if (patch.lastError !== undefined) {
      sets.push('last_error = ?');
      params.push(patch.lastError);
    }
    if (patch.nextAttemptAt !== undefined) {
      sets.push('next_attempt_at = ?');
      params.push(patch.nextAttemptAt);
    }
    if (patch.payload !== undefined) {
      sets.push('payload = ?');
      params.push(JSON.stringify(patch.payload));
    }
    params.push(id);
    const db = await getDb();
    await db.runAsync(`UPDATE outbox SET ${sets.join(', ')} WHERE id = ?`, params);
  }

  async remove(id: string): Promise<void> {
    const db = await getDb();
    await db.runAsync('DELETE FROM outbox WHERE id = ?', [id]);
  }

  async removeByRef(kind: OutboxKind, refId: string): Promise<void> {
    const db = await getDb();
    await db.runAsync(`DELETE FROM outbox WHERE kind = ? AND ref_id = ? AND status != 'syncing'`, [
      kind,
      refId,
    ]);
  }

  async resetStuck(now: number): Promise<void> {
    const db = await getDb();
    await db.runAsync(`UPDATE outbox SET status = 'pending', updated_at = ? WHERE status = 'syncing'`, [
      now,
    ]);
  }

  async retry(id: string | null, now: number): Promise<void> {
    const db = await getDb();
    if (id) {
      await db.runAsync(
        `UPDATE outbox SET status = 'pending', attempts = 0, next_attempt_at = 0, updated_at = ?
         WHERE id = ? AND status != 'syncing'`,
        [now, id],
      );
    } else {
      await db.runAsync(
        `UPDATE outbox SET status = 'pending', attempts = 0, next_attempt_at = 0, updated_at = ?
         WHERE status IN ('failed', 'pending')`,
        [now],
      );
    }
  }

  async counts(): Promise<OutboxCounts> {
    const db = await getDb();
    const rows = await db.getAllAsync<{ status: OutboxStatus; n: number }>(
      'SELECT status, COUNT(*) AS n FROM outbox GROUP BY status',
    );
    const counts: OutboxCounts = { pending: 0, syncing: 0, failed: 0 };
    for (const row of rows) counts[row.status] = row.n;
    return counts;
  }

  /** Có dòng chờ khác (không tính `exceptId`) cho cùng đối tượng không. */
  async hasOtherPending(kind: OutboxKind, refId: string, exceptId: string): Promise<boolean> {
    const db = await getDb();
    const row = await db.getFirstAsync<{ n: number }>(
      'SELECT COUNT(*) AS n FROM outbox WHERE kind = ? AND ref_id = ? AND id != ?',
      [kind, refId, exceptId],
    );
    return (row?.n ?? 0) > 0;
  }
}

export const outboxStore = new SqliteOutboxStore();
