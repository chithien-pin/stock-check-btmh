import { Alert, Platform } from 'react-native';
import { create } from 'zustand';

export interface DialogButton {
  text: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
}

export interface DialogRequest {
  id: number;
  title: string;
  message: string;
  buttons: DialogButton[];
  cancelable: boolean;
  onDismiss?: () => void;
}

interface DialogState {
  queue: DialogRequest[];
  push: (request: DialogRequest) => void;
  shift: () => void;
}

/** Hàng đợi hộp thoại cho bản web (Alert của react-native-web không hiển thị gì). */
export const useDialogStore = create<DialogState>()((set) => ({
  queue: [],
  push: (request) => set((s) => ({ queue: [...s.queue, request] })),
  shift: () => set((s) => ({ queue: s.queue.slice(1) })),
}));

let nextId = 0;

/** Thay cho `Alert.alert`: hộp thoại hệ thống trên Android/iOS, hộp thoại trong app trên web. */
export function showDialog(
  title: string,
  message = '',
  buttons: DialogButton[] = [{ text: 'OK' }],
  options: { cancelable?: boolean; onDismiss?: () => void } = {},
): void {
  if (Platform.OS !== 'web') {
    Alert.alert(title, message, buttons, options);
    return;
  }
  useDialogStore.getState().push({
    id: ++nextId,
    title,
    message,
    buttons: buttons.length ? buttons : [{ text: 'OK' }],
    cancelable: options.cancelable ?? true,
    onDismiss: options.onDismiss,
  });
}
