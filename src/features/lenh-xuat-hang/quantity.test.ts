import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseShippingQuantity, formatShippingQuantity, normalizeShippingLineQuantity, normalizeShippingQuantityText } from './quantity';

test('số lượng hỗn số được giữ nguyên và dùng giá trị đúng để tính', () => {
  const value = parseShippingQuantity('1+1/3')!;
  assert.equal(value, 4 / 3);
  assert.equal(formatShippingQuantity(value, '1+1/3'), '1+1/3');
  assert.equal(formatShippingQuantity(value), '1+1/3');
  assert.equal(value * 300, 400);
  assert.equal(parseShippingQuantity('1/0'), null);
  assert.equal(parseShippingQuantity('1+'), null);
  assert.equal(parseShippingQuantity('1,5'), 1.5);
  assert.equal(formatShippingQuantity(1.25), '1+1/4');
});

test('73+2/3 gõ từng ký tự rồi lưu giữ nguyên giá trị, không làm tròn 2 chữ số', () => {
  const typed = ['7', '73', '73+', '73+2', '73+2/', '73+2/3'];
  const values = typed.map(text => parseShippingQuantity(text));
  assert.deepEqual(values.map(v => v == null), [false, false, true, true, true, false]);
  const value = parseShippingQuantity('73+2/3')!;
  assert.ok(Math.abs(value - 73.666666666667) < 1e-9);
  const asNumber = (raw: unknown) => Number(raw);
  // Lưu server: số gửi lên giữ nguyên, so_luong_text khớp lại giá trị nên được giữ
  const saved = normalizeShippingLineQuantity(value, asNumber);
  assert.equal(saved, value);
  assert.ok(Math.abs(parseShippingQuantity('73+2/3')! - saved) < 1e-9);
  // Tải lại không có text: hiển thị lại đúng hỗn số
  assert.equal(formatShippingQuantity(saved), '73+2/3');
  // Dữ liệu nhập dạng chuỗi
  assert.equal(normalizeShippingLineQuantity('73+2/3', asNumber), value);
  assert.equal(normalizeShippingLineQuantity('1,5', asNumber), 1.5);
  assert.equal(normalizeShippingLineQuantity(5, asNumber), 5);
  assert.equal(normalizeShippingLineQuantity(-1, asNumber), 0);
  assert.equal(normalizeShippingLineQuantity('abc', () => 0), 0);
  // Đối chiếu kho: 3 dòng 73+2/3 cộng lại đúng 221
  assert.ok(Math.abs(saved * 3 - 221) < 1e-9);
});

test('ký tự / + full-width hoặc dấu chia từ IME được chuẩn hóa', () => {
  const expected = parseShippingQuantity('73+2/3')!;
  for (const text of ['73＋2／3', '73+2∕3', '73+2⁄3', '７３+２/３', '73 + 2 / 3', '73+2÷3']) {
    assert.equal(parseShippingQuantity(text), expected, text);
  }
  assert.equal(normalizeShippingQuantityText('１／４'), '1/4');
});
