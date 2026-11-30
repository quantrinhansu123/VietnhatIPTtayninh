import assert from 'node:assert/strict';
import { compareCutLengths } from './cutLength.mjs';

assert.deepEqual(compareCutLengths(138, 50, [{ length: 40, quantity: 150 }, { length: 19.5, quantity: 50 }]),
  { sourceCm: 6900, destinationCm: 6975, differenceCm: -75 });
assert.equal(compareCutLengths(138, 50, [{ length: 40, quantity: 149 }]).destinationCm, 5960);
assert.equal(compareCutLengths(100, 2, [{ length: 50, quantity: 4 }]).differenceCm, 0);
assert.equal(compareCutLengths(100, 2, [{ length: 50, quantity: 3 }]).differenceCm, 50);
for (const invalid of [null, 0, -1, NaN, Infinity]) {
  assert.equal(compareCutLengths(invalid, 2, [{ length: 50, quantity: 3 }]), null);
  assert.equal(compareCutLengths(100, 2, [{ length: 50, quantity: invalid }]), null);
}
assert.equal(compareCutLengths(100, 2, []), null);
console.log('PASS cut length comparison');
