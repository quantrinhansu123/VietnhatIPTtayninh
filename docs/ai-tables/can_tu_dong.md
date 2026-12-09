# can_tu_dong

| | |
|---|---|
| **Bảng** | `can_tu_dong` |
| **Tab** | `can-tu-dong` → `/can-tu-dong` |
| **DB** | Riêng — label `can-tu-dong` (`SUPABASE_WEIGHING_*`) |
| **SQL** | Bảng gốc trên project cân; bổ sung cột bì: `supabase-can-tu-dong-trong-luong-bi.sql` (**chạy trên DB weighing**) |

## Env

| Biến | Mặc định |
|------|----------|
| `SUPABASE_CAN_TU_DONG_TABLE` | `can_tu_dong` |
| `SUPABASE_CAN_TU_DONG_STORAGE_BUCKET` | `roll-captures` |

## Ý nghĩa cột DB

| Nhãn UI | Cột DB | Ý nghĩa | Ví dụ |
|---------|--------|---------|-------|
| Cân lõi | `tare_weight` | Số đọc ở bước cân lõi | 1,06 kg |
| Cân sản phẩm | `weight` | Tổng KL sản phẩm còn lõi | 7,84 kg |
| Trọng lượng bì | `metadata.SOURCE_BI_KG` (+ cột `trong_luong_bi`) | Đọc **metadata trước**, rồi cột DB (tránh cột cũ che giá trị vừa sửa). **Null → 0,16 kg**. Nút **Đổi / Sửa bì** / **Tính lại** ghi metadata + cột | 0,16 kg |
| Trọng lượng tiêu chuẩn | (UI, từ `san_pham`) | `tong_trong_luong` khớp **tiền tố** Mã SP từ QR (trước `_` / trước `+`) | 7,5 kg |
| Nhựa thực tế | (UI tính) | `weight − tare_weight − bì` | 6,62 kg |
| Nhựa định mức | (UI, từ `san_pham`) | `trong_luong_nhua`; không có thì TL tiêu chuẩn − lõi LT − bì | 6,28 kg |
| Chênh lệch nhựa (TT−ĐM) | (UI tính) | **Nhựa thực tế − Nhựa định mức** | +0,34 kg |
| Phần trăm | (UI tính) | (Chênh lệch nhựa ÷ Nhựa thực tế) × 100% | +5,1% |
| Nhựa tiêu chuẩn | (UI tổng) | Σ cột **Trọng lượng tiêu chuẩn** (`san_pham.tong_trong_luong` theo Mã SP) | |
| Trọng lượng TT | (UI) | = `weight` / `can_san_pham`; tổng thanh trên = Σ cân sản phẩm. Bảng không còn cột **Cân sản phẩm** riêng | |
| Lõi lý thuyết | (UI, từ `san_pham`) | `trong_luong_loi` khớp Mã SP từ QR; tổng thanh = **Tổng trọng lượng lõi lý thuyết** | 1,06 kg |
| Tổng trọng lượng lõi | (UI tổng) | Σ cột **Cân lõi** (`tare_weight`) | |
| Chênh lệch lõi | (UI tính) | **Cân lõi − Lõi lý thuyết** (cùng kiểu công thức Chênh lệch TT−LT) | +0,02 kg |
| Ca | `ca` (API) | Từ `metadata` (`SOURCE_SHIFT=…`) hoặc suy theo giờ `captured_at` + khung giờ `cai_dat_thoi_gian` | HC1 |
| Ngày | `metadata.SOURCE_DATE` / `work_date` (UI) | Ngày nghiệp vụ — **không** lấy từ `captured_at` (Ngày cân / Thời điểm) | 20/08/2026 |
| Ngày giờ | `captured_at` (UI) | Thời điểm cân thực tế — theo dõi khi nào ghi nhận | 20/08/2026, 14:32:05 |
| Máy | `metadata.machine` / `SOURCE_MACHINE` (UI) | Máy sản xuất | Máy 01 |
| Lệnh SX | `metadata.production_order` (UI) | `SOURCE_PRODUCTION_ORDER` trong `weight_raw` | LSX100 |
| Số lượng LSX | (thanh tổng, từ `lenh_sx`) | Không còn cột bảng. `so_luong` dòng `san_pham` khớp **Lệnh SX + Mã SP** (ưu tiên đúng mã; nếu phiếu ghi mã đơn mà danh mục là lệnh ghép chứa mã đó thì vẫn khớp token). Thanh tổng **3 dòng** + bảng phải **Mã SP · Số lượng** (SL / SL LSX / KL ĐM / KL TT / CL) | 109 |
| Ảnh lõi | `core_image_*` | Ảnh chụp bước cân lõi | Cloudinary |
| Ảnh sản phẩm | `product_image_*` | Ảnh chụp bước cân sản phẩm | Cloudinary |

