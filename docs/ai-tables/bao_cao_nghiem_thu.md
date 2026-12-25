# bao_cao_nghiem_thu

Mẫu in Nhật ký sản xuất kiêm phiếu giao nhận sản phẩm: bảng II lấy cả SP lỗi và SP rác theo ngày · ca · máy.

| **Bảng** | `bao_cao_nghiem_thu` |
| **Tab** | `acceptance-report`, `acceptance-report-list` |
| **SQL** | `supabase-bao-cao-nghiem-thu.sql` |

**API:** `server.ts` — tìm route `/api/bao-cao-nghiem-thu` (GET/POST/PATCH và PATCH `/:id/trong-luong`).  
**Components (đã tách):**
- `AcceptanceReportForm.tsx`
- `AcceptanceReportListView.tsx`
- `AcceptanceReportPrintSheet.tsx` — nút **In** dùng mẫu giấy **NHẬT KÝ SẢN XUẤT KIÊM PHIẾU GIAO** (1 phiếu / ngày·ca·máy); TL tổng cuộn thực tế theo mã lấy `trong_luong` đã gom trên báo cáo cân (fallback SL × `tong_trong_luong`); TL vật tư trộn theo BB 3.1 như bên dưới; vật tư phụ = SL × (TL cuộn định mức − ĐM nhựa). Panel II: ĐM TP SX / nhựa thực dùng / hao hụt.

**Cột “Trọng lượng vật tư trộn thực tế” trên phiếu in:** dùng tổng cột **“Trọng lượng vật tư nhập thành phẩm”** của BB mục 3.1 (`thucDungGroups[].lines[].klThucTeKg`, chỉ NVL trộn) cùng ngày·ca·máy. Phân bổ từng SP theo tỷ trọng `sanLuongGroups[].productGroups[].weightKg` trong cùng lệnh SX; dòng cuối nhận chênh lệch làm tròn để tổng khớp BB. Không lấy `SL × trong_luong_nhua`; chưa có bản Tính toán BB thì báo thiếu nguồn trước khi in.

Modal quét máy/QR hiển thị **Tổng SL** màu đỏ ở góc phải dòng trạng thái đầu đọc, lấy từ số mặt hàng đã quét/điền trong danh sách hiện tại; đóng/mở lại modal vẫn giữ đúng tổng, mã trùng/lỗi không làm tăng.

Nút **Tự động điền** (từ phiếu cân AI): **ĐVT** lấy `san_pham.don_vi` (cột **Đơn vị** trên `/kho-hang`), khớp **tiền tố** Mã SP từ QR — không lấy `unit` của `can_tu_dong`. Tự động gán **Số AI điền** = **Số công nhân điền**.

**Đối chiếu AI chỉ áp dụng tab Thành phẩm** (báo cáo sản lượng từ trạm cân): **Số AI** (`so_luong_ai`) · **Số CN** (`so_luong`) · **Ghi chú** (`ghi_chu`) — thiếu AI hoặc lệch CN thì bắt buộc ghi chú (form + API). Tab **Gia công / SP lỗi / SP rác** không đối chiếu AI, chỉ nhập số lượng (+ ghi chú tùy chọn).

Modal **Tự động báo cáo sản lượng** bắt buộc chọn **Ngày + Ca + Máy**, mặc định theo phiếu đang nhập. Chỉ cộng số lượng/trọng lượng của máy đã chọn (khớp chính xác mã hoặc tên máy), đồng bộ máy về đầu phiếu sau khi điền. Tải đủ phiếu cân trong ngày với `all=1&images=0` để tránh thiếu dữ liệu do giới hạn 2.000 bản ghi.

