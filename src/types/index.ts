import type { WeightUnit } from '@/config/units';

export type ProductType = 'vang' | 'bac' | 'da_quy';

export const PRODUCT_TYPE_LABEL: Record<ProductType, string> = {
  vang: 'Vàng',
  bac: 'Bạc',
  da_quy: 'Đá quý',
};

export interface Product {
  product_code: string;
  ten_san_pham: string;
  nhom_hang: string;
  loai: ProductType | '';
  tuoi_vang_hoac_do_tinh_khiet: string;
  nha_phan_phoi: string;
  /** Khối lượng theo sổ sách (chỉ), nếu có. */
  kl_so_sach_chi: number | null;
  so_luong_so_sach: number | null;
  ghi_chu: string;
  created_at?: string;
}

export type QcResult = 'dat' | 'khong_dat';

export interface QcState {
  dau_dong: QcResult;
  tem_vi: QcResult;
  mau_ma: QcResult;
  ngoai_quan: QcResult;
}

export type WeightSource = 'tay' | 'ocr';

export type RecordSyncStatus = 'pending' | 'synced' | 'failed';

export interface CountRecord extends QcState {
  /** UUID tạo trên máy, đồng thời là idempotency key. */
  id: string;
  session_id: string;
  /** Tên tab biên bản trong Google Sheet mà bản ghi được ghi vào. */
  tab: string;
  /** Cho phép thêm dòng mới nếu mã không có trong danh sách của tab (người kiểm đã đồng ý). */
  allow_append: boolean;
  /** Dòng trên Sheet cần ghi đè (khi chọn "ghi đè" một lần kiểm đã có). */
  row_hint: number | null;
  dot_kiem_ke: string;
  kho_quay: string;
  product_code: string;
  ten_san_pham: string;
  nhom_hang: string;
  trong_luong_chi: number;
  trong_luong_g: number;
  /** Đơn vị người dùng đã nhập. */
  don_vi: WeightUnit;
  /** Giá trị gốc người dùng đã nhập (theo `don_vi`). */
  gia_tri_nhap: number;
  so_luong: number;
  chi_tiet_khong_dat: string;
  ghi_chu: string;
  nguon_trong_luong: WeightSource;
  anh_local: string | null;
  anh_url: string | null;
  nguoi_kiem: string;
  thiet_bi: string;
  /** ISO 8601. */
  thoi_gian: string;
  sync_status: RecordSyncStatus;
  created_at: string;
  updated_at: string;
}

export interface Session {
  id: string;
  ten: string;
  /** YYYY-MM-DD */
  ngay: string;
  kho_quay: string;
  /** Tên tab biên bản trong Google Sheet (ví dụ "kiemke1"). */
  tab: string;
  created_at: string;
}

export interface Employee {
  ten: string;
  pin_hash: string;
  vai_tro?: string;
  email?: string;
}

/** Bản ghi kiểm kê đã có (trả về từ findByCode) để cảnh báo trùng trong đợt. */
export interface ExistingCount {
  /** Rỗng nếu dòng được điền tay trên Sheet (không do app ghi). */
  id: string;
  /** Số dòng trên Sheet. */
  row?: number | null;
  trong_luong_chi: number | null;
  thoi_gian: string;
  nguoi_kiem: string;
  /** true nếu bản ghi nằm trong máy này. */
  local?: boolean;
}

export type OutboxKind = 'create_product' | 'update_product' | 'save_record' | 'delete_record';
export type OutboxStatus = 'pending' | 'syncing' | 'failed';

export interface OutboxItem {
  /** Khóa chính của dòng hàng đợi (UUID). */
  id: string;
  kind: OutboxKind;
  /** Đối tượng được tác động: id bản ghi hoặc mã sản phẩm. Cũng là idempotency key phía server. */
  refId: string;
  payload: Record<string, unknown>;
  /** Đường dẫn ảnh cục bộ chờ upload (chỉ với save_record). */
  imagePath: string | null;
  status: OutboxStatus;
  attempts: number;
  lastError: string | null;
  nextAttemptAt: number;
  createdAt: number;
  updatedAt: number;
}
