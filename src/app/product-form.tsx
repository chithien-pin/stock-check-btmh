import { zodResolver } from '@hookform/resolvers/zod';
import { randomUUID } from 'expo-crypto';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';

import {
  AppText,
  Banner,
  Button,
  Card,
  Chip,
  ChipRow,
  Field,
  Screen,
  SectionTitle,
  Segmented,
} from '@/components/ui';
import { useToast } from '@/components/Toast';
import { DEFAULTS } from '@/config/appConfig';
import { GROUP_SUGGESTIONS, PURITY_SUGGESTIONS, inferHintsFromCode } from '@/config/codeHints';
import { listCachedProducts } from '@/db/productsCache';
import { saveProduct } from '@/services/recordService';
import { useDraftStore } from '@/store/draftStore';
import { PRODUCT_TYPE_LABEL, type Product, type ProductType } from '@/types';
import { userMessage } from '@/utils/errors';
import { formatNumber, parseDecimal } from '@/utils/weight';

const optionalPositive = z
  .string()
  .trim()
  .refine((v) => v === '' || (parseDecimal(v) != null && (parseDecimal(v) ?? 0) > 0), 'Nhập số lớn hơn 0');

const schema = z.object({
  ten_san_pham: z.string().trim().min(2, 'Nhập tên sản phẩm (ít nhất 2 ký tự)'),
  nhom_hang: z.string().trim(),
  loai: z.enum(['vang', 'bac', 'da_quy']),
  tuoi: z
    .string()
    .trim()
    .refine((v) => v === '' || parseDecimal(v) != null, 'Tuổi vàng / độ tinh khiết phải là số (ví dụ 41.7)'),
  nha_phan_phoi: z.string().trim(),
  kl_so_sach: optionalPositive,
  ghi_chu: z.string().trim(),
});

type FormValues = z.infer<typeof schema>;

const TYPE_OPTIONS = (Object.keys(PRODUCT_TYPE_LABEL) as ProductType[]).map((value) => ({
  value,
  label: PRODUCT_TYPE_LABEL[value],
}));

function topValues(values: string[], limit: number): string[] {
  const counts = new Map<string, number>();
  for (const v of values) {
    const t = v.trim();
    if (t) counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([value]) => value);
}

