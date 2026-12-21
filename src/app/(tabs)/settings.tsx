import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { useToast } from '@/components/Toast';
import { AppText, Button, Card, Chip, ChipRow, Field, Screen, SectionTitle, Segmented } from '@/components/ui';
import { IMAGE_PRESETS } from '@/config/appConfig';
import { RADIUS, SPACING } from '@/config/theme';
import { UNIT_ORDER, UNITS, type WeightUnit } from '@/config/units';
import { clearLocalImage, listSyncedRecordsWithLocalImage } from '@/db/recordsRepo';
import { useColors } from '@/hooks/useColors';
import { sheetsApi } from '@/services/api';
import { deleteImageFile } from '@/services/imageService';
import { buildSetupLink } from '@/services/webPlatform';
import { useAuthStore } from '@/store/authStore';
import { selectCurrentSession, useSessionStore } from '@/store/sessionStore';
import { getApiConfig, useSettingsStore, type ThemeMode } from '@/store/settingsStore';
import { confirmAsync } from '@/utils/confirm';
import { formatDateVi } from '@/utils/date';
import { userMessage } from '@/utils/errors';

const THEME_OPTIONS: { value: ThemeMode; label: string }[] = [
  { value: 'system', label: 'Theo máy' },
  { value: 'light', label: 'Sáng' },
  { value: 'dark', label: 'Tối' },
];

