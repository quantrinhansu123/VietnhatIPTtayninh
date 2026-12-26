# san_pham

| | |
|---|---|
| **Bảng** | `san_pham` |
| **Tab** | `inventory-catalog` → `/kho-hang` (route cũ: `products` → `/san-pham`) |
| **SQL** | `supabase-san-pham.sql`, `supabase-san-pham-dinh-muc.sql`, `supabase-san-pham-npl-phan-tram.sql`, `supabase-san-pham-ton-dau-ky.sql`, `supabase-san-pham-ten-kho.sql`, `supabase-san-pham-ma-chi-tiet.sql`, `supabase-ma-qr-hang-hoa.sql` |

## API (`server.ts`)

| Method | Path | Dòng |
|--------|------|------|
| GET | `/api/san-pham` | 3507 |
| POST | `/api/san-pham` | 3564 |
| GET | `/api/san-pham/ma-mngc-tiep-theo` | Mã dự kiến cho nút Thêm SP mới ở Lệnh sản xuất. Khi lưu với `autoMngcCode`, API cấp `MNGC_` + STT lớn nhất hiện có cộng 1. |
| GET | `/api/san-pham/:id/ma-chi-tiet` | danh sách mã QR/serial đã lưu |
| GET | `/api/san-pham/:id/phieu-kho?loai=nhap\|xuat` | nhật ký nhập/xuất từ `nhap_kho`/`xuat_kho` theo mã SP |
| PATCH | `/api/san-pham` | bulk đổi `ten_kho` theo `ids` (ưu tiên bộ lọc UI) hoặc theo `nhom_vthh` |
| PATCH | `/api/san-pham/:id` | 3629 |
| POST | `/api/ma-qr-hang-hoa/cap-moi` | Cấp/lưu QR duy nhất khi in từ danh mục Kho hàng hóa |
| POST | `/api/ma-qr-hang-hoa/danh-dau-in` | Tăng số lần in QR đã cấp từ danh mục |
| GET | `/api/san-pham/:id/ma-qr-hang-hoa` | Danh sách QR đã cấp của sản phẩm, dùng tab Xem sản phẩm |
| PATCH | `/api/ma-qr-hang-hoa/:id/trang-thai` | Đổi trạng thái QR hàng hóa: `dang_dung` / `da_huy` |
| DELETE | `/api/san-pham` | bulk — xóa `ma_san_pham_chi_tiet` trước rồi `san_pham` |

## Frontend

| File | Nội dung |
|------|----------|
| `src/features/san-pham/index.tsx` | Panel / logic chính |
| `src/features/kho-hang/index.tsx` | Màn hình gộp Kho hàng, chọn Nguyên vật liệu / Thành phẩm |
| `src/features/san-pham/types.ts` | Panel / logic chính |
| `src/features/san-pham/productFieldClass.ts` | Panel / logic chính |
| `src/App.tsx` | Shell routing — import panel, không chứa logic bảng |
| `src/features/_shared/` | Helper dùng chung (storage, hr, recordHelpers) |

UI danh sách sản phẩm có **hai chế độ**:

