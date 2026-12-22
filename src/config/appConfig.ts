import type { WeightUnit } from './units';

/** Các loại mã được bật khi quét. */
export const BARCODE_TYPES = [
  'qr',
  'code128',
  'code39',
  'ean13',
  'ean8',
  'upc_a',
  'itf14',
  'codabar',
] as const;

/** Mã 1D dễ đọc sai trên tem nhăn: yêu cầu đọc trùng nhau nhiều lần liên tiếp. */
export const SCAN = {
  /** Bỏ qua mã vừa quét trong khoảng thời gian này (ms). */
  cooldownMs: 2500,
  /** Số lần đọc giống nhau liên tiếp để chấp nhận barcode 1D. */
  confirmations1D: 2,
  /** Số lần cho QR (thường chính xác ngay). */
  confirmationsQr: 1,
  /** Thời gian tối đa giữa các lần đọc để tính là "liên tiếp" (ms). */
  confirmWindowMs: 1500,
  /** Mã ngắn hơn mức này bị coi là đọc sai. */
  minLength: 4,
  /** Các mức zoom camera (0..1) để lia tem nhỏ. */
  zoomLevels: [0, 0.15, 0.3],
} as const;

export interface ImageQualityPreset {
  key: 'low' | 'medium' | 'high';
  label: string;
  maxEdge: number;
  quality: number;
}

export const IMAGE_PRESETS: Record<ImageQualityPreset['key'], ImageQualityPreset> = {
  low: { key: 'low', label: 'Thấp (nhẹ, 1200px)', maxEdge: 1200, quality: 0.6 },
  medium: { key: 'medium', label: 'Vừa (1600px)', maxEdge: 1600, quality: 0.7 },
  high: { key: 'high', label: 'Cao (2000px)', maxEdge: 2000, quality: 0.8 },
};

export const DEFAULT_IMAGE_PRESET: ImageQualityPreset['key'] = 'medium';

/** Bắt buộc có ảnh khi lưu bản ghi kiểm kê. */
export const REQUIRE_PHOTO = true;

/** Ngưỡng cảnh báo trọng lượng. */
export const WEIGHT_CHECK = {
  /** Tải tối đa của cân (g). Mẫu cân OKS-DJ 523A: 520 g. */
  scaleMaxGram: 520,
  /** Dưới mức này (g) có thể là chưa đặt hàng lên cân hoặc đọc sai. */
  suspiciousMinGram: 0.01,
  /** Trên mức này (g) với trang sức là bất thường nếu không có sổ sách. */
  suspiciousMaxGram: 200,
  /** Sai lệch tương đối so với sổ sách cho phép (0.01 = 1%). */
  expectedRelativeTolerance: 0.01,
  /** Sai lệch tuyệt đối tối thiểu cho phép (chỉ). */
  expectedAbsoluteToleranceChi: 0.003,
} as const;

export const SYNC = {
  /** Số lần thử tối đa (không tính lỗi mạng) trước khi chuyển sang "lỗi". */
  maxAttempts: 8,
  baseBackoffMs: 5_000,
  maxBackoffMs: 10 * 60_000,
  networkRetryMs: 15_000,
  /** Chu kỳ tự đồng bộ khi còn mục chờ (ms). */
  pollIntervalMs: 30_000,
  /** Timeout request thường / upload ảnh / OCR (ms). */
  requestTimeoutMs: 30_000,
  uploadTimeoutMs: 90_000,
} as const;

export const DEFAULTS = {
  unit: 'chi' as WeightUnit,
  /** Đơn vị hiển thị trên cân điện tử (cân mẫu hiển thị theo lượng, ký hiệu TL). */
  scaleDisplayUnit: 'luong' as WeightUnit,
  enabledUnits: ['chi', 'g', 'luong'] as WeightUnit[],
  distributor: 'Công ty Cổ phần Vàng Bạc Đá Quý Bảo Tín Mạnh Hải',
  maxQuantity: 999,
  khoQuay: 'MH045 Vincom Grand Park Thủ Đức',
};

/** Các tiêu chí đánh giá chất lượng trên biên bản. */
export const QC_CRITERIA = [
  { key: 'dau_dong', label: 'Dấu đóng' },
  { key: 'tem_vi', label: 'Tem / vỉ' },
  { key: 'mau_ma', label: 'Mẫu / mã' },
  { key: 'ngoai_quan', label: 'Ngoại quan' },
] as const;

export type QcKey = (typeof QC_CRITERIA)[number]['key'];
