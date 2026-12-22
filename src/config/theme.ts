import { Platform } from 'react-native';

export interface ThemeColors {
  background: string;
  card: string;
  cardAlt: string;
  text: string;
  textMuted: string;
  placeholder: string;
  border: string;
  separator: string;
  fill: string;
  /** Tint cho icon, tab và chữ liên kết. Đủ 4.5:1 trên nền sáng/tối. */
  primary: string;
  /** Nền nút nổi bật; chữ trắng đạt tối thiểu 4.5:1. */
  primaryFill: string;
  onPrimary: string;
  danger: string;
  dangerFill: string;
  onDanger: string;
  success: string;
  warning: string;
  warningBg: string;
  dangerBg: string;
  successBg: string;
  overlay: string;
  inputBg: string;
  grouped: string;
}

/**
 * Bảng màu theo iOS HIG. Hex hệ thống được chỉnh để đạt WCAG AA
 * (chữ ≤ 17 pt: 4.5:1), vì systemBlue #007AFF + chữ trắng chỉ đạt 4.02:1.
 */
export const LIGHT: ThemeColors = {
  background: '#F2F2F7',
  card: '#FFFFFF',
  cardAlt: '#E5E5EA',
  text: '#000000',
  textMuted: 'rgba(60,60,67,0.73)',
  placeholder: 'rgba(60,60,67,0.76)',
  border: '#C6C6C8',
  separator: 'rgba(60,60,67,0.29)',
  fill: 'rgba(120,120,128,0.16)',
  primary: '#0062CE',
  primaryFill: '#0071EC',
  onPrimary: '#FFFFFF',
  danger: '#D70015',
  dangerFill: '#D70015',
  onDanger: '#FFFFFF',
  success: '#1B7A32',
  warning: '#C93400',
  warningBg: 'rgba(255,149,0,0.14)',
  dangerBg: 'rgba(255,59,48,0.12)',
  successBg: 'rgba(52,199,89,0.14)',
  overlay: 'rgba(0,0,0,0.4)',
  inputBg: '#FFFFFF',
  grouped: '#F2F2F7',
};

export const DARK: ThemeColors = {
  background: '#000000',
  card: '#1C1C1E',
  cardAlt: '#2C2C2E',
  text: '#FFFFFF',
  textMuted: 'rgba(235,235,245,0.6)',
  placeholder: 'rgba(235,235,245,0.6)',
  border: '#38383A',
  separator: 'rgba(84,84,88,0.65)',
  fill: 'rgba(120,120,128,0.32)',
  primary: '#3F9EFF',
  primaryFill: '#0974DF',
  onPrimary: '#FFFFFF',
  danger: '#FF6961',
  dangerFill: '#B42318',
  onDanger: '#FFFFFF',
  success: '#30D158',
  warning: '#FF9F0A',
  warningBg: '#3A2A08',
  dangerBg: '#3A1514',
  successBg: '#14351C',
  overlay: 'rgba(0,0,0,0.55)',
  inputBg: '#1C1C1E',
  grouped: '#000000',
};

export const SPACING = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const RADIUS = { sm: 8, md: 10, lg: 12, xl: 16 } as const;
/** Chiều cao tối thiểu của nút; iOS dùng 50pt cho nút filled. */
export const TOUCH_MIN = 50;
/** Vùng chạm mặc định trên iOS. */
export const TOUCH_TARGET = 44;

export const FONT = Platform.select({
  web: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "Segoe UI", system-ui, sans-serif',
  default: undefined,
});
