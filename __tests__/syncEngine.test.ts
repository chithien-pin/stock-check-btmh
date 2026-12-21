import { SyncEngine, computeBackoff, type SyncApi } from '@/services/syncEngine';
import { ApiError } from '@/utils/errors';

import { MemoryOutboxStore } from './helpers/memoryOutboxStore';

function makeApi(overrides: Partial<SyncApi> = {}) {
  const calls = {
    saved: [] as Record<string, unknown>[],
    uploads: 0,
    deleted: [] as string[],
    deletePayloads: [] as Record<string, unknown>[],
    products: [] as Record<string, unknown>[],
  };
  const api: SyncApi = {
    createProduct: async (p) => {
      calls.products.push(p);
    },
    updateProduct: async (p) => {
      calls.products.push(p);
    },
    saveCountRecord: async (r) => {
      calls.saved.push(r);
    },
    deleteCountRecord: async (args) => {
      calls.deleted.push(String(args.id));
      calls.deletePayloads.push(args);
    },
    uploadImage: async () => {
      calls.uploads += 1;
      return { url: 'https://drive.example/img1' };
    },
    ...overrides,
  };
  return { api, calls };
}

function setup(overrides: Partial<SyncApi> = {}, extra: { maxAttempts?: number } = {}) {
  const store = new MemoryOutboxStore();
  const { api, calls } = makeApi(overrides);
  let clock = 1_000_000;
  const synced: string[] = [];
  const failed: string[] = [];
  const engine = new SyncEngine({
    store,
    api,
    readImageBase64: async () => 'BASE64',
    now: () => clock,
    options: { baseBackoffMs: 1000, maxBackoffMs: 60_000, networkRetryMs: 5000, maxAttempts: extra.maxAttempts ?? 3 },
    onItemSynced: async (item) => {
      synced.push(item.id);
    },
    onItemFailed: async (item) => {
      failed.push(item.id);
    },
  });
  return {
    store,
    engine,
    calls,
    synced,
    failed,
    advance: (ms: number) => {
      clock += ms;
    },
    now: () => clock,
  };
}

const record = (id: string) => ({ id, product_code: '0012345', ten_san_pham: 'Nhẫn' });

describe('computeBackoff', () => {
  it('tăng gấp đôi và bị chặn trần', () => {
    expect(computeBackoff(1, 1000, 60_000)).toBe(1000);
    expect(computeBackoff(2, 1000, 60_000)).toBe(2000);
    expect(computeBackoff(4, 1000, 60_000)).toBe(8000);
    expect(computeBackoff(20, 1000, 60_000)).toBe(60_000);
  });
});

