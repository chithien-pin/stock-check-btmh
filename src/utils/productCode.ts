/**
 * Chuẩn hóa "mã sản phẩm" từ giá trị quét được hoặc nhập tay.
 * - Luôn trả về chuỗi (giữ nguyên số 0 đầu, không ép sang số).
 * - Bỏ ký tự điều khiển / zero-width / khoảng trắng thừa.
 * - Nếu là URL: lấy tham số `code|ma|sku|...` hoặc đoạn cuối của đường dẫn.
 * - Nếu chuỗi chứa mã dạng `ABC123-456-789` (như tem QR mẫu) thì trích đúng phần mã đó.
 * - Mã có chữ cái được đổi sang chữ hoa.
 */

const ZERO_WIDTH = /[\u200B-\u200D\uFEFF\u2060]/g;
const CONTROL = /[\u0000-\u001F\u007F-\u009F]/g;
const DASHES = /[\u2010-\u2015\u2212]/g;
const URL_PREFIX = /^[a-z][a-z0-9+.-]*:\/\//i;
const URL_PARAM = /[?&](?:product_code|ma_hang|ma|code|sku|id)=([^&#]+)/i;
/** Ví dụ: BTN1V10KDH-511002-056, 24CHV49KD0-510008-055 */
const STRUCTURED_CODE = /[A-Za-z0-9]{4,}(?:-[A-Za-z0-9]+){1,}/;

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function extractFromUrl(value: string): string {
  const param = URL_PARAM.exec(value);
  if (param?.[1]) return safeDecode(param[1].replace(/\+/g, ' '));
  const withoutQuery = value.replace(URL_PREFIX, '').split(/[?#]/)[0] ?? '';
  const segments = withoutQuery.split('/').filter(Boolean);
  // segments[0] là host, chỉ lấy đoạn đường dẫn nếu có.
  if (segments.length > 1) return safeDecode(segments[segments.length - 1] ?? '');
  return value;
}

export function normalizeProductCode(raw: string | null | undefined): string {
  if (raw == null) return '';
  let value = String(raw)
    .normalize('NFKC')
    .replace(ZERO_WIDTH, '')
    .replace(CONTROL, ' ')
    .replace(DASHES, '-')
    .trim();
  if (!value) return '';

  if (URL_PREFIX.test(value)) {
    value = extractFromUrl(value).trim();
  }

  const structured = STRUCTURED_CODE.exec(value);
  if (structured && (value.length !== structured[0].length || /\s/.test(value))) {
    value = structured[0];
  }

  value = value.replace(/\s+/g, '');
  if (/[A-Za-z]/.test(value)) value = value.toUpperCase();
  return value;
}

export function isPlausibleProductCode(code: string, minLength = 4): boolean {
  return code.length >= minLength && code.length <= 64;
}

/** So khớp hai mã sau khi chuẩn hóa. */
export function sameProductCode(a: string, b: string): boolean {
  const na = normalizeProductCode(a);
  return na !== '' && na === normalizeProductCode(b);
}
