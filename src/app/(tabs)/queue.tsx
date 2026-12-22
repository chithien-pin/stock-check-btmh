import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import { useToast } from '@/components/Toast';
import { AppText, Badge, Banner, Button, Card, EmptyState, PullToRefresh } from '@/components/ui';
import { outboxStore } from '@/db/outboxStore';
import { setRecordSyncStatus } from '@/db/recordsRepo';
import { DESKTOP_CONTENT_MAX, SPACING } from '@/config/theme';
import { useColors } from '@/hooks/useColors';
import { useDesktopLayout } from '@/hooks/useDesktopLayout';
import { useTabBarInset } from '@/hooks/useTabBarInset';
import { refreshSyncCounts, retryOutbox, triggerSync } from '@/services/syncRuntime';
import { useSyncStore } from '@/store/syncStore';
import type { OutboxItem, OutboxKind } from '@/types';
import { formatDateTimeVi } from '@/utils/date';
import { confirmAsync } from '@/utils/confirm';
import { formatNumber } from '@/utils/weight';

const KIND_LABEL: Record<OutboxKind, string> = {
  save_record: 'Ghi bản ghi kiểm kê',
  delete_record: 'Xóa bản ghi kiểm kê',
  create_product: 'Tạo sản phẩm mới',
  update_product: 'Cập nhật sản phẩm',
};

function describe(item: OutboxItem): string {
  const code = typeof item.payload.product_code === 'string' ? item.payload.product_code : '';
  const name = typeof item.payload.ten_san_pham === 'string' ? item.payload.ten_san_pham : '';
  const weight =
    typeof item.payload.trong_luong_chi === 'number' ? ` · ${formatNumber(item.payload.trong_luong_chi, 4)} chỉ` : '';
  if (item.kind === 'delete_record') return `Bản ghi ${item.refId.slice(0, 8)}`;
  return `${code}${name ? ` · ${name}` : ''}${weight}`;
}

