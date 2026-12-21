import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Banner, Button, Card, Field, Screen } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { SPACING } from '@/config/theme';
import { useColors } from '@/hooks/useColors';
import { sheetsApi } from '@/services/api';
import { hashPin } from '@/services/auth';
import { useAuthStore } from '@/store/authStore';
import { getApiConfig, useSettingsStore } from '@/store/settingsStore';
import { userMessage } from '@/utils/errors';

export default function LoginScreen() {
  const colors = useColors();
  const toast = useToast();
  const employees = useAuthStore((s) => s.employees);
  const salt = useAuthStore((s) => s.salt);
  const setEmployees = useAuthStore((s) => s.setEmployees);
  const login = useAuthStore((s) => s.login);
  const setInspectorName = useSettingsStore((s) => s.setInspectorName);
  const lastName = useSettingsStore((s) => s.inspectorName);

  const [selected, setSelected] = useState<string>(lastName);
  const [manualName, setManualName] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showConfig, setShowConfig] = useState(false);

  const apiUrl = useSettingsStore((s) => s.apiUrl);
  const apiToken = useSettingsStore((s) => s.apiToken);
  const setApiUrl = useSettingsStore((s) => s.setApiUrl);
  const setApiToken = useSettingsStore((s) => s.setApiToken);
  const [urlDraft, setUrlDraft] = useState(apiUrl || getApiConfig().url);
  const [tokenDraft, setTokenDraft] = useState(apiToken);
  const [testing, setTesting] = useState(false);

  const hasEmployees = employees.length > 0;

  const refreshEmployees = useCallback(async () => {
    const { url, token } = getApiConfig();
    if (!url || !token) {
      setListError('Chưa cấu hình kết nối Apps Script.');
      return;
    }
    setLoadingList(true);
    setListError(null);
    try {
      const result = await sheetsApi.getEmployees();
      setEmployees(result.employees, result.salt);
    } catch (e) {
      setListError(userMessage(e));
    } finally {
      setLoadingList(false);
    }
  }, [setEmployees]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- tải dữ liệu khi mở màn hình
    void refreshEmployees();
  }, [refreshEmployees]);

  const saveConfig = async () => {
    setApiUrl(urlDraft);
    await setApiToken(tokenDraft);
  };

  const testConnection = async () => {
    setTesting(true);
    try {
      await saveConfig();
      const info = await sheetsApi.ping();
      toast.show(`Kết nối thành công (v${info.version})`, 'success');
      await refreshEmployees();
    } catch (e) {
      toast.show(userMessage(e), 'error');
    } finally {
      setTesting(false);
    }
  };

  const submit = async () => {
    setError(null);
    const name = (hasEmployees ? selected : manualName).trim();
    if (!name) {
      setError(hasEmployees ? 'Hãy chọn tên của bạn.' : 'Hãy nhập tên của bạn.');
      return;
    }
    if (hasEmployees) {
      const employee = employees.find((e) => e.ten === name);
      if (!employee) {
        setError('Không tìm thấy nhân viên.');
        return;
      }
      if (employee.pin_hash) {
        if (!pin) {
          setError('Nhập PIN.');
          return;
        }
        setBusy(true);
        try {
          const hash = await hashPin(salt, employee.ten, pin);
          if (hash.toLowerCase() !== employee.pin_hash.toLowerCase()) {
            setError('PIN không đúng.');
            setPin('');
            return;
          }
        } finally {
          setBusy(false);
        }
      }
    }
    setInspectorName(name);
    login(name);
  };

  return (
    <Screen
      edges={['top', 'left', 'right', 'bottom']}
      footer={<Button title="Đăng nhập" icon="log-in-outline" loading={busy} onPress={submit} />}>
      <View style={styles.header}>
        <AppText variant="title">Kiểm kê hàng hóa</AppText>
        <AppText muted>Bảo Tín Mạnh Hải · Vàng bạc đá quý</AppText>
      </View>

      {hasEmployees ? (
        <Card>
          <AppText variant="heading">Chọn nhân viên</AppText>
          <View style={styles.names}>
            {employees.map((employee) => {
              const active = employee.ten === selected;
              return (
                <Pressable
                  key={employee.ten}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    setSelected(employee.ten);
                    setPin('');
                    setError(null);
                  }}
                  style={[
                    styles.name,
                    {
                      backgroundColor: active ? colors.primary : colors.cardAlt,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}>
                  <AppText style={{ color: active ? colors.onPrimary : colors.text, fontWeight: '700' }}>
                    {employee.ten}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
          {employees.find((e) => e.ten === selected)?.pin_hash ? (
            <Field
              label="PIN"
              value={pin}
              onChangeText={setPin}
              keyboardType="number-pad"
              secureTextEntry
              maxLength={8}
              onSubmitEditing={submit}
              error={error ?? undefined}
            />
          ) : error ? (
            <AppText tone="danger">{error}</AppText>
          ) : null}
        </Card>
      ) : (
        <Card>
          <AppText variant="heading">Tên người kiểm kê</AppText>
          <Banner tone="info" icon="information-circle-outline">
            Chưa có danh sách nhân viên (tab NhanVien trong Sheet). Nhập tên để tiếp tục, không cần PIN.
          </Banner>
          <Field
            label="Tên của bạn"
            value={manualName}
            onChangeText={setManualName}
            autoCapitalize="words"
            onSubmitEditing={submit}
            error={error ?? undefined}
          />
        </Card>
      )}

      {listError ? <Banner tone="warning" icon="cloud-offline-outline">{`${listError} Đang dùng danh sách đã lưu trên máy (nếu có).`}</Banner> : null}

      <Button
        title={loadingList ? 'Đang tải danh sách...' : 'Làm mới danh sách nhân viên'}
        variant="secondary"
        compact
        icon="refresh-outline"
        loading={loadingList}
        onPress={refreshEmployees}
      />

      <Button
        title={showConfig ? 'Ẩn cấu hình kết nối' : 'Cấu hình kết nối Apps Script'}
        variant="ghost"
        compact
        onPress={() => setShowConfig((v) => !v)}
      />
      {showConfig ? (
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
            placeholder={getApiConfig().token ? 'Đang dùng token từ .env' : ''}
          />
          <Button title="Lưu và kiểm tra kết nối" icon="flash-outline" loading={testing} onPress={testConnection} />
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: SPACING.xs, marginBottom: SPACING.sm, marginTop: SPACING.xl },
  names: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  name: {
    minHeight: 52,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: SPACING.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
