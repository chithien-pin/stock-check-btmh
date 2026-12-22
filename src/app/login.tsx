import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { GoogleLoginButton } from '@/components/GoogleLoginButton';
import { GoogleLogo } from '@/components/GoogleLogo';
import { AppText, Banner, Button, Field, LargeTitle, ListGroup, ListRow, Screen } from '@/components/ui';
import { isGoogleLoginConfigured } from '@/config/env';
import { sheetsApi } from '@/services/api';
import { hashPin } from '@/services/auth';
import { useAuthStore } from '@/store/authStore';
import { getApiConfig, useSettingsStore } from '@/store/settingsStore';
import { userMessage } from '@/utils/errors';

export default function LoginScreen() {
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
  const googleReady = isGoogleLoginConfigured();
  const onGoogleError = useCallback((message: string) => setError(message || null), []);

  const hasEmployees = employees.length > 0;

  const refreshEmployees = useCallback(async () => {
    const { url, token } = getApiConfig();
    if (!url || !token) {
      setListError('Thiếu SHEETS_API_URL hoặc SHEETS_API_TOKEN trong biến môi trường.');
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
    login(name, { method: 'pin' });
  };

  return (
    <Screen
      edges={['top', 'left', 'right', 'bottom']}
      footer={<Button title="Đăng nhập" loading={busy} onPress={submit} />}>
      <LargeTitle subtitle="Bảo Tín Mạnh Hải · Vàng bạc đá quý">Kiểm kê hàng hóa</LargeTitle>

      {googleReady ? (
        <GoogleLoginButton disabled={busy} onError={onGoogleError} />
      ) : (
        <Banner tone="info" leading={<GoogleLogo />}>
          Chưa cấu hình GOOGLE_WEB_CLIENT_ID. Vẫn đăng nhập được bằng tên và PIN.
        </Banner>
      )}

      {error ? <AppText tone="danger">{error}</AppText> : null}

      <AppText variant="footnote" muted style={styles.or}>
        hoặc đăng nhập bằng tên nhân viên
      </AppText>

      {hasEmployees ? (
        <ListGroup header="Chọn nhân viên">
          {employees.map((employee) => (
            <ListRow
              key={employee.ten}
              title={employee.ten}
              selected={employee.ten === selected}
              onPress={() => {
                setSelected(employee.ten);
                setPin('');
                setError(null);
              }}
            />
          ))}
        </ListGroup>
      ) : (
        <View style={styles.block}>
          <Banner tone="info" icon="information-circle-outline">
            Chưa có danh sách nhân viên (tab NhanVien trong Sheet). Nhập tên để tiếp tục, không cần PIN.
          </Banner>
          <Field
            label="Tên của bạn"
            value={manualName}
            onChangeText={setManualName}
            autoCapitalize="words"
            onSubmitEditing={submit}
          />
        </View>
      )}

      {hasEmployees && employees.find((e) => e.ten === selected)?.pin_hash ? (
        <Field
          label="PIN"
          value={pin}
          onChangeText={setPin}
          keyboardType="number-pad"
          secureTextEntry
          maxLength={8}
          onSubmitEditing={submit}
        />
      ) : null}

      {listError ? (
        <Banner tone="warning" icon="cloud-offline-outline">{`${listError} Đang dùng danh sách đã lưu trên máy (nếu có).`}</Banner>
      ) : null}

      <Button
        title={loadingList ? 'Đang tải danh sách...' : 'Làm mới danh sách nhân viên'}
        variant="secondary"
        compact
        loading={loadingList}
        onPress={refreshEmployees}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  block: { gap: 12 },
  or: { textAlign: 'center' },
});