export default function QueueScreen() {
  const toast = useToast();
  const colors = useColors();
  const desktop = useDesktopLayout();
  const tabInset = useTabBarInset();
  const pending = useSyncStore((s) => s.pending);
  const failed = useSyncStore((s) => s.failed);
  const running = useSyncStore((s) => s.running);
  const online = useSyncStore((s) => s.online);
  const lastRunAt = useSyncStore((s) => s.lastRunAt);
  const lastError = useSyncStore((s) => s.lastError);

  const [items, setItems] = useState<OutboxItem[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setItems(await outboxStore.list());
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  // Danh sách thay đổi sau mỗi lượt đồng bộ hoặc khi có mục mới.
  useEffect(() => useSyncStore.subscribe(() => void load()), [load]);

  const syncNow = async () => {
    const summary = await triggerSync();
    await load();
    if (summary.status === 'not_configured') toast.show('Chưa cấu hình Apps Script. Vào Cài đặt.', 'error');
    else if (summary.status === 'offline') toast.show('Đang offline. Sẽ tự gửi khi có mạng.', 'info');
    else if (summary.synced > 0) toast.show(`Đã đồng bộ ${summary.synced} mục`, 'success');
  };

  const retryAll = async () => {
    await retryOutbox(null);
    await load();
  };

  const retryOne = async (item: OutboxItem) => {
    await retryOutbox(item.id);
    await load();
  };

  const discard = async (item: OutboxItem) => {
    const ok = await confirmAsync(
      'Bỏ mục này khỏi hàng đợi?',
      item.kind === 'save_record'
        ? 'Bản ghi vẫn còn trên máy (trong Lịch sử) nhưng sẽ không được gửi lên Sheet cho đến khi bạn gửi lại.'
        : 'Thay đổi này sẽ không được gửi lên Sheet.',
      'Bỏ mục',
      'Giữ lại',
      true,
    );
    if (!ok) return;
    await outboxStore.remove(item.id);
    if (item.kind === 'save_record') await setRecordSyncStatus(item.refId, 'failed');
    await refreshSyncCounts();
    await load();
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const header = (
    <View style={styles.header}>
      <Card>
        <View style={styles.statusRow}>
          <Badge tone={online ? 'success' : 'warning'}>{online ? 'Có mạng' : 'Offline'}</Badge>
          <Badge tone={pending > 0 ? 'info' : 'neutral'}>{`${pending} chờ gửi`}</Badge>
          <Badge tone={failed > 0 ? 'danger' : 'neutral'}>{`${failed} lỗi`}</Badge>
        </View>
        <AppText variant="caption" muted>
          {lastRunAt ? `Lần đồng bộ gần nhất: ${formatDateTimeVi(new Date(lastRunAt).toISOString())}` : 'Chưa đồng bộ lần nào.'}
        </AppText>
        {lastError ? <Banner tone="warning" icon="warning-outline">{lastError}</Banner> : null}
        <View style={styles.actions}>
          <Button
            title="Đồng bộ ngay"
            icon="sync-outline"
            loading={running}
            style={styles.flex}
            onPress={syncNow}
          />
          {failed > 0 ? (
            <Button title="Thử lại lỗi" icon="refresh-outline" variant="secondary" style={styles.flex} onPress={retryAll} />
          ) : null}
        </View>
      </Card>
    </View>
  );

  return (
    <FlatList
      style={{ backgroundColor: desktop ? colors.card : colors.background }}
      contentContainerStyle={[styles.list, desktop && styles.desktopList, { paddingBottom: SPACING.lg + tabInset }]}
      data={items}
      keyExtractor={(item) => item.id}
      ListHeaderComponent={header}
      refreshControl={<PullToRefresh refreshing={refreshing} onRefresh={onRefresh} />}
      ListEmptyComponent={
        <EmptyState
          icon="checkmark-done-circle-outline"
          title="Hàng đợi trống"
          message="Mọi bản ghi đã được đồng bộ lên Google Sheet."
        />
      }
      renderItem={({ item }) => (
        <Card style={styles.item}>
          <View style={styles.itemHead}>
            <AppText style={[styles.flex, styles.itemTitle]}>
              {KIND_LABEL[item.kind]}
            </AppText>
            <Badge tone={item.status === 'failed' ? 'danger' : item.status === 'syncing' ? 'info' : 'warning'}>
              {item.status === 'failed' ? 'Lỗi' : item.status === 'syncing' ? 'Đang gửi' : 'Chờ gửi'}
            </Badge>
          </View>
          <AppText numberOfLines={2}>{describe(item)}</AppText>
          <AppText variant="caption" muted>
            {`Tạo lúc ${formatDateTimeVi(new Date(item.createdAt).toISOString())} · đã thử ${item.attempts} lần${item.imagePath ? ' · kèm ảnh' : ''}`}
          </AppText>
          {item.lastError ? (
            <AppText variant="caption" tone={item.status === 'failed' ? 'danger' : 'warning'}>
              {item.lastError}
            </AppText>
          ) : null}
          {item.status !== 'syncing' ? (
            <View style={styles.actions}>
              <Button title="Thử lại" compact variant="secondary" icon="refresh-outline" onPress={() => retryOne(item)} />
              {item.status === 'failed' ? (
                <Button title="Bỏ mục" compact variant="ghost" onPress={() => discard(item)} />
              ) : null}
            </View>
          ) : null}
        </Card>
      )}
    />
  );
}

const styles = StyleSheet.create({
  list: { padding: SPACING.lg, gap: SPACING.md, flexGrow: 1 },
  desktopList: { width: '100%', maxWidth: DESKTOP_CONTENT_MAX, alignSelf: 'center', paddingHorizontal: SPACING.xl },
  header: { marginBottom: SPACING.sm },
  statusRow: { flexDirection: 'row', gap: SPACING.sm, flexWrap: 'wrap' },
  actions: { flexDirection: 'row', gap: SPACING.sm, alignItems: 'center' },
  flex: { flex: 1 },
  item: { gap: SPACING.sm },
  itemHead: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  itemTitle: { fontWeight: '600', fontSize: 17 },
});
