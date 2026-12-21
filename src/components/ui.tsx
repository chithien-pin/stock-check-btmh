import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, ComponentRef, ReactNode, Ref } from 'react';
import { forwardRef } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type RefreshControlProps,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { RADIUS, SPACING, TOUCH_MIN } from '@/config/theme';
import { useColors } from '@/hooks/useColors';

type IconName = ComponentProps<typeof Ionicons>['name'];

/* ------------------------------------------------------------------ */
/* Screen                                                               */
/* ------------------------------------------------------------------ */

interface ScreenProps {
  children: ReactNode;
  scroll?: boolean;
  padded?: boolean;
  edges?: Edge[];
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  refreshControl?: React.ReactElement<RefreshControlProps>;
  /** Phần cố định ở đáy màn hình (ví dụ nút Lưu). */
  footer?: ReactNode;
}

export function Screen({
  children,
  scroll = true,
  padded = true,
  edges = ['left', 'right', 'bottom'],
  style,
  contentStyle,
  refreshControl,
  footer,
}: ScreenProps) {
  const colors = useColors();
  const body = scroll ? (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={[padded && styles.padded, styles.scrollContent, contentStyle]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      refreshControl={refreshControl}>
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.flex, padded && styles.padded, contentStyle]}>{children}</View>
  );

  return (
    <SafeAreaView edges={edges} style={[styles.flex, { backgroundColor: colors.background }, style]}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {body}
        {footer ? (
          <View style={[styles.footer, { backgroundColor: colors.background, borderTopColor: colors.border }]}>
            {footer}
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/**
 * Android và web: ScrollView/FlatList bọc chính danh sách làm `children` của refreshControl
 * (kèm `style`), nên phải chuyển tiếp mọi prop, nếu không danh sách sẽ biến mất.
 */
export function PullToRefresh(props: RefreshControlProps) {
  const colors = useColors();
  return <RefreshControl tintColor={colors.primary} colors={[colors.primary]} {...props} />;
}

/* ------------------------------------------------------------------ */
/* Text                                                                 */
/* ------------------------------------------------------------------ */

interface AppTextProps {
  children: ReactNode;
  variant?: 'title' | 'heading' | 'body' | 'caption' | 'mono';
  muted?: boolean;
  tone?: 'default' | 'danger' | 'success' | 'warning' | 'primary';
  style?: StyleProp<import('react-native').TextStyle>;
  numberOfLines?: number;
  selectable?: boolean;
}

export function AppText({
  children,
  variant = 'body',
  muted,
  tone = 'default',
  style,
  numberOfLines,
  selectable,
}: AppTextProps) {
  const colors = useColors();
  const color =
    tone === 'danger'
      ? colors.danger
      : tone === 'success'
        ? colors.success
        : tone === 'warning'
          ? colors.warning
          : tone === 'primary'
            ? colors.primary
            : muted
              ? colors.textMuted
              : colors.text;
  return (
    <Text
      selectable={selectable}
      numberOfLines={numberOfLines}
      style={[textStyles[variant], { color }, style]}>
      {children}
    </Text>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <AppText variant="caption" muted style={styles.sectionTitle}>
      {String(children).toUpperCase()}
    </AppText>
  );
}

/* ------------------------------------------------------------------ */
/* Card / Banner / Badge                                                */
/* ------------------------------------------------------------------ */

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const colors = useColors();
  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }, style]}>
      {children}
    </View>
  );
}

type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info';

function toneColors(colors: ReturnType<typeof useColors>, tone: Tone) {
  switch (tone) {
    case 'success':
      return { bg: colors.successBg, fg: colors.success };
    case 'warning':
      return { bg: colors.warningBg, fg: colors.warning };
    case 'danger':
      return { bg: colors.dangerBg, fg: colors.danger };
    case 'info':
      return { bg: colors.cardAlt, fg: colors.primary };
    default:
      return { bg: colors.cardAlt, fg: colors.textMuted };
  }
}