`/bao-cao-san-luong` và `/danh-sach-bao-cao-san-luong`: xem dạng **bảng phẳng**, mỗi dòng là một mặt hàng, có cột **Ngày · Ca · Máy · Lần/giờ**; mặc định sắp ngày mới nhất và phân trang. Chỉ hiện loại **Thành phẩm / Gia công** — không hiện SP lỗi, SP rác, và không hiện **RAC, RAC MANG, MT-HANG RAC, NHUAKM** (mã này chỉ dùng ở SP lỗi / SP rác). Cột **TL vật tư trộn** / **TL VT không trộn** / **TL Túi** / **TL Ống** / **TL Băng keo** / **TL Tem**: NVL % = nhựa thực tế × %; **túi = Σ `trong_luong_bi`**, **ống = Σ `trong_luong_loi`** chỉ khi Thành phần SP có mã túi/ống tương ứng (chia ĐM nếu nhiều mã); băng keo·tem = ĐM × SL quy kg. **Không fallback** cộng kg cân khi thiếu mã — hiện **cảnh báo** để người dùng tự thêm túi/ống vào Thành phần. **TL VT không trộn** = túi + ống + băng + tem đã map được. Không còn cột **TL nhựa** trên bảng phẳng. **Thêm mới** / Sửa mới mở form nhập. Nút **Xem** mở modal **NVL theo định mức**; **Đồng bộ** lấy Thành phần Kho sản phẩm và **lưu snapshot** bảng `bao_cao_san_luong_nvl_dinh_muc` ([manifest](./bao_cao_san_luong_nvl_dinh_muc.md)). Ô **Trọng lượng** trên modal + nút **Đồng bộ trọng lượng** = tổng **Cân sản phẩm** từ `can_tu_dong` khớp ngày·ca·máy·mã SP (không dùng định mức `tong_trong_luong` × SL).

Mục **Hàng lỗi hỏng nhập kho** (SP lỗi + SP rác) trên phiếu sản lượng được **tổng hợp** sang `/danh-sach-bao-cao-hang-hong` ([bao_cao_hang_hong](./bao_cao_hang_hong.md)).

**Mã SP theo loại vật tư:** Thành phẩm / Gia công lấy `san_pham` và mã từ lệnh SX khớp ngày + ca + máy. **SP lỗi** chỉ hiển thị mã `kho_nvl` thuộc Kho hàng hỏng (vd. NC, NHUAKM). **SP rác** gộp danh mục sản phẩm, mã kho rác và mã lệnh SX. **Cấm trên tab Sản lượng (Thành phẩm / Gia công):** mọi mã bắt đầu bằng `MT`, cùng `RAC` · `RAC MANG` · `NHUAKM`.

Liên kết LSX ưu tiên ngày `lenh_sx.ngay`, lấy từng sản phẩm từ `lenh_sx_dong` (fallback `san_pham`, rồi dòng tổng cho dữ liệu cũ). Tải lỗi một API không chặn máy/ca từ các API còn lại; form hiển thị lỗi tải máy, ca hoặc LSX.

Route alias: `/bao-cao-nghiem-thu` → tab `acceptance-report`

**Prefill tạo mới** (`AcceptanceReportCreatePrefill`): `ngay`, `ca`, tùy chọn `ma_may` / `ten_may`. Từ `/ke-hoach-san-xuat` nút **Nghiệm thu** trên dòng lệnh mở form đã điền ngày·ca·máy.

