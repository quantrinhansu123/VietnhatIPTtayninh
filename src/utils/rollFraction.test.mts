import assert from 'node:assert/strict';
import { parseRollQty, formatRollQty, roundRollQty, rollQtyAtLeast, rollQtyExceeds } from './rollFraction.ts';
for (const [t, v] of [['1/4', .25], ['1/5', .2], ['2/7', 2 / 7], ['1/3', 1 / 3], ['0,25', .25], ['0.5', .5], ['1', 1], ['4/4', 1], [' 1 / 8 ', .125]] as const)
  assert(Math.abs(parseRollQty(t) - v) < 1e-12, t);
for (const bad of ['', 'abc', '1/0', '0/5', '3/2', '1/', '/2', '0', '-1', '1+1/3', '1.5', '1/2/3', '1e-1', '0,0'])
  assert(Number.isNaN(parseRollQty(bad)), 'should reject ' + bad);
for (const [v, s] of [[.25, '1/4'], [.2, '1/5'], [roundRollQty(1 / 3), '1/3'], [roundRollQty(2 / 3), '2/3'], [roundRollQty(1 / 7), '1/7'], [1, '1'], [.5, '1/2'], [.37, '0,37'], [1.25, '1+1/4']] as const)
  assert.equal(formatRollQty(v), s, String(v));
// 3 phần 1/3 đã làm tròn vẫn đủ 1, không bị coi là vượt
const sum3 = 3 * roundRollQty(1 / 3);
assert(rollQtyAtLeast(sum3, 1) && !rollQtyExceeds(sum3, 1));
assert(rollQtyExceeds(1.01, 1) && !rollQtyAtLeast(.99, 1));
console.log('rollFraction PASS');
import { validateExportItemQty } from './rollFraction.ts';
assert.deepEqual(validateExportItemQty('', 'ABC_001'), { ok: true, value: 1 });
assert.deepEqual(validateExportItemQty(0.25, 'ABC_001'), { ok: true, value: .25 });
assert.equal((validateExportItemQty('1/4', 'ABC_001') as any).value, .25);
assert.equal((validateExportItemQty('1/5', 'ABC+9') as any).value, .2);
for (const bad of ['1/', '1/0', 'x', '0', '-1', '2', '3/2']) assert.equal(validateExportItemQty(bad, 'ABC_001').ok, false, bad);
assert.deepEqual(validateExportItemQty(5, 'ABC'), { ok: true, value: 5 }); // mã thêm tay không hậu tố
console.log('validate PASS');
import { formatFractionalQty, ROLL_QTY_MIN } from './rollFraction.ts';
// chặn SL quá nhỏ và quá nhiều chữ số thập phân (dung sai không che xuất vượt)
for (const bad of ['0,001', '0.0099', '1/200', '0,12345']) assert(Number.isNaN(parseRollQty(bad)), bad);
assert(!Number.isNaN(parseRollQty('1/99')) && !Number.isNaN(parseRollQty('0,01')) && ROLL_QTY_MIN === 0.01);
// hiển thị
assert.equal(formatFractionalQty(0.25), '1/4'); assert.equal(formatFractionalQty(2.3333), '2+1/3');
assert.equal(formatFractionalQty(3), null); assert.equal(formatFractionalQty(2.5), '2+1/2'); assert.equal(formatFractionalQty(0.14), null); assert.equal(formatFractionalQty(0.33), null);
// vòng lặp lưu 4 chữ số rồi hiển thị lại: mọi a/b (b ≤ 20) khôi phục đúng
for (let b = 2; b <= 20; b++) for (let a = 1; a < b; a++) {
  const stored = roundRollQty(a / b);
  const shown = formatFractionalQty(stored)!; const [n, d] = shown.split('/').map(Number);
  assert(Math.abs(n / d - a / b) < 1e-9, `${a}/${b} -> ${shown}`);
}
// dung sai không cho vượt: lệnh 1 cuộn, đã xuất 1, thêm phần lẻ nhỏ nhất hợp lệ 1/99 → phải bị coi là vượt
assert(rollQtyExceeds(1 + 1 / 99, 1));
// 2/3 lưu thành 0.6667 + 1/3 thật: không bị chặn nhầm
assert(!rollQtyExceeds(roundRollQty(2 / 3) + 1 / 3, 1));
// 10 dòng 1/3 làm tròn lên (0.3333 thấp, 2/3 = 0.6667 cao) cộng trên lệnh 3.3333: kiểm tra biên dung sai
assert(!rollQtyExceeds(10 * roundRollQty(2 / 3) , 20 / 3));
console.log('display+tolerance PASS');
