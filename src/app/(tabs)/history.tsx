import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, Linking, Pressable, StyleSheet, View } from 'react-native';

import { useToast } from '@/components/Toast';
import { AppText, Badge, Button, Card, EmptyState, Field, PullToRefresh } from '@/components/ui';
import { DESKTOP_CONTENT_MAX, RADIUS, SPACING } from '@/config/theme';
import { listRecordsBySession } from '@/db/recordsRepo';
import { useColors } from '@/hooks/useColors';
import { useDesktopLayout } from '@/hooks/useDesktopLayout';
import { useTabBarInset } from '@/hooks/useTabBarInset';
import { imageExists } from '@/services/imageService';
import { sheetsApi } from '@/services/api';
import { clearSessionHistory } from '@/services/recordService';
import { selectCurrentSession, useSessionStore } from '@/store/sessionStore';
import { useSyncStore } from '@/store/syncStore';
import type { CountRecord } from '@/types';
import { confirmAsync } from '@/utils/confirm';
import { formatDateVi, formatTimeVi } from '@/utils/date';
import { userMessage } from '@/utils/errors';
import { formatNumber } from '@/utils/weight';
import { showDialog } from '@/utils/dialog';

function hasQcFailure(r: CountRecord): boolean {
  return [r.dau_dong, r.tem_vi, r.mau_ma, r.ngoai_quan].includes('khong_dat');
}

