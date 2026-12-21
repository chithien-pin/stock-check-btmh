import { zodResolver } from '@hookform/resolvers/zod';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Linking, StyleSheet } from 'react-native';

import { QcFields } from '@/components/QcFields';
import { useToast } from '@/components/Toast';
import {
  AppText,
  Banner,
  Button,
  Card,
  Field,
  KeyValue,
  LoadingView,
  Screen,
  SectionTitle,
  Segmented,
} from '@/components/ui';
import { UNIT_ORDER, UNITS } from '@/config/units';
import { RADIUS } from '@/config/theme';
import { getRecord } from '@/db/recordsRepo';
import { deleteCountRecord, saveCountRecord } from '@/services/recordService';
import { imageExists } from '@/services/imageService';
import { useSettingsStore } from '@/store/settingsStore';
import type { CountRecord } from '@/types';
import { confirmAsync } from '@/utils/confirm';
import { countSchema, type CountFormValues } from '@/utils/countSchema';
import { formatDateTimeVi } from '@/utils/date';
import { userMessage } from '@/utils/errors';
import { describeWeight, formatNumber, normalizeWeight, parseDecimal } from '@/utils/weight';
import { checkWeight, hasBlockingIssue } from '@/utils/weightChecks';
import { showDialog } from '@/utils/dialog';

function toFormValues(record: CountRecord): CountFormValues {
  return {
    weight: formatNumber(record.gia_tri_nhap, UNITS[record.don_vi].decimals),
    unit: record.don_vi,
    quantity: String(record.so_luong),
    dau_dong: record.dau_dong,
    tem_vi: record.tem_vi,
    mau_ma: record.mau_ma,
    ngoai_quan: record.ngoai_quan,
    chi_tiet: record.chi_tiet_khong_dat,
    ghi_chu: record.ghi_chu,
  };
}

