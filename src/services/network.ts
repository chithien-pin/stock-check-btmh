import * as Network from 'expo-network';

/** Có mạng (kết nối + internet) hay không. Khi không xác định được thì coi là có để request tự báo lỗi. */
export async function isOnline(): Promise<boolean> {
  try {
    const state = await Network.getNetworkStateAsync();
    return Boolean(state.isConnected) && state.isInternetReachable !== false;
  } catch {
    return true;
  }
}
