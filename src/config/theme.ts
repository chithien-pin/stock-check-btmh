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
 * Bảng màu theo thương hiệu xanh BTMH. Hex được chỉnh để đạt WCAG AA
 * (chữ ≤ 17 pt: 4.5:1), vì systemBlue #007AFF + chữ trắng chỉ đạt 4.02:1.
 */
export const LIGHT: ThemeColors = {
  background: '#E8F2FC',
  card: '#FFFFFF',
  cardAlt: '#D4E6F8',
  text: '#000000',
  textMuted: 'rgba(60,60,67,0.73)',
  placeholder: 'rgba(60,60,67,0.82)',
  border: '#A9C8E8',
  separator: 'rgba(0,70,140,0.22)',
  fill: 'rgba(0,98,206,0.12)',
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
  grouped: '#E8F2FC',
};

/** Desktop web: nền trung tính giống dashboard macOS, vẫn giữ xanh thương hiệu cho hành động. */
export const DESKTOP_LIGHT: ThemeColors = {
  ...LIGHT,
  background: '#F5F5F7',
  card: '#FFFFFF',
  cardAlt: '#EBEBF0',
  textMuted: 'rgba(60,60,67,0.73)',
  placeholder: 'rgba(60,60,67,0.78)',
  border: '#D1D1D6',
  separator: 'rgba(60,60,67,0.18)',
  fill: 'rgba(60,60,67,0.08)',
  inputBg: '#FFFFFF',
  grouped: '#F5F5F7',
};

export const DARK: ThemeColors = {
  background: '#071422',
  card: '#102033',
  cardAlt: '#173049',
  text: '#FFFFFF',
  textMuted: 'rgba(235,235,245,0.6)',
  placeholder: 'rgba(235,235,245,0.68)',
  border: '#2A4664',
  separator: 'rgba(90,140,190,0.45)',
  fill: 'rgba(63,158,255,0.16)',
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
  inputBg: '#102033',
  grouped: '#071422',
};

export const DESKTOP_DARK: ThemeColors = {
  ...DARK,
  background: '#1C1C1E',
  card: '#2C2C2E',
  cardAlt: '#3A3A3C',
  border: '#3A3A3C',
  separator: 'rgba(84,84,88,0.65)',
  fill: 'rgba(255,255,255,0.08)',
  inputBg: '#2C2C2E',
  grouped: '#1C1C1E',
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

/** Web desktop: sidebar + vùng nội dung, không dùng cột điện thoại. */
export const DESKTOP_BREAKPOINT = 768;
export const DESKTOP_SIDEBAR_WIDTH = 248;
export const DESKTOP_CONTENT_MAX = 960;
/** Nền màn login, trùng primary để chữ trắng đạt tương phản. */
export const LOGIN_BG = '#0062CE';
