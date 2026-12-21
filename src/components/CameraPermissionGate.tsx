import type { PermissionResponse } from 'expo-camera';
import { Linking, Platform } from 'react-native';

import { Button, EmptyState, LoadingView } from '@/components/ui';

interface Props {
  permission: PermissionResponse | null;
  onRequest: () => Promise<unknown> | void;
  children: React.ReactNode;
}

/**
 * Hiển thị hướng dẫn phù hợp theo trạng thái quyền camera:
 * - chưa biết: đang tải
 * - chưa cấp (còn hỏi được): nút "Cấp quyền camera"
 * - bị từ chối vĩnh viễn: hướng dẫn mở Cài đặt hệ thống
 */
export function CameraPermissionGate({ permission, onRequest, children }: Props) {
  if (!permission) return <LoadingView message="Đang kiểm tra quyền camera..." />;
  if (permission.granted) return <>{children}</>;

  if (permission.canAskAgain) {
    return (
      <EmptyState
        icon="camera-outline"
        title="Cần quyền sử dụng camera"
        message="App dùng camera để quét mã trên tem và chụp ảnh sản phẩm cùng màn hình cân."
        action={<Button title="Cấp quyền camera" icon="camera-outline" onPress={() => void onRequest()} />}
      />
    );
  }

  if (Platform.OS === 'web') {
    return (
      <EmptyState
        icon="lock-closed-outline"
        title="Trình duyệt đang chặn camera"
        message="Bấm biểu tượng ổ khóa (hoặc aA trên Safari) cạnh thanh địa chỉ, cho phép Camera cho trang này, rồi tải lại trang. Trang phải mở bằng https."
        action={<Button title="Tải lại trang" icon="refresh-outline" onPress={() => globalThis.location?.reload()} />}
      />
    );
  }

  return (
    <EmptyState
      icon="lock-closed-outline"
      title="Quyền camera đang bị tắt"
      message={
        Platform.OS === 'ios'
          ? 'Vào Cài đặt > Kiểm kê BTMH > bật Camera, rồi quay lại app.'
          : 'Vào Cài đặt > Ứng dụng > Kiểm kê BTMH > Quyền > bật Camera, rồi quay lại app.'
      }
      action={<Button title="Mở Cài đặt của máy" icon="settings-outline" onPress={() => void Linking.openSettings()} />}
    />
  );
}
