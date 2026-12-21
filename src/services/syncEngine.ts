import { SYNC } from '@/config/appConfig';
import type { OutboxItem, OutboxKind } from '@/types';
import { ApiError, isConnectivityError, isNotConfiguredError, userMessage } from '@/utils/errors';

/* ------------------------------------------------------------------ */
/* Giao diện phụ thuộc (để engine thuần logic, dễ kiểm thử)             */
/* ------------------------------------------------------------------ */

export interface NewOutboxItem {
  /** Khóa chính của dòng hàng đợi. */
  id: string;
  kind: OutboxKind;
  /** Id bản ghi (save/delete_record) hoặc mã sản phẩm (create/update_product). */
  refId: string;
  payload: Record<string, unknown>;
  imagePath?: string | null;
}

export type OutboxPatch = Partial<
  Pick<OutboxItem, 'status' | 'attempts' | 'lastError' | 'nextAttemptAt' | 'payload'>
>;

export interface OutboxCounts {
  pending: number;
  syncing: number;
  failed: number;
}

export interface OutboxStore {
  /**
   * Thêm vào hàng đợi. Các dòng cùng (kind, refId) đang chờ (không phải `syncing`) bị thay thế
   * để chỉ giữ phiên bản mới nhất.
   */
  enqueue(item: NewOutboxItem, now: number): Promise<OutboxItem>;
  list(): Promise<OutboxItem[]>;
  /** Các dòng `pending` đến hạn thử, theo thứ tự thời gian tạo. */
  listDue(now: number, limit: number): Promise<OutboxItem[]>;
  update(id: string, patch: OutboxPatch, now: number): Promise<void>;
  remove(id: string): Promise<void>;
  /** Hủy các dòng chưa gửi (không động tới dòng đang `syncing`). */
  removeByRef(kind: OutboxKind, refId: string): Promise<void>;
  /** Đưa các dòng `syncing` bị treo (app bị tắt giữa chừng) về `pending`. */
  resetStuck(now: number): Promise<void>;
  /** Đặt lại dòng lỗi (hoặc tất cả dòng lỗi) về `pending` để thử lại ngay. */
  retry(id: string | null, now: number): Promise<void>;
  counts(): Promise<OutboxCounts>;
}

export interface UploadImageArgs {
  id: string;
  base64: string;
  mimeType: string;
  product_code?: string;
}

export interface SyncApi {
  createProduct(product: Record<string, unknown>): Promise<unknown>;
  updateProduct(product: Record<string, unknown>): Promise<unknown>;
  saveCountRecord(record: Record<string, unknown>): Promise<unknown>;
  deleteCountRecord(args: Record<string, unknown>): Promise<unknown>;
  uploadImage(args: UploadImageArgs): Promise<{ url: string }>;
}

export interface SyncDeps {
  store: OutboxStore;
  api: SyncApi;
  readImageBase64: (path: string) => Promise<string>;
  now?: () => number;
  isOnline?: () => Promise<boolean>;
  isConfigured?: () => boolean;
  /** Gọi sau khi gửi thành công, trước khi dòng bị xóa khỏi hàng đợi. */
  onItemSynced?: (item: OutboxItem) => Promise<void>;
  /** Gọi khi dòng chuyển sang trạng thái `failed`. */
  onItemFailed?: (item: OutboxItem, message: string) => Promise<void>;
  options?: Partial<{
    maxAttempts: number;
    baseBackoffMs: number;
    maxBackoffMs: number;
    networkRetryMs: number;
    batchSize: number;
  }>;
}

export interface SyncSummary {
  status: 'done' | 'offline' | 'not_configured';
  synced: number;
  failed: number;
  retryLater: number;
  error?: string;
}

type Listener = () => void;

/* ------------------------------------------------------------------ */
/* Engine                                                               */
/* ------------------------------------------------------------------ */

export function computeBackoff(
  attempts: number,
  baseMs: number = SYNC.baseBackoffMs,
  maxMs: number = SYNC.maxBackoffMs,
): number {
  return Math.min(maxMs, baseMs * 2 ** Math.max(0, attempts - 1));
}

export class SyncEngine {
  private readonly deps: SyncDeps;
  private readonly listeners = new Set<Listener>();
  private inFlight: Promise<SyncSummary> | null = null;

  constructor(deps: SyncDeps) {
    this.deps = deps;
  }

  private get now(): number {
    return (this.deps.now ?? Date.now)();
  }

