import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileSpreadsheet, Loader2, Printer, X } from 'lucide-react';
import type { ShippingOrder } from './index';
import {
  buildDailyShippingReport,
  exportDailyShippingReportExcel,
  formatReportQty,
  type DailyShippingReportData
} from './dailyReport';

const ROW_BAND_CLASSES = [
  'bg-slate-100/90',
  'bg-white',
  'bg-amber-100/75'
] as const;

const PRINT_ROW_BAND_CLASSES = [
  'sdr-band-0',
  'sdr-band-1',
  'sdr-band-2'
] as const;

export function ShippingDailyReportModal({
  orders,
  onClose,
  onPrint,
  isPrinting = false,
  embedded = false
}: {
  orders: ShippingOrder[];
  onClose: () => void;
  onPrint?: () => void;
  isPrinting?: boolean;
  embedded?: boolean;
}) {
  const [showProductNames, setShowProductNames] = useState(embedded);
  const report = useMemo(() => buildDailyShippingReport(orders), [orders]);

  const handleExportExcel = () => {
    exportDailyShippingReportExcel(report);
  };

  const content = (
    <div className={embedded ? 'min-w-0' : 'fixed inset-0 z-[95] flex bg-slate-950/55 p-0 sm:p-3'}>
      <div className={embedded ? 'flex w-full min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white' : 'flex h-[100dvh] w-full flex-col overflow-hidden bg-white shadow-2xl sm:h-[94dvh] sm:rounded-2xl'}>
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
          <div className="min-w-0">
            <h3 className="text-sm font-black uppercase tracking-wide text-slate-900">
              Số lượng hàng đi theo ngày
            </h3>
            <p className="mt-0.5 text-[11px] font-semibold text-slate-500">
              {report.orderCount} lệnh đã chọn · {report.groups.length} ngày · {report.columns.length} mã cuộn · Tổng SL:{' '}
              <span className="font-black text-slate-800">{formatReportQty(report.grandTotal) || '0'}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-700 select-none hover:bg-slate-100">
              <input
                type="checkbox"
                checked={showProductNames}
                onChange={event => setShowProductNames(event.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
              Hiện tên SP
            </label>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={report.columns.length === 0}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 text-xs font-extrabold text-emerald-800 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Xuất Excel
            </button>
            {onPrint && <button
              type="button"
              onClick={onPrint}
              disabled={report.columns.length === 0 || isPrinting}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-3 text-xs font-extrabold text-sky-900 transition hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isPrinting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}
              In / Xuất PDF
            </button>}
            {!embedded && <button
              type="button"
              onClick={onClose}
              disabled={isPrinting}
              className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 px-3 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            >
              <X className="h-4 w-4" />
              Đóng
            </button>}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-auto bg-slate-100/80 p-3 sm:p-4">
          {report.columns.length === 0 || report.groups.length === 0 ? (
            <div className="flex h-full min-h-[240px] items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
              <div>
                <p className="text-sm font-bold text-slate-700">Các lệnh đã chọn chưa có mặt hàng để tổng hợp.</p>
                <p className="mt-1 text-xs font-medium text-slate-500">
                  Hãy kiểm tra lại danh sách mặt hàng và số lượng trong các lệnh xuất hàng đã chọn.
                </p>
              </div>
            </div>
          ) : (
            <div className="inline-block min-w-full rounded-xl border border-slate-300 bg-white p-3 shadow-sm">
              <div className="mb-2.5 text-center">
                <h4 className="text-base font-black uppercase tracking-wider text-slate-900">
                  SỐ LƯỢNG HÀNG ĐI THEO NGÀY
                </h4>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs text-slate-900">
                  <thead className="sticky top-0 z-20">
                    <tr>
                      <th
                        scope="col"
                        className="sticky left-0 z-30 w-[96px] min-w-[96px] border border-slate-600 bg-white px-2.5 py-2.5 text-center text-xs font-black text-slate-900"
                      >
                        Ngày
                      </th>
                      <th
                        scope="col"
                        className="sticky left-[96px] z-30 w-[112px] min-w-[112px] border border-slate-600 bg-white px-2.5 py-2.5 text-center text-xs font-black text-slate-900"
                      >
                        Sale
                      </th>
                      {report.columns.map(col => (
                        <th
                          key={col.key}
                          scope="col"
                          title={col.name ? `${col.code} — ${col.name}` : col.code}
                          className="min-w-[88px] max-w-[160px] border border-slate-600 bg-sky-100/90 px-2 py-2 text-center align-middle font-black text-slate-900"
                        >
                          <div className="break-words font-mono text-[12px] leading-snug">{col.code}</div>
                          {showProductNames && col.name ? (
                            <div className="mt-0.5 line-clamp-2 text-[10px] font-semibold leading-tight text-slate-600">
                              {col.name}
                            </div>
                          ) : null}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {report.groups.map(group =>
                      group.rows.map((saleRow, rowIndex) => {
                        const bandClass = ROW_BAND_CLASSES[rowIndex % ROW_BAND_CLASSES.length];
                        const saleTooltip =
                          saleRow.fullNames.length > 0 ? saleRow.fullNames.join(', ') : saleRow.sale;
                        return (
                          <tr
                            key={`${group.dateIso}::${saleRow.saleKey}`}
                            className={`${bandClass} transition-colors hover:bg-sky-50/70`}
                          >
                            {rowIndex === 0 ? (
                              <td
                                rowSpan={group.rows.length}
                                className="sticky left-0 z-10 whitespace-nowrap border border-slate-600 bg-white px-2.5 py-2 text-center align-middle font-mono text-xs font-bold text-slate-900"
                              >
                                {group.dateLabel}
                              </td>
                            ) : null}
                            <td
                              title={saleTooltip}
                              className={`sticky left-[96px] z-10 whitespace-nowrap border border-slate-600 px-2.5 py-2 text-center font-bold text-slate-900 ${bandClass}`}
                            >
                              {saleRow.sale}
                            </td>
                            {report.columns.map(col => {
                              const qty = saleRow.quantities[col.key] || 0;
                              const formatted = formatReportQty(qty);
                              return (
                                <td
                                  key={col.key}
                                  className="whitespace-nowrap border border-slate-600 px-2 py-2 text-center font-mono text-xs font-semibold tabular-nums text-slate-900"
                                >
                                  {formatted}
                                  {saleRow.notes[col.key]?.map(note => (
                                    <div key={note} className="mt-1 whitespace-pre-wrap break-words font-sans text-[11px] font-normal leading-snug text-slate-600">
                                      {note}
                                    </div>
                                  ))}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                  <tfoot className="sticky bottom-0 z-20">
                    <tr>
                      <td className="sticky left-0 z-30 whitespace-nowrap border border-slate-700 bg-white px-2.5 py-2.5 text-center text-xs font-black uppercase text-slate-950">
                        TỔNG CỘNG
                      </td>
                      <td className="sticky left-[96px] z-30 whitespace-nowrap border border-slate-700 bg-rose-200/90 px-2.5 py-2.5 text-center font-mono text-xs font-black tabular-nums text-slate-950">
                        {formatReportQty(report.grandTotal) || '0'}
                      </td>
                      {report.columns.map(col => (
                        <td
                          key={col.key}
                          className="whitespace-nowrap border border-slate-700 bg-orange-100/90 px-2 py-2.5 text-center font-mono text-xs font-black tabular-nums text-slate-950"
                        >
                          {formatReportQty(col.total)}
                        </td>
                      ))}
                    </tr>
                  </tfoot>
                </table>
              </div>
              {report.orderCodes.length > 0 ? (
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                  <span className="font-bold text-slate-600">Lệnh đã chọn:</span>
                  <span className="font-mono text-slate-700">{report.orderCodes.join(', ')}</span>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
  return embedded ? content : createPortal(content, document.body);
}

export function ShippingDailyReportPrintSheet({
  orders
}: {
  orders: ShippingOrder[];
}) {
  const report: DailyShippingReportData = useMemo(() => buildDailyShippingReport(orders), [orders]);
  if (!orders.length || report.columns.length === 0) return null;

  return (
    <div className="sdr-print-sheet" aria-hidden>
      <div className="sdr-print-header">
        <h1 className="sdr-print-title">SỐ LƯỢNG HÀNG ĐI THEO NGÀY</h1>
        <p className="sdr-print-meta">
          {report.orderCount} lệnh đã chọn ({report.orderCodes.join(', ')})
        </p>
      </div>
      <table className="sdr-print-table">
        <thead>
          <tr>
            <th className="sdr-col-date">Ngày</th>
            <th className="sdr-col-sale">Sale</th>
            {report.columns.map(col => (
              <th key={col.key} className="sdr-col-coil">
                {col.code}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {report.groups.map(group =>
            group.rows.map((saleRow, rowIndex) => {
              const bandClass = PRINT_ROW_BAND_CLASSES[rowIndex % PRINT_ROW_BAND_CLASSES.length];
              return (
                <tr key={`${group.dateIso}::${saleRow.saleKey}`} className={bandClass}>
                  {rowIndex === 0 ? (
                    <td rowSpan={group.rows.length} className="sdr-cell-date">
                      {group.dateLabel}
                    </td>
                  ) : null}
                  <td className="sdr-cell-sale">{saleRow.sale}</td>
                  {report.columns.map(col => (
                    <td key={col.key} className="sdr-cell-qty">
                      {formatReportQty(saleRow.quantities[col.key] || 0)}
                      {saleRow.notes[col.key]?.map(note => (
                        <div key={note} style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: '0.85em', fontWeight: 400 }}>
                          {note}
                        </div>
                      ))}
                    </td>
                  ))}
                </tr>
              );
            })
          )}
        </tbody>
        <tfoot>
          <tr className="sdr-total-row">
            <td className="sdr-total-label">TỔNG CỘNG</td>
            <td className="sdr-total-grand">{formatReportQty(report.grandTotal) || '0'}</td>
            {report.columns.map(col => (
              <td key={col.key} className="sdr-total-col">
                {formatReportQty(col.total)}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
