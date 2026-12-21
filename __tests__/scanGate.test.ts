import { createScanGate, type ScanGateOptions } from '@/utils/scanGate';

const options: ScanGateOptions = {
  cooldownMs: 2000,
  confirmations1D: 2,
  confirmationsQr: 1,
  confirmWindowMs: 1000,
  minLength: 4,
};

function setup() {
  let t = 1_000;
  const gate = createScanGate(options, () => t);
  return {
    gate,
    advance: (ms: number) => {
      t += ms;
    },
  };
}

describe('createScanGate', () => {
  it('QR được chấp nhận ngay lần đầu và chuẩn hóa mã', () => {
    const { gate } = setup();
    expect(gate.accept('qr', ' btn1v10kdh-511002-056 ')).toBe('BTN1V10KDH-511002-056');
  });

  it('barcode 1D cần đọc trùng liên tiếp 2 lần', () => {
    const { gate, advance } = setup();
    expect(gate.accept('code128', '1011855547')).toBeNull();
    advance(200);
    expect(gate.accept('code128', '1011855547')).toBe('1011855547');
  });

  it('đọc sai xen kẽ sẽ không được chấp nhận', () => {
    const { gate, advance } = setup();
    expect(gate.accept('code128', '1011855547')).toBeNull();
    advance(100);
    expect(gate.accept('code128', '1011855541')).toBeNull();
    advance(100);
    expect(gate.accept('code128', '1011855547')).toBeNull();
  });

  it('hai lần đọc cách nhau quá lâu không tính là liên tiếp', () => {
    const { gate, advance } = setup();
    expect(gate.accept('ean13', '8938505974194')).toBeNull();
    advance(1500);
    expect(gate.accept('ean13', '8938505974194')).toBeNull();
    advance(100);
    expect(gate.accept('ean13', '8938505974194')).toBe('8938505974194');
  });

  it('chống quét lặp trong thời gian cooldown rồi cho quét lại', () => {
    const { gate, advance } = setup();
    expect(gate.accept('qr', 'ABCD-1234-5678')).toBe('ABCD-1234-5678');
    advance(500);
    expect(gate.accept('qr', 'ABCD-1234-5678')).toBeNull();
    advance(2000);
    expect(gate.accept('qr', 'ABCD-1234-5678')).toBe('ABCD-1234-5678');
  });

  it('mã khác được chấp nhận ngay dù đang cooldown', () => {
    const { gate, advance } = setup();
    expect(gate.accept('qr', 'AAAA-1111-2222')).not.toBeNull();
    advance(100);
    expect(gate.accept('qr', 'BBBB-1111-2222')).toBe('BBBB-1111-2222');
  });

  it('bỏ qua mã quá ngắn', () => {
    const { gate } = setup();
    expect(gate.accept('qr', '12')).toBeNull();
    expect(gate.accept('qr', '')).toBeNull();
  });

  it('reset xóa trạng thái cooldown', () => {
    const { gate } = setup();
    expect(gate.accept('qr', 'AAAA-1111-2222')).not.toBeNull();
    gate.reset();
    expect(gate.accept('qr', 'AAAA-1111-2222')).not.toBeNull();
  });
});
