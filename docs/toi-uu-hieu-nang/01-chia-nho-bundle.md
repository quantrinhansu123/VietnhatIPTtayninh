# 01 – Chia nhỏ bundle (code-splitting)

## Vấn đề
`src/App.tsx` import tĩnh mọi panel (`./features/*`, `./components/*Panel`, `*ListView`, `*Form`) → Vite gộp vào 1 chunk 5,9 MB. Các `lazy()` trong `src/features/report-forms/ReportFormsHub.tsx` và `src/features/report-lists/ReportListsHub.tsx` không chia được vì App.tsx đã import tĩnh cùng module.

## Việc cần làm

### 1.1 Lazy-load các màn hình trong `src/App.tsx`
- Đổi mọi import **component màn hình** chỉ dùng trong JSX sang `React.lazy`:
  ```ts
  const WarehouseSlipPanel = lazy(() => import('./features/phieu-xuat-nhap-kho').then(m => ({ default: m.WarehouseSlipPanel })));
  const MixingReportListView = lazy(() => import('./components/MixingReportListView'));
  ```
  Danh sách tối thiểu (dòng import ~line 1–110): `ShiftInfoForm`, `ProductEntryForm`, `MaterialsForm`, `WasteForm`, `WeighingShiftSummary`, `WeighingReportForm`, `MixingReportListView`, `MachineNvlReportListView`, `YeuCauXuatVatTuPanel`, `AcceptanceReportForm` (default), `AcceptanceReportListView`, `ControlBoardShiftSummaryTable`, `MachineDowntimeReportPanel`, `MachineDowntimeReportListView`, `ShiftHandoverPanel`, `ShiftHandoverListView`, `MachineRunLogPanel`, và tất cả `features/*` panel từ `BangGiaNvlPanel` tới `BieuDoThPanel`.
- **Giữ import tĩnh**: `LoginPage` (+ `grantResolvedAccess`, `AuthUser`), layout (`components/layout/*`, `SloganBanner`, `AppToastHost`), `routes`, `app/*`, `features/_shared/*`, `features/nhan-su/menuViews`, mọi hàm util/type (`computeReportMetrics`, `buildControlBoardShiftSummary`, `normalizeMachineNvlReports`, `normalizeMixingReport`, `DAMAGED_GOODS_SLIP_CONFIG`…).
- Nếu một module vừa export component vừa export **hàm/hằng/type đang được App.tsx dùng** (vd `AcceptanceReportForm` có named export ngoài default): giữ named export đó bằng `import type`/import tĩnh riêng chỉ khi là type; nếu là giá trị runtime thì để import tĩnh module đó (chấp nhận không lazy được) hoặc chuyển giá trị sang file util nhỏ — chọn cách ít sửa nhất.
- Bọc vùng render nội dung chính (khối ternary `activeTab === ...` trong `<main>`, ~line 844 trở đi) và khối `warehouse-slip` header (~line 658) bằng **một** `<Suspense fallback={<PageLoading />}>`. `PageLoading` = div căn giữa với `Loader2` xoay (lucide đã có), không thêm component file mới nếu không cần.
- Modal/print sheet dùng trong App.tsx (nếu có) cũng lazy được, nhưng phải nằm trong `Suspense`.

### 1.2 Tách vendor chunk – `vite.config.ts`
Thêm vào `defineConfig` trả về:
```ts
build: {
  chunkSizeWarningLimit: 1500,
  rollupOptions: {
    output: {
      manualChunks(id) {
        if (!id.includes('node_modules')) return;
        if (/[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'react';
        if (id.includes('recharts') || id.includes('d3-')) return 'charts';
        if (id.includes('xlsx')) return 'xlsx';
        if (id.includes('@vietmap')) return 'map';
        if (id.includes('html5-qrcode')) return 'qr-scanner';
      },
    },
  },
},
```
Vendor chunk có hash ổn định → deploy code mới, trình duyệt vẫn giữ cache React/recharts.

### 1.3 Kiểm tra import nặng
Tìm import tĩnh `xlsx`, `@vietmap/vietmap-gl-js`, `recharts` trong file **luôn được load** (App.tsx, layout, LoginPage, utils dùng chung). Nếu có, chuyển sang `await import('xlsx')` tại chỗ dùng (nút "Xuất Excel"). Không sửa trong các panel đã lazy (chúng tự tách).

## Nghiệm thu
- `npm run lint`, `npm run build` qua.
- `dist/assets`: chunk entry < 1,5 MB; có nhiều chunk theo màn hình.
- Mở mỗi màn hình trong danh sách smoke test (README) → hiển thị đúng, có spinner ngắn lần đầu, lần 2 tức thì.
