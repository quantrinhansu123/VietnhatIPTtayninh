# 06 – Cập nhật cục bộ danh sách sau thêm/sửa/xóa (không tải lại cả danh sách)

## Mục tiêu
Sau khi thêm/sửa/xóa 1 bản ghi thành công, màn hình danh sách chỉ cập nhật đúng dòng đó trong state, **không** gọi lại API tải toàn bộ danh sách.

## Mẫu đã làm (đọc trước, làm y hệt)
- `src/features/lenh-xuat-hang/index.tsx`: `upsertOrderLocal`, `afterOrderWrite`, xóa bằng `setOrders(prev => prev.filter(...))`.
- `src/features/don-hang/index.tsx`: `upsertOrderLocal` dùng `normalizeOrders({ orders: [raw] })`.
- `src/features/khach-hang/index.tsx`: thay dòng theo `dbId || id`, thêm dòng mới lên đầu, xóa theo key.

Quy tắc của mẫu:
1. Server POST/PUT/PATCH trả bản ghi vừa lưu (`{ order|customer|...: row }`, thường `select('*')`). Dùng lại hàm normalize của chính trang đó, bọc `{ <khóa_danh_sách>: [row] }`.
2. Nếu bản ghi trả về thiếu/không normalize được → **fallback tải lại danh sách như cũ** (giữ hành vi an toàn).
3. Thêm mới: chèn lên đầu danh sách (nếu trang có bộ lọc ngày/trạng thái mà bản ghi mới nằm ngoài bộ lọc thì không chèn). Sửa: thay đúng dòng (so khớp theo id, và theo mã nếu id đổi). Xóa: lọc bỏ dòng theo id.
4. Số liệu do server tính thêm (tổng hợp, tồn…) mà bản ghi trả về không có → giữ fallback tải lại cho thao tác đó.
5. Thao tác hàng loạt (nhập Excel, xóa nhiều, đồng bộ) được phép tải lại 1 lần ở cuối.
6. Không đổi API contract, không đổi giao diện, không đổi nghiệp vụ. Chỉ sửa `server.ts` nếu một route POST/PUT thực sự không trả bản ghi và đổi đó là thêm field `xxx: data` vào JSON trả về (không bỏ field cũ).

## Các trang cần làm (mỗi trang đọc riêng, theo thứ tự)
1. `src/features/san-pham/index.tsx` (nhiều chỗ ghi: chỉ áp dụng cho thêm/sửa/xóa sản phẩm; phần mã/NPL/QR phức tạp nếu không chắc thì giữ fallback)
2. `src/features/kho-nvl/index.tsx`
3. `src/features/lenh-sx/index.tsx`
4. `src/features/danh-sach-may/index.tsx`
5. `src/features/danh-sach-xe/index.tsx` (và `VehicleOperations.tsx` nếu có danh sách riêng)
6. `src/features/nhan-su/index.tsx`
7. `src/features/phieu-ban-hang/index.tsx`
8. `src/features/phieu-xuat-nhap-kho/index.tsx` phần Lịch sử xuất nhập kho: chỉ cập nhật cục bộ cho thao tác sửa/đánh dấu 1 phiếu nếu bản ghi trả về đủ; nếu không, giữ nguyên. Tuyệt đối không đụng luồng quét, lưu đợt, lưu phiếu, chốt phiếu.

## Nghiệm thu
- `npm run lint`: chỉ còn lỗi cũ duy nhất `src/app/menus.tsx ... '@iconify/types'` (không thêm lỗi mới).
- `npm run build` thành công.
- Với mỗi trang: liệt kê handler đã đổi, handler giữ fallback và lý do.
- Không `git commit`, không `git push`.
