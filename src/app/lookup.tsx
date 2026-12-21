import { randomUUID } from 'expo-crypto';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { AppText, Banner, Button, Card, LoadingView, Screen } from '@/components/ui';
import { cacheProduct, getCachedProduct } from '@/db/productsCache';
import { findRecordsBySessionAndCode } from '@/db/recordsRepo';
import { sheetsApi } from '@/services/api';
import { selectCurrentSession, useSessionStore } from '@/store/sessionStore';
import { useDraftStore } from '@/store/draftStore';
import type { ExistingCount, Product } from '@/types';
import { formatDateTimeVi } from '@/utils/date';
import { normalizeProductCode } from '@/utils/productCode';
import { userMessage } from '@/utils/errors';
import { formatNumber } from '@/utils/weight';
import { showDialog } from '@/utils/dialog';

type ViewState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'no_tab' };

type DuplicateChoice = 'overwrite' | 'new' | 'cancel';

function describeExisting(existing: ExistingCount[]): string {
  const latest = existing[0];
  const weight = latest?.trong_luong_chi != null ? `${formatNumber(latest.trong_luong_chi, 4)} chỉ` : 'chưa rõ';
  const when = latest ? formatDateTimeVi(latest.thoi_gian) : '';
  const who = latest?.nguoi_kiem ? ` bởi ${latest.nguoi_kiem}` : '';
  return `Đã kiểm kê ${existing.length} lần trong đợt này.\nLần gần nhất: ${weight} (${when}${who}).`;
}

function askAppend(code: string, tab: string): Promise<boolean> {
  return new Promise((resolve) => {
    showDialog(
      'Mã không có trong danh sách',
      `Mã ${code} không có trong tab "${tab}" và cũng không có trong tab Data.\n\nThêm một dòng mới để kiểm kê sản phẩm này?`,
      [
        { text: 'Bỏ qua', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Thêm dòng mới', onPress: () => resolve(true) },
      ],
      { cancelable: false },
    );
  });
}

function askDuplicate(existing: ExistingCount[]): Promise<DuplicateChoice> {
  return new Promise((resolve) => {
    showDialog(
      'Sản phẩm đã được kiểm kê',
      `${describeExisting(existing)}\n\nBạn muốn làm gì?`,
      [
        { text: 'Ghi đè lần gần nhất', onPress: () => resolve('overwrite') },
        { text: 'Thêm lần đếm mới', onPress: () => resolve('new') },
        { text: 'Hủy', style: 'cancel', onPress: () => resolve('cancel') },
      ],
      { cancelable: false },
    );
  });
}

export default function LookupScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const [state, setState] = useState<ViewState>({ status: 'loading' });
  const [offlineNote, setOfflineNote] = useState(false);
  const runId = useRef(0);

  const run = useCallback(async () => {
    const id = ++runId.current;
    setState({ status: 'loading' });
    setOfflineNote(false);

    const session = selectCurrentSession(useSessionStore.getState());
    if (!session || !code) {
      router.back();
      return;
    }
    if (!session.tab) {
      setState({ status: 'no_tab' });
      return;
    }

    let product: Product | null = null;
    let remoteCounts: ExistingCount[] = [];
    let checkedOnline = false;
    let productCode = code;

    try {
      const result = await sheetsApi.findByCode(code, session.tab);
      if (id !== runId.current) return;
      checkedOnline = true;
      product = result.found ? result.product : null;
      remoteCounts = result.counts ?? [];
      if (product) {
        // Quét Mã vạch: Apps Script trả về Mã hàng thật từ tab Data.
        if (product.product_code) productCode = normalizeProductCode(product.product_code);
        await cacheProduct(product);
      }
    } catch (error) {
      if (id !== runId.current) return;
      const cached = await getCachedProduct(code);
      if (!cached) {
        setState({ status: 'error', message: userMessage(error) });
        return;
      }
      product = cached;
      setOfflineNote(true);
    }

    const local = await findRecordsBySessionAndCode(session.id, productCode);
    if (id !== runId.current) return;

    const merged = new Map<string, ExistingCount>();
    for (const item of remoteCounts) merged.set(item.id || `row-${item.row}`, item);
    for (const record of local) {
      merged.set(record.id, {
        id: record.id,
        trong_luong_chi: record.trong_luong_chi,
        thoi_gian: record.thoi_gian,
        nguoi_kiem: record.nguoi_kiem,
        local: true,
      });
    }
    const existing = [...merged.values()].sort((a, b) => b.thoi_gian.localeCompare(a.thoi_gian));

    if (!product) {
      const append = checkedOnline ? await askAppend(code, session.tab) : true;
      if (id !== runId.current) return;
      if (!append) {
        router.back();
        return;
      }
      router.replace({ pathname: '/product-form', params: { code, mode: 'create' } });
      return;
    }

    let recordId = randomUUID();
    let rowHint: number | null = null;
    if (existing.length > 0) {
      const choice = await askDuplicate(existing);
      if (id !== runId.current) return;
      if (choice === 'cancel') {
        router.back();
        return;
      }
      if (choice === 'overwrite') {
        const latest = existing[0];
        if (latest.id) recordId = latest.id;
        rowHint = latest.row ?? null;
      }
    }

    useDraftStore.getState().start({ code: productCode, product, recordId, existing, rowHint });
    router.replace('/count');
  }, [code]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- tải dữ liệu khi mở màn hình
    void run();
    return () => {
      runId.current += 1; // hủy kết quả của lần chạy đang dở khi rời màn hình
    };
  }, [run]);

  if (state.status === 'no_tab') {
    return (
      <Screen>
        <Banner tone="warning" icon="document-text-outline">
          Đợt kiểm kê hiện tại chưa chọn tab trên Google Sheet. Hãy chọn tab biên bản (ví dụ BIEN_BAN_KIEM_KE) để app biết ghi vào đâu.
        </Banner>
        <Button
          title="Chọn tab cho đợt kiểm kê"
          icon="create-outline"
          onPress={() => {
            const session = selectCurrentSession(useSessionStore.getState());
            router.replace({ pathname: '/session-form', params: { id: session?.id ?? '' } });
          }}
        />
        <Button title="Quay lại quét" variant="ghost" onPress={() => router.back()} />
      </Screen>
    );
  }

  if (state.status === 'loading') {
    return (
      <>
        <Stack.Screen options={{ headerBackVisible: true }} />
        <LoadingView message={offlineNote ? 'Dùng dữ liệu đã lưu trên máy...' : `Đang tra cứu ${code}...`} />
      </>
    );
  }

  return (
    <Screen>
      <Card>
        <AppText variant="caption" muted>
          Mã sản phẩm
        </AppText>
        <AppText variant="title" selectable>
          {code}
        </AppText>
      </Card>
      <Banner tone="danger" icon="cloud-offline-outline">
        {state.message}
      </Banner>
      <AppText muted>
        Bạn vẫn có thể nhập thông tin sản phẩm và tiếp tục kiểm kê. Dữ liệu sẽ được lưu trên máy và tự đồng bộ khi
        kết nối lại. Nếu mã không có trong danh sách của tab, app sẽ thêm dòng mới.
      </AppText>
      <Button title="Thử lại" icon="refresh-outline" onPress={() => void run()} />
      <Button
        title="Nhập thông tin sản phẩm"
        icon="create-outline"
        variant="secondary"
        onPress={() => router.replace({ pathname: '/product-form', params: { code, mode: 'create' } })}
      />
      <Button title="Quay lại quét" variant="ghost" onPress={() => router.back()} />
    </Screen>
  );
}
