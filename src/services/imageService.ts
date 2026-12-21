import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { IMAGE_PRESETS, type ImageQualityPreset } from '@/config/appConfig';

function capturesDirectory(): Directory {
  const dir = new Directory(Paths.document, 'captures');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

export interface CompressedImage {
  uri: string;
  width: number;
  height: number;
}

/**
 * Nén ảnh (cạnh dài tối đa theo cấu hình, JPEG) rồi lưu vào thư mục tài liệu của app
 * (không bị hệ điều hành dọn như thư mục cache) với tên `<baseName>.jpg`.
 */
export async function compressAndStoreImage(
  sourceUri: string,
  baseName: string,
  presetKey: ImageQualityPreset['key'],
): Promise<CompressedImage> {
  const preset = IMAGE_PRESETS[presetKey];

  // Render không biến đổi để biết kích thước thật (đã áp dụng hướng EXIF).
  const original = await ImageManipulator.manipulate(sourceUri).renderAsync();
  const longEdge = Math.max(original.width, original.height);

  let working = original;
  if (longEdge > preset.maxEdge) {
    const resize =
      original.width >= original.height ? { width: preset.maxEdge } : { height: preset.maxEdge };
    working = await ImageManipulator.manipulate(original).resize(resize).renderAsync();
  }

  const saved = await working.saveAsync({ compress: preset.quality, format: SaveFormat.JPEG });

  const target = new File(capturesDirectory(), `${baseName}.jpg`);
  if (target.exists) target.delete();
  const temp = new File(saved.uri);
  temp.move(target);

  return { uri: target.uri, width: saved.width, height: saved.height };
}

/** Đổi ảnh nháp thành ảnh chính thức `<recordId>.jpg` khi bản ghi được lưu. */
export function promoteImage(draftUri: string, recordId: string): string {
  const source = new File(draftUri);
  const target = new File(capturesDirectory(), `${recordId}.jpg`);
  if (source.uri === target.uri) return target.uri;
  if (target.exists) target.delete();
  source.move(target);
  return target.uri;
}

export async function readImageBase64(path: string): Promise<string> {
  return new File(path).base64();
}

export function imageExists(path: string | null | undefined): boolean {
  if (!path) return false;
  try {
    return new File(path).exists;
  } catch {
    return false;
  }
}

export function deleteImageFile(path: string | null | undefined): void {
  if (!path) return;
  try {
    const file = new File(path);
    if (file.exists) file.delete();
  } catch {
    // bỏ qua: file có thể đã bị xóa
  }
}
