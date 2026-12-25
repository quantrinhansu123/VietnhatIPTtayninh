# 03 – Nén ảnh & cache file tĩnh

## 3.1 Nén ảnh `src/assets`
| File | Hiện tại | Dùng ở | Đích |
|---|---|---|---|
| `kaizen-app-bg.png` | 3,0 MB | `components/MachineRunLogPanel.tsx` (nền màn chờ) | JPEG/WebP, rộng ≤ 1600px, ≤ 250 KB |
| `Loginimage.png` | 2,7 MB | `components/LoginPage.tsx` | JPEG/WebP, rộng ≤ 1600px, ≤ 250 KB |
| `vietnhat-production-white.png` | 2,0 MB | `App.tsx` (nền trống) | giữ PNG nếu cần trong suốt, rộng ≤ 1200px, ≤ 200 KB (hoặc WebP có alpha) |
| `icon-phieu-bao-dung-may.png` | 1,1 MB | `components/icons/MachineDowntimeIcon.tsx` (icon nhỏ) | PNG/WebP 128×128, ≤ 20 KB |
| `logovietnhat_1.png` | 0,77 MB | `components/layout/constants.ts` (logo, cả bản in) | PNG/WebP rộng ≤ 400px, ≤ 60 KB |

Cách làm (không thêm dependency vào `package.json`):
- Ưu tiên `npx --yes sharp-cli` (chạy tạm) để resize + xuất WebP; nếu không chạy được, dùng PowerShell `System.Drawing` resize và lưu JPEG chất lượng 82 / PNG.
- Ghi đè đúng tên file **hoặc** đổi đuôi và sửa dòng import tương ứng (5 chỗ nêu trên). Kiểm tra không còn import tới tên cũ.
- Mở lại các màn hình dùng ảnh, ảnh không bị mờ/vỡ rõ rệt; logo trên bản in vẫn nét.
- `public/` (770 KB) – kiểm tra icon PWA > 100 KB thì nén tương tự, giữ nguyên tên.

## 3.2 Header cache cho Vercel – `vercel.json`
Thêm:
```json
"headers": [
  { "source": "/assets/(.*)", "headers": [{ "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }] },
  { "source": "/index.html", "headers": [{ "key": "Cache-Control", "value": "no-cache" }] }
]
```
File trong `/assets` có hash nên cache vĩnh viễn an toàn; `index.html` luôn hỏi lại để nhận bản deploy mới.

## 3.3 Server Express khi chạy `npm start` (không phải Vercel)
`server.ts` ~line 9675 `app.use(express.static(distPath))` → đổi thành chỉ thêm option cho thư mục assets:
```ts
app.use('/assets', express.static(path.join(distPath, 'assets'), { immutable: true, maxAge: '1y' }));
```
đặt **trước** dòng `express.static(distPath)` hiện có. Chỉ thêm 1 dòng, không đổi logic khác (không làm lệch line map của `docs/ai-tables` đáng kể; nếu lệch thì chạy `node scripts/update-ai-table-paths.mjs` nếu script hỗ trợ, hoặc bỏ qua vì chỉ lệch 1 dòng).

## Nghiệm thu
- `npm run build` → tổng ảnh trong `dist/assets` < 1,5 MB.
- Trang đăng nhập hiển thị ảnh đúng.
