import { zodResolver } from '@hookform/resolvers/zod';
import * as Device from 'expo-device';
import { Image } from 'expo-image';
import { Stack, router } from 'expo-router';
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Platform, StyleSheet, View } from 'react-native';

import {
  AppText,
  Banner,
  Button,
  Card,
  Field,
  IconButton,
  KeyValue,
  Row,
  Screen,
  SectionTitle,
  Segmented,
} from '@/components/ui';
import { QcFields } from '@/components/QcFields';
import { useToast } from '@/components/Toast';
import { UNITS, type WeightUnit } from '@/config/units';
import { DEFAULTS, REQUIRE_PHOTO } from '@/config/appConfig';
import { RADIUS, SPACING } from '@/config/theme';
import { getRecord } from '@/db/recordsRepo';
import { sheetsApi } from '@/services/api';
import { deleteImageFile, promoteImage, readImageBase64 } from '@/services/imageService';
import { saveCountRecord } from '@/services/recordService';
import { useAuthStore } from '@/store/authStore';
import { useDraftStore } from '@/store/draftStore';
import { useSyncStore } from '@/store/syncStore';
import { selectCurrentSession, useSessionStore } from '@/store/sessionStore';
import { getApiConfig, useSettingsStore } from '@/store/settingsStore';
import { PRODUCT_TYPE_LABEL, type CountRecord } from '@/types';
import { confirmAsync } from '@/utils/confirm';
import { ApiError, userMessage } from '@/utils/errors';
import { countSchema, type CountFormValues } from '@/utils/countSchema';
import { describeWeight, formatNumber, normalizeWeight, parseDecimal } from '@/utils/weight';
import { checkWeight, hasBlockingIssue } from '@/utils/weightChecks';
import { showDialog } from '@/utils/dialog';

