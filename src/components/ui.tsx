import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, ComponentRef, ReactNode, Ref } from 'react';
import { Children, forwardRef, isValidElement } from 'react';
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
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { DESKTOP_CONTENT_MAX, FONT, RADIUS, SPACING, TOUCH_MIN, TOUCH_TARGET } from '@/config/theme';
import { useColors } from '@/hooks/useColors';
import { useDesktopLayout } from '@/hooks/useDesktopLayout';
import { useTabBarInset } from '@/hooks/useTabBarInset';

type IconName = ComponentProps<typeof Ionicons>['name'];

const fontFamily = FONT ? { fontFamily: FONT } : null;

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
  const tabInset = useTabBarInset();
  const desktop = useDesktopLayout();
  const safeEdges = tabInset > 0 ? edges.filter((edge) => edge !== 'bottom') : edges;
  const desktopContent = desktop ? styles.desktopContent : null;
  const desktopFooter =
    desktop && footer ? <View style={styles.desktopFooter}>{footer}</View> : null;
  const body = scroll ? (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={[
        padded && styles.padded,
        styles.scrollContent,
        desktopContent,
        tabInset > 0 ? { paddingBottom: SPACING.xxl + tabInset } : null,
        contentStyle,
      ]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentInsetAdjustmentBehavior="automatic"
      refreshControl={refreshControl}>
      {children}
      {desktopFooter}
    </ScrollView>
  ) : (
    <View style={[styles.flex, padded && styles.padded, desktopContent, tabInset > 0 ? { paddingBottom: tabInset } : null, contentStyle]}>
      {children}
      {desktopFooter}
    </View>
  );

  return (
    <SafeAreaView edges={safeEdges} style={[styles.flex, { backgroundColor: desktop ? colors.card : colors.background }, style]}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {body}
        {!desktop && footer ? (
          <View style={[styles.footer, { backgroundColor: colors.background, borderTopColor: colors.separator }]}>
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
  variant?: 'largeTitle' | 'title' | 'heading' | 'body' | 'caption' | 'footnote' | 'mono';
  muted?: boolean;
  tone?: 'default' | 'danger' | 'success' | 'warning' | 'primary';
  style?: StyleProp<TextStyle>;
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
      style={[textStyles[variant], fontFamily, { color }, style]}>
      {children}
    </Text>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <AppText variant="footnote" muted style={styles.sectionTitle}>
      {String(children).toUpperCase()}
    </AppText>
  );
}

export function LargeTitle({ children, subtitle }: { children: ReactNode; subtitle?: string }) {
  return (
    <View style={styles.largeTitle}>
      <AppText variant="largeTitle">{children}</AppText>
      {subtitle ? (
        <AppText muted style={styles.largeSubtitle}>
          {subtitle}
        </AppText>
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Card / List / Banner / Badge                                         */
/* ------------------------------------------------------------------ */

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const colors = useColors();
  const desktop = useDesktopLayout();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.card },
        desktop ? { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border } : null,
        style,
      ]}>
      {children}
    </View>
  );
}

export function ListGroup({
  children,
  header,
  footer,
}: {
  children: ReactNode;
  header?: string;
  footer?: string;
}) {
  const colors = useColors();
  const desktop = useDesktopLayout();
  const items = Children.toArray(children).filter(Boolean);
  return (
    <View style={styles.listGroupWrap}>
      {header ? <SectionTitle>{header}</SectionTitle> : null}
      <View
        style={[
          styles.listGroup,
          { backgroundColor: colors.card },
          desktop ? { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border } : null,
        ]}>
        {items.map((child, index) => (
          <View key={isValidElement(child) && child.key != null ? String(child.key) : index}>
            {index > 0 ? <View style={[styles.separator, { backgroundColor: colors.separator }]} /> : null}
            {child}
          </View>
        ))}
      </View>
      {footer ? (
        <AppText variant="footnote" muted style={styles.listFooter}>
          {footer}
        </AppText>
      ) : null}
    </View>
  );
}

export function ListRow({
  title,
  subtitle,
  value,
  onPress,
  selected,
  destructive,
  chevron,
  disabled,
}: {
  title: string;
  subtitle?: string;
  value?: string;
  onPress?: () => void;
  selected?: boolean;
  destructive?: boolean;
  chevron?: boolean;
  disabled?: boolean;
}) {
  const colors = useColors();
  const content = (
    <>
      <View style={styles.flex}>
        <AppText tone={destructive ? 'danger' : 'default'} style={styles.rowTitle}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="footnote" muted numberOfLines={2}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {value ? (
        <AppText muted numberOfLines={1} style={styles.rowValue}>
          {value}
        </AppText>
      ) : null}
      {selected ? <Ionicons name="checkmark" size={20} color={colors.primary} /> : null}
      {chevron ? <Ionicons name="chevron-forward" size={18} color={colors.textMuted} /> : null}
    </>
  );

  if (!onPress) {
    return <View style={styles.listRow}>{content}</View>;
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.listRow, { backgroundColor: pressed ? colors.fill : 'transparent', opacity: disabled ? 0.45 : 1 }]}>
      {content}
    </Pressable>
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
      return { bg: colors.fill, fg: colors.primary };
    default:
      return { bg: colors.fill, fg: colors.textMuted };
  }
}

