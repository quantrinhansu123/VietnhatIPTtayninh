# Kế hoạch tối ưu hiệu năng frontend

Mục tiêu: web tải nhanh lần đầu, chuyển màn hình không phải tải lại, lưu/cập nhật không chờ lâu.
Nguyên tắc: **tải 1 lần – dùng lại nhiều lần**, sửa ít file nhất, không đổi nghiệp vụ, không thêm thư viện mới.

## Hiện trạng đo được (build ngày 01/12/2026)

| Vấn đề | Số đo | Hậu quả |
|---|---|---|
| Toàn bộ ~60 màn hình import tĩnh trong `src/App.tsx` | 1 file JS `index-*.js` **5,9 MB** (chưa nén) | Mở web (kể cả trang đăng nhập) phải tải + parse cả app; điện thoại xưởng rất chậm |
| `lazy()` trong `ReportFormsHub`/`ReportListsHub` vô tác dụng | App.tsx import tĩnh cùng module | Code-splitting có sẵn nhưng không chia được chunk |
| Ảnh PNG chưa nén trong `src/assets` | `kaizen-app-bg.png` 3,0 MB, `Loginimage.png` 2,7 MB, `vietnhat-production-white.png` 2,0 MB, `icon-phieu-bao-dung-may.png` 1,1 MB, `logovietnhat_1.png` 0,77 MB | Trang đăng nhập + nền app tải ~5 MB ảnh |
| `vercel.json` không có header cache cho `/assets/*` | file có hash nhưng không `immutable` | Mỗi lần mở lại trình duyệt vẫn hỏi lại server |
| Dữ liệu danh mục gọi lại ở mọi màn hình | `/api/san-pham` 63 chỗ, `/api/cai-dat` 38, `/api/danh-sach-may` 34, `/api/kho-nvl` 38, `/api/nhan-su` 21, `/api/khach-hang` 11 | Mỗi lần đổi tab tải lại cùng một danh mục → chậm, tốn quota Supabase |
| `window.location.href = '/bieu-do-th'` trong `control-board` | full reload | Bấm "Quay lại" tải lại toàn bộ app |

## Các bản kế hoạch (làm theo thứ tự)

| # | File | Nội dung | Mức lợi |
|---|---|---|---|
| 1 | [01-chia-nho-bundle.md](01-chia-nho-bundle.md) | `React.lazy` cho từng màn hình + tách vendor chunk | Lớn nhất: JS ban đầu 5,9 MB → mục tiêu < 1,5 MB |
| 2 | [02-cache-du-lieu-danh-muc.md](02-cache-du-lieu-danh-muc.md) | Cache GET danh mục trong bộ nhớ, gộp request trùng, xoá cache khi lưu | Đổi tab không tải lại danh mục |
| 3 | [03-anh-va-cache-tinh.md](03-anh-va-cache-tinh.md) | Nén ảnh, header cache `immutable` cho `/assets` | Trang đăng nhập nhẹ hơn ~5 MB; mở lại web gần như tức thì |
| 4 | [04-dieu-huong-khong-reload.md](04-dieu-huong-khong-reload.md) | Bỏ full reload còn sót, prefetch màn hình hay dùng | Chuyển trang mượt, không trắng màn hình |

## Không làm (cố ý)

- Không thêm React Query/SWR/Redux: một lớp cache ~60 dòng đủ cho nhu cầu hiện tại.
- Không "keep-alive" giữ mọi tab trong DOM: tốn RAM điện thoại, nhiều màn hình có `setInterval`/scanner camera. Cân nhắc lại nếu sau bước 2 vẫn chậm.
- Không tối ưu `server.ts` / truy vấn Supabase ở đợt này (tốc độ lưu phụ thuộc server). Ghi nhận ở mục cuối file 04.
- Không đổi giao diện, không đổi nghiệp vụ, không đổi API.

## Tiêu chí nghiệm thu chung

1. `npm run lint` không lỗi mới.
2. `npm run build` thành công.
3. Chunk entry (`dist/assets/index-*.js` được `index.html` load) < 1,5 MB; tổng ảnh trong `dist/assets` < 1,5 MB.
4. Smoke test thủ công (chạy `npm run dev`, mở `http://127.0.0.1:<PORT>`): đăng nhập → menu → Phiếu xuất nhập kho → Lịch sử xuất nhập kho → Đơn hàng → Lệnh xuất hàng → Control board → Báo cáo → Cân tự động; mỗi màn hình hiển thị đúng, không lỗi console, quay lại/tiến bằng nút trình duyệt hoạt động.
5. Lưu một bản ghi danh mục (vd sửa 1 khách hàng) → màn hình khác thấy dữ liệu mới ngay (cache đã bị xoá).
6. Cập nhật `docs/ai-tables`/`src/features/registry.ts` nếu dịch chuyển dòng code trong `server.ts` (đợt này không đụng `server.ts` nên không cần).