export function Banner({
  tone = 'info',
  icon,
  children,
  style,
}: {
  tone?: Tone;
  icon?: IconName;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const colors = useColors();
  const { bg, fg } = toneColors(colors, tone);
  return (
    <View style={[styles.banner, { backgroundColor: bg }, style]}>
      {icon ? <Ionicons name={icon} size={20} color={fg} style={styles.bannerIcon} /> : null}
      <View style={styles.flex}>
        {typeof children === 'string' ? (
          <Text style={[textStyles.body, { color: fg }]}>{children}</Text>
        ) : (
          children
        )}
      </View>
    </View>
  );
}

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  const colors = useColors();
  const { bg, fg } = toneColors(colors, tone);
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={[textStyles.caption, { color: fg, fontWeight: '600' }]}>{children}</Text>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Button                                                               */
/* ------------------------------------------------------------------ */

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  icon,
  loading,
  disabled,
  compact,
  style,
  accessibilityLabel,
}: ButtonProps) {
  const colors = useColors();
  const inactive = disabled || loading;
  const palette = {
    primary: { bg: colors.primary, fg: colors.onPrimary, border: colors.primary },
    secondary: { bg: colors.card, fg: colors.text, border: colors.border },
    danger: { bg: colors.danger, fg: colors.onDanger, border: colors.danger },
    ghost: { bg: 'transparent', fg: colors.primary, border: 'transparent' },
  }[variant];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        { backgroundColor: palette.bg, borderColor: palette.border, opacity: inactive ? 0.5 : pressed ? 0.8 : 1 },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={palette.fg} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={compact ? 18 : 22} color={palette.fg} style={styles.buttonIcon} /> : null}
          <Text style={[styles.buttonText, compact && styles.buttonTextCompact, { color: palette.fg }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

export function IconButton({
  icon,
  onPress,
  label,
  active,
  size = 26,
  style,
}: {
  icon: IconName;
  onPress: () => void;
  label: string;
  active?: boolean;
  size?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [
        styles.iconButton,
        { backgroundColor: active ? colors.primary : colors.cardAlt, opacity: pressed ? 0.7 : 1 },
        style,
      ]}>
      <Ionicons name={icon} size={size} color={active ? colors.onPrimary : colors.text} />
    </Pressable>
  );
}

/* ------------------------------------------------------------------ */
/* Inputs                                                               */
/* ------------------------------------------------------------------ */

interface FieldProps extends TextInputProps {
  label?: string;
  error?: string;
  hint?: string;
  right?: ReactNode;
}

export const Field = forwardRef<TextInput, FieldProps>(function Field(
  { label, error, hint, right, style, multiline, ...rest },
  ref,
) {
  const colors = useColors();
  return (
    <View style={styles.field}>
      {label ? (
        <AppText variant="caption" muted style={styles.fieldLabel}>
          {label}
        </AppText>
      ) : null}
      <View style={styles.fieldRow}>
        <TextInput
          ref={ref as Ref<ComponentRef<typeof TextInput>>}
          multiline={multiline}
          placeholderTextColor={colors.textMuted}
          style={[
            styles.input,
            multiline && styles.inputMultiline,
            {
              backgroundColor: colors.inputBg,
              borderColor: error ? colors.danger : colors.border,
              color: colors.text,
            },
            style,
          ]}
          {...rest}
        />
        {right}
      </View>
      {error ? (
        <AppText variant="caption" tone="danger" style={styles.fieldHelp}>
          {error}
        </AppText>
      ) : hint ? (
        <AppText variant="caption" muted style={styles.fieldHelp}>
          {hint}
        </AppText>
      ) : null}
    </View>
  );
});

interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  tone?: 'default' | 'danger' | 'success';
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  disabled,
}: {
  options: SegmentedOption<T>[];
  value: T | '';
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  const colors = useColors();
  return (
    <View style={styles.segmented}>
      {options.map((option) => {
        const selected = option.value === value;
        const accent =
          option.tone === 'danger' ? colors.danger : option.tone === 'success' ? colors.success : colors.primary;
        const accentText =
          option.tone === 'danger' ? colors.onDanger : option.tone === 'success' ? '#FFFFFF' : colors.onPrimary;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            onPress={() => onChange(option.value)}
            style={[
              styles.segment,
              {
                backgroundColor: selected ? accent : colors.card,
                borderColor: selected ? accent : colors.border,
                opacity: disabled ? 0.5 : 1,
              },
            ]}>
            <Text style={[styles.segmentText, { color: selected ? accentText : colors.text }]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chip({
  label,
  onPress,
  selected,
}: {
  label: string;
  onPress: () => void;
  selected?: boolean;
}) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[
        styles.chip,
        {
          backgroundColor: selected ? colors.primary : colors.cardAlt,
          borderColor: selected ? colors.primary : colors.border,
        },
      ]}>
      <Text style={[textStyles.caption, { color: selected ? colors.onPrimary : colors.text, fontWeight: '600' }]}>
        {label}
      </Text>
    </Pressable>
  );
}

export function ChipRow({ children }: { children: ReactNode }) {
  return <View style={styles.chipRow}>{children}</View>;
}

/* ------------------------------------------------------------------ */
/* Misc                                                                 */
/* ------------------------------------------------------------------ */

export function Row({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[styles.row, style]}>{children}</View>;
}

export function Spacer({ size = SPACING.md }: { size?: number }) {
  return <View style={{ height: size }} />;
}

export function LoadingView({ message }: { message?: string }) {
  const colors = useColors();
  return (
    <View style={[styles.center, { backgroundColor: colors.background }]}>
      <ActivityIndicator size="large" color={colors.primary} />
      {message ? (
        <AppText muted style={styles.centerText}>
          {message}
        </AppText>
      ) : null}
    </View>
  );
}

export function EmptyState({
  icon,
  title,
  message,
  action,
}: {
  icon: IconName;
  title: string;
  message?: string;
  action?: ReactNode;
}) {
  const colors = useColors();
  return (
    <View style={styles.center}>
      <Ionicons name={icon} size={56} color={colors.textMuted} />
      <AppText variant="heading" style={styles.centerText}>
        {title}
      </AppText>
      {message ? (
        <AppText muted style={styles.centerText}>
          {message}
        </AppText>
      ) : null}
      {action ? <View style={styles.emptyAction}>{action}</View> : null}
    </View>
  );
}

export function KeyValue({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null;
  return (
    <View style={styles.kv}>
      <AppText variant="caption" muted style={styles.kvLabel}>
        {label}
      </AppText>
      <AppText style={styles.kvValue} selectable>
        {value}
      </AppText>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Styles                                                               */
/* ------------------------------------------------------------------ */

const textStyles = StyleSheet.create({
  title: { fontSize: 26, fontWeight: '700' },
  heading: { fontSize: 18, fontWeight: '700' },
  body: { fontSize: 16, lineHeight: 22 },
  caption: { fontSize: 13, lineHeight: 18 },
  mono: { fontSize: 16, fontWeight: '600', fontVariant: ['tabular-nums'] },
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  padded: { padding: SPACING.lg },
  scrollContent: { gap: SPACING.md, paddingBottom: SPACING.xxl },
  footer: { padding: SPACING.lg, borderTopWidth: StyleSheet.hairlineWidth, gap: SPACING.sm },
  sectionTitle: { marginTop: SPACING.sm, letterSpacing: 0.6 },
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  bannerIcon: { marginRight: SPACING.sm, marginTop: 1 },
  badge: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: 3,
  },
  button: {
    minHeight: TOUCH_MIN,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.xl,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  buttonCompact: { minHeight: 44, paddingHorizontal: SPACING.lg },
  buttonIcon: { marginRight: SPACING.sm },
  buttonText: { fontSize: 17, fontWeight: '700' },
  buttonTextCompact: { fontSize: 15 },
  iconButton: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  field: { gap: 6 },
  fieldLabel: { fontWeight: '600' },
  fieldRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  fieldHelp: { marginTop: 2 },
  input: {
    flex: 1,
    minHeight: TOUCH_MIN,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    fontSize: 18,
  },
  inputMultiline: { minHeight: 96, paddingTop: SPACING.md, textAlignVertical: 'top' },
  segmented: { flexDirection: 'row', gap: SPACING.sm },
  segment: {
    flex: 1,
    minHeight: 52,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.sm,
  },
  segmentText: { fontSize: 16, fontWeight: '700' },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: SPACING.xl, gap: SPACING.md },
  centerText: { textAlign: 'center' },
  emptyAction: { marginTop: SPACING.md, alignSelf: 'stretch' },
  kv: { flexDirection: 'row', gap: SPACING.md },
  kvLabel: { width: 110 },
  kvValue: { flex: 1 },
});
