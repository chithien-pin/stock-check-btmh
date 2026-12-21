import * as Crypto from 'expo-crypto';

/**
 * Chuỗi đầu vào để băm PIN. Phải KHỚP với hàm `hashPin_` trong apps-script/Code.gs:
 * sha256(`${salt}:${tên viết thường đã trim}:${pin}`) dạng hex.
 */
export function pinHashInput(salt: string, name: string, pin: string): string {
  return `${salt}:${name.trim().toLowerCase()}:${pin}`;
}

export async function hashPin(salt: string, name: string, pin: string): Promise<string> {
  return Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    pinHashInput(salt, name, pin),
    { encoding: Crypto.CryptoEncoding.HEX },
  );
}
