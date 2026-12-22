export type ApiErrorCode =
  | 'not_configured'
  | 'network'
  | 'timeout'
  | 'auth'
  | 'bad_response'
  | 'validation'
  | 'not_found'
  | 'locked'
  | 'server'
  | 'ocr_not_configured'
  | 'unknown';

const RETRYABLE: ReadonlySet<ApiErrorCode> = new Set<ApiErrorCode>([
  'network',
  'timeout',
  'locked',
  'server',
  'bad_response',
  'unknown',
]);

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly retryable: boolean;

  constructor(code: ApiErrorCode, message: string, options?: { retryable?: boolean }) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.retryable = options?.retryable ?? RETRYABLE.has(code);
  }
}

/** Lỗi do mất mạng / timeout: không tính vào số lần thử của hàng đợi. */
export function isConnectivityError(error: unknown): boolean {
  return error instanceof ApiError && (error.code === 'network' || error.code === 'timeout');
}

export function isNotConfiguredError(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'not_configured';
}

/** Thông điệp tiếng Việt để hiển thị cho người dùng. */
export function userMessage(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'not_configured':
        return 'Chưa cấu hình URL/token Apps Script. Vào Cài đặt để nhập.';
      case 'network':
        return 'Không kết nối được máy chủ. Kiểm tra mạng.';
      case 'timeout':
        return 'Máy chủ phản hồi quá lâu. Thử lại sau.';
      case 'auth':
        return error.message || 'Token không đúng hoặc không có quyền. Kiểm tra lại token trong Cài đặt.';
      case 'bad_response':
        return 'Phản hồi không hợp lệ. Kiểm tra URL Web App và quyền truy cập "Anyone".';
      case 'locked':
        return 'Sheet đang bận do nhiều người ghi cùng lúc. Sẽ tự thử lại.';
      case 'ocr_not_configured':
        return 'Chưa cấu hình dịch vụ đọc số (Gemini) trong Apps Script.';
      default:
        return error.message || 'Có lỗi xảy ra.';
    }
  }
  if (error instanceof Error) return error.message;
  return 'Có lỗi xảy ra.';
}