export default function CountScreen() {
  const toast = useToast();
  const product = useDraftStore((s) => s.product);
  const recordId = useDraftStore((s) => s.recordId);
  const existing = useDraftStore((s) => s.existing);
  const allowAppend = useDraftStore((s) => s.allowAppend);
  const rowHint = useDraftStore((s) => s.rowHint);
  const photoUri = useDraftStore((s) => s.photoUri);

  const defaultUnit = useSettingsStore((s) => s.defaultUnit);
  const enabledUnits = useSettingsStore((s) => s.enabledUnits);
  const scaleDisplayUnit = useSettingsStore((s) => s.scaleDisplayUnit);
  const autoOcr = useSettingsStore((s) => s.autoOcr);
  const inspector = useAuthStore((s) => s.currentUser) ?? '';
  const session = useSessionStore(selectCurrentSession);

  const [ocr, setOcr] = useState<{ display: string } | null>(null);
  const [ocrBusy, setOcrBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const savedRef = useRef(false);
  const ocrPhotoRef = useRef<string | null>(null);

  const { control, handleSubmit, watch, setValue, getValues } = useForm<CountFormValues>({
    resolver: zodResolver(countSchema),
    defaultValues: {
      weight: '',
      unit: defaultUnit,
      quantity: '1',
      dau_dong: 'dat',
      tem_vi: 'dat',
      mau_ma: 'dat',
      ngoai_quan: 'dat',
      chi_tiet: '',
      ghi_chu: '',
    },
  });

  // Dọn ảnh nháp nếu người dùng thoát mà không lưu.
  useEffect(
    () => () => {
      if (!savedRef.current) {
        deleteImageFile(useDraftStore.getState().photoUri);
        useDraftStore.getState().reset();
      }
    },
    [],
  );

  const weightText = watch('weight');
  const unit = watch('unit');
  const quantity = watch('quantity');
  const qcValues = watch(['dau_dong', 'tem_vi', 'mau_ma', 'ngoai_quan']);

  const parsed = parseDecimal(weightText);
  const issues = useMemo(
    () => (parsed != null && parsed > 0 ? checkWeight({ value: parsed, unit, expectedChi: product?.kl_so_sach_chi }) : []),
    [parsed, unit, product?.kl_so_sach_chi],
  );

  const unitOptions = useMemo(
    () => enabledUnits.map((u) => ({ value: u, label: UNITS[u].label })),
    [enabledUnits],
  );

  const runOcr = async (uri: string, auto: boolean) => {
    ocrPhotoRef.current = uri;
    setOcrBusy(true);
    try {
      const base64 = await readImageBase64(uri);
      const result = await sheetsApi.ocrWeight({ base64, mimeType: 'image/jpeg' });
      // Người dùng đã chụp lại hoặc rời màn hình trong lúc chờ.
      if (ocrPhotoRef.current !== uri || useDraftStore.getState().photoUri !== uri) return;
      if (result.value == null) {
        toast.show('Không đọc được số trên màn hình cân. Hãy nhập tay.', 'error');
        return;
      }
      let readUnit: WeightUnit = result.unit ?? scaleDisplayUnit;
      if (!enabledUnits.includes(readUnit)) readUnit = enabledUnits[0] ?? 'g';
      const display = result.display || String(result.value);
      const typed = getValues('weight').trim();
      if (auto && typed && !ocr) {
        const replace = await confirmAsync(
          'Thay số đã nhập?',
          `Ảnh đọc được: ${display}
Số đang nhập: ${typed} ${UNITS[getValues('unit')].short}`,
          'Dùng số từ ảnh',
          'Giữ số đã nhập',
        );
        if (!replace) return;
      }
      setValue('unit', readUnit, { shouldValidate: true });
      setValue('weight', formatNumber(result.value, UNITS[readUnit].decimals), { shouldValidate: true });
      setOcr({ display });
      toast.show(`Đã đọc ${display} từ ảnh. Hãy đối chiếu với màn hình cân.`, 'info');
    } catch (error) {
      if (ocrPhotoRef.current !== uri) return;
      if (auto && error instanceof ApiError && error.code === 'ocr_not_configured') {
        toast.show('Chưa bật đọc số từ ảnh trên Apps Script (GEMINI_API_KEY). Hãy nhập tay hoặc tắt "Tự đọc trọng lượng" trong Cài đặt.', 'info');
      } else {
        toast.show(userMessage(error), 'error');
      }
    } finally {
      if (ocrPhotoRef.current === uri) setOcrBusy(false);
    }
  };

  const onNewPhoto = useEffectEvent((uri: string) => {
    if (!autoOcr || !getApiConfig().url) return;
    if (!useSyncStore.getState().online) {
      toast.show('Đang offline nên chưa đọc được số từ ảnh. Hãy nhập tay.', 'info');
      return;
    }
    void runOcr(uri, true);
  });

  useEffect(() => {
    if (photoUri && photoUri !== ocrPhotoRef.current) onNewPhoto(photoUri);
  }, [photoUri]);

  if (!product || !recordId) {
    return (
      <Screen>
        <Banner tone="warning" icon="alert-circle-outline">
          Phiên kiểm kê sản phẩm đã bị đóng. Hãy quét lại mã sản phẩm.
        </Banner>
        <Button title="Quay lại màn hình quét" onPress={() => router.replace('/')} />
      </Screen>
    );
  }

  const overwriting = rowHint != null || existing.some((e) => e.id === recordId);

  const adjustQuantity = (delta: number) => {
    const current = Number(quantity) || 1;
    const next = Math.min(DEFAULTS.maxQuantity, Math.max(1, current + delta));
    setValue('quantity', String(next), { shouldValidate: true });
  };

  const onSave = handleSubmit(async (values) => {
    const value = parseDecimal(values.weight);
    if (value == null) return;
    const found = checkWeight({ value, unit: values.unit, expectedChi: product.kl_so_sach_chi });
    if (hasBlockingIssue(found)) return;

    if (REQUIRE_PHOTO && !photoUri) {
      showDialog('Thiếu ảnh', 'Hãy chụp ảnh gồm cả sản phẩm và màn hình cân trước khi lưu.');
      return;
    }

    const normalized = normalizeWeight(value, values.unit);

    if (ocr) {
      const ok = await confirmAsync(
        'Xác nhận số cân',
        `Số đọc tự động từ ảnh: ${ocr.display}\nGiá trị sẽ lưu: ${formatNumber(value, UNITS[values.unit].decimals)} ${UNITS[values.unit].short} (${formatNumber(normalized.gram, 3)} g)\n\nĐối chiếu với màn hình cân trong ảnh. Số này đúng?`,
        'Đúng, lưu',
        'Sửa lại',
      );
      if (!ok) return;
    }

    const warnings = found.filter((i) => i.severity === 'warn');
    if (warnings.length > 0) {
      const ok = await confirmAsync(
        'Số liệu bất thường',
        warnings.map((w) => `• ${w.message}`).join('\n'),
        'Vẫn lưu',
        'Kiểm tra lại',
      );
      if (!ok) return;
    }

    setSaving(true);
    try {
      const finalPhoto = photoUri ? promoteImage(photoUri, recordId) : null;
      const previous = await getRecord(recordId);
      const nowIso = new Date().toISOString();
      const record: CountRecord = {
        id: recordId,
        session_id: session?.id ?? '',
        tab: session?.tab || previous?.tab || '',
        allow_append: allowAppend || !!previous?.allow_append,
        row_hint: rowHint ?? previous?.row_hint ?? null,
        dot_kiem_ke: session?.ten ?? '',
        kho_quay: session?.kho_quay ?? '',
        product_code: product.product_code,
        ten_san_pham: product.ten_san_pham,
        nhom_hang: product.nhom_hang,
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
        nguon_trong_luong: ocr ? 'ocr' : 'tay',
        anh_local: finalPhoto,
        anh_url: null,
        nguoi_kiem: inspector,
        thiet_bi: Device.modelName ?? (Platform.OS === 'web' ? `Web ${Device.osName ?? ''}`.trim() : Platform.OS),
        thoi_gian: nowIso,
        sync_status: 'pending',
        created_at: previous?.created_at ?? nowIso,
        updated_at: nowIso,
      };
      await saveCountRecord(record);
      savedRef.current = true;
      useDraftStore.getState().reset();
      toast.show(`Đã lưu ${product.product_code}`, 'success');
      if (router.canDismiss()) router.dismissAll();
      else router.replace('/');
    } catch (error) {
      showDialog('Không lưu được', userMessage(error));
    } finally {
      setSaving(false);
    }
  });

  return (
    <Screen footer={<Button title="Lưu kết quả" icon="save-outline" loading={saving} onPress={onSave} />}>
      <Stack.Screen options={{ title: product.product_code }} />

      <Card>
        <AppText variant="heading" selectable>
          {product.ten_san_pham}
        </AppText>
        <KeyValue label="Mã" value={product.product_code} />
        <KeyValue label="Nhóm hàng" value={product.nhom_hang} />
        <KeyValue label="Loại" value={product.loai ? PRODUCT_TYPE_LABEL[product.loai] : ''} />
        <KeyValue label="Hàm lượng" value={product.tuoi_vang_hoac_do_tinh_khiet} />
        <KeyValue
          label="KL sổ sách"
          value={product.kl_so_sach_chi != null ? `${formatNumber(product.kl_so_sach_chi, 4)} chỉ` : ''}
        />
        <Button
          title="Sửa thông tin sản phẩm"
          variant="ghost"
          compact
          icon="create-outline"
          onPress={() => router.push({ pathname: '/product-form', params: { mode: 'edit' } })}
        />
      </Card>

      {allowAppend ? (
        <Banner tone="info" icon="add-circle-outline">
          {`Mã chưa có trong danh sách tab "${session?.tab ?? ''}". Khi lưu, app sẽ thêm một dòng mới vào cuối bảng.`}
        </Banner>
      ) : null}

      {existing.length > 0 ? (
        <Banner tone="warning" icon="copy-outline">
          {overwriting
            ? 'Bản ghi này sẽ GHI ĐÈ lần kiểm kê trước của sản phẩm trong đợt.'
            : `Đây là lần đếm mới (sản phẩm đã có ${existing.length} lần kiểm kê trong đợt).`}
        </Banner>
      ) : null}

      <SectionTitle>1. Ảnh sản phẩm và màn hình cân</SectionTitle>
      <Card>
        {photoUri ? (
          <Image source={{ uri: photoUri }} style={styles.photo} contentFit="cover" />
        ) : (
          <View style={[styles.photo, styles.photoEmpty]}>
            <AppText muted style={styles.center}>
              Chưa có ảnh. Chụp sao cho thấy cả sản phẩm và số trên màn hình cân.
            </AppText>
          </View>
        )}
        <Button
          title={photoUri ? 'Chụp lại ảnh' : 'Chụp ảnh'}
          icon="camera-outline"
          variant={photoUri ? 'secondary' : 'primary'}
          onPress={() => router.push('/capture')}
        />
      </Card>

      <SectionTitle>2. Trọng lượng</SectionTitle>
      <Card>
        <Controller
          control={control}
          name="weight"
          render={({ field, fieldState }) => (
            <Field
              label="Trọng lượng trên cân"
              value={field.value}
              onChangeText={(text) => {
                field.onChange(text);
                if (ocr) setOcr(null); // người dùng sửa tay: không còn là số OCR chưa xác nhận
              }}
              onBlur={field.onBlur}
              keyboardType="decimal-pad"
              placeholder="0.000"
              error={fieldState.error?.message}
              style={styles.weightInput}
            />
          )}
        />
        <Controller
          control={control}
          name="unit"
          render={({ field }) => (
            <Segmented options={unitOptions} value={field.value} onChange={field.onChange} />
          )}
        />
        {parsed != null && parsed > 0 ? <AppText muted>{describeWeight(parsed, unit)}</AppText> : null}

        {ocrBusy ? (
          <Banner tone="info" icon="hourglass-outline">
            Đang đọc số trên màn hình cân từ ảnh… thường mất vài giây. Bạn vẫn có thể nhập tay.
          </Banner>
        ) : null}
        {ocr ? (
          <Banner tone="warning" icon="eye-outline">
            {`Số đọc tự động từ ảnh: "${ocr.display}". Hãy đối chiếu với màn hình cân trước khi lưu.`}
          </Banner>
        ) : null}
        {issues.map((issue) => (
          <Banner
            key={issue.code}
            tone={issue.severity === 'error' ? 'danger' : 'warning'}
            icon={issue.severity === 'error' ? 'close-circle-outline' : 'warning-outline'}>
            {issue.message}
          </Banner>
        ))}

        <Button
          title={ocrBusy ? 'Đang đọc số từ ảnh…' : ocr ? 'Đọc lại số từ ảnh' : 'Đọc số từ ảnh'}
          icon="scan-circle-outline"
          variant="secondary"
          loading={ocrBusy}
          disabled={!photoUri || !getApiConfig().url}
          onPress={() => photoUri && void runOcr(photoUri, false)}
        />
      </Card>

      <SectionTitle>3. Số lượng</SectionTitle>
      <Card>
        <Row>
          <IconButton icon="remove" label="Giảm số lượng" onPress={() => adjustQuantity(-1)} />
          <View style={styles.flex}>
            <Controller
              control={control}
              name="quantity"
              render={({ field, fieldState }) => (
                <Field
                  value={field.value}
                  onChangeText={field.onChange}
                  onBlur={field.onBlur}
                  keyboardType="number-pad"
                  error={fieldState.error?.message}
                  style={styles.center}
                />
              )}
            />
          </View>
          <IconButton icon="add" label="Tăng số lượng" onPress={() => adjustQuantity(1)} />
        </Row>
      </Card>

      <SectionTitle>4. Đánh giá chất lượng</SectionTitle>
      <Card>
        <QcFields control={control} values={qcValues} />
      </Card>

      <SectionTitle>5. Ghi chú</SectionTitle>
      <Controller
        control={control}
        name="ghi_chu"
        render={({ field }) => (
          <Field value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} multiline placeholder="Không bắt buộc" />
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  photo: { width: '100%', aspectRatio: 3 / 4, borderRadius: RADIUS.md, backgroundColor: '#00000010' },
  photoEmpty: { alignItems: 'center', justifyContent: 'center', padding: SPACING.lg, aspectRatio: 4 / 3 },
  weightInput: { fontSize: 28, fontWeight: '700', minHeight: 68 },
});