- Modal **Xem sản phẩm**: tab Thông tin · Thành phần · **Nhập kho** · **Xuất kho** (hai tab sau lấy dòng từ `nhap_kho`/`xuat_kho` theo mã SP). Bảng **Tồn kho** trên tab Thông tin: **Tồn cuối ca** = `tong_so_luong` từ Bảng tổng hợp Kiểm kho (`GET /api/kiem-kho/ton-dau-ky`) — **chỉ hiển thị**, không tham gia tính; **Nhập/Xuất trong kỳ** = tổng `so_luong` toàn bộ phiếu ở tab Nhập kho / Xuất kho; **Tồn cuối kỳ** = nhập − xuất (không cộng tồn cuối ca). Đã bỏ fallback `san_pham.ton_dau_ky`.
- Tab **Thành phần** có hàng **tab con phân loại**: **Tất cả** · **Phần trăm (%)** · **Số lượng** · **Khối lượng (kg)**. `%` / số lượng theo `resolveProductNplUnitKind()`; tab **kg** lọc mọi dòng có `weightKg` (hoặc ĐVT kg). Nút **Tính lại phần trăm** (`recalcProductNplPercentsFromWeights`): `%_i = kg_i / Σ kg × 100` trên các dòng Phần trăm có trọng lượng, rồi lưu `npl_phan_tram`.
- **Danh mục** (`/san-pham`, QC): lấy trực tiếp từ bảng `san_pham` — cột Tồn đầu / Nhập / Xuất / Tồn / Tồn TT / Kho; thống kê Sản phẩm · Nhóm VTHH · Đơn vị. Nút **Đổi kho theo bộ lọc** mở chọn tên kho rồi cập nhật `ten_kho` cho các SP đang hiện theo bộ lọc.
- Nút **Thêm hàng cắt lẻ**: chọn SP gốc → form thêm mới copy nguyên thông số kỹ thuật + thành phần NPL; **Mã SP** = `GC_` + mã gốc (tồn kho để trống). Helper: `buildCutPieceProductForm` / `withCutPieceCodePrefix` trong `src/features/san-pham/index.tsx`.
- **Tồn theo ngày** (Kho hàng → Thành phẩm + chọn ngày): hiển thị cột **Tồn đầu** từ `san_pham.ton_dau_ky` (số gốc trong danh mục, không thay bằng tồn đầu của khoảng ngày) bên cạnh **Tổng SL** = `ton_cuoi_ky` tính đến ngày đang chọn. Thêm cột không đổi công thức Tổng SL hoặc số nhập/xuất. Thống kê Mã SP / Tổng SL / Đơn vị. Bộ lọc **Kho** (dropdown từ `quan_ly_kho`) — cột **Kho** trên bảng luôn hiện đúng kho đang chọn.

## Menu

- QC `/nha-may/qc` → card **Danh sách sản phẩm** → `products` (`/san-pham`)
- Kho → **Kho hàng** → Thành phẩm (cùng panel)

## Cột quan trọng

`ma_sp`, `ten_sp`, `nhom_vthh`, `ten_kho`, `ton_dau_ky`, `dinh_muc_npl` (JSON NPL).

## Mã sản phẩm chi tiết

Trang Sản phẩm chỉ quản lý danh mục mã gốc và định mức. Việc sinh/lưu serial QR đã chuyển sang **Phiếu nhập kho thành phẩm**; xem manifest phiếu kho và `ma_san_pham_chi_tiet.md`.

Xóa SP: `DELETE /api/san-pham` gọi RPC `xoa_san_pham_hang_loat` (hoặc FK `ON DELETE CASCADE`). Chạy `supabase-ma-san-pham-chi-tiet-delete.sql` nếu chưa.

> Tính năng "Đồng bộ" (cộng số liệu kiểm kho vào `ton_dau_ky`) đã bị **gỡ bỏ**. File `supabase-san-pham-kiem-kho-dong-bo.sql` giờ chỉ còn migration `DROP` để dọn RPC/bảng so cái cũ trên DB đã từng chạy — không cần chạy lại nếu DB chưa từng có tính năng này.

### QR in từ danh mục Kho hàng hóa

- Nút **In mã QR** tại `/kho-hang` gọi RPC `cap_ma_qr_hang_hoa` để lưu mã vào `ma_qr_hang_hoa` trước khi xem trước/in.
- Dạng mã: `MãSP_` + hậu tố random **11 ký tự** từ `A-Z` và `0-9`; hậu tố luôn có cả chữ và số. `UNIQUE(ma_qr)` chống trùng khi nhiều người in cùng lúc.
- Bấm in cập nhật `so_lan_in` và `ngay_in_gan_nhat`.
- Trong **Xem sản phẩm** có tab **Mã QR đã cấp**: xem mã, trạng thái, ngày cấp và lịch sử in.

### Excel danh mục SP (thông số kỹ thuật)

- Nút **Tải mẫu Excel SP** / **Tải Excel SP lên** (header) — `src/utils/productCatalogExcel.ts`
- **Tải mẫu** chỉ file mẫu (dòng ví dụ), **không** xuất toàn bộ SP
- **13 cột:** Mã SP · Tên · Tính chất · Nhóm · Đơn vị · Tổng TL · Khổ cuộn · Chiều dài · TL lõi · TL túi · TL nhựa · Mã AMIS · Mã mới
- **Upsert theo Mã SP:** đã có → `PATCH` cập nhật; chưa có → `POST` thêm mới (bắt buộc có Mã SP)
- Không gửi tồn kho / mô tả qua Excel này
- Không nhầm với **Mẫu định mức NVL** (BOM → `import_sp`) — xem `import_sp.md`

## Không đọc

Các file feature ở trên — không mở `App.monolith.backup.tsx` trừ khi cần tham chiếu lịch sử.
