# 02 – Cache dữ liệu danh mục (không tải lại khi đổi tab)

## Vấn đề
Mỗi panel tự `fetch('/api/san-pham')`, `/api/danh-sach-may`, `/api/cai-dat`… trong `useEffect` khi mount. Đổi tab → unmount/mount → gọi lại. Nhiều panel con cùng lúc gọi cùng URL → request trùng. Có ~200 chỗ gọi, sửa từng chỗ là rủi ro.

## Giải pháp: 1 lớp cache bọc `window.fetch` (một file, cài 1 lần)

Tạo `src/lib/apiCache.ts`, gọi `installApiCache()` trong `src/main.tsx` trước `createRoot`.

Hành vi:
1. **Chỉ áp dụng** cho request `GET` (hoặc không có method), cùng origin, `pathname` bắt đầu bằng một prefix trong whitelist:
   ```ts
   const CACHE_PREFIXES = ['/api/san-pham', '/api/danh-sach-may', '/api/cai-dat', '/api/kho-nvl', '/api/nhan-su', '/api/khach-hang', '/api/danh-sach-xe', '/api/quy-doi-vat-lieu'];
   ```
   **Không** cache: `/api/kho/*`, `/api/lenh-*`, `/api/don-hang`, báo cáo, cân, tồn kho – dữ liệu vận hành phải luôn mới.
2. Bỏ qua cache nếu request có `cache: 'no-store'` / `'reload'` hoặc header `x-no-cache`.
3. Key = URL đầy đủ (gồm query). Cache entry `{ time, promise<Response> }`.
   - Đang có request cùng key chưa xong → trả lại promise đó (gộp request trùng).
   - Có entry < **TTL 60 giây** → trả `response.clone()`.
   - Ngược lại gọi `originalFetch`, lưu promise; nếu `!res.ok` hoặc lỗi mạng → xoá entry (không cache lỗi).
   - Luôn trả `res.clone()` cho người gọi, giữ bản gốc trong cache.
4. **Xoá cache khi ghi**: mọi request `POST/PUT/PATCH/DELETE` tới `/api/*` → sau khi response về (ok hay không), xoá toàn bộ cache (đơn giản, an toàn; ghi ít hơn đọc rất nhiều).
5. Export `clearApiCache()` để chỗ nào cần ép làm mới gọi được (vd nút "Làm mới" nếu có).
6. Ghi chú `// ponytail: TTL 60s toàn cục; người dùng khác sửa danh mục thì tối đa 60s sau mới thấy. Cần realtime thì dùng Supabase realtime để clearApiCache().`

Khung tham khảo (~50 dòng):
```ts
const TTL = 60_000;
const cache = new Map<string, { time: number; promise: Promise<Response> }>();
export const clearApiCache = () => cache.clear();
export function installApiCache() {
  const original = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const req = new Request(input, init); // chỉ để đọc method/url/headers
    const url = new URL(req.url, location.origin);
    const method = req.method.toUpperCase();
    if (url.origin !== location.origin || !url.pathname.startsWith('/api/')) return original(input, init);
    if (method !== 'GET') return original(input, init).finally(clearApiCache);
    if (!CACHE_PREFIXES.some(p => url.pathname === p || url.pathname.startsWith(p + '/') || url.pathname.startsWith(p + '?'))) return original(input, init);
    if (init?.cache === 'no-store' || init?.cache === 'reload' || req.headers.has('x-no-cache')) return original(input, init);
    const key = url.href;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.time < TTL) return hit.promise.then(r => r.clone());
    const promise = original(input, init).then(res => { if (!res.ok) cache.delete(key); return res; }, err => { cache.delete(key); throw err; });
    cache.set(key, { time: Date.now(), promise });
    return promise.then(r => r.clone());
  };
}
```
Lưu ý: `new Request(input, init)` với body stream sẽ "tiêu" body → chỉ tạo Request khi method GET; với non-GET đọc method từ `init?.method` hoặc `input instanceof Request ? input.method : 'GET'`. Không dùng `new Request` cho non-GET.

## Kiểm tra tối thiểu (bắt buộc để lại)
`src/lib/apiCache.check.ts` – script nhỏ chạy bằng `npx tsx src/lib/apiCache.check.ts`, giả lập `window`/`fetch` (đếm số lần gọi) và `assert`:
- 2 lần GET `/api/san-pham` liền nhau → fetch gốc chỉ gọi 1 lần, cả 2 đọc được body.
- GET `/api/kho/phieu` → không cache (gọi 2 lần).
- POST bất kỳ `/api/*` → GET `/api/san-pham` tiếp theo gọi lại fetch gốc.
- Response 500 → không cache.

## Nghiệm thu
- Mở DevTools > Network: vào Đơn hàng → Lệnh xuất hàng → quay lại Đơn hàng trong 60s: `/api/khach-hang`, `/api/san-pham` không gọi lại.
- Sửa 1 khách hàng → màn hình khác thấy tên mới ngay.
- Phiếu xuất kho / quét QR vẫn luôn gọi server (không bị cache).
