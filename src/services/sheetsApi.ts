import { SYNC } from '@/config/appConfig';
import type { WeightUnit } from '@/config/units';
import type { Employee, ExistingCount, Product } from '@/types';
import { ApiError, type ApiErrorCode } from '@/utils/errors';

/**
 * Client mỏng gọi Google Apps Script Web App.
 *
 * Giao thức: POST JSON `{ action, token, payload }` (Content-Type text/plain để tránh preflight).
 * Phản hồi: `{ ok: true, data }` hoặc `{ ok: false, error: { code, message } }`.
 */

export interface ApiConfigValue {
  url: string;
  token: string;
}

export interface SheetsApiDeps {
  getConfig: () => ApiConfigValue;
  fetchImpl?: typeof fetch;
}

export interface FindByCodeResult {
  found: boolean;
  product: Product | null;
  /** Các dòng có mã này đã được kiểm trong tab. */
  counts: ExistingCount[];
  /** Số dòng có mã này chưa được kiểm. */
  freeRows?: number;
  /** Mã chưa có trong biên bản, vừa được điền từ tab Data vào dòng này. */
  filledFromData?: boolean;
  filledRow?: number | null;
}

export interface SheetTab {
  name: string;
  /** true nếu tab đúng mẫu biên bản (có hàng tiêu đề "STT"). */
  template: boolean;
}

export interface GetEmployeesResult {
  employees: Employee[];
  salt: string;
}

export interface GoogleLoginResult {
  ten: string;
  email: string;
  vai_tro?: string;
}

export interface OcrResult {
  value: number | null;
  unit: WeightUnit | null;
  display: string;
  confidence: number | null;
  /** Model đã trả kết quả (để chẩn đoán). */
  model?: string;
}

export interface BuildReportResult {
  sheetName: string;
  url: string;
  /** Số dòng đã kiểm. */
  rows: number;
  /** Tổng số sản phẩm đạt cả 4 tiêu chí. */
  passed: number;
}

export interface PingResult {
  service: string;
  version: string;
  time: string;
  tabs: string[];
  employeesTab: boolean;
  ocrConfigured: boolean;
  driveConfigured: boolean;
}

interface ResponseEnvelope<T> {
  ok: boolean;
  data?: T;
  error?: { code?: string; message?: string };
}

const SERVER_ERROR_CODES: Record<string, ApiErrorCode> = {
  AUTH: 'auth',
  VALIDATION: 'validation',
  NOT_FOUND: 'not_found',
  NOT_IN_LIST: 'validation',
  LOCKED: 'locked',
  OCR_NOT_CONFIGURED: 'ocr_not_configured',
};

function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error as { name?: string }).name === 'AbortError'
  );
}

export function createSheetsApi(deps: SheetsApiDeps) {
  const doFetch: typeof fetch = deps.fetchImpl ?? ((...args) => fetch(...args));

  async function call<T>(
    action: string,
    payload: Record<string, unknown> = {},
    timeoutMs: number = SYNC.requestTimeoutMs,
  ): Promise<T> {
    const { url, token } = deps.getConfig();
    if (!url || !token) {
      throw new ApiError('not_configured', 'Chưa cấu hình URL hoặc token Apps Script.');
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response: Response;
    let text: string;
    try {
      response = await doFetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action, token, payload }),
        signal: controller.signal,
      });
      text = await response.text();
    } catch (error) {
      if (isAbortError(error)) throw new ApiError('timeout', 'Hết thời gian chờ phản hồi.');
      throw new ApiError('network', 'Không kết nối được máy chủ.');
    } finally {
      clearTimeout(timer);
    }

    let envelope: ResponseEnvelope<T>;
    try {
      envelope = JSON.parse(text) as ResponseEnvelope<T>;
    } catch {
      const code: ApiErrorCode = response.status >= 500 ? 'server' : 'bad_response';
      throw new ApiError(code, `Phản hồi không phải JSON (HTTP ${response.status}).`);
    }

    if (!envelope.ok) {
      const serverCode = envelope.error?.code ?? '';
      const code = SERVER_ERROR_CODES[serverCode] ?? 'server';
      const message = envelope.error?.message ?? 'Lỗi từ Apps Script.';
      // Lỗi script không rõ nguyên nhân vẫn cho phép thử lại có giới hạn.
      throw new ApiError(code, message);
    }
    return envelope.data as T;
  }

  return {
    ping: () => call<PingResult>('ping'),

    getEmployees: () => call<GetEmployeesResult>('getEmployees'),

    loginWithGoogle: (idToken: string) => call<GoogleLoginResult>('loginWithGoogle', { id_token: idToken }),

    listTabs: () => call<{ tabs: SheetTab[] }>('listTabs'),

    findByCode: (code: string, tab: string) => call<FindByCodeResult>('findByCode', { product_code: code, tab }),

    /** Chỉ còn để xả các mục hàng đợi cũ; sản phẩm giờ đi kèm bản ghi kiểm kê. */
    createProduct: (product: Record<string, unknown>) => call<unknown>('createProduct', product),

    updateProduct: (product: Record<string, unknown>) => call<unknown>('updateProduct', product),

    saveCountRecord: (record: Record<string, unknown>) =>
      call<{ id: string; mode: 'inserted' | 'updated'; row: number; appended: boolean }>('saveCountRecord', record),

    deleteCountRecord: (args: Record<string, unknown>) => call<{ deleted: boolean }>('deleteCountRecord', args),

    uploadImage: (args: { id: string; base64: string; mimeType: string; product_code?: string }) =>
      call<{ url: string; fileId: string }>('uploadImage', args, SYNC.uploadTimeoutMs),

    ocrWeight: (args: { base64: string; mimeType: string }) =>
      call<OcrResult>('ocrWeight', args, SYNC.uploadTimeoutMs),

    buildReport: (args: { tab: string }) =>
      call<BuildReportResult>('buildReport', args, SYNC.uploadTimeoutMs),
  };
}

export type SheetsApi = ReturnType<typeof createSheetsApi>;