Tab **Báo cáo sản lượng** trên `/phan-tich` lấy phiếu này theo **ngày + ca + máy** (`buildBbSanLuongGroups`, lọc `loai_vat_tu = Thành phẩm`; mã SP thuộc **Kho thành phẩm** hoặc **chưa gán kho** — loại kho hàng hỏng/rác).
Cột **SL TP / Nhập thành phẩm** trên tiêu hao NVL lấy từ các phiếu này (`/danh-sach-bao-cao-san-luong`) theo **mã SP thực tế trên phiếu sản lượng** (ngày·ca·máy) — không giới hạn danh sách SP trên LSX; không lấy phiếu xuất kho.
Trên `/phan-tich-tu-dong`:
- Tab **Dữ liệu cân thực tế** lấy từ `can_tu_dong` (Cân AI)
- Tab **Báo cáo sản lượng** lấy từ `bao_cao_nghiem_thu` (Thành phẩm · Kho thành phẩm / chưa gán kho)
  - Sau **Tính toán**: SL/`trong_luong` trên phiếu + snapshot NVL `bao_cao_san_luong_nvl_dinh_muc`
  - NVL phụ (Cái/m²/…): `SL NVL = SL SP`; `TL NVL = SL × khoi_luong_kg`, không có thì `SL × tong_trong_luong`
  - NVL % (nhựa trộn): `TL NVL = Σ Nhựa thực tế Cân AI` (ngày·ca·máy·mã SP) × `%`; không có cân thì `trong_luong_nhua × SL × %`
  - Danh sách hiện đủ NVL từ `san_pham.npl_phan_tram`; NVL % không có snapshot hiện `0`
  - Sau khi chọn Ngày/Ca và bấm **Áp dụng**, quy tắc trên áp dụng ngay cho cả bản tính cũ
  - Hiện **từng sản phẩm** (mã SP + NVL của SP đó); **không** gộp NVL mọi SP thành một danh sách
  - Không lấy SP lỗi / SP rác / mã ngoài Kho thành phẩm
  - Lệnh SX chỉ hiện mã (nếu khớp ngày/ca/máy) để tham chiếu
  - Dòng có snapshot: % NVL tính kg theo định mức; ĐVT khác tính SL theo snapshot. **Tính toán không tự ghi** snapshot từ `npl_phan_tram`
- Tab **Dữ liệu trong báo cáo hàng lỗi hỏng** lấy từ cùng bảng `bao_cao_nghiem_thu` — mục **Hàng hỏng (SP lỗi)** + **Hàng rác**; mở dòng con hiện NVL **chỉ từ BOM lệnh SX** (`lenh_sx` → `san_pham.nplItems`), phân bổ trọng lượng lỗi theo % trên BOM. **Máy cách nhiệt:** Vật tư khác = rác màng xi (SP rác); Nhựa = tổng lỗi hỏng − rác màng xi

## Menu
 **Quy tắc mới thay thế mô tả Đồng bộ trọng lượng ở trên:** cột **TL màng / TL nhựa** của bảng phẳng đọc trực tiếp snapshot DB `trong_luong_mang`, `trong_luong_nhua` (không tải cân AI khi mở bảng). SQL bổ sung: `supabase-bao-cao-nghiem-thu-trong-luong.sql`; cùng bảng có `trong_luong_loi`, `trong_luong_bi`, `so_lan_can`, `trong_luong_dong_bo_luc`.
 **Đồng bộ trọng lượng** tính snapshot qua `src/utils/acceptanceWeightSnapshot.ts`, PATCH `/api/bao-cao-nghiem-thu/:id/trong-luong`; chỉ lưu lõi/bì/màng/nhựa, giữ nguyên SL, trọng lượng tổng, ghi chú, trạng thái in. Nhựa = tổng (Cân SP − lõi − bì thực tế hoặc mặc định 0,16 − màng BOM). Thiếu cân/SP/lõi hoặc không có danh mục SP: không tự ghi 0; phiếu trùng nhóm ngày/ca/máy/SP phải đối chiếu, không tự cộng trùng.
 Snapshot thiếu hiện `—`, số 0 hợp lệ hiển thị 0; tổng cột chỉ hiện khi đủ mọi dòng. Sửa các khóa ghép / SL / trọng lượng tổng thì xóa snapshot để tránh số cũ. Backfill dữ liệu cũ: `npx tsx scripts/backfill-acceptance-weights.ts --apply` (không có `--apply` là dry run; sao lưu trước mỗi cập nhật trong `backups/`).

- QC `/nha-may/qc` → card **Kiểm tra kho thành phẩm** → `acceptance-report-list`
- Công nhân → Nhập báo cáo ca → `acceptance-report` / danh sách → `acceptance-report-list`