## API (`server.ts`)

| Path | Ghi chú |
|------|---------|
| `GET /api/cloudinary/proxy?url=` | Proxy ảnh `res.cloudinary.com/.../image/upload/` (tránh ERR_CERT_VERIFIER_CHANGED trên Chrome) |
| `POST /api/can-tu-dong` | Form **Trạm cân AI / Trạm cân QR** — insert 1 dòng. `qr_code` tự ghi `QR lỗi đọc sau`. Ảnh Cloudinary `core_image_*` / `product_image_*`. Không ghi số cân; điền sau trên `/can-tu-dong` |
| `GET /api/can-tu-dong` | `all=1` phân trang `.range` (vượt max_rows PostgREST ~1000). `images=0` bỏ ký URL ảnh. `from`+`to` mặc định lọc `captured_at`; **`dateBy=ngay`** lọc cột **Ngày** (`SOURCE_DATE`) và vẫn cắt `captured_at` ±3 ngày. UI `/can-tu-dong` mở sẵn **hôm nay** (`dateBy=ngay`) để không tải cả bảng |
| `POST /api/can-tu-dong/bulk-delete` | Body `{ ids }` — xóa nhiều dòng |
| `POST /api/can-tu-dong/bulk-autofill` | Body `{ ids, ngay?, lenh_sx?, ca?, may? }` hoặc `{ all: true, ngay?, ca?, may? }` — ghi `metadata.shift` + `SOURCE_SHIFT` + `SOURCE_MACHINE`. Không gửi `lenh_sx` thì giữ lệnh cũ. |
| `POST /api/can-tu-dong/bulk-set-ca` | Body `{ ids, ca? }` — **chỉ** điền Ca. Trang `/can-tu-dong` không còn nút **Sửa Ca theo bộ lọc** |
| `POST /api/can-tu-dong/bulk-set-ngay` | Body `{ ids, ngay? }` — **chỉ** đổi cột **Ngày** (`SOURCE_DATE` / `work_date`). Không gửi `ngay` thì dùng hôm nay (Asia/Ho_Chi_Minh). UI `/can-tu-dong`: tick dòng → nút **Sửa ngày** mở modal rồi gửi id các dòng **đã chọn** |
| `POST /api/can-tu-dong/bulk-set-tare` | Body `{ ids, tare_weight }` — đổi cột **Cân lõi** (`tare_weight`); `net_weight` do DB generated tự tính. UI `/can-tu-dong`: nút **Đổi khối lượng lõi** theo bộ lọc |
| `POST /api/can-tu-dong/bulk-set-bi` | Body `{ ids, trong_luong_bi }` — ghi cột **`trong_luong_bi`** + `metadata.SOURCE_BI_KG` (fallback chỉ metadata nếu chưa chạy SQL cột). UI: **Đổi / Sửa Trọng lượng bì** |
| `POST /api/can-tu-dong/bulk-recalc` | Body `{ ids }` — **Tính lại**: ghi cột `trong_luong_bi` + metadata (`SOURCE_BI_KG`, `SOURCE_NHUA_KG`), `nhựa = Cân SP − lõi − bì`; trả tổng SP/lõi/bì/nhựa |
| `POST /api/can-tu-dong/bulk-set-ma-sp` | Body `{ ids, ma_sp }` — đổi phần **Mã SP** trong `qr_code` (giữ `_hậuTố` / serial / `+LSX…`); cột TL tiêu chuẩn / lõi LT / chênh lệch trên UI tự theo mã mới. UI `/can-tu-dong` nút **Đồng bộ theo Mã SP**: mặc định lấy **tiền tố QR**, hoặc chọn một mã danh mục rồi điền hàng loạt |
| `POST /api/kho/quet-dot` | Nút **Nhập kho** trên `/can-tu-dong` gọi API này: chọn ca · máy · Mã SP · số cuộn → tạo phiếu nhập chưa chốt, ghi QR vào `nhap_kho` (`cho_phep_trung`). Mỗi dòng ghi `ca`, `may`, `ngay`, `nguoi_thao_tac`, `trang_thai=Đang chờ` (cần chạy `supabase-nhap-kho-ca-may.sql`). |
| `POST /api/can-tu-dong/nhap-kho` | Body `{ ids, nguoi, ma_phieu?, trang_thai? }` — `trang_thai` là `Đã nhập kho` hoặc `Chờ nhập kho`. Nút **Đổi** từng dòng; nút **Về chờ nhập kho** đưa các dòng «Đã nhập kho» trong bộ lọc về `Chờ nhập kho` (xóa `nhap_kho_luc` / `nhap_kho_boi` / `nhap_kho_ma_phieu`). Không xóa dòng trong bảng `nhap_kho` |
| `POST /api/can-tu-dong/:id/duplicate` | Nhân bản y nguyên 1 dòng. UI cột Thao tác đã bỏ nút **Nhân bản** |

