import { create } from 'zustand';

import type { ExistingCount, Product } from '@/types';

/**
 * Trạng thái tạm của luồng "quét -> (tạo sản phẩm) -> cân & chụp -> lưu".
 * Không persist: nếu app bị tắt giữa chừng thì làm lại từ bước quét.
 */
interface DraftState {
  code: string;
  product: Product | null;
  /** id bản ghi sẽ lưu (mới, hoặc id cũ nếu chọn "ghi đè"). */
  recordId: string | null;
  existing: ExistingCount[];
  /** Mã không có trong danh sách của tab và người kiểm đã đồng ý thêm dòng mới. */
  allowAppend: boolean;
  /** Dòng trên Sheet cần ghi đè. */
  rowHint: number | null;
  /** Ảnh đã nén, lưu trong thư mục tài liệu của app. */
  photoUri: string | null;
  /** Mốc thời gian bắt đầu kiểm kê sản phẩm này (ISO). */
  startedAt: string | null;

  start: (input: {
    code: string;
    product: Product | null;
    recordId: string;
    existing: ExistingCount[];
    allowAppend?: boolean;
    rowHint?: number | null;
  }) => void;
  setProduct: (product: Product) => void;
  setPhoto: (uri: string | null) => void;
  reset: () => void;
}

const EMPTY = {
  code: '',
  product: null,
  recordId: null,
  existing: [],
  allowAppend: false,
  rowHint: null,
  photoUri: null,
  startedAt: null,
} as const;

export const useDraftStore = create<DraftState>()((set) => ({
  ...EMPTY,
  existing: [],
  start: ({ code, product, recordId, existing, allowAppend = false, rowHint = null }) =>
    set({
      code,
      product,
      recordId,
      existing,
      allowAppend,
      rowHint,
      photoUri: null,
      startedAt: new Date().toISOString(),
    }),
  setProduct: (product) => set({ product }),
  setPhoto: (photoUri) => set({ photoUri }),
  reset: () => set({ ...EMPTY, existing: [] }),
}));
