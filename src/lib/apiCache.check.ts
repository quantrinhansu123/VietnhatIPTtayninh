// Chay: npx tsx src/lib/apiCache.check.ts
import assert from 'node:assert/strict';

let calls = 0;
let status = 200;
const g = globalThis as any;
g.location = { origin: 'http://x' };
g.window = g;
g.fetch = async () => { calls++; return new Response('{"a":1}', { status }); };
const { installApiCache, clearApiCache } = await import('./apiCache');
installApiCache();

const get = (p: string, init?: RequestInit) => fetch(p, init);

// 1) 2 GET lien nhau -> 1 lan goi, ca 2 doc duoc body
let [a, b] = await Promise.all([get('/api/san-pham'), get('/api/san-pham')]);
assert.equal(calls, 1);
assert.deepEqual(await a.json(), { a: 1 });
assert.deepEqual(await b.json(), { a: 1 });
await (await get('/api/san-pham')).text();
assert.equal(calls, 1);

// 2) route van hanh khong cache
calls = 0; clearApiCache();
await get('/api/kho/phieu'); await get('/api/kho/phieu');
assert.equal(calls, 2);

// 3) POST xoa cache
calls = 0;
await get('/api/san-pham'); assert.equal(calls, 1);
await fetch('/api/khach-hang', { method: 'POST', body: '{}' }); assert.equal(calls, 2);
await get('/api/san-pham'); assert.equal(calls, 3);

// 4) no-store bo qua cache
calls = 0; clearApiCache();
await get('/api/san-pham', { cache: 'no-store' }); await get('/api/san-pham', { cache: 'no-store' });
assert.equal(calls, 2);

// 5) loi 500 khong duoc cache
calls = 0; clearApiCache(); status = 500;
await get('/api/cai-dat'); await get('/api/cai-dat');
assert.equal(calls, 2);

console.log('apiCache OK');