export default function HistoryScreen() {
  const colors = useColors();
  const desktop = useDesktopLayout();
  const tabInset = useTabBarInset();
  const toast = useToast();
  const session = useSessionStore(selectCurrentSession);
  const pending = useSyncStore((s) => s.pending);
  const failed = useSyncStore((s) => s.failed);

  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [records, setRecords] = useState<CountRecord[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [building, setBuilding] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search), 250);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    if (!session) return;
    setRecords(await listRecordsBySession(session.id, debounced));
  }, [session, debounced]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  // Trạng thái đồng bộ của bản ghi thay đổi sau mỗi lượt gửi.
  useEffect(() => useSyncStore.subscribe(() => void load()), [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const exportReport = async () => {
    if (!session) return;
    if (pending + failed > 0) {
      const ok = await confirmAsync(
        'Còn bản ghi chưa đồng bộ',
        `Còn ${pending + failed} mục chưa gửi lên Sheet nên tổng và kết luận sẽ chưa đầy đủ. Vẫn cập nhật?`,
        'Vẫn cập nhật',
        'Đợi đồng bộ',
      );
      if (!ok) return;
    }
    setBuilding(true);
    try {
      if (!session.tab) {
        toast.show('Đợt kiểm kê chưa chọn tab Sheet. Sửa đợt trong Cài đặt.', 'error');
        return;
      }
      const result = await sheetsApi.buildReport({ tab: session.tab });
      showDialog(
        'Đã cập nhật biên bản',
        `Tab "${result.sheetName}": ${result.rows} sản phẩm đã kiểm, ${result.passed} đạt. Đã điền dòng Tổng cộng và kết luận.`,
        [
        { text: 'Đóng', style: 'cancel' },
          { text: 'Mở Google Sheet', onPress: () => void Linking.openURL(result.url) },
        ],
      );
    } catch (error) {
      toast.show(userMessage(error), 'error');
    } finally {
      setBuilding(false);
    }
  };

  const askClear = (synced: number, unsynced: number): Promise<'synced' | 'all' | null> =>
    new Promise((resolve) => {
      const buttons: { text: string; style?: 'cancel' | 'destructive'; onPress: () => void }[] = [
        { text: 'Hủy', style: 'cancel', onPress: () => resolve(null) },
      ];
      if (synced > 0) buttons.push({ text: `Xóa ${synced} bản ghi đã gửi`, onPress: () => resolve('synced') });
      if (unsynced > 0) {
        buttons.push({ text: `Xóa tất cả (${synced + unsynced})`, style: 'destructive', onPress: () => resolve('all') });
      }
      const lines = [
        `Đợt "${session?.ten ?? ''}" có ${synced} bản ghi đã gửi lên Sheet và ${unsynced} bản ghi chưa gửi.`,
        'Chỉ xóa trên máy này, dữ liệu đã ghi trên Google Sheet được giữ nguyên.',
      ];
      if (unsynced > 0) lines.push('Bản ghi chưa gửi nếu bị xóa sẽ mất hẳn và không được gửi lên Sheet.');
      showDialog('Xóa lịch sử trên máy?', lines.join('\n\n'), buttons, { cancelable: true, onDismiss: () => resolve(null) });
    });

  const clearHistory = async () => {
    if (!session) return;
    const all = await listRecordsBySession(session.id);
    const synced = all.filter((r) => r.sync_status === 'synced').length;
    const unsynced = all.length - synced;
    if (all.length === 0) {
      toast.show('Lịch sử đang trống', 'info');
      return;
    }
    const choice = await askClear(synced, unsynced);
    if (!choice) return;
    if (choice === 'all') {
      const sure = await confirmAsync(
        'Xóa cả bản ghi chưa gửi?',
        `${unsynced} bản ghi chưa gửi sẽ mất hẳn, không thể khôi phục.`,
        'Xóa tất cả',
        'Giữ lại',
        true,
      );
      if (!sure) return;
    }
    try {
      const removed = await clearSessionHistory(session.id, choice === 'all');
      await load();
      toast.show(`Đã xóa ${removed} bản ghi khỏi máy`, 'success');
    } catch (error) {
      toast.show(userMessage(error), 'error');
    }
  };

  const header = (
    <View style={styles.header}>
      <Card>
        <AppText variant="heading">{session?.ten}</AppText>
        <AppText muted>
          {session ? `${formatDateVi(session.ngay)} · ${session.kho_quay} · Tab: ${session.tab || 'chưa chọn'}` : ''}
        </AppText>
        <AppText>{`${records.length} bản ghi${debounced ? ' (đã lọc)' : ''}`}</AppText>
        <Button
          title="Cập nhật tổng & kết luận trên Sheet"
          icon="document-text-outline"
          variant="secondary"
          compact
          loading={building}
          onPress={exportReport}
        />
        <Button title="Xóa lịch sử trên máy" icon="trash-outline" variant="ghost" compact onPress={clearHistory} />
      </Card>
      <Field
        value={search}
        onChangeText={setSearch}
        placeholder="Tìm theo mã hoặc tên sản phẩm"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
      />
    </View>
  );

  return (
    <FlatList
      style={{ backgroundColor: desktop ? colors.card : colors.background }}
      contentContainerStyle={[styles.list, desktop && styles.desktopList, { paddingBottom: SPACING.lg + tabInset }]}
      data={records}
      keyExtractor={(r) => r.id}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={header}
      refreshControl={<PullToRefresh refreshing={refreshing} onRefresh={onRefresh} />}
      ListEmptyComponent={
        <EmptyState
          icon="file-tray-outline"
          title={debounced ? 'Không có kết quả' : 'Chưa có bản ghi nào'}
          message={debounced ? 'Thử từ khóa khác.' : 'Quét một sản phẩm để bắt đầu kiểm kê.'}
        />
      }
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push({ pathname: '/record/[id]', params: { id: item.id } })}
          style={({ pressed }) => [
            styles.row,
            { backgroundColor: pressed ? colors.fill : colors.card },
            desktop ? { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border } : null,
          ]}>
          {imageExists(item.anh_local) ? (
            <Image source={{ uri: item.anh_local ?? undefined }} style={styles.thumb} contentFit="cover" />
          ) : (
            <View style={[styles.thumb, { backgroundColor: colors.cardAlt }]} />
          )}
          <View style={styles.flex}>
            <AppText style={styles.code} numberOfLines={1}>
              {item.product_code}
            </AppText>
            <AppText muted numberOfLines={1}>
              {item.ten_san_pham}
            </AppText>
            <AppText>
              {`${formatNumber(item.trong_luong_chi, 4)} chỉ · ${formatNumber(item.trong_luong_g, 3)} g · SL ${item.so_luong}`}
            </AppText>
            <View style={styles.badges}>
              <AppText variant="caption" muted>
                {formatTimeVi(item.thoi_gian)}
              </AppText>
              {hasQcFailure(item) ? <Badge tone="danger">Không đạt</Badge> : null}
              <Badge
                tone={item.sync_status === 'synced' ? 'success' : item.sync_status === 'failed' ? 'danger' : 'warning'}>
                {item.sync_status === 'synced' ? 'Đã gửi' : item.sync_status === 'failed' ? 'Lỗi gửi' : 'Chờ gửi'}
              </Badge>
            </View>
          </View>
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  list: { padding: SPACING.lg, gap: SPACING.md, flexGrow: 1 },
  desktopList: { width: '100%', maxWidth: DESKTOP_CONTENT_MAX, alignSelf: 'center', paddingHorizontal: SPACING.xl },
  header: { gap: SPACING.md, marginBottom: SPACING.sm },
  flex: { flex: 1, gap: 2 },
  row: {
    flexDirection: 'row',
    gap: SPACING.md,
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
  },
  thumb: { width: 64, height: 64, borderRadius: RADIUS.md },
  code: { fontWeight: '600', fontSize: 17 },
  badges: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, flexWrap: 'wrap', marginTop: 2 },
});
