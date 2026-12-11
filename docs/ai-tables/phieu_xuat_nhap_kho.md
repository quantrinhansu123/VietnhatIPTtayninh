# Phiếu xuất nhập kho

| | |
|---|---|
| **Bảng** | Header: `phieu_nhap`, `phieu_xuat`; dòng sản phẩm: `nhap_kho`, `xuat_kho` |
| **Tab** | `warehouse-slip`, `warehouse-history` |
| **SQL** | `supabase-db-kho.sql` (header + dòng); QR thành phẩm: `supabase-phieu-nhap-san-pham-ma-chi-tiet.sql`; QR NVL: `supabase-ma-qr-nvl.sql` |

## API (`server.ts`)

| Method | Path | Dòng |
|--------|------|------|
| GET | `/api/kho/luu-phieu` | Danh sách phiếu; lọc `loai`, `loai_kho`, `ma_sp` |
| GET | `/api/kho/lich-su` | Trang `/lich-su-xuat-nhap-kho` ghép header và chi tiết từ DB kho mới theo `ma_phieu`. Trang gửi `status=all` để hiện cả phiếu `chua_chot` đã có dòng (phiếu nhập từ máy) |
| GET / DELETE | `/api/kho/chi-tiet` | Đọc danh sách mã QR đã quét hoặc xóa mã trong phiếu nháp |
| GET | `/api/san-pham/:id/phieu-kho?loai=nhap\|xuat` | Nhật ký theo SP — dùng tab Nhập kho / Xuất kho trong Xem sản phẩm |
| GET | `/api/kho/lo-ton` | (lô tồn theo `ma_npl`, loại trừ xuất treo chưa xác nhận) |
| GET | `/api/kho/gia-tb-nhap` | (giá BQ nhập theo mã NVL + tháng) |
| GET | `/api/bao-cao-hang-hong/cho-nhap-kho` | danh sách báo cáo hàng hỏng chờ thủ kho (dùng cho luồng nhập/xuất liên quan hàng hỏng) |
| POST | `/api/kho/luu-phieu` | Lưu header + dòng trên DB kho mới; body có thể kèm `treo: true` |
| POST | `/api/kiem-kho/khop-data` | Từ Kiểm kho (tab Bảng tổng hợp): tạo `phieu_nhap` «Hệ thống khớp kiểm kho» + đẩy mã QR chưa có vào `nhap_kho` — xem [kiem_kho.md](./kiem_kho.md) |
| POST | `/api/kho/phieu/:slipCode/xac-nhan-treo` | Chốt phiếu xuất treo |
| PUT | `/api/kho/luu-phieu/:slipCode` | Cập nhật phiếu chưa in; phiếu xuất chỉ hỗ trợ NVL và hàng hỏng |
| DELETE | `/api/kho/phieu/:slipCode` hoặc `/api/kho/dong/:id` | Xóa phiếu: xóa hết dòng `nhap_kho` hoặc `xuat_kho` cùng `ma_phieu`, rồi xóa header. Lặp theo lô để không sót khi phiếu nhiều hơn 1000 dòng |

## Frontend

