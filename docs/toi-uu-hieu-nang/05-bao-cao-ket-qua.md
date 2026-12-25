# 05 – Báo cáo kết quả audit & tối ưu (theo skill vercel-react-best-practices)

Skill cài tại `~/.claude/skills/vercel-react-best-practices` (từ github.com/vercel-labs/agent-skills, thư mục `skills/react-best-practices`, chỉ gồm file markdown). Dự án là SPA Vite (không phải Next.js) nên các rule `server-*` không áp dụng.

## 1. Tình trạng ban đầu
Một file JS 5,9 MB chứa toàn bộ app, ảnh PNG ~9,7 MB, mỗi lần mở app đều gọi `/api/reports`, font Google nạp qua `@import` trong CSS.

## 2. Bottleneck và cách xử lý
| Rule | Vấn đề | Xử lý |
|---|---|---|
| `bundle-dynamic-imports` | 60 màn hình import tĩnh | `React.lazy` + `Suspense` + `manualChunks` (kế hoạch 01) |
| `client-swr-dedup` | request danh mục trùng/lặp | `src/lib/apiCache.ts` (kế hoạch 02) |
| `bundle-preload` | lần mở màn đầu phải chờ chunk | prefetch 6 màn hình hay dùng khi rảnh (kế hoạch 04) |
| Asset | ảnh PNG nặng, chưa cache | WebP + header `immutable` (kế hoạch 03) |
| `async-*` / không tải thừa | `fetchReports()` gọi `/api/reports` ở mount, đổi tab dashboard, popstate, sau đồng bộ offline — nhưng state `reports` **không được hiển thị ở đâu** (chỉ ghi), còn `JSON.stringify` cả danh sách vào localStorage | Bỏ 4 lệnh gọi GET, bỏ cache localStorage và `isFetchLoading` (đã grep xác nhận không có chỗ đọc). POST lưu báo cáo giữ nguyên |
| `client-event-listeners`/polling | `don-hang` và `ke-hoach-san-xuat` poll tồn kho 5 giây kể cả khi tab ẩn | Chỉ poll khi `!document.hidden` |
| `rendering-resource-hints` | Google Fonts `@import` trong CSS → tải nối tiếp, chặn render | `<link rel=preconnect>` + `<link rel=stylesheet>` trong `index.html` |

## 3. File đã đổi trong đợt này (ngoài 01–04)
`src/App.tsx` (bỏ fetch reports thừa), `src/features/don-hang/index.tsx`, `src/features/ke-hoach-san-xuat/index.tsx` (poll), `index.html`, `src/index.css` (font).

## 4. Số đo (Lighthouse 12, mobile mặc định, trang đăng nhập, server production chạy local KHÔNG nén gzip)
| | Trước (HEAD aaa2500) | Sau |
|---|---|---|
| First Contentful Paint | 34,0 s | 9,6 s |
| Largest Contentful Paint | 34,9 s | 10,4 s |
| Tổng dung lượng tải | 9.814 KiB | 1.767 KiB |
| Total Blocking Time | 90 ms | 10 ms |
| CLS | 0 | 0 |
| Điểm Performance | 55 | 56 |
| Accessibility / Best Practices / SEO | 82 / 100 / 92 | 82 / 100 / 92 |

Lưu ý: điểm Performance gần như không đổi vì Lighthouse tính theo throttling rất nặng và server local không nén; số giây và dung lượng mới phản ánh sự khác biệt. Trên Vercel file được nén gzip/brotli (entry 174 KB gzip) nên thực tế nhanh hơn số trên. Chưa đo Lighthouse trên bản deploy thật, chưa đo các trang sau đăng nhập (cần tài khoản).

Kiểm tra: `npm run build` qua, `npm run lint` 81 lỗi TS (giống hệt trước khi sửa, không lỗi mới), `npx tsx src/lib/apiCache.check.ts` qua. Dự án không có ESLint và không có test runner.

## 5. Chưa giải quyết
- Entry vẫn ~950 KB: `@iconify-icons/fluent-emoji` (664 KB raw, ~49 icon 3D ở `src/app/menus.tsx`) và `motion` (~450 KB raw) nằm trong chunk đầu vì màn hình menu dùng ngay sau đăng nhập.
- Chunk dùng chung `controlBoardShiftSummary-*.js` 943 KB (gồm `controlBoardBbMachineReport.ts` 530 KB, phiếu kho 402 KB, kế hoạch SX 336 KB): các màn hình nặng bị gom chung do import chéo.
- 49 thẻ `<img>` chưa có `loading="lazy"` (nhiều cái là QR/logo in, chưa xét từng cái).
- Server local không nén; production Vercel nén tự động.
- 81 lỗi TypeScript có sẵn.

## 6. Đề xuất tiếp
1. Tách icon menu thành `menuIcons` nạp sau khi hiển thị khung menu, hoặc đổi icon 3D sang SVG nhỏ.
2. Dùng `LazyMotion` + `m` thay `motion` để giảm ~300 KB.
3. Tách `controlBoardBbMachineReport.ts` thành `import()` tại nút "Tính toán".
4. Đo Lighthouse trên URL Vercel sau deploy và đo các màn sau đăng nhập.
5. Sửa 81 lỗi TS rồi thêm bước lint vào CI.