export function Banner({
  tone = 'info',
  icon,
  leading,
  children,
  style,
}: {
  tone?: Tone;
  icon?: IconName;
  leading?: ReactNode;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const colors = useColors();
  const { bg, fg } = toneColors(colors, tone);
  return (
    <View style={[styles.banner, { backgroundColor: bg }, style]}>
      {leading ? <View style={styles.bannerIcon}>{leading}</View> : null}
      {!leading && icon ? <Ionicons name={icon} size={20} color={fg} style={styles.bannerIcon} /> : null}
      <View style={styles.flex}>
        {typeof children === 'string' ? (
          <Text style={[textStyles.body, fontFamily, { color: fg }]}>{children}</Text>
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
      <Text style={[textStyles.caption, fontFamily, { color: fg, fontWeight: '600' }]}>{children}</Text>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Button                                                               */
/* ------------------------------------------------------------------ */

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost' | 'light';
  icon?: IconName;
  leading?: ReactNode;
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
  leading,
  loading,
  disabled,
  compact,
  style,
  accessibilityLabel,
}: ButtonProps) {
  const colors = useColors();
  const desktop = useDesktopLayout();
  const inactive = disabled || loading;
  const palette = {
    primary: { bg: colors.primaryFill, fg: colors.onPrimary },
    secondary: { bg: colors.fill, fg: colors.primary },
    danger: { bg: colors.dangerFill, fg: colors.onDanger },
    ghost: { bg: 'transparent', fg: colors.primary },
    light: { bg: '#FFFFFF', fg: '#0062CE' },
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
        desktop && styles.buttonDesktop,
        { backgroundColor: palette.bg, opacity: inactive ? 0.4 : pressed ? 0.72 : 1 },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={palette.fg} />
      ) : (
        <>
          {leading ? <View style={styles.buttonIcon}>{leading}</View> : null}
          {!leading && icon ? (
            <Ionicons name={icon} size={compact ? 18 : 20} color={palette.fg} style={styles.buttonIcon} />
          ) : null}
          <Text style={[styles.buttonText, (compact || desktop) && styles.buttonTextCompact, fontFamily, { color: palette.fg }]}>
            {title}
          </Text>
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
  size = 22,
  tone = 'default',
  style,
}: {
  icon: IconName;
  onPress: () => void;
  label: string;
  active?: boolean;
  size?: number;
  tone?: 'default' | 'overlay';
  style?: StyleProp<ViewStyle>;
}) {
  const colors = useColors();
  const overlay = tone === 'overlay';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [
        styles.iconButton,
        {
          backgroundColor: active ? colors.primaryFill : overlay ? '#FFFFFF' : colors.fill,
          opacity: pressed ? 0.7 : 1,
        },
        style,
      ]}>
      <Ionicons name={icon} size={size} color={active ? colors.onPrimary : overlay ? '#1C1C1E' : colors.text} />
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
        <AppText variant="footnote" muted style={styles.fieldLabel}>
          {label}
        </AppText>
      ) : null}
      <View style={styles.fieldRow}>
        <TextInput
          ref={ref as Ref<ComponentRef<typeof TextInput>>}
          multiline={multiline}
          placeholderTextColor={colors.placeholder}
          style={[
            styles.input,
            fontFamily,
            multiline && styles.inputMultiline,
            {
              backgroundColor: colors.fill,
              color: colors.text,
              borderColor: error ? colors.danger : 'transparent',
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
    <View style={[styles.segmented, { backgroundColor: colors.fill, opacity: disabled ? 0.5 : 1 }]}>
      {options.map((option) => {
        const selected = option.value === value;
        const accent =
          option.tone === 'danger' ? colors.danger : option.tone === 'success' ? colors.success : colors.text;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            onPress={() => onChange(option.value)}
            style={[
              styles.segment,
              selected && {
                backgroundColor: colors.card,
                shadowColor: '#000',
                shadowOpacity: 0.12,
                shadowRadius: 4,
                shadowOffset: { width: 0, height: 1 },
                elevation: 2,
              },
            ]}>
            <Text
              style={[
                styles.segmentText,
                fontFamily,
                { color: selected ? accent : colors.textMuted, fontWeight: selected ? '600' : '500' },
              ]}>
              {option.label}
            </Text>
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
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        styles.chip,
        {
          backgroundColor: selected ? colors.primaryFill : colors.fill,
        },
      ]}>
      <Text style={[textStyles.footnote, fontFamily, { color: selected ? colors.onPrimary : colors.text, fontWeight: '600' }]}>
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
  const desktop = useDesktopLayout();
  return (
    <View style={[styles.center, { backgroundColor: desktop ? colors.card : colors.background }]}>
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
  const desktop = useDesktopLayout();
  return (
    <View style={styles.center}>
      <Ionicons name={icon} size={48} color={colors.textMuted} />
      <AppText variant="heading" style={styles.centerText}>
        {title}
      </AppText>
      {message ? (
        <AppText muted style={styles.centerText}>
          {message}
        </AppText>
      ) : null}
      {action ? <View style={[styles.emptyAction, desktop && styles.emptyActionDesktop]}>{action}</View> : null}
    </View>
  );
}

export function KeyValue({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null;
  return (
    <View style={styles.kv}>
      <AppText muted style={styles.kvLabel}>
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
  largeTitle: { fontSize: 34, fontWeight: '700', letterSpacing: 0.37, lineHeight: 41 },
  title: { fontSize: 28, fontWeight: '700', letterSpacing: 0.36, lineHeight: 34 },
  heading: { fontSize: 20, fontWeight: '600', letterSpacing: 0.38, lineHeight: 25 },
  body: { fontSize: 17, lineHeight: 22, letterSpacing: -0.41 },
  caption: { fontSize: 12, lineHeight: 16 },
  footnote: { fontSize: 13, lineHeight: 18, letterSpacing: -0.08 },
  mono: { fontSize: 17, fontWeight: '600', fontVariant: ['tabular-nums'] },
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  padded: { paddingHorizontal: SPACING.lg, paddingTop: SPACING.sm },
  desktopContent: { width: '100%', maxWidth: DESKTOP_CONTENT_MAX, alignSelf: 'center', paddingHorizontal: SPACING.xl },
  scrollContent: { gap: SPACING.lg, paddingBottom: SPACING.xxl },
  footer: { padding: SPACING.lg, borderTopWidth: StyleSheet.hairlineWidth, gap: SPACING.sm },
  desktopFooter: { alignItems: 'flex-start', paddingTop: SPACING.sm, gap: SPACING.sm },
  sectionTitle: { marginTop: SPACING.xs, marginBottom: 6, marginLeft: 4, letterSpacing: 0.4 },
  largeTitle: { gap: 4, paddingTop: SPACING.sm, paddingBottom: SPACING.xs },
  largeSubtitle: { fontSize: 17 },
  card: {
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    gap: SPACING.md,
    overflow: 'hidden',
  },
  listGroupWrap: { gap: 0 },
  listGroup: { borderRadius: RADIUS.lg, overflow: 'hidden' },
  listFooter: { marginTop: 6, marginHorizontal: 4 },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: SPACING.lg },
  listRow: {
    minHeight: 44,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  rowTitle: { fontSize: 17 },
  rowValue: { maxWidth: '42%', textAlign: 'right' },
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
  },
  bannerIcon: { marginRight: SPACING.sm, marginTop: 1 },
  badge: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  button: {
    minHeight: TOUCH_MIN,
    borderRadius: RADIUS.lg,
    paddingHorizontal: SPACING.xl,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  buttonCompact: { minHeight: TOUCH_TARGET, paddingHorizontal: SPACING.lg, borderRadius: RADIUS.md },
  buttonDesktop: { minHeight: 40, paddingHorizontal: SPACING.lg, borderRadius: RADIUS.md, alignSelf: 'flex-start' },
  buttonIcon: { marginRight: 6 },
  buttonText: { fontSize: 17, fontWeight: '600' },
  buttonTextCompact: { fontSize: 15 },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  field: { gap: 6 },
  fieldLabel: { marginLeft: 4 },
  fieldRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  fieldHelp: { marginLeft: 4 },
  input: {
    flex: 1,
    minHeight: 44,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    fontSize: 17,
  },
  inputMultiline: { minHeight: 96, paddingTop: SPACING.md, textAlignVertical: 'top' },
  segmented: {
    flexDirection: 'row',
    borderRadius: 9,
    padding: 2,
    minHeight: TOUCH_TARGET + 4,
  },
  segment: {
    flex: 1,
    minHeight: TOUCH_TARGET,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.sm,
  },
  segmentText: { fontSize: 13 },
  chip: {
    minHeight: TOUCH_TARGET,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: SPACING.xl, gap: SPACING.md },
  centerText: { textAlign: 'center' },
  emptyAction: { marginTop: SPACING.md, alignSelf: 'stretch' },
  emptyActionDesktop: { alignSelf: 'center', alignItems: 'center' },
  kv: { flexDirection: 'row', gap: SPACING.md, alignItems: 'flex-start' },
  kvLabel: { width: 110 },
  kvValue: { flex: 1, textAlign: 'right' },
});
