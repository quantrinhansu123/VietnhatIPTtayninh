import React, { useMemo, useState } from 'react';
import { BadgeCheck, Lock, Printer } from 'lucide-react';
import { formatNumber, parsePercentInput } from '../../utils';
import { getOrderProductLines, type OrderRow } from '../_shared/orderRecordHelpers';
import { FilterCombobox, TableDateFilter } from '../../components/shared/table';
import { formatLockTime, type OrderDayLock } from '../_shared/orderDayLocks';

type ProductInfo = { key: string; code: string; name: string; total: number };
type DayBlock = {
  date: string;
  /** sale → productKey → qty */
  qty: Map<string, Map<string, number>>;
  /** sale → productKey → notes */
  saleNotes: Map<string, Map<string, string[]>>;
  /** productKey → notes (gộp cả ngày) */
  notes: Map<string, string[]>;
  /** productKey → tổng ngày */
  productTotals: Map<string, number>;
  /** sale → tổng ngày */
  saleTotals: Map<string, number>;
  grandTotal: number;
};

const NO_SALE = '(Chưa có NV)';

function todayIso() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function formatDay(iso: string) {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}-${m[2]}-${m[1].slice(2)}` : iso || '—';
}

const TYPE_ALL = 'Tất cả loại đơn';
const TYPE_OPTIONS = ['Đơn sản xuất', 'Đơn bán', TYPE_ALL];

/** Báo cáo tổng hợp: SP dọc, tên Sale ngang. */
export function DailyProductionSummary({
  orders,
  isLoading,
  defaultOrderType = 'Đơn sản xuất',
  locks,
  onLockDay,
  onConfirmDay
}: {
  orders: OrderRow[];
  isLoading: boolean;
  defaultOrderType?: string;
  /** Có truyền → hiện nút Chốt và con dấu "Đã chốt" theo ngày giao. */
  locks?: OrderDayLock[];
  onLockDay?: (date: string) => Promise<void>;
  /** Quản đốc xác nhận sau khi đã chốt. */
  onConfirmDay?: (date: string) => Promise<void>;
}) {
  const [isLocking, setIsLocking] = useState(false);
  const [lockError, setLockError] = useState('');
  const [deliveryDate, setDeliveryDate] = useState(todayIso);
  const [orderType, setOrderType] = useState(defaultOrderType);

  const { products, sales, days } = useMemo(() => {
    const productMap = new Map<string, ProductInfo>();
    const saleSet = new Set<string>();
    const dayMap = new Map<string, DayBlock>();

    for (const order of orders) {
      if (order.status === 'Hủy') continue;
      if (orderType !== TYPE_ALL && order.orderType !== orderType) continue;
      const date = order.deliveryDate;
      if (!date || date !== deliveryDate) continue;

      const sale = order.staffName && order.staffName !== '-' ? order.staffName : NO_SALE;
      saleSet.add(sale);

      let day = dayMap.get(date);
      if (!day) {
        day = {
          date,
          qty: new Map(),
          saleNotes: new Map(),
          notes: new Map(),
          productTotals: new Map(),
          saleTotals: new Map(),
          grandTotal: 0
        };
        dayMap.set(date, day);
      }

      for (const line of getOrderProductLines(order)) {
        const qty = parsePercentInput(line.quantity);
        const code = (line.productCode || '').trim();
        const name = (line.productName || '').trim();
        const key = (code || name).toUpperCase();
        if (!key) continue;

        const product = productMap.get(key) || { key, code, name, total: 0 };
        if (!product.name && name) product.name = name;
        if (!product.code && code) product.code = code;
        product.total += qty;
        productMap.set(key, product);

        let saleQty = day.qty.get(sale);
        if (!saleQty) {
          saleQty = new Map();
          day.qty.set(sale, saleQty);
        }
        saleQty.set(key, (saleQty.get(key) || 0) + qty);

        day.productTotals.set(key, (day.productTotals.get(key) || 0) + qty);
        day.saleTotals.set(sale, (day.saleTotals.get(sale) || 0) + qty);
        day.grandTotal += qty;

        const note = line.note?.trim();
        if (note) {
          const dayList = day.notes.get(key) || [];
          if (!dayList.includes(note)) dayList.push(note);
          day.notes.set(key, dayList);

          let saleNoteMap = day.saleNotes.get(sale);
          if (!saleNoteMap) {
            saleNoteMap = new Map();
            day.saleNotes.set(sale, saleNoteMap);
          }
          const saleList = saleNoteMap.get(key) || [];
          if (!saleList.includes(note)) saleList.push(note);
          saleNoteMap.set(key, saleList);
        }
      }
    }

    const sales = [...saleSet].sort((a, b) => a.localeCompare(b, 'vi'));
    const products = [...productMap.values()].sort(
      (a, b) => b.total - a.total || a.key.localeCompare(b.key, 'vi')
    );
    const dayList = [...dayMap.values()].sort((a, b) => a.date.localeCompare(b.date));
    return { products, sales, days: dayList };
  }, [orders, deliveryDate, orderType]);

  const currentLock = locks?.find(lock => lock.date === deliveryDate);
  const handleConfirm = async () => {
    if (!onConfirmDay || !currentLock || currentLock.confirmedAt) return;
    if (!window.confirm(`Quản đốc xác nhận đơn hàng ngày giao ${formatDay(deliveryDate)}? Sau khi xác nhận, các đơn của ngày này không thể sửa.`)) return;
    setIsLocking(true);
    setLockError('');
    try {
      await onConfirmDay(deliveryDate);
    } catch (err) {
      setLockError(err instanceof Error ? err.message : 'Không thể xác nhận.');
    } finally {
      setIsLocking(false);
    }
  };

  const handleLock = async () => {
    if (!onLockDay || currentLock) return;
    if (!window.confirm(`Chốt đơn hàng ngày giao ${formatDay(deliveryDate)}? Sau khi chốt, các đơn của ngày này không thể xóa và vẫn có thể sửa cho đến khi Quản đốc xác nhận.`)) return;
    setIsLocking(true);
    setLockError('');
    try {
      await onLockDay(deliveryDate);
    } catch (err) {
      setLockError(err instanceof Error ? err.message : 'Không thể chốt ngày.');
    } finally {
      setIsLocking(false);
    }
  };

  const cell = (value: number | undefined) => (value ? formatNumber(value) : '');
  const th =
    'border border-zinc-300 bg-sky-50 px-3 py-2 text-center text-sm font-black text-zinc-900 align-middle';
  const td =
    'border border-zinc-300 px-3 py-1.5 text-center text-sm font-bold text-zinc-900 whitespace-nowrap';
  /** Cột Tổng ~×1.5 so với chữ bảng. */
  const thTotal = `${th} min-w-28 bg-rose-100 text-xl`;
  const tdTotal = `${td} text-xl font-black`;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2 print:hidden">
        <TableDateFilter label="Ngày giao hàng" value={deliveryDate} onChange={value => setDeliveryDate(value || todayIso())} />
        <FilterCombobox
          label="Loại đơn"
          options={TYPE_OPTIONS}
          value={orderType}
          onChange={setOrderType}
          compact
          searchable={false}
          matchButtonWidth
        />
        {onLockDay ? (
          <button
            type="button"
            onClick={() => void handleLock()}
            disabled={isLocking || isLoading || Boolean(currentLock)}
            className="ml-auto flex h-9 items-center gap-1.5 rounded-lg bg-[#ef1b2d] px-3 text-xs font-extrabold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Lock className="h-4 w-4" />
            {currentLock ? 'Đã chốt' : isLocking ? 'Đang chốt...' : 'Chốt'}
          </button>
        ) : null}
        {onConfirmDay && currentLock ? (
          <button
            type="button"
            onClick={() => void handleConfirm()}
            disabled={isLocking || Boolean(currentLock.confirmedAt)}
            className="flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <BadgeCheck className="h-4 w-4" />
            {currentLock.confirmedAt ? 'Quản đốc đã xác nhận' : 'Quản đốc xác nhận'}
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => window.print()}
          className={`${onLockDay ? '' : 'ml-auto '}flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-extrabold text-zinc-700 hover:bg-zinc-50`}
        >
          <Printer className="h-4 w-4" />
          In báo cáo
        </button>
      </div>

      {lockError ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-700 print:hidden">
          {lockError}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-4">
        <div className="text-base font-black uppercase text-zinc-900">Số lượng hàng đi theo ngày</div>
        {currentLock ? (
          <div className="-rotate-3 rounded-md border-4 border-double border-red-600 px-3 py-1 text-center font-black uppercase leading-tight text-red-600">
            <div className="text-lg tracking-widest">Đã chốt</div>
            <div className="text-[11px] normal-case">
              {currentLock.user} · {formatLockTime(currentLock.lockedAt)}
            </div>
          </div>
        ) : null}
        {currentLock?.confirmedAt ? (
          <div className="rotate-2 rounded-md border-4 border-double border-emerald-600 px-3 py-1 text-center font-black uppercase leading-tight text-emerald-600">
            <div className="text-lg tracking-widest">Đã xác nhận</div>
            <div className="text-[11px] normal-case">
              {currentLock.confirmedBy} · {formatLockTime(currentLock.confirmedAt)}
            </div>
          </div>
        ) : null}
      </div>

      {isLoading ? (
        <div className="py-10 text-center text-sm font-semibold text-zinc-500">Đang tải...</div>
      ) : days.length === 0 ? (
        <div className="py-10 text-center text-sm font-semibold text-zinc-500">
          Không có đơn đặt hàng giao vào ngày đã chọn.
        </div>
      ) : (
        <div className="overflow-auto rounded-lg border border-zinc-300 bg-white">
          <table className="border-collapse text-sm">
            <thead>
              <tr>
                <th className={`${th} min-w-28 bg-white`}>Ngày</th>
                <th className={`${th} min-w-36 bg-white`}>Mã SP</th>
                <th className={`${th} min-w-[28rem] bg-white text-left`}>Tên SP</th>
                {sales.map(sale => (
                  <th key={sale} className={`${th} min-w-32 whitespace-nowrap px-4`}>
                    {sale}
                  </th>
                ))}
                <th className={thTotal}>Tổng</th>
                <th className={`${th} min-w-48 bg-yellow-100`}>Ghi chú</th>
              </tr>
            </thead>
            {days.map(day => {
              const dayProducts = products.filter(p => (day.productTotals.get(p.key) || 0) > 0);
              return (
                <tbody key={day.date}>
                  {dayProducts.map((product, index) => {
                    const notes = day.notes.get(product.key);
                    return (
                      <tr key={product.key}>
                        {index === 0 ? (
                          <td
                            rowSpan={dayProducts.length + 1}
                            className={`${td} bg-white font-bold align-top`}
                          >
                            {formatDay(day.date)}
                          </td>
                        ) : null}
                        <td className={`${td} font-mono font-black`}>{product.code || '—'}</td>
                        <td className={`${td} min-w-[28rem] text-left font-bold`}>
                          {product.name || product.code || '—'}
                        </td>
                        {sales.map(sale => {
                          const qty = day.qty.get(sale)?.get(product.key);
                          const saleNotes = day.saleNotes.get(sale)?.get(product.key);
                          return (
                            <td
                              key={sale}
                              className={`${td} ${saleNotes?.length ? 'bg-yellow-100' : ''} whitespace-normal`}
                            >
                              {cell(qty)}
                              {saleNotes?.map(note => (
                                <div
                                  key={note}
                                  className="mt-0.5 whitespace-pre-wrap break-words text-xs font-bold leading-snug text-amber-900"
                                >
                                  {note}
                                </div>
                              ))}
                            </td>
                          );
                        })}
                        <td className={tdTotal}>{cell(day.productTotals.get(product.key))}</td>
                        <td
                          className={`${td} ${notes?.length ? 'bg-yellow-200' : ''} whitespace-normal text-left text-xs font-bold leading-snug text-amber-950`}
                        >
                          {notes?.join('; ')}
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="bg-orange-100">
                    <td className={`${td} font-black`} colSpan={2}>
                      TỔNG CỘNG
                    </td>
                    {sales.map(sale => (
                      <td key={sale} className={`${td} font-black`}>
                        {cell(day.saleTotals.get(sale))}
                      </td>
                    ))}
                    <td className={`${tdTotal} bg-rose-200`}>{cell(day.grandTotal)}</td>
                    <td className={td} />
                  </tr>
                </tbody>
              );
            })}
            {days.length > 1 ? (
              <tfoot>
                <tr className="bg-orange-200">
                  <td className={`${td} font-black`} colSpan={3}>
                    TỔNG {formatDay(deliveryDate)}
                  </td>
                  {sales.map(sale => {
                    const total = days.reduce((sum, day) => sum + (day.saleTotals.get(sale) || 0), 0);
                    return (
                      <td key={sale} className={`${td} font-black`}>
                        {cell(total)}
                      </td>
                    );
                  })}
                  <td className={`${tdTotal} bg-rose-300`}>
                    {cell(products.reduce((sum, p) => sum + p.total, 0))}
                  </td>
                  <td className={td} />
                </tr>
              </tfoot>
            ) : null}
          </table>
        </div>
      )}
    </div>
  );
}
