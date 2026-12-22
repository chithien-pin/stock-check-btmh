import { zodResolver } from '@hookform/resolvers/zod';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';

import { AppText, Banner, Button, Chip, ChipRow, Field, Screen, SectionTitle } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { DEFAULTS } from '@/config/appConfig';
import { sheetsApi } from '@/services/api';
import { retargetSessionTab } from '@/services/outboxOps';
import type { SheetTab } from '@/services/sheetsApi';
import { refreshSyncCounts, triggerSync } from '@/services/syncRuntime';
import { useSessionStore } from '@/store/sessionStore';
import { formatDateVi, localDateString } from '@/utils/date';
import { userMessage } from '@/utils/errors';

const schema = z.object({
  ten: z.string().trim().min(2, 'Nhập tên đợt (ít nhất 2 ký tự)'),
  ngay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Định dạng ngày: YYYY-MM-DD (ví dụ 2026-12-20)'),
  kho_quay: z.string().trim().min(1, 'Nhập kho hoặc quầy kiểm kê'),
  tab: z.string().trim().min(1, 'Chọn hoặc nhập tên tab biên bản trên Google Sheet'),
});

type FormValues = z.infer<typeof schema>;

export default function SessionFormScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const toast = useToast();
  const createSession = useSessionStore((s) => s.createSession);
  const updateSession = useSessionStore((s) => s.updateSession);
  const hasSession = useSessionStore((s) => s.sessions.length > 0);
  const editing = useSessionStore((s) => s.sessions.find((x) => x.id === params.id) ?? null);

  const [tabs, setTabs] = useState<SheetTab[] | null>(null);
  const [tabsError, setTabsError] = useState<string | null>(null);
  const [loadingTabs, setLoadingTabs] = useState(false);

  const today = localDateString();
  const { control, handleSubmit, setValue, watch } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      ten: editing?.ten ?? `Kiểm kê ${formatDateVi(today)}`,
      ngay: editing?.ngay ?? today,
      kho_quay: editing?.kho_quay ?? DEFAULTS.khoQuay,
      tab: editing?.tab ?? '',
    },
  });
  const selectedTab = watch('tab');

  const loadTabs = useCallback(async () => {
    setLoadingTabs(true);
    setTabsError(null);
    try {
      const result = await sheetsApi.listTabs();
      setTabs(result.tabs);
      const templates = result.tabs.filter((t) => t.template);
      // Chỉ có một tab đúng mẫu: chọn sẵn.
      if (templates.length === 1 && !useSessionStore.getState().sessions.find((x) => x.id === params.id)?.tab) {
        setValue('tab', templates[0].name, { shouldValidate: true });
      }
    } catch (error) {
      setTabsError(userMessage(error));
    } finally {
      setLoadingTabs(false);
    }
  }, [params.id, setValue]);

  useEffect(() => {
    void loadTabs();
  }, [loadTabs]);

  const submit = handleSubmit(async (values) => {
    if (editing) {
      const oldTab = editing.tab;
      updateSession(editing.id, values);
      const moved = await retargetSessionTab(editing.id, oldTab, values.tab.trim());
      toast.show(
        moved > 0 ? `Đã cập nhật đợt. ${moved} mục chờ gửi chuyển sang tab "${values.tab.trim()}".` : 'Đã cập nhật đợt kiểm kê',
        'success',
      );
      if (moved > 0) {
        await refreshSyncCounts();
        void triggerSync();
      }
    } else {
      createSession(values);
      toast.show('Đã tạo đợt kiểm kê', 'success');
    }
    if (router.canGoBack()) router.back();
    else router.replace('/');
  });

  const selectedInfo = tabs?.find((t) => t.name === selectedTab);

  return (
    <Screen
      footer={
        <Button
          title={editing ? 'Lưu đợt kiểm kê' : 'Tạo đợt và bắt đầu'}
          icon="checkmark-circle-outline"
          onPress={submit}
        />
      }>
      <Stack.Screen
        options={{ title: editing ? 'Sửa đợt kiểm kê' : hasSession ? 'Đợt kiểm kê mới' : 'Tạo đợt kiểm kê đầu tiên' }}
      />
      <Controller
        control={control}
        name="ten"
        render={({ field, fieldState }) => (
          <Field
            label="Tên đợt"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
            autoCapitalize="sentences"
          />
        )}
      />
      <Controller
        control={control}
        name="ngay"
        render={({ field, fieldState }) => (
          <Field
            label="Ngày kiểm kê (YYYY-MM-DD)"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
            keyboardType="numbers-and-punctuation"
          />
        )}
      />
      <Controller
        control={control}
        name="kho_quay"
        render={({ field, fieldState }) => (
          <Field
            label="Kho / quầy"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
            hint="Ví dụ: MH045 Vincom Grand Park Thủ Đức"
          />
        )}
      />

      <SectionTitle>Tab biên bản trên Google Sheet</SectionTitle>
      <AppText muted>
        Kết quả kiểm kê được ghi thẳng vào tab này: tìm dòng theo Mã hàng rồi điền Thực tế, Đạt/Không đạt và Chi
        tiết.
      </AppText>
      {tabs ? (
        <ChipRow>
          {tabs.map((tab) => (
            <Chip
              key={tab.name}
              label={tab.template ? tab.name : `${tab.name} (không đúng mẫu)`}
              selected={tab.name === selectedTab}
              onPress={() => setValue('tab', tab.name, { shouldValidate: true })}
            />
          ))}
        </ChipRow>
      ) : null}
      {tabsError ? (
        <Banner tone="warning" icon="cloud-offline-outline">
          {`Không tải được danh sách tab: ${tabsError} Bạn vẫn có thể nhập tên tab.`}
        </Banner>
      ) : null}
      {selectedInfo && !selectedInfo.template ? (
        <Banner tone="warning" icon="alert-circle-outline">
          Tab này không có hàng tiêu đề &quot;STT&quot; ở cột A nên app không ghi vào được.
        </Banner>
      ) : null}
      <Controller
        control={control}
        name="tab"
        render={({ field, fieldState }) => (
          <Field
            label="Tên tab"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="BIEN_BAN_KIEM_KE"
          />
        )}
      />
      <Button
        title="Tải lại danh sách tab"
        icon="refresh-outline"
        variant="ghost"
        compact
        loading={loadingTabs}
        onPress={loadTabs}
      />
    </Screen>
  );
}
