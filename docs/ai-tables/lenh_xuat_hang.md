# lenh_xuat_hang

| **Bảng** | `lenh_xuat_hang` |
| **Tab** | `shipping-orders` → `/lenh-xuat-hang` |

**SQL:** `supabase-lenh-xuat-hang.sql` · thêm cột BSX + Số Km: `supabase-lenh-xuat-hang-bsx.sql`  
**API:** `server.ts` — `GET/POST/PUT/DELETE /api/lenh-xuat-hang`  
**UI:** `src/features/lenh-xuat-hang/index.tsx` — `ShippingOrdersPanel`  
**Menu:** Kinh doanh → Lệnh xuất hàng (`src/app/menus.tsx`)

Một lệnh có nhiều khách (`khach` trên form). Mỗi khách chọn nhiều mặt hàng. Nút **Điền từ đơn hàng** lấy đơn theo ngày từ `GET /api/don-hang`, tick đơn rồi đổ khách và SP vào form. Khách + địa chỉ + SĐT + thanh toán + người phụ trách + ghi chú lưu trong từng dòng `chi_tiet` (mỗi khách một hình thức thanh toán, một người phụ trách và một ghi chú; không có ô thanh toán hay người phụ trách chung của cả lệnh). Dropdown khách: `GET /api/khach-hang`  
Số lượng nhận dạng số thập phân, phân số hoặc hỗn số `1+1/3`; lưu số để tính và `so_luong_text` trong JSON chi tiết để giữ cách nhập khi xem/in. Tổng gộp hiển thị phân số khi nhận diện được.
BSX: sổ xuống từ `GET /api/danh-sach-xe` (`danh_sach_xe.bsx`), gõ biển số mới rồi chọn **Thêm** để ghi vào lệnh (không tạo xe trong danh sách xe)  
Số Km: cột `so_km`  
In biên bản giao xe: A4 dọc, **mỗi lệnh 1 trang** (`ShippingDeliveryPrintSheet`, không gộp nhiều lệnh trên cùng trang). Phần đầu phiếu (logo, tiêu đề, ngày/số phiếu/biển số) nằm ngoài bảng để máy in không xé header; chỉ dòng tên cột lặp khi bảng sang trang. Cột **Tên-Địa chỉ** hiện tên khách rồi xuống dòng địa chỉ. **Không** in kèm biên bản xuất kho / phiếu xác nhận bên dưới — chỉ phiếu giao xe. Khối **Ghi chú chung**: dòng cố định in đậm «Số lượng hàng thực xuất và tem lột phải khớp nhau. Vui lòng kiểm tra trước khi giao.» + ghi chú tay (nếu có) + **2 dòng trống** để ghi thêm.  
Tick nhiều lệnh → nút **In biên bản xuất kho** (`ShippingWarehouseExportPrintSheet`): **mỗi lệnh 1 phiếu**, gộp `ma_sp` chỉ trong phạm vi lệnh đó.  
Tick nhiều lệnh sau khi lọc → nút **Xem báo cáo** (`ShippingDailyReportModal` + `dailyReport.ts`): bảng ma trận **Số lượng hàng đi theo ngày** (cột `Ngày` gộp theo ngày `DD-MM-YY`, cột `Sale` lấy tên gọi ngắn `nhan_vien`, các cột phía trên là **mã cuộn** `ma_sp`, dòng cuối `TỔNG CỘNG` gồm tổng chung ở cột `Sale` và tổng từng mã cuộn); hỗ trợ **Xuất Excel** và **In / Xuất PDF** khổ ngang.  
Danh sách lọc theo khoảng **Từ ngày** / **Đến ngày** trên `ngay_xuat`. Mặc định mở trang và xóa lọc = **2 ngày trước → 2 ngày sau hôm nay**; `GET /api/lenh-xuat-hang?tu_ngay=&den_ngay=` lọc server-side (không tải cả bảng).
`ma_lenh` dạng `LXH###` hoặc `LXH###` + hậu tố chữ (vd `LXH441A`) — **cho phép sửa** trên form. **Tạo mới:** STT phải **liền mạch** (`max+1`), không chèn số giữa dãy. **Cập nhật / đổi mã:** chỉ cần đúng dạng + không trùng. `GET /api/lenh-xuat-hang/next-ma-lenh` lấy mã kế tiếp. Khi tạo mới bị trùng (người khác lưu trước), API tự nhảy max+1.  
Nút **Xem** trên từng dòng mở chi tiết lệnh ở chế độ chỉ đọc: từng khách kèm thanh toán, người phụ trách, ghi chú và mặt hàng. Nút **Sao chép** trên từng dòng tạo lệnh mới giống hệt, chỉ đổi `ma_lenh` theo max STT.
