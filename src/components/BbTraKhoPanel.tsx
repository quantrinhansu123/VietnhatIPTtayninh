import { useMemo } from 'react';
import { BB_TABLE_CLASS, BB_TABLE_THEAD_CLASS, BB_TABLE_ORDER_CODE_CLASS } from './shared/table';
import { shiftNamesMatch } from '../utils/shiftSettings';
import { extractTraKhoMachineNumber, type TraKhoSlip } from '../utils/bbTraKhoTonDau';

function machineMatches(
  slipMay: string,
  filter: string,
  selected?: { code?: string; name?: string } | null
) {
  if (!filter || filter === 'all') return true;
  const candidates = [filter, selected?.code, selected?.name].map(v => String(v || '').trim()).filter(Boolean);
  const norm = (v: string) => v.replace(/\s+/g, '').toUpperCase();
  if (candidates.some(c => norm(c) === norm(slipMay))) return true;
  const slipNo = extractTraKhoMachineNumber(slipMay);
  const filterNo = extractTraKhoMachineNumber(...candidates);
  return Boolean(slipNo && filterNo && slipNo === filterNo);
}

const fmtQty = (n: number) =>
  n.toLocaleString('vi-VN', { maximumFractionDigits: 4 });

/** Tab «Trả kho»: các phiếu Trả kho NVL đã lưu theo bộ lọc ngày · ca · máy của báo cáo. */
export function BbTraKhoPanel({
  slips,
  error,
  dateFrom,
  dateTo,
  shiftFilter,
  machineFilter,
  selectedMachine,
  onPost,
  posting
}: {
  slips: TraKhoSlip[];
  error: string;
  dateFrom: string;
  dateTo: string;
  shiftFilter: string;
  machineFilter: string;
  selectedMachine?: { code?: string; name?: string } | null;
  onPost?: (code: string) => void;
  posting: string;
}) {
  const rows = useMemo(() => {
    return slips
      .filter(slip => {
        if (dateFrom && slip.ngay < dateFrom) return false;
        if (dateTo && slip.ngay > dateTo) return false;
        if (shiftFilter && shiftFilter !== 'all' && !shiftNamesMatch(slip.ca, shiftFilter)) return false;
        return machineMatches(slip.may, machineFilter, selectedMachine);
      })
      .sort((a, b) => b.ngay.localeCompare(a.ngay) || b.maPhieu.localeCompare(a.maPhieu))
      .flatMap(slip =>
        slip.lines
          .filter(line => line.maNvl && line.soLuong > 0)
          .map((line, index) => ({ slip, line, first: index === 0, key: `${slip.maPhieu}|${line.maNvl}|${index}` }))
      );
  }, [slips, dateFrom, dateTo, shiftFilter, machineFilter, selectedMachine]);

  return (
    <div>
      <p className="border-b border-zinc-100 bg-amber-50/60 px-4 py-2.5 text-xs font-semibold text-amber-900">
        Số lượng trả được trừ vào tồn cuối ca của cùng ngày, ca, máy và mã NVL khi lưu phiếu.
      </p>
      {error ? (
        <p className="border-b border-rose-100 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700">{error}</p>
      ) : null}
      <table className={BB_TABLE_CLASS}>
        <thead className={BB_TABLE_THEAD_CLASS}>
          <tr>
            <th className="px-3.5 py-3.5 font-semibold">Ngày</th>
            <th className="px-3.5 py-3.5 font-semibold">Ca</th>
            <th className="px-3.5 py-3.5 font-semibold">Máy</th>
            <th className="px-3.5 py-3.5 font-semibold">Mã phiếu</th>
            <th className="px-3.5 py-3.5 font-semibold">Mã NVL</th>
            <th className="px-3.5 py-3.5 font-semibold">Tên NVL</th>
            <th className="px-3.5 py-3.5 text-right font-semibold">SL trả</th>
            <th className="px-3.5 py-3.5 font-semibold">ĐVT</th>
            <th className="px-3.5 py-3.5 font-semibold">Trạng thái</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100">
          {rows.length === 0 ? (
            <tr>
              <td colSpan={9} className="px-3 py-10 text-center font-bold text-zinc-400">
                Không có phiếu trả kho trong bộ lọc này.
              </td>
            </tr>
          ) : (
            rows.map(({ slip, line, first, key }) => (
              <tr key={key} className={first ? 'border-t-2 border-zinc-200' : ''}>
                <td className="px-3.5 py-2.5 font-mono font-bold text-zinc-800">{first ? slip.ngay : ''}</td>
                <td className="px-3.5 py-2.5 font-semibold text-zinc-900">{first ? slip.ca || '—' : ''}</td>
                <td className="px-3.5 py-2.5 font-semibold text-zinc-900">{first ? slip.may || '—' : ''}</td>
                <td className={`px-3.5 py-2.5 ${BB_TABLE_ORDER_CODE_CLASS}`}>{first ? slip.maPhieu : ''}</td>
                <td className="px-3.5 py-2.5 font-mono font-semibold text-zinc-800">{line.maNvl}</td>
                <td className="px-3.5 py-2.5 text-zinc-700">{line.tenNvl || '—'}</td>
                <td className="px-3.5 py-2.5 text-right font-mono font-bold text-zinc-900">{fmtQty(line.soLuong)}</td>
                <td className="px-3.5 py-2.5 text-zinc-600">{line.donVi || '—'}</td>
                <td className="px-3.5 py-2.5 whitespace-nowrap">
                  {first && (slip.status === 'chua_chot' && onPost ? (
                    <button type="button" disabled={Boolean(posting)} onClick={() => onPost(slip.maPhieu)}
                      className="rounded-lg bg-emerald-700 px-3 py-1 font-semibold text-white disabled:opacity-50">
                      {posting === slip.maPhieu ? 'Đang chốt…' : 'Chốt'}
                    </button>
                  ) : slip.status === 'da_chot' ? 'Đã chốt' : 'Chưa chốt')}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