export default function SettingsScreen() {
  const colors = useColors();
  const toast = useToast();
  const s = useSettingsStore();
  const currentUser = useAuthStore((a) => a.currentUser);
  const logout = useAuthStore((a) => a.logout);
  const setEmployees = useAuthStore((a) => a.setEmployees);
  const sessions = useSessionStore((x) => x.sessions);
  const currentSession = useSessionStore(selectCurrentSession);
  const setCurrent = useSessionStore((x) => x.setCurrent);

  const [urlDraft, setUrlDraft] = useState(s.apiUrl || getApiConfig().url);
  const [tokenDraft, setTokenDraft] = useState(s.apiToken);
  const [testing, setTesting] = useState(false);
  const [busy, setBusy] = useState(false);

  const testConnection = async () => {
    setTesting(true);
    try {
      s.setApiUrl(urlDraft);
      await s.setApiToken(tokenDraft);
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

  const copySetupLink = async () => {
    const { url, token } = getApiConfig();
    if (!url || !token) {
      toast.show('Hãy lưu URL và token trước.', 'info');
      return;
    }
    const ok = await confirmAsync(
      'Tạo link cài đặt?',
      'Link chứa cả token truy cập Sheet. Chỉ gửi cho nhân viên qua kênh nội bộ (Zalo nhóm kín, email công ty). Ai có link đều ghi được vào Sheet cho tới khi bạn đổi API_TOKEN.',
      'Sao chép link',
      'Hủy',
    );
    const link = ok ? buildSetupLink(url, token) : null;
    if (!link) return;
    try {
      await globalThis.navigator.clipboard.writeText(link);
      toast.show('Đã sao chép link cài đặt', 'success');
    } catch {
      toast.show('Trình duyệt không cho sao chép tự động.', 'error');
    }
  };

  const doLogout = async () => {
    const ok = await confirmAsync('Đăng xuất?', 'Dữ liệu chưa đồng bộ vẫn được giữ trên máy.', 'Đăng xuất', 'Hủy');
    if (ok) logout();
  };

  return (
    <Screen>
      <SectionTitle>Kết nối Google Sheet</SectionTitle>
      <Card>
        <Field
          label="URL Web App (kết thúc bằng /exec)"
          value={urlDraft}
          onChangeText={setUrlDraft}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
        />
        <Field
          label="Token"
          value={tokenDraft}
          onChangeText={setTokenDraft}
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry
          placeholder={getApiConfig().token && !tokenDraft ? 'Đang dùng token từ .env' : ''}
        />
        <Button title="Lưu và kiểm tra kết nối" icon="flash-outline" loading={testing} onPress={testConnection} />
        {Platform.OS === 'web' ? (
          <>
            <Button title="Sao chép link cài đặt cho máy khác" icon="link-outline" variant="secondary" onPress={copySetupLink} />
            <AppText variant="caption" muted>
              Máy khác mở link này là có sẵn URL và token, không phải nhập tay. Token được lưu trong trình duyệt của máy đó.
            </AppText>
          </>
        ) : null}
      </Card>

      <SectionTitle>Người kiểm kê</SectionTitle>
      <Card>
        <AppText>{`Đang đăng nhập: ${currentUser ?? '-'}`}</AppText>
        <View style={styles.actions}>
          <Button
            title="Tải lại danh sách NV"
            variant="secondary"
            compact
            icon="refresh-outline"
            loading={busy}
            style={styles.flex}
            onPress={refreshEmployees}
          />
          <Button title="Đăng xuất" variant="secondary" compact icon="log-out-outline" style={styles.flex} onPress={doLogout} />
        </View>
      </Card>

      <SectionTitle>Đợt kiểm kê</SectionTitle>
      <Card>
        {sessions.map((session) => {
          const active = session.id === currentSession?.id;
          return (
            <Pressable
              key={session.id}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              onPress={() => setCurrent(session.id)}
              style={[
                styles.session,
                { borderColor: active ? colors.primary : colors.border, backgroundColor: active ? colors.cardAlt : colors.card },
              ]}>
              <AppText style={styles.bold}>{session.ten}</AppText>
              <AppText variant="caption" muted>{`${formatDateVi(session.ngay)} · ${session.kho_quay} · Tab: ${session.tab || 'chưa chọn'}`}</AppText>
            </Pressable>
          );
        })}
        {currentSession ? (
          <Button
            title="Sửa đợt đang chọn (tên, tab Sheet)"
            icon="create-outline"
            variant="secondary"
            onPress={() => router.push({ pathname: '/session-form', params: { id: currentSession.id } })}
          />
        ) : null}
        <Button title="Tạo đợt kiểm kê mới" icon="add-circle-outline" variant="secondary" onPress={() => router.push('/session-form')} />
      </Card>

      <SectionTitle>Đơn vị trọng lượng</SectionTitle>
      <Card>
        <AppText style={styles.bold}>Đơn vị bật trong app</AppText>
        <ChipRow>
          {UNIT_ORDER.map((unit) => (
            <Chip key={unit} label={UNITS[unit].label} selected={s.enabledUnits.includes(unit)} onPress={() => toggleUnit(unit)} />
          ))}
        </ChipRow>
        <AppText style={styles.bold}>Đơn vị mặc định khi nhập</AppText>
        <Segmented
          value={s.defaultUnit}
          onChange={s.setDefaultUnit}
          options={s.enabledUnits.map((u) => ({ value: u, label: UNITS[u].label }))}
        />
        <AppText style={styles.bold}>Đơn vị hiển thị trên cân</AppText>
        <Segmented
          value={s.scaleDisplayUnit}
          onChange={s.setScaleDisplayUnit}
          options={UNIT_ORDER.map((u) => ({ value: u, label: UNITS[u].label }))}
        />
        <AppText variant="caption" muted>
          Dùng khi đọc số từ ảnh mà không nhận ra đơn vị (cân mẫu hiển thị “TL” = lượng). 1 lượng = 10 chỉ = 37,5 g.
        </AppText>
        <AppText style={styles.bold}>Tự đọc trọng lượng sau khi chụp</AppText>
        <Segmented
          value={s.autoOcr ? 'on' : 'off'}
          onChange={(v) => s.setAutoOcr(v === 'on')}
          options={[
            { value: 'on', label: 'Bật' },
            { value: 'off', label: 'Tắt' },
          ]}
        />
        <AppText variant="caption" muted>
          Chụp xong, app gửi ảnh đọc số trên màn hình cân và điền sẵn trọng lượng (cần mạng và GEMINI_API_KEY trên Apps Script). Luôn đối chiếu lại trước khi lưu.
        </AppText>
      </Card>

      <SectionTitle>Ảnh</SectionTitle>
      <Card>
        <Segmented
          value={s.imagePreset}
          onChange={s.setImagePreset}
          options={Object.values(IMAGE_PRESETS).map((p) => ({ value: p.key, label: p.label }))}
        />
        <Button title="Dọn ảnh đã tải lên Drive" icon="trash-outline" variant="secondary" compact onPress={cleanImages} />
      </Card>

      <SectionTitle>Giao diện</SectionTitle>
      <Card>
        <Segmented value={s.themeMode} onChange={s.setThemeMode} options={THEME_OPTIONS} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', gap: SPACING.sm },
  flex: { flex: 1 },
  bold: { fontWeight: '700' },
  session: {
    borderWidth: 1.5,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    minHeight: 56,
    justifyContent: 'center',
  },
});