## Frontend

Nút **Chuyển toàn bộ MT → Đà Nẵng** gọi `POST /api/can-tu-dong/chuyen-da-nang`, chuyển mọi ngày theo tiền tố `qr_code` MT (không phân biệt hoa thường), giữ nguyên mã và dữ liệu. Ưu tiên RPC `chuyen_can_mt_da_nang`; nếu RPC lỗi trùng `event_id` (hàm cũ) thì **fallback REST**: bỏ qua dòng đã có trên `bang_can_da_nang` (`id`/`event_id`), không ghi cột generated `net_weight`, rồi xóa MT đã có trên Đà Nẵng khỏi `can_tu_dong`. Nên chạy lại `supabase-chuyen-can-da-nang.sql` trên DB cân để RPC cũng idempotent. Bảng đích bật RLS, RPC chỉ cho service_role.

| File | Nội dung |
|------|----------|
| `src/features/can-tu-dong/index.tsx` | UI `/can-tu-dong`: loại mọi mã SP có tiền tố `MT` khỏi danh sách, bộ lọc, thao tác chọn và tổng số; nút **Nhập kho** · **Về chờ nhập kho** · **Đổi trọng lượng bì** · **Đổi khối lượng lõi** (theo bộ lọc) · tick → **Sửa ngày** / **Sửa Trọng lượng bì** / **Tính lại** · **Bộ lọc** (ngày, ca, máy, lệnh SX, mã SP, **Đẩy kho**) · Excel · **In** · Tải lại |
| `src/features/can-tu-dong/entry-form.tsx` | Form **Trạm cân AI** (`/phieu-bao-cao`) và **Trạm cân QR** (`/tram-can-qr`) — ghi thêm dòng vào `can_tu_dong`, không mở trạm ngoài |
| `src/components/CanTuDongPrintSheet.tsx` | Mẫu in: danh sách SP · khối **Tổng hợp nhựa** |
| `src/utils/canTuDongExcel.ts` | Xuất Excel theo bộ lọc đang chọn |
| `src/features/can-tu-dong/pilot.tsx` | `/can-kiem-kho` vẫn nhúng trạm ngoài. `/tram-can-qr` dùng form `entry-form.tsx` |
| `src/utils/canTuDongWeights.ts` | `parseCanTuDongQrProductCode` = tiền tố trước `_`/`+`; công thức bì/nhựa + tổng cột |
| `src/components/BbCanTuDongSanLuongPanel.tsx` | Panel từng phiếu cân AI — giữ cho `/can-tu-dong`; **không** còn dùng trên `/phan-tich-tu-dong` |
| `src/components/BbCanTuDongTongHopPanel.tsx` | Tab **Dữ liệu cân thực tế** trên `/phan-tich-tu-dong`: đọc `can_tu_dong_tong_hop` (Số cuộn thực tế + Tổng trọng lượng thực tế), không load từng phiếu |
| `src/components/WeighingImagePreviewModal.tsx` | Thumbnail + modal |
| `src/App.tsx` | Import + route tab |

## Rule Cursor

`.cursor/rules/weighing-image-preview.mdc` — ảnh mở modal trong app.

## Liên quan

[can_tu_dong_tong_hop.md](./can_tu_dong_tong_hop.md) — tổng hợp số cuộn / trọng lượng cho `/phan-tich-tu-dong`.
