# quy_doi_vat_lieu

| | |
|---|---|
| **DB** | DB chính hệ thống (`SUPABASE_URL`), bảng `quy_doi_vat_lieu` |
| **SQL** | `supabase-quy-doi-vat-lieu.sql` — RLS, chỉ service role; cột `ngay` · `ca` · `ma_may`. Bổ sung: `khoi-luong.sql`, `nhom.sql` (`nhom_id`), `nguon.sql` (`nguon_lay`/`nguon_toi`), **`cat-loi.sql`** (chiều dài · ĐM · TL/cái · ghi chú) |
| **Tab** | `/danh-sach-bao-cao` → **Cắt Lõi** (`material-conversion`, tab nội bộ hub) |
| **UI** | `src/features/quy-doi-vat-lieu/index.tsx` |
| **API** | `src/features/quy-doi-vat-lieu/server.ts`, mount trong `server.ts` |
| **Validation** | `src/features/quy-doi-vat-lieu/validation.ts` |

- GET/POST `/api/quy-doi-vat-lieu`; PUT/DELETE `/api/quy-doi-vat-lieu/:id`; PUT/DELETE nhóm `/api/quy-doi-vat-lieu/nhom/:nhomId`.
- Cột nghiệp vụ: `ngay`, `ca`, `ma_may`, `vat_tu_goc`, `so_luong_goc`, `khoi_luong_goc`, `chieu_dai_goc`, `trong_luong_tren_cai_goc`, `ghi_chu_goc`, `nguon_lay`, `vat_tu_quy_doi`, `so_luong_quy_doi`, `khoi_luong_quy_doi`, `chieu_dai_quy_doi`, `dinh_muc`, `kich_thuoc_tong`, `trong_luong_tren_cai_quy_doi`, `ghi_chu_quy_doi`, `nguon_toi`, `nhom_id`.
- **1 nguồn → nhiều đích** (phiếu cắt lõi): form 2 bảng; đích có **ĐM** (SL/1 gốc), **KT tổng** (= dài × ĐM), chiều dài, TL/cái, ghi chú. SL đích tự = SL gốc × ĐM (vẫn sửa tay được). TL/cái đích: Kho NVL, không có thì tỷ lệ theo chiều dài.
- Form đối chiếu tổng chiều dài theo số lượng khai báo (gốc và các đích), báo phần còn hoặc vượt; chỉ tính khi đủ dữ liệu. Kết quả không kiểm tra cách chia từng ống hay hao hụt cắt và không chặn lưu.
- Khi **Lưu**: tổng TL = SL × TL/cái; snapshot chiều dài/ĐM/ghi chú vào DB. Cho phép lưu khi tổng TL đích khác TL gốc.
- Ngày · Ca · Máy bắt buộc khi lưu — dùng để khớp quy đổi theo bộ lọc hub (Từ ngày / Đến ngày / Ca / Máy). Form hiện gợi ý đỏ nếu thiếu Ca/Máy; nút **Lưu** vẫn bấm được để báo lỗi rõ (không khóa im lặng).
- Đang chuẩn bị liên kết `lenh_sx_id` cho phiếu mới: migration `supabase/migrations/20261130032826_cat_loi_lenh_san_xuat.sql` phải chạy trước khi triển khai code. Phiếu cũ có thể chưa gắn lệnh. Chưa nối liên kết này vào tính toán BB, chưa triển khai.
- GET lọc: `tu_ngay`/`den_ngay` (hoặc `dateFrom`/`dateTo`), `ca`, `ma_may`, `nhom_id`, `search` (mã vật tư / ca / máy). Phân trang 50 dòng. `all=1` trả đủ bản ghi trong khoảng (tối đa 10 000) — dùng khi BB đổ Nhập TP 3.2.
- **BB mục 3.2 «Trọng lượng cắt lõi dùng trong ca»:** phiếu cắt lõi khớp **Ngày · Ca · Máy** → mã nguồn = −`khoi_luong_goc`, mã đích = +`khoi_luong_quy_doi` (`bbConversionCutLoi.ts`). Ghi vào snapshot khi **Tính toán** (`bbBaoCaoTinhToan.ts`); UI cũng overlay live từ `/api/quy-doi-vat-lieu`. Sau khi sửa phiếu phải **Tính toán** lại BB.
- Số lượng phải hữu hạn và > 0; mã đích trong một nhóm không trùng. Form: **Gốc** / **Đích**. **Nguồn lấy:** Tồn đầu ca · Lấy trong kho. **Nguồn tới:** mặc định **Dùng trong ca** · Tồn ngoài · Lấy từ kho.
- Form thêm mới điền sẵn Ngày · Ca · Máy từ bộ lọc hub khi có.
- UI dùng quyền thêm/sửa/xóa `report-lists`, cùng cơ chế phân quyền hiện có; API theo mô hình API hiện tại của repo.
- Không ghi xuất/nhập, không cập nhật tồn kho. Không tự tạo bảng qua PostgREST; cần chạy SQL trên DB chính.
- **Vật tư thay thế (Thành phần SP):** mỗi thành phần trong `san_pham.npl_phan_tram` có thể kèm `thay_the: [{ma, ten, don_vi, so_luong, so_luong_tp}]` (vd ONG-30CM ×2 = ONG-60CM ×1). Không cần migration (JSON). Sửa ở modal «Sửa thành phần» (`san-pham/index.tsx`), hoặc từ dòng đích Cắt Lõi bằng nút **+ Thành phần SP / thay thế** (`SubstituteDialog.tsx`: gắn thay thế vào thành phần có sẵn, hoặc thêm mới thành phần). Parser server: `parseNplThayThe` trong `server.ts`. **Chưa** dùng `thay_the` để gộp cắt lõi vào dòng thành phần ở BB 3.2.
- **Gợi ý đích theo SP:** khi chọn vật tư gốc (vd ONG-1.38M), form tải `/api/san-pham?format=table` và hiện khối «Quy đổi theo thành phần SP» — liệt kê mã ống ngắn hơn gốc đang dùng trong thành phần / `thay_the` của SP nào, kèm ĐM ≈ floor(dài gốc / dài đích) và nút **Thêm đích** (`productHints.ts`).
- Dòng ống đích hiển thị SP dùng ống, định lượng thành phần hoặc tỷ lệ tương đương; chiều dài, TL/cái và ĐM cắt hiển thị riêng trên bảng. Nút thêm ống cho nhập thông số Kho NVL và gắn SP.
- **Thêm ống mới:** nút **+ Thêm mới (ống · SP)** ở cuối dropdown **Mã** đích (`FilterCombobox.footerAction`) và nút **+ Thêm đích** — mở modal `AddDestDialog.tsx`: chọn SP; tạo mã mới vào Kho NVL (POST `/api/kho-nvl`) hoặc chọn mã đã có; chọn gắn làm vật tư tương đương của thành phần chuẩn với tỷ lệ quy đổi hoặc thêm thành phần mới; đổ mã/ĐM vào phiếu.
