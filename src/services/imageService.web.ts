import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { IMAGE_PRESETS, type ImageQualityPreset } from '@/config/appConfig';

/*
 * Bản web: trình duyệt không có hệ thống file, nên ảnh được giữ dưới dạng data URI
 * (`data:image/jpeg;base64,...`) và lưu cùng bản ghi trong SQLite (OPFS/IndexedDB).
 * URL `blob:` của trình duyệt mất hiệu lực khi tải lại trang nên không dùng để lưu.
 */

export interface CompressedImage {
  uri: string;
  width: number;
  height: number;
}

const DATA_PREFIX = /^data:[^;]+;base64,/;

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(DATA_PREFIX, ''));
    reader.onerror = () => reject(reader.error ?? new Error('Không đọc được ảnh.'));
    reader.readAsDataURL(blob);
  });
}

export async function compressAndStoreImage(
  sourceUri: string,
  _baseName: string,
  presetKey: ImageQualityPreset['key'],
): Promise<CompressedImage> {
  const preset = IMAGE_PRESETS[presetKey];
  const original = await ImageManipulator.manipulate(sourceUri).renderAsync();
  const longEdge = Math.max(original.width, original.height);

  let working = original;
  if (longEdge > preset.maxEdge) {
    const resize =
      original.width >= original.height ? { width: preset.maxEdge } : { height: preset.maxEdge };
    working = await ImageManipulator.manipulate(original).resize(resize).renderAsync();
  }

  const saved = await working.saveAsync({ compress: preset.quality, format: SaveFormat.JPEG, base64: true });
  const base64 = saved.base64 ?? (await blobToBase64(await (await fetch(saved.uri)).blob()));
  if (saved.uri.startsWith('blob:')) URL.revokeObjectURL(saved.uri);
  return { uri: `data:image/jpeg;base64,${base64}`, width: saved.width, height: saved.height };
}

export function promoteImage(draftUri: string, _recordId: string): string {
  return draftUri;
}

export async function readImageBase64(path: string): Promise<string> {
  if (DATA_PREFIX.test(path)) return path.replace(DATA_PREFIX, '');
  return blobToBase64(await (await fetch(path)).blob());
}

export function imageExists(path: string | null | undefined): boolean {
  return Boolean(path);
}

export function deleteImageFile(_path: string | null | undefined): void {
  // Ảnh nằm trong bản ghi; xóa bản ghi hoặc đặt anh_local = NULL là đủ.
}
