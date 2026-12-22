import { Controller, type Control } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import { AppText, Field, Segmented } from '@/components/ui';
import { QC_CRITERIA } from '@/config/appConfig';
import { SPACING } from '@/config/theme';
import type { QcResult } from '@/types';
import type { CountFormValues } from '@/utils/countSchema';

interface Props {
  control: Control<CountFormValues>;
  /** Giá trị hiện tại của 4 tiêu chí theo thứ tự QC_CRITERIA. */
  values: QcResult[];
}

/** 4 tiêu chí Đạt / Không đạt của biên bản + ô chi tiết khi có mục Không đạt. */
export function QcFields({ control, values }: Props) {
  const failedLabels = QC_CRITERIA.filter((_, i) => values[i] === 'khong_dat').map((c) => c.label);
  return (
    <View style={styles.wrap}>
      {QC_CRITERIA.map((criterion) => (
        <View key={criterion.key} style={styles.row}>
          <AppText style={styles.label}>{criterion.label}</AppText>
          <Controller
            control={control}
            name={criterion.key}
            render={({ field }) => (
              <Segmented<QcResult>
                value={field.value}
                onChange={field.onChange}
                options={[
                  { value: 'dat', label: 'Đạt', tone: 'success' },
                  { value: 'khong_dat', label: 'Không đạt', tone: 'danger' },
                ]}
              />
            )}
          />
        </View>
      ))}
      {failedLabels.length > 0 ? (
        <Controller
          control={control}
          name="chi_tiet"
          render={({ field, fieldState }) => (
            <Field
              label={`Chi tiết "Không đạt" (${failedLabels.join(', ')})`}
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={fieldState.error?.message}
              placeholder="Ví dụ: mất tem"
            />
          )}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: SPACING.md },
  row: { gap: SPACING.sm },
  label: { fontWeight: '600', fontSize: 17 },
});