| File | Nội dung |
|------|----------|
| `src/features/phieu-xuat-nhap-kho/index.tsx` | Panel / logic chính. Header trang có nút **Làm mới** (chỉ tab này): tải lại danh mục kho, máy, lệnh SX và danh sách phiếu, không xóa phiếu đang nhập. Phiếu nhập thành phẩm đã chọn có nút **Nhập từ máy**: hiện dòng `kho_cho` của phiếu, **Xác nhận nhập kho** ghi sang `nhap_kho`. Tab **Lập phiếu** nhập TP: dropdown **Phiếu nhập chưa chốt** hỗ trợ **tick nhiều / chọn tất cả**, hiện số đã chọn, nút **Chốt N phiếu** (chốt hàng loạt `da_chot`) |
| `src/utils/warehouseOutboundAccountingExcel.ts` | Excel mẫu kế toán xuất kho (cột # / Mã hàng / Tên / Kho / TK Nợ / TK Có / ĐVT / SL / Đơn giá / Thành tiền / THCP / KMCP) |
| `src/utils/warehouseInboundAccountingExcel.ts` | Excel mẫu kế toán nhập kho (thêm Lệnh SX, Tên đối tượng; Đơn giá/Thành tiền từ phiếu) |

**Lịch sử — Tải Excel:** Lọc **Ngày**, tick phiếu (checkbox đầu ngày / từng phiếu). Nút **Tải Excel** mở popup rồi gom dòng theo mã hàng (+ ĐVT).

**Lịch sử — Xem phiếu:** menu ba chấm ở cột Thao tác chứa **Xem**, **Sửa phiếu** (khi được sửa + phiếu chưa in), **In phiếu** và **Xóa phiếu** trên cả tab Xuất/Nhập và desktop/mobile. **Xem** dùng `setDetailSlipCode` mở modal chi tiết. Cột Thao tác desktop rộng 80px. **Xóa** dùng `handleDeleteSlip` → confirm → `DELETE /api/kho/phieu/:slipCode`; thiếu quyền Xóa đúng nhóm kho thì hiện lỗi, không xóa.

- **Xuất kho:** Kho `KSX`, TK Nợ `154`, TK Có `152`, THCP `168B`, KMCP `NVLTT`; đơn giá từng dòng lấy từ **Bảng giá NVL** (`/bang-gia-nvl` / `kho_nvl.don_gia`), trừ khi ghi đè một giá chung.
- **Nhập kho:** Kho `KTP`, TK Nợ `155`, TK Có `154`, Lệnh SX (trống), KMCP (trống), THCP `12NP`, Tên đối tượng (gợi ý máy nếu 1 máy); đơn giá/thành tiền lấy từ **Bảng giá NVL**, không có thì mới lấy từ phiếu; ghi đè thủ công vẫn áp dụng mọi dòng.
| `src/App.tsx` | Shell routing — import panel, không chứa logic bảng |
| `src/features/_shared/` | Helper dùng chung (storage, hr, recordHelpers) |

**Tự động điền:** Nút **Tự động điền theo lệnh SX** trên form phiếu — lọc lệnh SX theo **Ngày phiếu + Ca**, chọn các lệnh khớp, điền máy / lý do / ghi chú và dòng hàng (`san_pham` = SP trên lệnh; `nvl` = NVL định mức BOM theo SP × SL lệnh). Nút **Điền ĐM · KG cân thực tế** (xuất NVL) — cùng danh sách NVL theo BOM, nhưng **kg nhựa %** lấy từ tổng **Nhựa thực tế** trên `/can-tu-dong` (ngày · ca · máy); NVL chỉ có kg/SP (vd BDT) lấy `khoi_luong_kg × số lần cân`.

Loại kho lịch sử: `nvl` · `san_pham` · `tai_che` · `hang_hong` · `hang_hoa` · `cong_cu_dung_cu` · `gia_cong`. Màn `/lich-su-xuat-nhap-kho` chia 2 tab **Xuất kho** / **Nhập kho** — mỗi tab **chỉ gọi API đúng `loai`** (không preload loại kia); dropdown **Chọn kho** giữ các loại kho. Phía trên danh sách có **số cuộn theo bộ lọc** (kho, loại phiếu, ngày, ca, ô tìm). Phía dưới có bảng **Tổng hợp theo Mã SP** (STT, Mã SP, Tên SP, Số cuộn). Danh sách lịch sử áp bộ lọc ngày, ca và ô tìm trước, rồi gom 3 cấp cho cả tab Xuất kho và Nhập kho: **tiền tố phiếu** (ví dụ PN-MBB5, dòng tiêu đề hiện tổng cuộn của nhóm), **mã phiếu**, rồi **mã SP** (tiền tố trước `_`, số lượng cộng các cuộn cùng tiền tố). Có nút **Xem** trực tiếp từng phiếu ở cột Thao tác. Cột giờ vẫn hiện `created_at` của header theo giờ Việt Nam. Với kho thành phẩm (`san_pham`), danh sách lịch sử ẩn Ca và Máy trên cả desktop và mobile. Trang chi tiết một phiếu (`/lich-su-xuat-nhap-kho/phieu`) vẫn mở được khi vào thẳng đường dẫn. Bảng phụ **Chi tiết từng dòng** đã bỏ; modal xem phiếu vẫn xếp **ĐVT kg lên đầu** (`sortWarehouseLinesKgFirst`). Link `/kho-hang-hong` mở nhóm tab Kho hàng hỏng / Kho hàng hóa / Kho công cụ dụng cụ / Kho gia công. Form phiếu không còn card **Báo cáo sản lượng chờ nhập kho** phía trên.

**Loại phiếu** trên form có 2 lựa chọn: **Nhập kho** · **Xuất kho**. Tab **Xuất kho treo** đã bỏ khỏi UI.

- Form **Xuất kho**:
  - **Kho thành phẩm**: tab **Thực hiện** (quét) chọn **Ngày** rồi **Lệnh xuất hàng** trong ngày (`ngay_xuat` từ `/api/lenh-xuat-hang`). **Không** hiện ô «Chọn phiếu xuất chưa chốt». Bảng có **Mã / Mặt hàng / Số lượng / Đã quét**. Cột **Đã quét** đếm QR theo tiền tố mã hàng (cộng cả SL phân số). Chưa quét đủ số lượng từng mã thì không **Lưu đợt** và không **Lưu phiếu**. **Xuất TP** cho phép SL không nguyên trên từng mã QR (`1/2`, `1/3`, `0.5`…) — ghi `xuat_kho.so_luong`. **Lưu đợt** vẫn chặn mã đã xuất / đang ở phiếu xuất khác. **Bắt buộc** mã tem QR (có hậu tố `_`/`+`) đã có dòng trong `nhap_kho`: `POST /api/kho/quet-dot` trả `notImportedCodes` (UI loại mã khỏi đợt và cảnh báo), `POST /api/kho/quet` trả 409 `notImported`. Mã thêm tay từ lệnh xuất (không hậu tố) không bị chặn. Lệnh đã xuất đủ (SL phiếu đã chốt `[LXH:…]` ≥ SL lệnh, theo tiền tố mã SP) **tự ẩn** khỏi sổ chọn — kể cả vừa lưu/xác nhận. Trong **Danh sách mã sản phẩm** ngoài **Quét máy** / **Quét ĐT** có nút **Thêm mới**: chọn mã từ lệnh xuất (hoặc danh mục) để thêm vào đợt mà không cần quét QR.
  - **Tách NVL khỏi phiếu TP:** khi `POST /api/kho/luu-phieu` (xuất `san_pham`), dòng có mã nằm trong `kho_nvl` mà không có trong `san_pham` (vd túi `VT-TUI03`) tự tách sang phiếu xuất kho NVL `<mã phiếu TP>-NVL` (`loai='nvl'`, ghi chú có `[TP:<mã phiếu TP>]` + cùng `[LXH:…]`), cập nhật tồn NVL. `/api/kho/lenh-xuat-da-xuat` cộng cả `san_pham` + `nvl` nên lệnh vẫn tính đủ. Tìm theo mã phiếu TP ra cả hai phiếu.
  - **Kho NVL** (và kho vật tư khác): **không** hiện khối Lệnh xuất hàng; hiện form lập phiếu với nút **Thêm mới** để thêm dòng NVL thủ công / tự điền theo lệnh SX. Ô **Mã** hỗ trợ **tick nhiều mã** (SearchableSelect multiSelect) → **Áp dụng** tạo luôn nhiều dòng tương ứng các mã đã chọn.
- Form phiếu: **một dropdown Tên kho** từ `/api/quan-ly-kho` (`ten_kho`); tự suy `loai_kho` theo tên (thành phẩm / tái chế / còn lại = NVL).
- Bảng dòng NVL trên form Lập phiếu xếp cột: **STT · Mã · Tên NVL · Số lượng (thu nhỏ, sát tên) · ĐVT · Quy đổi kg · Giá · Thành tiền** (xuất NVL thêm SL CT trước Số lượng; ĐVT đẩy ra sau Số lượng).
- **Người lập** tự điền theo tên tài khoản đang đăng nhập (`currentUser.name`).
- Form phiếu lưu **Ca** (`ca`) và **Máy** (`may`). Dữ liệu XK trên `/phan-tich-tu-dong` khớp theo **ngày** (bộ lọc ngày, không lọc ca) + máy (phiếu cũ không có `may` suy máy từ lệnh SX gắn trên lý do/ghi chú, giống `/lich-su-xuat-nhap-kho`). **Ca không bắt buộc** trên form (Nhập / Xuất).

## Phân quyền theo loại kho (Vật tư / Thành phẩm)

Kho vật tư và Kho thành phẩm do 2 người khác nhau phụ trách → tách quyền Thêm/Sửa/Xóa theo `loai_kho`, không dùng chung 1 quyền `warehouse-slip` nữa (xem `docs/phan-quyen-phieu-xuat-nhap-kho.md`):

- **`warehouse-slip-vat-tu`** ("Phiếu xuất nhập kho - Vật tư"): `nvl` · `tai_che` · `hang_hong` · `hang_hoa` · `cong_cu_dung_cu` · `gia_cong`.
- **`warehouse-slip-thanh-pham`** ("Phiếu xuất nhập kho - Thành phẩm"): `san_pham`.
- 2 dòng này thay cho dòng `warehouse-slip` cũ trong `STAFF_MENU_VIEW_TREE` (`src/features/nhan-su/menuViews.ts`, nhóm `factory-kho` và `facility-management`) — hiện trong ma trận Phân quyền tại `/cai-dat`.
- `src/app/tabAccess.ts` → `hubHasAllowedChild()` cho phép vào hai route dùng chung nếu có 1 trong 2 quyền con; quyền cũ `warehouse-slip` không được suy rộng thành cả hai quyền mới.
- `src/features/phieu-xuat-nhap-kho/index.tsx` → `useWarehouseSlipAccess()` + `pickWarehouseSlipAccess(access, kind)` chọn đúng bộ quyền theo `warehouseKind` (form tạo/sửa) hoặc `warehouseTab` (Lịch sử xuất nhập) đang thao tác; phiếu chưa in được sửa, phiếu xuất chỉ hỗ trợ Kho NVL và Kho hàng hỏng. Bấm **In phiếu** sẽ khóa sửa phiếu. Khi sửa phiếu nhập thành phẩm, **Thực hiện** chỉ hiện mã quét mới; **Lập phiếu** hiển thị và chỉnh sửa các dòng đã gộp theo mã TP gốc. Không còn tab **Chi tiết**.
- Dropdown **Tên kho**, các tab lịch sử và Thêm/Sửa/Xóa chỉ hiện đúng nhóm kho được cấp; các handler kiểm tra quyền lại trước khi gọi API.
- Migration `scripts/migrate-warehouse-slip-permissions.mjs`: quyền xem cũ chuyển sang xem hai nhóm; riêng `Thủ kho vật tư, kế toán sản xuất` chỉ nhận quyền Vật tư và `Thủ kho thành phẩm` chỉ nhận quyền Thành phẩm. Chỉ hai vai trò này nhận Thêm/Sửa/Xóa.
- Tài khoản vận hành đã gán trực tiếp qua `nhan_su.vi_tri_gan`: `NV003-3` → Vật tư, `NV006-4` → Thành phẩm. Đã kiểm thử đăng nhập thực tế ngày 2026-08-12; mỗi tài khoản chỉ thấy dropdown và tab lịch sử thuộc kho phụ trách.

- Phiếu **Nhập** chỉ có một trường **Số lượng**, lưu tại `so_luong`; `so_luong_chung_tu` luôn `NULL`.
- Phiếu **Nhập** tự lưu các phiếu đang quét vào trình duyệt (gồm cả mã tem đầy đủ để tiếp tục chống quét trùng). Người dùng có thể chọn lại **Phiếu đang quét**, bấm **Lưu tạm phiếu**, xóa phiếu tạm hoặc **In tạm phiếu**. Không có nút tạo phiếu mới thủ công; chỉ sau khi **Lưu & in phiếu nhập kho** thành công, form mới được làm trống để lập phiếu tiếp theo. Bản lưu/in tạm không gọi API, không ghi lịch sử và không cập nhật tồn kho.
- Modal quét máy/QR: mỗi lần quét thành công **ghi thẳng** 1 dòng vào DB kho mới (`nhap_kho`/`xuat_kho` qua `POST /api/kho/quet`, `so_luong=1`) — **không** cộng dồn SL trên dòng đã có. Cùng một tem được ghi thêm nếu chưa có trên phiếu đang lưu. Xem [kho.md](./kho.md).
- Phiếu **Xuất** có **SL CT** (`so_luong_chung_tu`) và **SL THỰC** (`so_luong`). Tồn kho và thành tiền vẫn tính theo `so_luong`.
- Form **Xuất kho** có **Chụp ảnh số cân thực tế** — upload Cloudinary (`/api/cloudinary/upload`), lưu URL vào `link_anh_can_thuc_te` trên mỗi dòng `xuat_kho`. Xem ảnh trong modal Chi tiết phiếu (Lịch sử) qua `WeighingImagePreviewModal`.
- Dòng NVL **thêm thủ công** hiển thị trường ảnh số cân ở giữa; dòng được **quét mã** đặt cờ `isScanned` và không yêu cầu/hiển thị trường ảnh này.
- Phiếu **Nhập kho thành phẩm** nhận mã gốc + số lượng nguyên. API sinh từng mã đầy đủ, ghi mỗi serial thành một dòng `nhap_kho` số lượng 1 và đồng bộ mã QR sau khi chốt phiếu.
- Sau khi lưu, UI lần lượt mở file phiếu nhập và file tem QR. Có thể in lại đúng bộ tem tại **Lịch sử xuất nhập kho → Kho sản phẩm → Xem chi tiết → In mã QR**.


## Script

`scripts/sync-kho-nvl-from-phieu.mjs` — đồng bộ tồn kho từ phiếu.

Ghi chú từng dòng NVL: `lineNote` -> `nhap_kho.ghi_chu_dong` / `xuat_kho.ghi_chu_dong`; hiển thị trong chi tiết lịch sử và giữ khi sửa. DB hiện tại chạy `supabase-kho-ghi-chu-dong.sql`.

**Lịch sử — cập nhật:** Mặc định tải hôm nay theo giờ Việt Nam ±2 ngày, gửi `from`/`to` để lọc tại DB. Có thể chọn khoảng khác; **Xóa lọc** trở về ±2 ngày. Trang riêng một phiếu vẫn truy vấn theo mã, không giới hạn ngày. **Xem**, **Sửa**, **Xóa** và **In** nằm chung trong menu thao tác ba chấm trên desktop/mobile, giữ xác nhận và quyền hiện có; cột thao tác rộng 80px.
