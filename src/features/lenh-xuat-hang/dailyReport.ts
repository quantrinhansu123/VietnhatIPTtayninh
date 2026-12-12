import * as XLSX from 'xlsx';
import type { ShippingOrder } from './index';
import { formatShippingQuantity } from './quantity';

export type DailyShippingReportColumn = {
  key: string;
  code: string;
  name: string;
  total: number;
};

export type DailyShippingReportSaleRow = {
  saleKey: string;
  sale: string;
  fullNames: string[];
  total: number;
  quantities: Record<string, number>;
  notes: Record<string, string[]>;
};

export type DailyShippingReportDateGroup = {
  dateIso: string;
  dateLabel: string;
  rows: DailyShippingReportSaleRow[];
  total: number;
};

export type DailyShippingReportData = {
  columns: DailyShippingReportColumn[];
  groups: DailyShippingReportDateGroup[];
  grandTotal: number;
  orderCount: number;
  orderCodes: string[];
};

const UNASSIGNED_SALE_LABEL = 'Chưa gán';

/** Định dạng ngày kiểu bảng báo cáo: DD-MM-YY (vd 2026-12-07 → 07-12-26). */
export function formatReportDateShort(dateIso: string): string {
  const match = String(dateIso || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return String(dateIso || '').trim() || '—';
  return `${match[3]}-${match[2]}-${match[1].slice(-2)}`;
}

/** Tên gọi ngắn của Sale (chữ cuối của họ tên, giống cột NVQL trên biên bản giao xe). */
export function resolveSaleShortName(raw: string): string {
  const cleaned = String(raw || '').trim();
  if (!cleaned) return UNASSIGNED_SALE_LABEL;
  if (cleaned.includes(',')) return cleaned;
  const parts = cleaned.split(/\s+/).filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1] : UNASSIGNED_SALE_LABEL;
}

function normalizeCoilKey(rawCode: string): string {
  return String(rawCode || '').trim().replace(/\s+/g, '').toUpperCase();
}

/** Hiển thị số lượng trong báo cáo: bỏ ô 0, giữ phân số/hỗn số và tránh nhiễu số thực. */
export function formatReportQty(value: number): string {
  if (!Number.isFinite(value) || value <= 1e-9) return '';
  const roundedInt = Math.round(value);
  if (Math.abs(value - roundedInt) < 1e-9) {
    return String(roundedInt);
  }
  const formatted = formatShippingQuantity(value);
  if (formatted.includes('/')) return formatted;
  const clean = Number(value.toFixed(6));
  return String(clean).replace('.', ',');
}

function excelNumericQty(value: number): number | string {
  if (!Number.isFinite(value) || value <= 1e-9) return '';
  const roundedInt = Math.round(value);
  if (Math.abs(value - roundedInt) < 1e-9) return roundedInt;
  return Number(value.toFixed(6));
}

