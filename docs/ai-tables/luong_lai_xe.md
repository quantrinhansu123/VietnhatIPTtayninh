# luong_lai_xe

| | |
|---|---|
| **Bảng** | `luong_lai_xe` |
| **Tab** | `vehicles` → `/danh-sach-xe` → Bảng lương lái xe |
| **SQL** | `supabase-luong-lai-xe.sql` |

## API

`server.ts`:
- `GET /api/luong-lai-xe?nam=&thang=&ma_nhan_su=`
- `POST /api/luong-lai-xe` · `PUT /api/luong-lai-xe/:id` · `DELETE /api/luong-lai-xe/:id`
- `POST /api/luong-lai-xe/tong-hop` — tổng hợp từ `doi_chieu_lai_xe` + `nhan_su_co_cau_chi_phi` (giữ nguyên các khoản nhập tay: công chế độ, nghỉ phép, tạm ứng, phạt, trừ khác)

## Frontend

`src/features/danh-sach-xe/DriverPayrollView.tsx` — bảng lương tháng + nút tổng hợp + modal sửa tự tính công thức + view riêng **Phiếu lương lái xe** (`DriverPayrollSlipView` — đúng mẫu `PHIEU_LUONG LX`, xem từng người hoặc in hàng loạt).
`src/features/danh-sach-xe/index.tsx` — thẻ **Bảng lương lái xe**, **Phiếu lương lái xe** và **Đối chiếu lái xe**.