export default function RecordDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const enabledUnits = useSettingsStore((s) => s.enabledUnits);
  const [record, setRecord] = useState<CountRecord | null | undefined>(undefined);
  const [saving, setSaving] = useState(false);

  const { control, handleSubmit, watch, reset } = useForm<CountFormValues>({
    resolver: zodResolver(countSchema),
  });

  useEffect(() => {
    if (!id) return;
    getRecord(id).then((r) => {
      setRecord(r);
      if (r) reset(toFormValues(r));
    });
  }, [id, reset]);

  const weightText = watch('weight');
  const unit = watch('unit');
  const qcValues = watch(['dau_dong', 'tem_vi', 'mau_ma', 'ngoai_quan']);
  const parsed = parseDecimal(weightText ?? '');

  const unitOptions = useMemo(() => {
    const set = new Set([...enabledUnits, ...(record ? [record.don_vi] : [])]);
    return UNIT_ORDER.filter((u) => set.has(u)).map((u) => ({ value: u, label: UNITS[u].label }));
  }, [enabledUnits, record]);

  if (record === undefined) return <LoadingView />;
  if (record === null) {
    return (
      <Screen>
        <Banner tone="warning" icon="alert-circle-outline">
          Không tìm thấy bản ghi (có thể đã bị xóa).
        </Banner>
        <Button title="Quay lại" onPress={() => router.back()} />
      </Screen>
    );
  }

  const save = handleSubmit(async (values) => {
    const value = parseDecimal(values.weight);
    if (value == null) return;
    const issues = checkWeight({ value, unit: values.unit });
    if (hasBlockingIssue(issues)) return;
    const warnings = issues.filter((i) => i.severity === 'warn');
    if (warnings.length > 0) {
      const ok = await confirmAsync('Số liệu bất thường', warnings.map((w) => `• ${w.message}`).join('\n'), 'Vẫn lưu');
      if (!ok) return;
    }
    setSaving(true);
    try {
      const normalized = normalizeWeight(value, values.unit);
      const weightChanged = normalized.chi !== record.trong_luong_chi || values.unit !== record.don_vi;
      await saveCountRecord({
        ...record,
        trong_luong_chi: normalized.chi,
        trong_luong_g: normalized.gram,
        don_vi: values.unit,
        gia_tri_nhap: value,
        so_luong: Number(values.quantity),
        dau_dong: values.dau_dong,
        tem_vi: values.tem_vi,
        mau_ma: values.mau_ma,
        ngoai_quan: values.ngoai_quan,
        chi_tiet_khong_dat: values.chi_tiet,
        ghi_chu: values.ghi_chu,
        nguon_trong_luong: weightChanged ? 'tay' : record.nguon_trong_luong,
      });
      toast.show('Đã cập nhật bản ghi', 'success');
      router.back();
    } catch (error) {
      showDialog('Không lưu được', userMessage(error));
    } finally {
      setSaving(false);
    }
  });

  const resend = async () => {
    const append = record.allow_append
      ? true
      : await confirmAsync(
          'Gửi lại bản ghi',
          `Nếu mã ${record.product_code} không có trong danh sách của tab "${record.tab}", có thêm dòng mới vào cuối bảng không?`,
          'Cho phép thêm dòng',
          'Chỉ ghi vào dòng có sẵn',
        );
    try {
      await saveCountRecord({ ...record, allow_append: append });
      toast.show('Đã đưa vào hàng đợi gửi lại', 'info');
      router.back();
    } catch (error) {
      showDialog('Không gửi lại được', userMessage(error));
    }
  };

  const remove = async () => {
    const ok = await confirmAsync(
      'Xóa bản ghi?',
      `${record.product_code} · ${formatNumber(record.trong_luong_chi, 4)} chỉ\nBản ghi cũng sẽ bị xóa khỏi Google Sheet.`,
      'Xóa',
      'Giữ lại',
      true,
    );
    if (!ok) return;
    try {
      await deleteCountRecord(record);
      toast.show('Đã xóa bản ghi', 'success');
      router.back();
    } catch (error) {
      showDialog('Không xóa được', userMessage(error));
    }
  };

  return (
    <Screen footer={<Button title="Lưu thay đổi" icon="save-outline" loading={saving} onPress={save} />}>
      <Card>
        <AppText variant="heading" selectable>
          {record.ten_san_pham}
        </AppText>
        <KeyValue label="Mã" value={record.product_code} />
        <KeyValue label="Nhóm hàng" value={record.nhom_hang} />
        <KeyValue label="Tab Sheet" value={record.tab} />
        <KeyValue label="Thời gian" value={formatDateTimeVi(record.thoi_gian)} />
        <KeyValue label="Người kiểm" value={record.nguoi_kiem} />
        <KeyValue label="Thiết bị" value={record.thiet_bi} />
        <KeyValue label="Nguồn số cân" value={record.nguon_trong_luong === 'ocr' ? 'Đọc từ ảnh' : 'Nhập tay'} />
      </Card>

      {record.sync_status === 'failed' ? (
        <Banner tone="danger" icon="cloud-offline-outline">
          Bản ghi chưa gửi được lên Sheet.
        </Banner>
      ) : null}
      {record.sync_status === 'failed' ? <Button title="Gửi lại" icon="refresh-outline" onPress={resend} /> : null}

      {imageExists(record.anh_local) ? (
        <Image source={{ uri: record.anh_local ?? undefined }} style={styles.photo} contentFit="cover" />
      ) : record.anh_url ? (
        <Button
          title="Mở ảnh trên Google Drive"
          icon="image-outline"
          variant="secondary"
          onPress={() => void Linking.openURL(record.anh_url ?? '')}
        />
      ) : null}

      <SectionTitle>Trọng lượng</SectionTitle>
      <Card>
        <Controller
          control={control}
          name="weight"
          render={({ field, fieldState }) => (
            <Field
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              keyboardType="decimal-pad"
              error={fieldState.error?.message}
              style={styles.weightInput}
            />
          )}
        />
        <Controller
          control={control}
          name="unit"
          render={({ field }) => <Segmented options={unitOptions} value={field.value} onChange={field.onChange} />}
        />
        {parsed != null && parsed > 0 ? <AppText muted>{describeWeight(parsed, unit)}</AppText> : null}
        <Controller
          control={control}
          name="quantity"
          render={({ field, fieldState }) => (
            <Field
              label="Số lượng"
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              keyboardType="number-pad"
              error={fieldState.error?.message}
            />
          )}
        />
      </Card>

      <SectionTitle>Đánh giá chất lượng</SectionTitle>
      <Card>
        <QcFields control={control} values={qcValues} />
      </Card>

      <Controller
        control={control}
        name="ghi_chu"
        render={({ field }) => (
          <Field label="Ghi chú" value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} multiline />
        )}
      />

      <Button title="Xóa bản ghi" icon="trash-outline" variant="danger" onPress={remove} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  photo: { width: '100%', aspectRatio: 3 / 4, borderRadius: RADIUS.lg },
  weightInput: { fontSize: 28, fontWeight: '700', minHeight: 68 },
});
