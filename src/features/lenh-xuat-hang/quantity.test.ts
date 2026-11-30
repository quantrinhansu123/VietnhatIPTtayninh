import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseShippingQuantity, formatShippingQuantity } from './quantity';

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
