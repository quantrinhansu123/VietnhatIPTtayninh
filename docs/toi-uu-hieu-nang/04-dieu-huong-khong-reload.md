# 04 – Điều hướng không reload & prefetch

## 4.1 Bỏ full reload còn sót
- `src/features/control-board/index.tsx` ~line 1570: `window.location.href = '/bieu-do-th'` → dùng điều hướng trong app.
  `ControlBoardPanel` được App.tsx render với `onNavigate={navigateToTab}` (~line 853); dùng prop đó (`onNavigate('bieu-do-th')`) nếu đã có trong component, nếu chưa thì truyền xuống. Nếu panel cần query string bị xoá khi quay lại thì `window.history.pushState` + dispatch `popstate` là phương án dự phòng.
- Grep lại toàn `src` (trừ `App.monolith.backup.tsx`): `location.href =`, `location.reload`, `location.assign`, `<a href="/` nội bộ → thay bằng `navigateToTab` nếu là điều hướng giữa các tab của app. Không đụng link tải file/in ấn/link ngoài.

## 4.2 Prefetch màn hình hay dùng (sau bước 01)
Sau khi đăng nhập xong và app rảnh (`requestIdleCallback`, fallback `setTimeout(…, 2000)`), gọi trước các hàm `import()` của 4–6 màn hình dùng nhiều nhất để lần bấm đầu tiên không phải chờ:
`phieu-xuat-nhap-kho`, `lenh-xuat-hang`, `don-hang`, `control-board`, `report-forms`, `report-lists`.
Cách gọn: định nghĩa các loader một lần, dùng chung cho `lazy()` và prefetch:
```ts
const loadWarehouse = () => import('./features/phieu-xuat-nhap-kho');
const WarehouseSlipPanel = lazy(() => loadWarehouse().then(m => ({ default: m.WarehouseSlipPanel })));
// trong useEffect sau khi authUser có giá trị:
const idle = window.requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 2000));
idle(() => { void loadWarehouse(); /* … */ });
```
Không prefetch trên trang đăng nhập.

## 4.3 Ghi nhận cho đợt sau (không làm đợt này)
- **Tốc độ lưu**: phụ thuộc `server.ts` (nhiều truy vấn Supabase tuần tự) và cold start Vercel do bundle server lớn. Đo bằng Network tab (TTFB của POST). Hướng: gộp truy vấn `Promise.all`, tách route nặng.
- Sau khi lưu, nhiều panel tải lại toàn bộ danh sách; có thể cập nhật state cục bộ bằng bản ghi server trả về. Làm theo từng màn hình khi có phàn nàn cụ thể.
- Bảng dài (lịch sử phiếu, mã sản phẩm) nếu render > 1000 dòng: dùng phân trang có sẵn trong `src/components/shared/table/` trước khi nghĩ tới virtualization.

## Nghiệm thu
- Từ Control board có lọc → bấm "Quay lại" → về Biểu đồ TH không trắng trang, không tải lại `index-*.js` (Network tab).
- Sau đăng nhập ~2s, Network tab thấy các chunk prefetch được tải; bấm vào Phiếu xuất nhập kho hiển thị ngay.