describe('SyncEngine', () => {
  it('gửi bản ghi theo thứ tự tạo và xóa khỏi hàng đợi khi thành công', async () => {
    const t = setup();
    await t.store.enqueue({ id: 'o1', kind: 'save_record', refId: 'r1', payload: record('r1') }, 1);
    await t.store.enqueue({ id: 'o2', kind: 'save_record', refId: 'r2', payload: record('r2') }, 2);
    const summary = await t.engine.runOnce();
    expect(summary).toMatchObject({ status: 'done', synced: 2, failed: 0 });
    expect(t.calls.saved.map((r) => r.id)).toEqual(['r1', 'r2']);
    expect(t.store.rows).toHaveLength(0);
    expect(t.synced).toEqual(['o1', 'o2']);
  });

  it('enqueue cùng (kind, refId) chỉ giữ phiên bản mới nhất', async () => {
    const t = setup();
    await t.store.enqueue({ id: 'a', kind: 'save_record', refId: 'r1', payload: { id: 'r1', v: 1 } }, 1);
    await t.store.enqueue({ id: 'b', kind: 'save_record', refId: 'r1', payload: { id: 'r1', v: 2 } }, 2);
    await t.engine.runOnce();
    expect(t.calls.saved).toEqual([{ id: 'r1', v: 2 }]);
  });

  it('upload ảnh trước, gắn anh_url vào payload và chỉ upload một lần khi ghi lỗi rồi thử lại', async () => {
    let failOnce = true;
    const t = setup({
      saveCountRecord: async (r) => {
        if (failOnce) {
          failOnce = false;
          throw new ApiError('server', 'boom');
        }
        t.calls.saved.push(r);
      },
    });
    await t.store.enqueue(
      { id: 'o1', kind: 'save_record', refId: 'r1', payload: record('r1'), imagePath: '/tmp/a.jpg' },
      1,
    );
    const first = await t.engine.runOnce();
    expect(first.retryLater).toBe(1);
    expect(t.calls.uploads).toBe(1);
    expect(t.store.rows[0].payload.anh_url).toBe('https://drive.example/img1');

    t.advance(2000);
    const second = await t.engine.runOnce();
    expect(second.synced).toBe(1);
    expect(t.calls.uploads).toBe(1);
    expect(t.calls.saved[0].anh_url).toBe('https://drive.example/img1');
  });

  it('vẫn ghi bản ghi (không có link ảnh) nếu file ảnh cục bộ không còn', async () => {
    const store = new MemoryOutboxStore();
    const { api, calls } = makeApi();
    const engine = new SyncEngine({
      store,
      api,
      readImageBase64: async () => {
        throw new Error('ENOENT');
      },
    });
    await store.enqueue({ id: 'o1', kind: 'save_record', refId: 'r1', payload: record('r1'), imagePath: '/gone.jpg' }, 1);
    const summary = await engine.runOnce();
    expect(summary.synced).toBe(1);
    expect(calls.uploads).toBe(0);
    expect(calls.saved[0].anh_url).toBeUndefined();
  });

  it('lỗi mạng không tính số lần thử, dừng lượt và hẹn thử lại', async () => {
    const t = setup({
      saveCountRecord: async () => {
        throw new ApiError('network', 'offline');
      },
    });
    await t.store.enqueue({ id: 'o1', kind: 'save_record', refId: 'r1', payload: record('r1') }, 1);
    await t.store.enqueue({ id: 'o2', kind: 'save_record', refId: 'r2', payload: record('r2') }, 2);
    const summary = await t.engine.runOnce();
    expect(summary.status).toBe('offline');
    const [a, b] = t.store.rows;
    expect(a).toMatchObject({ status: 'pending', attempts: 0 });
    expect(a.nextAttemptAt).toBe(t.now() + 5000);
    expect(b).toMatchObject({ status: 'pending', attempts: 0, nextAttemptAt: 0 });
    // Chưa đến hạn thì không gửi lại
    expect((await t.engine.runOnce()).synced).toBe(0);
  });

  it('lỗi tạm thời: tăng attempts, lùi theo backoff, rồi thành failed khi quá số lần', async () => {
    const t = setup(
      {
        saveCountRecord: async () => {
          throw new ApiError('server', 'lỗi 500');
        },
      },
      { maxAttempts: 3 },
    );
    await t.store.enqueue({ id: 'o1', kind: 'save_record', refId: 'r1', payload: record('r1') }, 1);

    await t.engine.runOnce();
    expect(t.store.rows[0]).toMatchObject({ status: 'pending', attempts: 1, nextAttemptAt: t.now() + 1000 });

    t.advance(1000);
    await t.engine.runOnce();
    expect(t.store.rows[0]).toMatchObject({ status: 'pending', attempts: 2, nextAttemptAt: t.now() + 2000 });

    t.advance(2000);
    const last = await t.engine.runOnce();
    expect(last.failed).toBe(1);
    expect(t.store.rows[0]).toMatchObject({ status: 'failed', attempts: 3 });
    expect(t.failed).toEqual(['o1']);
  });

  it('lỗi vĩnh viễn (validation) chuyển failed ngay; retry đặt lại và gửi thành công', async () => {
    let reject = true;
    const t = setup({
      saveCountRecord: async (r) => {
        if (reject) throw new ApiError('validation', 'Thiếu trường');
        t.calls.saved.push(r);
      },
    });
    await t.store.enqueue({ id: 'o1', kind: 'save_record', refId: 'r1', payload: record('r1') }, 1);
    await t.engine.runOnce();
    expect(t.store.rows[0]).toMatchObject({ status: 'failed', attempts: 1 });

    reject = false;
    await t.store.retry('o1', t.now());
    expect(t.store.rows[0]).toMatchObject({ status: 'pending', attempts: 0 });
    const summary = await t.engine.runOnce();
    expect(summary.synced).toBe(1);
    expect(t.store.rows).toHaveLength(0);
  });

  it('chưa cấu hình: giữ nguyên hàng đợi và báo not_configured', async () => {
    const t = setup({
      saveCountRecord: async () => {
        throw new ApiError('not_configured', 'x');
      },
    });
    await t.store.enqueue({ id: 'o1', kind: 'save_record', refId: 'r1', payload: record('r1') }, 1);
    const summary = await t.engine.runOnce();
    expect(summary.status).toBe('not_configured');
    expect(t.store.rows[0]).toMatchObject({ status: 'pending', attempts: 0 });
  });

  it('single-flight: gọi đồng thời chỉ gửi một lần', async () => {
    const t = setup();
    await t.store.enqueue({ id: 'o1', kind: 'save_record', refId: 'r1', payload: record('r1') }, 1);
    const [a, b] = await Promise.all([t.engine.runOnce(), t.engine.runOnce()]);
    expect(a).toBe(b);
    expect(t.calls.saved).toHaveLength(1);
  });

  it('resetStuck đưa dòng syncing bị treo về pending', async () => {
    const t = setup();
    await t.store.enqueue({ id: 'o1', kind: 'save_record', refId: 'r1', payload: record('r1') }, 1);
    await t.store.update('o1', { status: 'syncing' }, 2);
    expect((await t.engine.runOnce()).synced).toBe(0);
    await t.store.resetStuck(3);
    expect((await t.engine.runOnce()).synced).toBe(1);
  });

  it('xử lý create_product, update_product và delete_record', async () => {
    const t = setup();
    await t.store.enqueue({ id: 'p1', kind: 'create_product', refId: '001', payload: { product_code: '001' } }, 1);
    await t.store.enqueue({ id: 'p2', kind: 'update_product', refId: '002', payload: { product_code: '002' } }, 2);
    await t.store.enqueue({ id: 'd1', kind: 'delete_record', refId: 'r9', payload: { id: 'r9', tab: 'kiemke1' } }, 3);
    const summary = await t.engine.runOnce();
    expect(summary.synced).toBe(3);
    expect(t.calls.products.map((p) => p.product_code)).toEqual(['001', '002']);
    expect(t.calls.deleted).toEqual(['r9']);
    expect(t.calls.deletePayloads[0]).toMatchObject({ tab: 'kiemke1' });
  });

  it('báo offline khi isOnline trả về false', async () => {
    const store = new MemoryOutboxStore();
    const { api, calls } = makeApi();
    const engine = new SyncEngine({ store, api, readImageBase64: async () => '', isOnline: async () => false });
    await store.enqueue({ id: 'o1', kind: 'save_record', refId: 'r1', payload: record('r1') }, 1);
    expect((await engine.runOnce()).status).toBe('offline');
    expect(calls.saved).toHaveLength(0);
  });
});
