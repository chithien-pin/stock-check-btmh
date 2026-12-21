export interface ThemeColors {
  background: string;
  card: string;
  cardAlt: string;
  text: string;
  textMuted: string;
  border: string;
  primary: string;
  onPrimary: string;
  danger: string;
  onDanger: string;
  success: string;
  warning: string;
  warningBg: string;
  dangerBg: string;
  successBg: string;
  overlay: string;
  inputBg: string;
}

export const LIGHT: ThemeColors = {
  background: '#F4F2EE',
  card: '#FFFFFF',
  cardAlt: '#EFEBE3',
  text: '#1B1A17',
  textMuted: '#6B665C',
  border: '#DDD7CA',
  primary: '#8A5A00',
  onPrimary: '#FFFFFF',
  danger: '#B3261E',
  onDanger: '#FFFFFF',
  success: '#1E7A34',
  warning: '#8A5A00',
  warningBg: '#FFF1D1',
  dangerBg: '#FCE4E1',
  successBg: '#DDF3E2',
  overlay: 'rgba(0,0,0,0.55)',
  inputBg: '#FFFFFF',
};

export const DARK: ThemeColors = {
  background: '#121110',
  card: '#1E1C19',
  cardAlt: '#2A2722',
  text: '#F3EFE6',
  textMuted: '#A8A296',
  border: '#3A362F',
  primary: '#E3B341',
  onPrimary: '#1B1400',
  danger: '#F2877F',
  onDanger: '#2B0907',
  success: '#6FD08A',
  warning: '#E3B341',
  warningBg: '#3A2F10',
  dangerBg: '#3F1C19',
  successBg: '#17301E',
  overlay: 'rgba(0,0,0,0.7)',
  inputBg: '#17150F',
};

export const SPACING = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const RADIUS = { sm: 8, md: 12, lg: 16 } as const;
/** Chiều cao tối thiểu của nút để dễ bấm một tay. */
export const TOUCH_MIN = 56;