export function buildDailyShippingReport(orders: ShippingOrder[]): DailyShippingReportData {
  const columnMap = new Map<string, DailyShippingReportColumn>();
  const dateMap = new Map<
    string,
    {
      dateIso: string;
      saleMap: Map<string, DailyShippingReportSaleRow>;
      total: number;
    }
  >();

  const orderCodes: string[] = [];

  for (const order of orders) {
    const code = String(order.ma_lenh || '').trim().toUpperCase();
    if (code) orderCodes.push(code);

    const dateIso = String(order.ngay_xuat || '').trim().slice(0, 10) || '—';

    for (const line of order.chi_tiet || []) {
      const rawCode = String(line.ma_sp || '').trim() || String(line.ten_sp || '').trim();
      const colKey = normalizeCoilKey(rawCode);
      const qty = Number(line.so_luong) || 0;
      if (!colKey || !(qty > 0)) continue;

      let col = columnMap.get(colKey);
      if (!col) {
        col = {
          key: colKey,
          code: rawCode,
          name: String(line.ten_sp || '').trim(),
          total: 0
        };
        columnMap.set(colKey, col);
      } else if (!col.name && line.ten_sp) {
        col.name = String(line.ten_sp).trim();
      }
      col.total += qty;

      let dateBucket = dateMap.get(dateIso);
      if (!dateBucket) {
        dateBucket = {
          dateIso,
          saleMap: new Map(),
          total: 0
        };
        dateMap.set(dateIso, dateBucket);
      }
      dateBucket.total += qty;

      const rawStaff = String(line.nhan_vien || '').trim() || String(order.nhan_vien || '').trim();
      const sale = resolveSaleShortName(rawStaff);
      const saleKey = sale.toLocaleLowerCase('vi');

      let saleRow = dateBucket.saleMap.get(saleKey);
      if (!saleRow) {
        saleRow = {
          saleKey,
          sale,
          fullNames: rawStaff ? [rawStaff] : [],
          total: 0,
          quantities: {},
          notes: {}
        };
        dateBucket.saleMap.set(saleKey, saleRow);
      } else if (rawStaff && !saleRow.fullNames.includes(rawStaff)) {
        saleRow.fullNames.push(rawStaff);
      }

      saleRow.quantities[colKey] = (saleRow.quantities[colKey] || 0) + qty;
      const note = String(line.ghi_chu || '').trim();
      if (note) {
        const notes = saleRow.notes[colKey] || (saleRow.notes[colKey] = []);
        if (!notes.includes(note)) notes.push(note);
      }
      saleRow.total += qty;
    }
  }

  const columns = [...columnMap.values()].sort((a, b) =>
    a.code.localeCompare(b.code, 'vi', { numeric: true, sensitivity: 'base' })
  );

  const groups: DailyShippingReportDateGroup[] = [...dateMap.values()]
    .sort((a, b) => a.dateIso.localeCompare(b.dateIso))
    .map(bucket => ({
      dateIso: bucket.dateIso,
      dateLabel: formatReportDateShort(bucket.dateIso),
      total: bucket.total,
      rows: [...bucket.saleMap.values()].sort((a, b) => {
        if (a.sale === UNASSIGNED_SALE_LABEL && b.sale !== UNASSIGNED_SALE_LABEL) return 1;
        if (b.sale === UNASSIGNED_SALE_LABEL && a.sale !== UNASSIGNED_SALE_LABEL) return -1;
        return a.sale.localeCompare(b.sale, 'vi', { sensitivity: 'base' });
      })
    }));

  const grandTotal = columns.reduce((sum, col) => sum + col.total, 0);

  return {
    columns,
    groups,
    grandTotal,
    orderCount: orders.length,
    orderCodes
  };
}

export function exportDailyShippingReportExcel(report: DailyShippingReportData) {
  const totalCols = 2 + report.columns.length;
  const aoa: (string | number)[][] = [];
  const merges: XLSX.Range[] = [];

  // Hàng tiêu đề báo cáo
  aoa.push(['SỐ LƯỢNG HÀNG ĐI THEO NGÀY']);
  if (totalCols > 1) {
    merges.push({ s: { r: 0, c: 0 }, e: { r: 0, c: totalCols - 1 } });
  }

  // Hàng header bảng
  aoa.push(['Ngày', 'Sale', ...report.columns.map(col => col.code)]);

  // Các dòng dữ liệu theo Ngày + Sale
  for (const group of report.groups) {
    const startRow = aoa.length;
    group.rows.forEach((saleRow, rowIndex) => {
      aoa.push([
        rowIndex === 0 ? group.dateLabel : '',
        saleRow.sale,
        ...report.columns.map(col => excelNumericQty(saleRow.quantities[col.key] || 0))
      ]);
    });
    if (group.rows.length > 1) {
      merges.push({
        s: { r: startRow, c: 0 },
        e: { r: startRow + group.rows.length - 1, c: 0 }
      });
    }
  }

  // Hàng TỔNG CỘNG
  aoa.push([
    'TỔNG CỘNG',
    excelNumericQty(report.grandTotal),
    ...report.columns.map(col => excelNumericQty(col.total))
  ]);

  const worksheet = XLSX.utils.aoa_to_sheet(aoa);
  worksheet['!merges'] = merges;
  worksheet['!cols'] = [
    { wch: 13 },
    { wch: 14 },
    ...report.columns.map(col => ({ wch: Math.max(10, Math.min(26, col.code.length + 3)) }))
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Hang_di_theo_ngay');

  const datePart =
    report.groups.length === 1
      ? report.groups[0].dateIso
      : report.groups.length > 1
        ? `${report.groups[0].dateIso}_den_${report.groups[report.groups.length - 1].dateIso}`
        : 'bao-cao';
  const safeDatePart = datePart.replace(/[^0-9a-zA-Z_-]/g, '');
  XLSX.writeFile(workbook, `so-luong-hang-di-theo-ngay_${safeDatePart || 'chon'}.xlsx`);
}
