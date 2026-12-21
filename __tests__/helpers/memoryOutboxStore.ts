import type { NewOutboxItem, OutboxCounts, OutboxPatch, OutboxStore } from '@/services/syncEngine';
import type { OutboxItem, OutboxKind } from '@/types';

/** Cài đặt OutboxStore trong bộ nhớ, cùng ngữ nghĩa với SqliteOutboxStore. */
export class MemoryOutboxStore implements OutboxStore {
  rows: OutboxItem[] = [];

  async enqueue(item: NewOutboxItem, now: number): Promise<OutboxItem> {
    this.rows = this.rows.filter(
      (r) => !(r.kind === item.kind && r.refId === item.refId && r.status !== 'syncing'),
    );
    const row: OutboxItem = {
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
    this.rows.push(row);
    return { ...row };
  }

  async list(): Promise<OutboxItem[]> {
    return this.rows.map((r) => ({ ...r })).sort((a, b) => a.createdAt - b.createdAt);
  }

  async listDue(now: number, limit: number): Promise<OutboxItem[]> {
    return (await this.list())
      .filter((r) => r.status === 'pending' && r.nextAttemptAt <= now)
      .slice(0, limit);
  }

  async update(id: string, patch: OutboxPatch, now: number): Promise<void> {
    const row = this.rows.find((r) => r.id === id);
    if (!row) return;
    Object.assign(row, patch, { updatedAt: now });
  }

  async remove(id: string): Promise<void> {
    this.rows = this.rows.filter((r) => r.id !== id);
  }

  async removeByRef(kind: OutboxKind, refId: string): Promise<void> {
    this.rows = this.rows.filter((r) => !(r.kind === kind && r.refId === refId && r.status !== 'syncing'));
  }

  async resetStuck(now: number): Promise<void> {
    for (const r of this.rows) if (r.status === 'syncing') Object.assign(r, { status: 'pending', updatedAt: now });
  }

  async retry(id: string | null, now: number): Promise<void> {
    for (const r of this.rows) {
      if (r.status === 'failed' && (id === null || r.id === id)) {
        Object.assign(r, { status: 'pending', attempts: 0, nextAttemptAt: 0, lastError: null, updatedAt: now });
      }
    }
  }

  async counts(): Promise<OutboxCounts> {
    const count = (s: OutboxItem['status']) => this.rows.filter((r) => r.status === s).length;
    return { pending: count('pending'), syncing: count('syncing'), failed: count('failed') };
  }
}
