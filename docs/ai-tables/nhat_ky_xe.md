# nhat_ky_xe

| | |
|---|---|
| **Bảng** | `nhat_ky_xe` |
| **Tab** | `vehicles` → `/danh-sach-xe` → Nhật ký xe |
| **SQL** | `supabase-danh-sach-xe.sql` |

## API

`server.ts` — CRUD `/api/nhat-ky-xe`

## Frontend

`src/features/danh-sach-xe/VehicleOperations.tsx` — danh sách, tổng hợp và form (bỏ trường Ca và 3 tab thủ công; nhập Từ KM / Đến KM kèm chụp ảnh, chọn Lệnh xuất hàng từ `/api/lenh-xuat-hang` theo xe + ngày để tự động liệt kê số lượng & doanh số mặt hàng).

### Cấu trúc form

1. **Thông tin chung** — ngày giờ, biển số xe, nhân viên phụ trách
2. **Chỉ số công tơ KM** — `chi_so_km_truoc`, `chi_so_km_ve`, tự tính `so_km_thuc_te`, chụp ảnh `anh_km_truoc_url` / `anh_km_ve_url`
3. **Lệnh xuất hàng** — lọc theo `bsx` + ngày (`ngay_gio`), cho chọn nhiều lệnh; tự động đổ `chi_tiet_mat_hang` (kèm `ma_lenh`, `don_vi`, `don_gia`, `ten_khach_hang`), tự cộng `tong_mat_hang`, `tong_doanh_thu`, `so_lenh`
4. **Tổng chi phí & Ghi chú**

## Liên kết

`danh_sach_xe`, `nhan_su`, `chi_phi_xe`
