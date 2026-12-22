import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useToast } from '@/components/Toast';
import { AppText, Chip, ChipRow, ListGroup, ListRow, Screen, Segmented } from '@/components/ui';
import { IMAGE_PRESETS } from '@/config/appConfig';
import { SPACING } from '@/config/theme';
import { UNIT_ORDER, UNITS, type WeightUnit } from '@/config/units';
import { clearLocalImage, listSyncedRecordsWithLocalImage } from '@/db/recordsRepo';
import { sheetsApi } from '@/services/api';
import { deleteImageFile } from '@/services/imageService';
import { useAuthStore } from '@/store/authStore';
import { selectCurrentSession, useSessionStore } from '@/store/sessionStore';
import { getApiConfig, useSettingsStore } from '@/store/settingsStore';
import { confirmAsync } from '@/utils/confirm';
import { formatDateVi } from '@/utils/date';
import { userMessage } from '@/utils/errors';

export default function SettingsScreen() {
  const toast = useToast();
  const s = useSettingsStore();
  const currentUser = useAuthStore((a) => a.currentUser);
  const currentEmail = useAuthStore((a) => a.currentEmail);
  const loginMethod = useAuthStore((a) => a.loginMethod);
  const logout = useAuthStore((a) => a.logout);
  const setEmployees = useAuthStore((a) => a.setEmployees);
  const sessions = useSessionStore((x) => x.sessions);
  const currentSession = useSessionStore(selectCurrentSession);
  const setCurrent = useSessionStore((x) => x.setCurrent);

  const [testing, setTesting] = useState(false);
  const [busy, setBusy] = useState(false);
  const apiConfig = getApiConfig();
  const apiReady = Boolean(apiConfig.url && apiConfig.token);

  const testConnection = async () => {
    setTesting(true);
    try {
      if (!apiReady) {
        toast.show('Thiếu SHEETS_API_URL hoặc SHEETS_API_TOKEN trong biến môi trường.', 'error');
        return;
      }
      const info = await sheetsApi.ping();
      toast.show(`Kết nối thành công (v${info.version})`, 'success');
    } catch (error) {
      toast.show(userMessage(error), 'error');
    } finally {
      setTesting(false);
    }
  };

  const refreshEmployees = async () => {
    setBusy(true);
    try {
      const result = await sheetsApi.getEmployees();
      setEmployees(result.employees, result.salt);
      toast.show(`Đã tải ${result.employees.length} nhân viên`, 'success');
    } catch (error) {
      toast.show(userMessage(error), 'error');
    } finally {
      setBusy(false);
    }
  };

  const toggleUnit = (unit: WeightUnit) => {
    const has = s.enabledUnits.includes(unit);
    const next = has ? s.enabledUnits.filter((u) => u !== unit) : [...s.enabledUnits, unit];
    if (next.length === 0) {
      toast.show('Cần bật ít nhất một đơn vị.', 'info');
      return;
    }
    s.setEnabledUnits(UNIT_ORDER.filter((u) => next.includes(u)));
  };

  const cleanImages = async () => {
    const records = await listSyncedRecordsWithLocalImage();
    if (records.length === 0) {
      toast.show('Không có ảnh nào cần dọn.', 'info');
      return;
    }
    const ok = await confirmAsync(
      'Dọn ảnh trên máy?',
      `Xóa ${records.length} ảnh đã được tải lên Google Drive khỏi bộ nhớ máy. Bản ghi vẫn giữ link ảnh.`,
      'Dọn ảnh',
      'Hủy',
      true,
    );
    if (!ok) return;
    for (const record of records) {
      deleteImageFile(record.anh_local);
      await clearLocalImage(record.id);
    }
    toast.show(`Đã dọn ${records.length} ảnh`, 'success');
  };

  const doLogout = async () => {
    const ok = await confirmAsync('Đăng xuất?', 'Dữ liệu chưa đồng bộ vẫn được giữ trên máy.', 'Đăng xuất', 'Hủy');
    if (ok) logout();
  };

  return (
    <Screen>
      <ListGroup
        header="Google Sheet"
        footer={
          apiReady
            ? 'URL và token lấy từ biến môi trường lúc build.'
            : 'Thiếu SHEETS_API_URL hoặc SHEETS_API_TOKEN. Điền vào .env rồi build lại.'
        }>
        <ListRow title="Trạng thái" value={apiReady ? 'Đã cấu hình' : 'Thiếu cấu hình'} />
        <ListRow title={testing ? 'Đang kiểm tra...' : 'Kiểm tra kết nối'} onPress={testing ? undefined : testConnection} />
      </ListGroup>

      <ListGroup header="Người kiểm kê">
        <ListRow
          title="Đang đăng nhập"
          subtitle={currentEmail ?? (loginMethod === 'google' ? 'Google' : undefined)}
          value={currentUser ?? '-'}
        />
        <ListRow title={busy ? 'Đang tải...' : 'Tải lại danh sách nhân viên'} onPress={busy ? undefined : refreshEmployees} />
        <ListRow title="Đăng xuất" destructive onPress={doLogout} />
      </ListGroup>

      <ListGroup header="Đợt kiểm kê">
        {sessions.map((session) => (
          <ListRow
            key={session.id}
            title={session.ten}
            subtitle={`${formatDateVi(session.ngay)} · ${session.kho_quay} · Tab: ${session.tab || 'chưa chọn'}`}
            selected={session.id === currentSession?.id}
            onPress={() => setCurrent(session.id)}
          />
        ))}
        {currentSession ? (
          <ListRow
            title="Sửa đợt đang chọn"
            chevron
            onPress={() => router.push({ pathname: '/session-form', params: { id: currentSession.id } })}
          />
        ) : null}
        <ListRow title="Tạo đợt kiểm kê mới" chevron onPress={() => router.push('/session-form')} />
      </ListGroup>

      <ListGroup
        header="Đơn vị trọng lượng"
        footer="Dùng khi đọc số từ ảnh mà không nhận ra đơn vị (cân mẫu hiển thị “TL” = lượng). 1 lượng = 10 chỉ = 37,5 g.">
        <View style={styles.inset}>
          <AppText>Đơn vị bật trong app</AppText>
          <ChipRow>
            {UNIT_ORDER.map((unit) => (
              <Chip key={unit} label={UNITS[unit].label} selected={s.enabledUnits.includes(unit)} onPress={() => toggleUnit(unit)} />
            ))}
          </ChipRow>
        </View>
        <View style={styles.inset}>
          <AppText>Đơn vị mặc định khi nhập</AppText>
          <Segmented
            value={s.defaultUnit}
            onChange={s.setDefaultUnit}
            options={s.enabledUnits.map((u) => ({ value: u, label: UNITS[u].label }))}
          />
        </View>
        <View style={styles.inset}>
          <AppText>Đơn vị hiển thị trên cân</AppText>
          <Segmented
            value={s.scaleDisplayUnit}
            onChange={s.setScaleDisplayUnit}
            options={UNIT_ORDER.map((u) => ({ value: u, label: UNITS[u].label }))}
          />
        </View>
        <View style={styles.inset}>
          <AppText>Tự đọc trọng lượng sau khi chụp</AppText>
          <Segmented
            value={s.autoOcr ? 'on' : 'off'}
            onChange={(v) => s.setAutoOcr(v === 'on')}
            options={[
              { value: 'on', label: 'Bật' },
              { value: 'off', label: 'Tắt' },
            ]}
          />
          <AppText variant="footnote" muted>
            Chụp xong, app gửi ảnh đọc số trên màn hình cân và điền sẵn trọng lượng. Luôn đối chiếu lại trước khi lưu.
          </AppText>
        </View>
      </ListGroup>

      <ListGroup header="Ảnh">
        <View style={styles.inset}>
          <Segmented
            value={s.imagePreset}
            onChange={s.setImagePreset}
            options={Object.values(IMAGE_PRESETS).map((p) => ({ value: p.key, label: p.label }))}
          />
        </View>
        <ListRow title="Dọn ảnh đã tải lên Drive" onPress={cleanImages} />
      </ListGroup>
    </Screen>
  );
}

const styles = StyleSheet.create({
  inset: { paddingHorizontal: SPACING.lg, paddingVertical: SPACING.md, gap: SPACING.sm },
});