export default function ProductFormScreen() {
  const params = useLocalSearchParams<{ code?: string; mode?: string }>();
  const mode: 'create' | 'edit' = params.mode === 'edit' ? 'edit' : 'create';
  const draftProduct = useDraftStore((s) => s.product);
  const toast = useToast();

  const editing = mode === 'edit' ? draftProduct : null;
  const code = (editing?.product_code ?? params.code ?? '').toString();
  const hints = useMemo(() => inferHintsFromCode(code), [code]);

  const [cached, setCached] = useState<Product[]>([]);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    listCachedProducts()
      .then(setCached)
      .catch(() => undefined);
  }, []);

  const { control, handleSubmit, watch, setValue } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      ten_san_pham: editing?.ten_san_pham ?? '',
      nhom_hang: editing?.nhom_hang ?? hints.nhom_hang ?? '',
      loai: (editing?.loai || hints.loai || 'vang') as ProductType,
      tuoi: editing?.tuoi_vang_hoac_do_tinh_khiet ?? hints.tuoi ?? '',
      nha_phan_phoi: editing?.nha_phan_phoi ?? DEFAULTS.distributor,
      kl_so_sach: editing?.kl_so_sach_chi != null ? formatNumber(editing.kl_so_sach_chi, 4) : '',
      ghi_chu: editing?.ghi_chu ?? '',
    },
  });

  const loai = watch('loai');
  const nhom = watch('nhom_hang');

  const groupSuggestions = useMemo(
    () => [...new Set([...topValues(cached.map((p) => p.nhom_hang), 8), ...GROUP_SUGGESTIONS])].slice(0, 10),
    [cached],
  );
  const nameSuggestions = useMemo(
    () =>
      topValues(
        cached.filter((p) => !nhom || p.nhom_hang === nhom).map((p) => p.ten_san_pham),
        6,
      ),
    [cached, nhom],
  );

  const submit = handleSubmit(async (values) => {
    setSubmitError(null);
    setSaving(true);
    try {
      const kl = parseDecimal(values.kl_so_sach);
      const product: Product = {
        product_code: code,
        ten_san_pham: values.ten_san_pham,
        nhom_hang: values.nhom_hang,
        loai: values.loai,
        tuoi_vang_hoac_do_tinh_khiet: values.tuoi,
        nha_phan_phoi: values.nha_phan_phoi,
        kl_so_sach_chi: kl,
        so_luong_so_sach: editing?.so_luong_so_sach ?? (kl != null ? 1 : null),
        ghi_chu: values.ghi_chu,
        created_at: editing?.created_at,
      };
      await saveProduct(product);

      if (mode === 'edit') {
        useDraftStore.getState().setProduct(product);
        toast.show('Đã cập nhật thông tin sản phẩm', 'success');
        router.back();
      } else {
        useDraftStore.getState().start({ code, product, recordId: randomUUID(), existing: [], allowAppend: true });
        router.replace('/count');
      }
    } catch (error) {
      setSubmitError(userMessage(error));
    } finally {
      setSaving(false);
    }
  });

  if (!code) {
    return (
      <Screen>
        <Banner tone="danger" icon="alert-circle-outline">
          Thiếu mã sản phẩm. Quay lại màn hình quét.
        </Banner>
        <Button title="Quay lại" onPress={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen
      footer={
        <Button
          title={mode === 'edit' ? 'Lưu thay đổi' : 'Tiếp tục cân & chụp ảnh'}
          icon="checkmark-circle-outline"
          loading={saving}
          onPress={submit}
        />
      }>
      <Stack.Screen options={{ title: mode === 'edit' ? 'Sửa sản phẩm' : 'Sản phẩm ngoài danh sách' }} />

      <Card>
        <AppText variant="caption" muted>
          Mã sản phẩm
        </AppText>
        <AppText variant="title" selectable>
          {code}
        </AppText>
        {mode === 'create' ? (
          <Banner tone="info" icon="sparkles-outline">
            Mã này sẽ được thêm thành dòng mới trong tab biên bản. Điền tên và nhóm hàng (một số ô đã được gợi ý theo mã).
          </Banner>
        ) : null}
      </Card>

      {submitError ? (
        <Banner tone="danger" icon="alert-circle-outline">
          {submitError}
        </Banner>
      ) : null}

      <Controller
        control={control}
        name="ten_san_pham"
        render={({ field, fieldState }) => (
          <Field
            label="Tên sản phẩm *"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
            autoCapitalize="sentences"
          />
        )}
      />
      {nameSuggestions.length > 0 ? (
        <ChipRow>
          {nameSuggestions.map((name) => (
            <Chip key={name} label={name} onPress={() => setValue('ten_san_pham', name, { shouldValidate: true })} />
          ))}
        </ChipRow>
      ) : null}

      <SectionTitle>Phân loại</SectionTitle>
      <Controller
        control={control}
        name="loai"
        render={({ field }) => <Segmented options={TYPE_OPTIONS} value={field.value} onChange={field.onChange} />}
      />

      <Controller
        control={control}
        name="nhom_hang"
        render={({ field }) => (
          <Field label="Nhóm hàng" value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} />
        )}
      />
      <ChipRow>
        {groupSuggestions.map((group) => (
          <Chip key={group} label={group} selected={group === nhom} onPress={() => setValue('nhom_hang', group)} />
        ))}
      </ChipRow>

      <Controller
        control={control}
        name="tuoi"
        render={({ field, fieldState }) => (
          <Field
            label={loai === 'vang' ? 'Hàm lượng / tuổi vàng (%)' : 'Độ tinh khiết'}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            keyboardType="decimal-pad"
            error={fieldState.error?.message}
            hint="Ví dụ vàng 10K: 41.7"
          />
        )}
      />
      {PURITY_SUGGESTIONS[loai].length > 0 ? (
        <ChipRow>
          {PURITY_SUGGESTIONS[loai].map((value) => (
            <Chip
              key={value}
              label={value}
              selected={watch('tuoi') === value}
              onPress={() => setValue('tuoi', value, { shouldValidate: true })}
            />
          ))}
        </ChipRow>
      ) : null}

      <Controller
        control={control}
        name="nha_phan_phoi"
        render={({ field }) => (
          <Field label="Nhà phân phối" value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} />
        )}
      />

      <Controller
        control={control}
        name="kl_so_sach"
        render={({ field, fieldState }) => (
          <Field
            label="Khối lượng theo sổ sách (chỉ) - tùy chọn"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            keyboardType="decimal-pad"
            error={fieldState.error?.message}
            hint="Dùng để cảnh báo khi cân thực tế lệch nhiều. Thường in trên tem QR (KL tổng)."
          />
        )}
      />

      <Controller
        control={control}
        name="ghi_chu"
        render={({ field }) => (
          <Field label="Ghi chú" value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} multiline />
        )}
      />
    </Screen>
  );
}