  private get opts() {
    return {
      maxAttempts: this.deps.options?.maxAttempts ?? SYNC.maxAttempts,
      baseBackoffMs: this.deps.options?.baseBackoffMs ?? SYNC.baseBackoffMs,
      maxBackoffMs: this.deps.options?.maxBackoffMs ?? SYNC.maxBackoffMs,
      networkRetryMs: this.deps.options?.networkRetryMs ?? SYNC.networkRetryMs,
      batchSize: this.deps.options?.batchSize ?? 20,
    };
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch {
        // listener lỗi không được làm hỏng đồng bộ
      }
    }
  }

  get isRunning(): boolean {
    return this.inFlight !== null;
  }

  /** Chạy một lượt đồng bộ. Gọi đồng thời nhiều lần sẽ dùng chung một lượt (single-flight). */
  runOnce(): Promise<SyncSummary> {
    if (this.inFlight) return this.inFlight;
    this.inFlight = this.execute().finally(() => {
      this.inFlight = null;
      this.emit();
    });
    this.emit();
    return this.inFlight;
  }

  private async execute(): Promise<SyncSummary> {
    const summary: SyncSummary = { status: 'done', synced: 0, failed: 0, retryLater: 0 };
    const { store } = this.deps;

    if (this.deps.isConfigured && !this.deps.isConfigured()) {
      return { ...summary, status: 'not_configured' };
    }
    if (this.deps.isOnline && !(await this.deps.isOnline())) {
      return { ...summary, status: 'offline' };
    }

    // Vòng lặp lấy từng lô dòng đến hạn; dòng lỗi tạm thời có nextAttemptAt ở tương lai nên không lặp vô hạn.
    for (;;) {
      const due = await store.listDue(this.now, this.opts.batchSize);
      if (due.length === 0) break;

      for (const item of due) {
        const outcome = await this.processItem(item);
        this.emit();
        if (outcome === 'synced') summary.synced += 1;
        else if (outcome === 'failed') summary.failed += 1;
        else if (outcome === 'retry') summary.retryLater += 1;
        else if (outcome === 'offline') {
          summary.retryLater += 1;
          summary.status = 'offline';
          return summary;
        } else if (outcome === 'not_configured') {
          summary.status = 'not_configured';
          return summary;
        }
      }
    }
    return summary;
  }

  private async processItem(
    original: OutboxItem,
  ): Promise<'synced' | 'failed' | 'retry' | 'offline' | 'not_configured'> {
    const { store, api } = this.deps;
    let item = original;
    await store.update(item.id, { status: 'syncing' }, this.now);

    try {
      switch (item.kind) {
        case 'create_product':
          await api.createProduct(item.payload);
          break;
        case 'update_product':
          await api.updateProduct(item.payload);
          break;
        case 'delete_record':
          await api.deleteCountRecord({ ...item.payload, id: String(item.payload.id ?? item.refId) });
          break;
        case 'save_record': {
          const payload = { ...item.payload };
          if (item.imagePath && !payload.anh_url) {
            let base64: string | null = null;
            try {
              base64 = await this.deps.readImageBase64(item.imagePath);
            } catch {
              base64 = null; // ảnh cục bộ không còn: vẫn ghi bản ghi, không có link ảnh
            }
            if (base64) {
              const uploaded = await api.uploadImage({
                id: String(payload.id ?? item.refId),
                base64,
                mimeType: 'image/jpeg',
                product_code: typeof payload.product_code === 'string' ? payload.product_code : undefined,
              });
              payload.anh_url = uploaded.url;
              // Lưu link ngay để lần thử lại không phải upload lại.
              await store.update(item.id, { payload }, this.now);
              item = { ...item, payload };
            }
          }
          await api.saveCountRecord(payload);
          item = { ...item, payload };
          break;
        }
        default: {
          const never: never = item.kind;
          throw new ApiError('validation', `Loại tác vụ không hợp lệ: ${String(never)}`);
        }
      }

      if (this.deps.onItemSynced) await this.deps.onItemSynced(item);
      await store.remove(item.id);
      return 'synced';
    } catch (error) {
      return this.handleFailure(item, error);
    }
  }

  private async handleFailure(
    item: OutboxItem,
    error: unknown,
  ): Promise<'failed' | 'retry' | 'offline' | 'not_configured'> {
    const { store } = this.deps;
    const message = userMessage(error);
    const now = this.now;

    if (isNotConfiguredError(error)) {
      await store.update(item.id, { status: 'pending', lastError: message }, now);
      return 'not_configured';
    }

    if (isConnectivityError(error)) {
      // Mất mạng không tính vào số lần thử.
      await store.update(
        item.id,
        { status: 'pending', lastError: message, nextAttemptAt: now + this.opts.networkRetryMs },
        now,
      );
      return 'offline';
    }

    const attempts = item.attempts + 1;
    const retryable = error instanceof ApiError ? error.retryable : true;
    if (!retryable || attempts >= this.opts.maxAttempts) {
      await store.update(item.id, { status: 'failed', attempts, lastError: message }, now);
      if (this.deps.onItemFailed) await this.deps.onItemFailed({ ...item, attempts }, message);
      return 'failed';
    }

    const delay = computeBackoff(attempts, this.opts.baseBackoffMs, this.opts.maxBackoffMs);
    await store.update(
      item.id,
      { status: 'pending', attempts, lastError: message, nextAttemptAt: now + delay },
      now,
    );
    return 'retry';
  }
}
