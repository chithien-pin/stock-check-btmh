import { showDialog } from './dialog';

/** Hộp thoại xác nhận dạng Promise. Trả về true nếu người dùng chọn nút xác nhận. */
export function confirmAsync(
  title: string,
  message: string,
  confirmText = 'Đồng ý',
  cancelText = 'Kiểm tra lại',
  destructive = false,
): Promise<boolean> {
  return new Promise((resolve) => {
    showDialog(
      title,
      message,
      [
        { text: cancelText, style: 'cancel', onPress: () => resolve(false) },
        { text: confirmText, style: destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}
