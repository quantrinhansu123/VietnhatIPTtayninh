import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, Pencil, Plus, Printer, RefreshCw, Save, Trash2, X } from 'lucide-react';
import { useTabAccess } from '../../app/useTabAccess';
import { vietNhatLogoUrl } from '../../components/layout/constants';

export type DriverPayrollRow = {
  id: string;
  nam: number;
  thang: number;
  ma_nhan_su: string;
  ma_nv_excel: string;
  ten_tai_xe: string;
  muc_dong_bhxh: number;
  luong_co_ban: number;
  cong_che_do: number;
  nghi_phep: number;
  so_ngay_cong_quy_doi: number;
  cong_hanh_chinh_tinh_luong: number;
  luong_theo_ngay_cong: number;
  tien_thuong_chuyen: number;
  tien_luat_km: number;
  tien_thuong_doanh_so: number;
  phu_cap_trach_nhiem: number;
  chuyen_can: number;
  phu_cap_khac: number;
  tong_quy_luong: number;
  tru_tam_ung: number;
  tru_bhxh: number;
  tru_khac: number;
  phat: number;
  tru_cong_doan: number;
  tong_tru: number;
  thuc_linh: number;
  so_km_thuc_di: number;
  so_chuyen_di: number;
  ghi_chu: string;
};

type StaffOption = { code: string; name: string };

const fmtMoney = (v: number) => (v ? new Intl.NumberFormat('vi-VN').format(Math.round(v)) : '—');
const fmtNum = (v: number) => new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(v || 0);
const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

function recalc(r: Omit<DriverPayrollRow, 'id'>): Omit<DriverPayrollRow, 'id'> {
  const cong_hanh_chinh_tinh_luong = Math.round((r.cong_che_do + r.nghi_phep + r.so_ngay_cong_quy_doi) * 100) / 100;
  const luong_theo_ngay_cong = Math.round((r.luong_co_ban / 26) * cong_hanh_chinh_tinh_luong);
  const tong_quy_luong =
    Math.round(
      (luong_theo_ngay_cong +
        r.tien_thuong_chuyen +
        r.tien_luat_km +
        r.tien_thuong_doanh_so +
        r.phu_cap_trach_nhiem +
        r.chuyen_can +
        r.phu_cap_khac) /
        1000
    ) * 1000;
  const tru_bhxh = Math.round(r.muc_dong_bhxh * 0.105);
  const tru_cong_doan = Math.round(r.luong_co_ban * 0.005);
  const tong_tru = r.tru_tam_ung + tru_bhxh + r.tru_khac + r.phat + tru_cong_doan;
  const thuc_linh = Math.round((tong_quy_luong - tong_tru) / 1000) * 1000;
  return { ...r, cong_hanh_chinh_tinh_luong, luong_theo_ngay_cong, tong_quy_luong, tru_bhxh, tru_cong_doan, tong_tru, thuc_linh };
}

function normalizeRow(raw: Record<string, unknown>): DriverPayrollRow {
  return {
    id: String(raw.id ?? ''),
    nam: Math.trunc(num(raw.nam)) || 2026,
    thang: Math.trunc(num(raw.thang)) || 1,
    ma_nhan_su: String(raw.ma_nhan_su ?? ''),
    ma_nv_excel: String(raw.ma_nv_excel ?? ''),
    ten_tai_xe: String(raw.ten_tai_xe ?? ''),
    muc_dong_bhxh: num(raw.muc_dong_bhxh),
    luong_co_ban: num(raw.luong_co_ban),
    cong_che_do: num(raw.cong_che_do),
    nghi_phep: num(raw.nghi_phep),
    so_ngay_cong_quy_doi: num(raw.so_ngay_cong_quy_doi),
    cong_hanh_chinh_tinh_luong: num(raw.cong_hanh_chinh_tinh_luong),
    luong_theo_ngay_cong: num(raw.luong_theo_ngay_cong),
    tien_thuong_chuyen: num(raw.tien_thuong_chuyen),
    tien_luat_km: num(raw.tien_luat_km),
    tien_thuong_doanh_so: num(raw.tien_thuong_doanh_so),
    phu_cap_trach_nhiem: num(raw.phu_cap_trach_nhiem),
    chuyen_can: num(raw.chuyen_can),
    phu_cap_khac: num(raw.phu_cap_khac),
    tong_quy_luong: num(raw.tong_quy_luong),
    tru_tam_ung: num(raw.tru_tam_ung),
    tru_bhxh: num(raw.tru_bhxh),
    tru_khac: num(raw.tru_khac),
    phat: num(raw.phat),
    tru_cong_doan: num(raw.tru_cong_doan),
    tong_tru: num(raw.tong_tru),
    thuc_linh: num(raw.thuc_linh),
    so_km_thuc_di: num(raw.so_km_thuc_di),
    so_chuyen_di: num(raw.so_chuyen_di),
    ghi_chu: String(raw.ghi_chu ?? '')
  };
}

const inputCls =
  'h-9 w-full rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-semibold text-zinc-800 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100';

export function DriverPayrollView({ staff }: { staff: StaffOption[] }) {
  const { canCreate, canEdit, canDelete } = useTabAccess('vehicles');
  const [year, setYear] = useState(2026);
  const [month, setMonth] = useState(11);
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState<DriverPayrollRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [editing, setEditing] = useState<DriverPayrollRow | null | undefined>(undefined);
  const [slipRow, setSlipRow] = useState<DriverPayrollRow | null>(null);

  const loadRows = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ nam: String(year), thang: String(month) });
      const res = await fetch(`/api/luong-lai-xe?${params.toString()}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(String(data?.error || 'Không tải được bảng lương lái xe.'));
      setRows((Array.isArray(data.rows) ? data.rows : []).map((r: Record<string, unknown>) => normalizeRow(r)));
    } catch (err) {
      setRows([]);
      setError(err instanceof Error ? err.message : 'Không tải được bảng lương lái xe.');
    } finally {
      setIsLoading(false);
    }
  }, [month, year]);

  useEffect(() => {
    void loadRows();
  }, [loadRows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(r => `${r.ma_nhan_su} ${r.ma_nv_excel} ${r.ten_tai_xe}`.toLowerCase().includes(q));
  }, [rows, search]);

  const totals = useMemo(
    () =>
      filtered.reduce(
        (acc, r) => ({
          cong: acc.cong + r.cong_hanh_chinh_tinh_luong,
          luongCong: acc.luongCong + r.luong_theo_ngay_cong,
          thuongChuyen: acc.thuongChuyen + r.tien_thuong_chuyen,
          luatKm: acc.luatKm + r.tien_luat_km,
          thuongDs: acc.thuongDs + r.tien_thuong_doanh_so,
          pctn: acc.pctn + r.phu_cap_trach_nhiem,
          cc: acc.cc + r.chuyen_can,
          khac: acc.khac + r.phu_cap_khac,
          quyLuong: acc.quyLuong + r.tong_quy_luong,
          tongTru: acc.tongTru + r.tong_tru,
          thucLinh: acc.thucLinh + r.thuc_linh,
          km: acc.km + r.so_km_thuc_di,
          chuyen: acc.chuyen + r.so_chuyen_di
        }),
        { cong: 0, luongCong: 0, thuongChuyen: 0, luatKm: 0, thuongDs: 0, pctn: 0, cc: 0, khac: 0, quyLuong: 0, tongTru: 0, thucLinh: 0, km: 0, chuyen: 0 }
      ),
    [filtered]
  );

  const syncMonth = async () => {
    setIsSyncing(true);
    setError('');
    setMessage('');
    try {
      const res = await fetch('/api/luong-lai-xe/tong-hop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nam: year, thang: month })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(String(data?.error || 'Không tổng hợp được bảng lương.'));
      setMessage(`Đã tổng hợp ${data.count} lái xe cho tháng ${month}/${year} từ Đối chiếu lái xe & Cơ cấu chi phí.`);
      await loadRows();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tổng hợp được bảng lương.');
    } finally {
      setIsSyncing(false);
    }
  };

  const deleteRow = async (row: DriverPayrollRow) => {
    if (!window.confirm(`Xóa lương tháng ${row.thang}/${row.nam} của ${row.ten_tai_xe}?`)) return;
    try {
      const res = await fetch(`/api/luong-lai-xe/${encodeURIComponent(row.id)}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Không thể xóa dòng lương.');
      await loadRows();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa dòng lương.');
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3">
        <div className="flex flex-wrap items-end gap-2">
          <label className="space-y-0.5">
            <span className="block text-[10px] font-black uppercase tracking-wide text-slate-500">Tháng</span>
            <select value={month} onChange={e => setMonth(Number(e.target.value))} className={`${inputCls} w-28`}>
              {Array.from({ length: 12 }, (_, i) => i + 1).map(m => (
                <option key={m} value={m}>Tháng {m}</option>
              ))}
            </select>
          </label>
          <label className="space-y-0.5">
            <span className="block text-[10px] font-black uppercase tracking-wide text-slate-500">Năm</span>
            <input type="number" value={year} onChange={e => setYear(Number(e.target.value) || 2026)} className={`${inputCls} w-24`} />
          </label>
          <label className="space-y-0.5">
            <span className="block text-[10px] font-black uppercase tracking-wide text-slate-500">Tìm lái xe</span>
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Mã hoặc tên lái xe..." className={`${inputCls} w-52`} />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canCreate || canEdit ? (
            <button
              type="button"
              disabled={isSyncing}
              onClick={() => void syncMonth()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-extrabold text-emerald-700 hover:bg-emerald-100 disabled:opacity-60"
            >
              {isSyncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              Tổng hợp T{month}/{year}
            </button>
          ) : null}
          {canCreate ? (
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#ef1b2d] px-3 text-xs font-extrabold text-white hover:bg-[#b30d1c]"
            >
              <Plus className="h-3.5 w-3.5" />
              Thêm dòng
            </button>
          ) : null}
        </div>
      </div>

      {error && <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">{error}</p>}
      {message && <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800">{message}</p>}

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1480px] text-left text-xs">
            <thead className="bg-[#e8f0ed] text-[10px] font-black uppercase tracking-wide text-zinc-700">
              <tr>
                <th className="px-2.5 py-2.5">Mã NV</th>
                <th className="px-2.5 py-2.5">Tên lái xe</th>
                <th className="px-2 py-2.5 text-right">BHXH</th>
                <th className="px-2 py-2.5 text-right">LCB</th>
                <th className="px-2 py-2.5 text-right">Công tính</th>
                <th className="px-2 py-2.5 text-right">Lương công</th>
                <th className="px-2 py-2.5 text-right">Thưởng chuyến</th>
                <th className="px-2 py-2.5 text-right">Luật + KM</th>
                <th className="px-2 py-2.5 text-right">Thưởng DS</th>
                <th className="px-2 py-2.5 text-right">PC TN</th>
                <th className="px-2 py-2.5 text-right">CC</th>
                <th className="px-2 py-2.5 text-right">PC khác</th>
                <th className="px-2 py-2.5 text-right text-emerald-800">Tổng quỹ</th>
                <th className="px-2 py-2.5 text-right text-rose-700">Tổng trừ</th>
                <th className="px-2.5 py-2.5 text-right text-brand-700">Thực lĩnh</th>
                <th className="px-2 py-2.5 text-right">KM</th>
                <th className="px-2 py-2.5 text-right">Chuyến</th>
                <th className="px-2.5 py-2.5 text-center">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map(r => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="whitespace-nowrap px-2.5 py-2 font-mono text-[11px] font-bold text-slate-600">
                    {r.ma_nhan_su}{r.ma_nv_excel ? <span className="ml-1 text-[10px] text-slate-400">({r.ma_nv_excel})</span> : null}
                  </td>
                  <td className="whitespace-nowrap px-2.5 py-2 font-bold text-slate-900">{r.ten_tai_xe}</td>
                  <td className="whitespace-nowrap px-2 py-2 text-right font-mono tabular-nums">{fmtMoney(r.muc_dong_bhxh)}</td>
                  <td className="whitespace-nowrap px-2 py-2 text-right font-mono tabular-nums">{fmtMoney(r.luong_co_ban)}</td>
                  <td className="whitespace-nowrap px-2 py-2 text-right font-mono tabular-nums font-semibold" title={`Chế độ ${r.cong_che_do} + Phép ${r.nghi_phep} + Quy đổi ${r.so_ngay_cong_quy_doi}`}>
                    {fmtNum(r.cong_hanh_chinh_tinh_luong)}
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-right font-mono tabular-nums">{fmtMoney(r.luong_theo_ngay_cong)}</td>
                  <td className="whitespace-nowrap px-2 py-2 text-right font-mono tabular-nums">{fmtMoney(r.tien_thuong_chuyen)}</td>
                  <td className="whitespace-nowrap px-2 py-2 text-right font-mono tabular-nums">{fmtMoney(r.tien_luat_km)}</td>
                  <td className="whitespace-nowrap px-2 py-2 text-right font-mono tabular-nums text-emerald-700">{fmtMoney(r.tien_thuong_doanh_so)}</td>
                  <td className="whitespace-nowrap px-2 py-2 text-right font-mono tabular-nums">{fmtMoney(r.phu_cap_trach_nhiem)}</td>
                  <td className="whitespace-nowrap px-2 py-2 text-right font-mono tabular-nums">{fmtMoney(r.chuyen_can)}</td>
                  <td className="whitespace-nowrap px-2 py-2 text-right font-mono tabular-nums">{fmtMoney(r.phu_cap_khac)}</td>
                  <td className="whitespace-nowrap px-2 py-2 text-right font-mono font-black tabular-nums text-emerald-800">{fmtMoney(r.tong_quy_luong)}</td>
                  <td className="whitespace-nowrap px-2 py-2 text-right font-mono font-bold tabular-nums text-rose-700">{fmtMoney(r.tong_tru)}</td>
                  <td className="whitespace-nowrap px-2.5 py-2 text-right font-mono font-black tabular-nums text-brand-700">{fmtMoney(r.thuc_linh)}</td>
                  <td className="whitespace-nowrap px-2 py-2 text-right font-mono tabular-nums text-slate-600">{fmtNum(Math.round(r.so_km_thuc_di))}</td>
                  <td className="whitespace-nowrap px-2 py-2 text-right font-mono tabular-nums text-slate-600">{fmtNum(r.so_chuyen_di)}</td>
                  <td className="whitespace-nowrap px-2.5 py-2">
                    <div className="flex justify-center gap-1">
                      <button
                        type="button"
                        title="Xem / In phiếu lương"
                        onClick={() => setSlipRow(r)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-slate-900"
                      >
                        <Printer className="h-3.5 w-3.5" />
                      </button>
                      {canEdit ? (
                        <button
                          type="button"
                          title="Sửa"
                          onClick={() => setEditing(r)}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-slate-900"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                      {canDelete ? (
                        <button
                          type="button"
                          title="Xóa"
                          onClick={() => void deleteRow(r)}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
              {isLoading ? (
                <tr><td colSpan={18} className="px-4 py-10 text-center text-sm font-bold text-slate-400">Đang tải bảng lương lái xe...</td></tr>
              ) : null}
              {!isLoading && filtered.length === 0 ? (
                <tr><td colSpan={18} className="px-4 py-10 text-center text-sm font-bold text-slate-400">Chưa có bảng lương tháng {month}/{year}. Bấm «Tổng hợp T{month}/{year}» để tự tạo từ Đối chiếu lái xe.</td></tr>
              ) : null}
            </tbody>
            {filtered.length > 0 ? (
              <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-black">
                <tr>
                  <td colSpan={4} className="px-2.5 py-2.5 text-right uppercase">Tổng ({filtered.length} LX)</td>
                  <td className="px-2 py-2.5 text-right font-mono">{fmtNum(totals.cong)}</td>
                  <td className="px-2 py-2.5 text-right font-mono">{fmtMoney(totals.luongCong)}</td>
                  <td className="px-2 py-2.5 text-right font-mono">{fmtMoney(totals.thuongChuyen)}</td>
                  <td className="px-2 py-2.5 text-right font-mono">{fmtMoney(totals.luatKm)}</td>
                  <td className="px-2 py-2.5 text-right font-mono text-emerald-700">{fmtMoney(totals.thuongDs)}</td>
                  <td className="px-2 py-2.5 text-right font-mono">{fmtMoney(totals.pctn)}</td>
                  <td className="px-2 py-2.5 text-right font-mono">{fmtMoney(totals.cc)}</td>
                  <td className="px-2 py-2.5 text-right font-mono">{fmtMoney(totals.khac)}</td>
                  <td className="px-2 py-2.5 text-right font-mono text-emerald-800">{fmtMoney(totals.quyLuong)}</td>
                  <td className="px-2 py-2.5 text-right font-mono text-rose-700">{fmtMoney(totals.tongTru)}</td>
                  <td className="px-2.5 py-2.5 text-right font-mono text-brand-700">{fmtMoney(totals.thucLinh)}</td>
                  <td className="px-2 py-2.5 text-right font-mono">{fmtNum(Math.round(totals.km))}</td>
                  <td className="px-2 py-2.5 text-right font-mono">{fmtNum(totals.chuyen)}</td>
                  <td />
                </tr>
              </tfoot>
            ) : null}
          </table>
        </div>
      </section>

      {editing !== undefined ? (
        <PayrollEditModal
          initial={editing || undefined}
          defaultYear={year}
          defaultMonth={month}
          staff={staff}
          onClose={() => setEditing(undefined)}
          onSaved={async () => {
            setEditing(undefined);
            await loadRows();
          }}
        />
      ) : null}

      {slipRow ? <PayrollSlipModal row={slipRow} onClose={() => setSlipRow(null)} /> : null}
    </div>
  );
}

function PayrollEditModal({
  initial,
  defaultYear,
  defaultMonth,
  staff,
  onClose,
  onSaved
}: {
  initial?: DriverPayrollRow;
  defaultYear: number;
  defaultMonth: number;
  staff: StaffOption[];
  onClose: () => void;
  onSaved: () => void | Promise<void>;
}) {
  const [form, setForm] = useState<Omit<DriverPayrollRow, 'id'>>(() =>
    initial
      ? { ...initial }
      : recalc({
          nam: defaultYear,
          thang: defaultMonth,
          ma_nhan_su: '',
          ma_nv_excel: '',
          ten_tai_xe: '',
          muc_dong_bhxh: 0,
          luong_co_ban: 0,
          cong_che_do: 0,
          nghi_phep: 0,
          so_ngay_cong_quy_doi: 0,
          cong_hanh_chinh_tinh_luong: 0,
          luong_theo_ngay_cong: 0,
          tien_thuong_chuyen: 0,
          tien_luat_km: 0,
          tien_thuong_doanh_so: 0,
          phu_cap_trach_nhiem: 0,
          chuyen_can: 0,
          phu_cap_khac: 0,
          tong_quy_luong: 0,
          tru_tam_ung: 0,
          tru_bhxh: 0,
          tru_khac: 0,
          phat: 0,
          tru_cong_doan: 0,
          tong_tru: 0,
          thuc_linh: 0,
          so_km_thuc_di: 0,
          so_chuyen_di: 0,
          ghi_chu: ''
        })
  );
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  const setNumField = (key: keyof Omit<DriverPayrollRow, 'id'>, value: string) => {
    const next = Number(value) || 0;
    setForm(prev => recalc({ ...prev, [key]: next }));
  };

  const save = async () => {
    if (!form.ma_nhan_su) {
      setError('Vui lòng chọn lái xe.');
      return;
    }
    setIsSaving(true);
    setError('');
    try {
      const url = initial ? `/api/luong-lai-xe/${encodeURIComponent(initial.id)}` : '/api/luong-lai-xe';
      const res = await fetch(url, {
        method: initial ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(String(data?.error || 'Không lưu được bảng lương.'));
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được bảng lương.');
    } finally {
      setIsSaving(false);
    }
  };

  const fields: Array<{ key: keyof Omit<DriverPayrollRow, 'id'>; label: string }> = [
    { key: 'muc_dong_bhxh', label: 'Mức đóng BHXH' },
    { key: 'luong_co_ban', label: 'Lương cơ bản' },
    { key: 'cong_che_do', label: 'Công chế độ' },
    { key: 'nghi_phep', label: 'Nghỉ phép' },
    { key: 'so_ngay_cong_quy_doi', label: 'Công quy đổi' },
    { key: 'tien_thuong_chuyen', label: 'Thưởng chuyến' },
    { key: 'tien_luat_km', label: 'Thưởng luật + KM' },
    { key: 'tien_thuong_doanh_so', label: 'Thưởng doanh số' },
    { key: 'phu_cap_trach_nhiem', label: 'PC trách nhiệm' },
    { key: 'chuyen_can', label: 'Chuyên cần' },
    { key: 'phu_cap_khac', label: 'PC khác (Long An)' },
    { key: 'tru_tam_ung', label: 'Trừ tạm ứng' },
    { key: 'tru_khac', label: 'Trừ khác' },
    { key: 'phat', label: 'Phạt' },
    { key: 'so_km_thuc_di', label: 'Số KM thực đi' },
    { key: 'so_chuyen_di', label: 'Số chuyến' }
  ];

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-950/50 sm:items-center sm:p-4">
      <div className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <div>
            <h3 className="text-sm font-black uppercase tracking-wider text-slate-900">
              {initial ? `Sửa lương T${form.thang}/${form.nam} · ${form.ten_tai_xe}` : 'Thêm dòng lương lái xe'}
            </h3>
            <p className="text-[11px] font-semibold text-slate-500">
              Tự tính: Lương công = LCB/26 × công · BHXH = 10,5% · Công đoàn = 0,5% · Làm tròn nghìn
            </p>
          </div>
          <button type="button" onClick={onClose} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600"><X className="h-4 w-4" /></button>
        </div>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
          {error && <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">{error}</p>}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <label className="space-y-0.5">
              <span className="text-[10px] font-black uppercase text-slate-500">Lái xe *</span>
              <select
                value={form.ma_nhan_su}
                disabled={Boolean(initial)}
                onChange={e => {
                  const s = staff.find(x => x.code === e.target.value);
                  setForm(prev => ({ ...prev, ma_nhan_su: s?.code || '', ten_tai_xe: s?.name || '' }));
                }}
                className={inputCls}
              >
                <option value="">Chọn lái xe</option>
                {staff.map(s => <option key={s.code} value={s.code}>{s.code} · {s.name}</option>)}
              </select>
            </label>
            <label className="space-y-0.5">
              <span className="text-[10px] font-black uppercase text-slate-500">Tháng</span>
              <input type="number" min={1} max={12} value={form.thang} onChange={e => setNumField('thang', e.target.value)} className={inputCls} />
            </label>
            <label className="space-y-0.5">
              <span className="text-[10px] font-black uppercase text-slate-500">Năm</span>
              <input type="number" value={form.nam} onChange={e => setNumField('nam', e.target.value)} className={inputCls} />
            </label>
            <label className="space-y-0.5">
              <span className="text-[10px] font-black uppercase text-slate-500">Mã Excel</span>
              <input value={form.ma_nv_excel} onChange={e => setForm(prev => ({ ...prev, ma_nv_excel: e.target.value }))} className={inputCls} />
            </label>
            {fields.map(f => (
              <label key={f.key} className="space-y-0.5">
                <span className="block truncate text-[10px] font-black uppercase text-slate-500">{f.label}</span>
                <input
                  type="number"
                  step="any"
                  value={Number(form[f.key]) || 0}
                  onChange={e => setNumField(f.key, e.target.value)}
                  className={`${inputCls} text-right font-mono`}
                />
              </label>
            ))}
          </div>
          <label className="block space-y-0.5">
            <span className="text-[10px] font-black uppercase text-slate-500">Ghi chú</span>
            <input value={form.ghi_chu} onChange={e => setForm(prev => ({ ...prev, ghi_chu: e.target.value }))} className={inputCls} />
          </label>
          <div className="grid grid-cols-2 gap-2 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 text-xs sm:grid-cols-5">
            <div><span className="block text-[10px] font-bold uppercase text-slate-500">Lương công</span><b className="font-mono">{fmtMoney(form.luong_theo_ngay_cong)}</b></div>
            <div><span className="block text-[10px] font-bold uppercase text-slate-500">Tổng quỹ lương</span><b className="font-mono text-emerald-800">{fmtMoney(form.tong_quy_luong)}</b></div>
            <div><span className="block text-[10px] font-bold uppercase text-slate-500">Trừ BHXH (10,5%)</span><b className="font-mono text-rose-700">{fmtMoney(form.tru_bhxh)}</b></div>
            <div><span className="block text-[10px] font-bold uppercase text-slate-500">Tổng trừ</span><b className="font-mono text-rose-700">{fmtMoney(form.tong_tru)}</b></div>
            <div><span className="block text-[10px] font-bold uppercase text-slate-500">Thực lĩnh</span><b className="font-mono text-brand-700">{fmtMoney(form.thuc_linh)} đ</b></div>
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-200 px-4 py-3">
          <button type="button" onClick={onClose} className="h-9 rounded-lg border border-slate-200 px-4 text-xs font-bold text-slate-700">Hủy</button>
          <button
            type="button"
            disabled={isSaving}
            onClick={() => void save()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#ef1b2d] px-4 text-xs font-extrabold text-white disabled:opacity-60"
          >
            {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Lưu
          </button>
        </div>
      </div>
    </div>
  );
}

function PayrollSlipContent({ row, hideActions = false, onClose }: { row: DriverPayrollRow; hideActions?: boolean; onClose?: () => void }) {
  const todayStr = new Date().toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
  return (
    <div className="mx-auto w-full max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none">
      <div className="mb-4 flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-start gap-3">
          <img src={vietNhatLogoUrl} alt="Việt Nhật" className="h-11 w-auto shrink-0 object-contain" />
          <div>
            <p className="text-xs font-black uppercase text-slate-900">
              CÔNG TY CỔ PHẦN VẬT LIỆU CÁCH NHIỆT VIỆT NHẬT
            </p>
            <p className="text-[11px] text-slate-500">
              Thôn Đại Tự, Xã Kim Chung, Huyện Hoài Đức, Thành phố Hà Nội, Việt Nam
            </p>
          </div>
        </div>
        {!hideActions ? (
          <div className="flex gap-1.5 print:hidden">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex h-8 items-center gap-1 rounded-lg bg-slate-900 px-3 text-xs font-bold text-white hover:bg-slate-800"
            >
              <Printer className="h-3.5 w-3.5" />
              In phiếu
            </button>
            {onClose ? (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="mb-4 text-center">
        <h3 className="text-base font-black uppercase tracking-wide text-slate-900">Phiếu lương lái xe</h3>
        <p className="text-xs font-black uppercase text-slate-600">
          Tháng {row.thang} / {row.nam}
        </p>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-x-6 gap-y-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
        <span><span className="font-bold text-slate-500">MÃ NV:</span> <b className="font-mono text-slate-900">{row.ma_nhan_su}{row.ma_nv_excel ? ` (${row.ma_nv_excel})` : ''}</b></span>
        <span><span className="font-bold text-slate-500">HỌ VÀ TÊN:</span> <b className="text-slate-900">{row.ten_tai_xe}</b></span>
      </div>

      <table className="w-full border-collapse text-xs">
        <thead>
          <tr className="bg-[#e8f0ed] text-[11px] font-black text-slate-800">
            <th className="w-10 border border-slate-300 px-2 py-1.5 text-center">Stt</th>
            <th className="border border-slate-300 px-2.5 py-1.5 text-left">Diễn giải</th>
            <th className="w-24 border border-slate-300 px-2 py-1.5 text-right">Số lượng</th>
            <th className="w-32 border border-slate-300 px-2.5 py-1.5 text-right">Thành tiền</th>
            <th className="w-36 border border-slate-300 px-2.5 py-1.5 text-left">Ghi chú khác</th>
          </tr>
        </thead>
        <tbody>
          <tr className="bg-slate-100 font-black uppercase">
            <td colSpan={5} className="border border-slate-300 px-2.5 py-1.5">I. Thông tin chung</td>
          </tr>
          <tr>
            <td className="border border-slate-300 px-2 py-1.5 text-center">1</td>
            <td className="border border-slate-300 px-2.5 py-1.5">Lương cơ bản</td>
            <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">{fmtMoney(row.luong_co_ban)}</td>
            <td className="border border-slate-300 px-2.5 py-1.5" />
            <td className="border border-slate-300 px-2.5 py-1.5" />
          </tr>
          <tr>
            <td className="border border-slate-300 px-2 py-1.5 text-center">2</td>
            <td className="border border-slate-300 px-2.5 py-1.5">Mức đóng BHXH</td>
            <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">{fmtMoney(row.muc_dong_bhxh)}</td>
            <td className="border border-slate-300 px-2.5 py-1.5" />
            <td className="border border-slate-300 px-2.5 py-1.5" />
          </tr>

          <tr className="bg-slate-100 font-black uppercase">
            <td colSpan={3} className="border border-slate-300 px-2.5 py-1.5">II. Tổng hợp công và các khoản cộng vào lương</td>
            <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono text-emerald-800">{fmtMoney(row.tong_quy_luong)}</td>
            <td className="border border-slate-300 px-2.5 py-1.5" />
          </tr>
          <tr>
            <td className="border border-slate-300 px-2 py-1.5 text-center">1</td>
            <td className="border border-slate-300 px-2.5 py-1.5">Công nghỉ lễ, chế độ khác hưởng lương - Làm thêm khác</td>
            <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">{fmtNum(row.cong_che_do)}</td>
            <td className="border border-slate-300 px-2.5 py-1.5" />
            <td className="border border-slate-300 px-2.5 py-1.5" />
          </tr>
          <tr>
            <td className="border border-slate-300 px-2 py-1.5 text-center">2</td>
            <td className="border border-slate-300 px-2.5 py-1.5">Công nghỉ phép hưởng lương</td>
            <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">{fmtNum(row.nghi_phep)}</td>
            <td className="border border-slate-300 px-2.5 py-1.5" />
            <td className="border border-slate-300 px-2.5 py-1.5" />
          </tr>
          <tr>
            <td className="border border-slate-300 px-2 py-1.5 text-center">3</td>
            <td className="border border-slate-300 px-2.5 py-1.5">Công hành chính quy đổi từ số chuyến</td>
            <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">{fmtNum(row.so_ngay_cong_quy_doi)}</td>
            <td className="border border-slate-300 px-2.5 py-1.5" />
            <td className="border border-slate-300 px-2.5 py-1.5 text-[11px] text-slate-500">{fmtNum(row.so_chuyen_di)} chuyến · {fmtNum(Math.round(row.so_km_thuc_di))} km</td>
          </tr>
          <tr>
            <td className="border border-slate-300 px-2 py-1.5 text-center">4</td>
            <td className="border border-slate-300 px-2.5 py-1.5 font-semibold">Công quy đổi chuyến + Phép + Lễ</td>
            <td className="border border-slate-300 px-2 py-1.5 text-right font-mono font-semibold">{fmtNum(row.cong_hanh_chinh_tinh_luong)}</td>
            <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono">{fmtMoney(row.luong_theo_ngay_cong)}</td>
            <td className="border border-slate-300 px-2.5 py-1.5" />
          </tr>
          <tr>
            <td className="border border-slate-300 px-2 py-1.5 text-center">5</td>
            <td className="border border-slate-300 px-2.5 py-1.5">Tiền chuyên cần</td>
            <td className="border border-slate-300 px-2 py-1.5" />
            <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono">{fmtMoney(row.chuyen_can)}</td>
            <td className="border border-slate-300 px-2.5 py-1.5" />
          </tr>
          <tr>
            <td className="border border-slate-300 px-2 py-1.5 text-center">6</td>
            <td className="border border-slate-300 px-2.5 py-1.5">Tiền trách nhiệm</td>
            <td className="border border-slate-300 px-2 py-1.5" />
            <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono">{fmtMoney(row.phu_cap_trach_nhiem)}</td>
            <td className="border border-slate-300 px-2.5 py-1.5" />
          </tr>
          <tr>
            <td className="border border-slate-300 px-2 py-1.5 text-center">7</td>
            <td className="border border-slate-300 px-2.5 py-1.5">Tiền thưởng chuyến giao hàng</td>
            <td className="border border-slate-300 px-2 py-1.5" />
            <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono">{fmtMoney(row.tien_thuong_chuyen)}</td>
            <td className="border border-slate-300 px-2.5 py-1.5" />
          </tr>
          <tr>
            <td className="border border-slate-300 px-2 py-1.5 text-center">8</td>
            <td className="border border-slate-300 px-2.5 py-1.5">Tiền thưởng Luật (KM)</td>
            <td className="border border-slate-300 px-2 py-1.5" />
            <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono">{fmtMoney(row.tien_luat_km)}</td>
            <td className="border border-slate-300 px-2.5 py-1.5 text-[11px] text-slate-500">250 đ/km</td>
          </tr>
          <tr>
            <td className="border border-slate-300 px-2 py-1.5 text-center">9</td>
            <td className="border border-slate-300 px-2.5 py-1.5">Thưởng doanh số - 1 lái xe (VNĐ)</td>
            <td className="border border-slate-300 px-2 py-1.5" />
            <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono text-emerald-700">{fmtMoney(row.tien_thuong_doanh_so)}</td>
            <td className="border border-slate-300 px-2.5 py-1.5 text-[11px] text-slate-500">0,2% (1 LX) / 0,1% (2 LX)</td>
          </tr>
          <tr>
            <td className="border border-slate-300 px-2 py-1.5 text-center">10</td>
            <td className="border border-slate-300 px-2.5 py-1.5">Trả phép (Nếu có)</td>
            <td className="border border-slate-300 px-2 py-1.5" />
            <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono">—</td>
            <td className="border border-slate-300 px-2.5 py-1.5" />
          </tr>
          <tr>
            <td className="border border-slate-300 px-2 py-1.5 text-center">11</td>
            <td className="border border-slate-300 px-2.5 py-1.5">Tiền nhà nghỉ theo chuyến</td>
            <td className="border border-slate-300 px-2 py-1.5" />
            <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono">—</td>
            <td className="border border-slate-300 px-2.5 py-1.5" />
          </tr>
          <tr>
            <td className="border border-slate-300 px-2 py-1.5 text-center">12</td>
            <td className="border border-slate-300 px-2.5 py-1.5">Tiền ăn theo thực tế</td>
            <td className="border border-slate-300 px-2 py-1.5" />
            <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono">—</td>
            <td className="border border-slate-300 px-2.5 py-1.5 text-[11px] text-slate-500">50.000 đ/ngày</td>
          </tr>
          <tr>
            <td className="border border-slate-300 px-2 py-1.5 text-center">13</td>
            <td className="border border-slate-300 px-2.5 py-1.5">Tiền xăng dầu thực tế</td>
            <td className="border border-slate-300 px-2 py-1.5" />
            <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono">—</td>
            <td className="border border-slate-300 px-2.5 py-1.5" />
          </tr>
          <tr>
            <td className="border border-slate-300 px-2 py-1.5 text-center">14</td>
            <td className="border border-slate-300 px-2.5 py-1.5">Tiền bốc hàng, sửa chữa xe, hỗ trợ, hoặc phát sinh khác</td>
            <td className="border border-slate-300 px-2 py-1.5" />
            <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono">—</td>
            <td className="border border-slate-300 px-2.5 py-1.5" />
          </tr>
          <tr>
            <td className="border border-slate-300 px-2 py-1.5 text-center">15</td>
            <td className="border border-slate-300 px-2.5 py-1.5">Tiền di chuyển sang Long An</td>
            <td className="border border-slate-300 px-2 py-1.5" />
            <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono">{fmtMoney(row.phu_cap_khac)}</td>
            <td className="border border-slate-300 px-2.5 py-1.5" />
          </tr>

          <tr className="bg-slate-100 font-black uppercase">
            <td colSpan={3} className="border border-slate-300 px-2.5 py-1.5">III. Tổng hợp các khoản giảm trừ vào lương</td>
            <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono text-rose-700">{fmtMoney(row.tong_tru)}</td>
            <td className="border border-slate-300 px-2.5 py-1.5" />
          </tr>
          <tr>
            <td className="border border-slate-300 px-2 py-1.5 text-center">1</td>
            <td className="border border-slate-300 px-2.5 py-1.5">Số tiền BHXH (NLĐ đóng -10,5%)</td>
            <td className="border border-slate-300 px-2 py-1.5" />
            <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono">{fmtMoney(row.tru_bhxh)}</td>
            <td className="border border-slate-300 px-2.5 py-1.5" />
          </tr>
          <tr>
            <td className="border border-slate-300 px-2 py-1.5 text-center">2</td>
            <td className="border border-slate-300 px-2.5 py-1.5">Số tiền tạm ứng trong tháng + Chi chuyển khoản</td>
            <td className="border border-slate-300 px-2 py-1.5" />
            <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono">{fmtMoney(row.tru_tam_ung)}</td>
            <td className="border border-slate-300 px-2.5 py-1.5" />
          </tr>
          <tr>
            <td className="border border-slate-300 px-2 py-1.5 text-center">3</td>
            <td className="border border-slate-300 px-2.5 py-1.5">Số tiền phạt vi phạm nội quy lao động</td>
            <td className="border border-slate-300 px-2 py-1.5" />
            <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono">{fmtMoney(row.phat)}</td>
            <td className="border border-slate-300 px-2.5 py-1.5" />
          </tr>
          <tr>
            <td className="border border-slate-300 px-2 py-1.5 text-center">4</td>
            <td className="border border-slate-300 px-2.5 py-1.5">Giảm trừ phí công đoàn</td>
            <td className="border border-slate-300 px-2 py-1.5" />
            <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono">{fmtMoney(row.tru_cong_doan)}</td>
            <td className="border border-slate-300 px-2.5 py-1.5 text-[11px] text-slate-500">0,5% LCB</td>
          </tr>
          <tr>
            <td className="border border-slate-300 px-2 py-1.5 text-center">5</td>
            <td className="border border-slate-300 px-2.5 py-1.5">Giảm trừ khác</td>
            <td className="border border-slate-300 px-2 py-1.5" />
            <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono">{fmtMoney(row.tru_khac)}</td>
            <td className="border border-slate-300 px-2.5 py-1.5" />
          </tr>

          <tr className="bg-emerald-50 text-sm font-black">
            <td colSpan={3} className="border border-slate-300 px-2.5 py-2 uppercase">IV. Thực lĩnh</td>
            <td className="border border-slate-300 px-2.5 py-2 text-right font-mono text-brand-700">{fmtMoney(row.thuc_linh)} đ</td>
            <td className="border border-slate-300 px-2.5 py-2" />
          </tr>
        </tbody>
      </table>

      <div className="mt-5 flex justify-end text-xs italic text-slate-600">
        Ngày {todayStr}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-6 text-center text-xs">
        <div>
          <p className="font-black uppercase text-slate-900">Người nhận</p>
          <p className="text-[11px] italic text-slate-500">(Ký và ghi rõ họ tên)</p>
          <div className="h-16" />
          <p className="font-bold text-slate-900">{row.ten_tai_xe}</p>
        </div>
        <div>
          <p className="font-black uppercase text-slate-900">Người lập</p>
          <p className="text-[11px] italic text-slate-500">(Ký và ghi rõ họ tên)</p>
          <div className="h-16" />
        </div>
      </div>
    </div>
  );
}

function PayrollSlipModal({ row, onClose }: { row: DriverPayrollRow; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[85] flex items-center justify-center bg-slate-950/60 p-3 print:static print:bg-white print:p-0">
      <div className="max-h-[94vh] w-full max-w-3xl overflow-y-auto print:max-h-none">
        <PayrollSlipContent row={row} onClose={onClose} />
      </div>
    </div>
  );
}

export function DriverPayrollSlipView() {
  const [year, setYear] = useState(2026);
  const [month, setMonth] = useState(11);
  const [rows, setRows] = useState<DriverPayrollRow[]>([]);
  const [selectedCode, setSelectedCode] = useState('');
  const [printAll, setPrintAll] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setError('');
    void (async () => {
      try {
        const res = await fetch(`/api/luong-lai-xe?nam=${encodeURIComponent(year)}&thang=${encodeURIComponent(month)}`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(String(data?.error || 'Không tải được phiếu lương.'));
        if (cancelled) return;
        const list: DriverPayrollRow[] = (Array.isArray(data.rows) ? data.rows : []).map((r: Record<string, unknown>) => normalizeRow(r));
        setRows(list);
        setSelectedCode(prev => (list.some(item => item.ma_nhan_su === prev) ? prev : list[0]?.ma_nhan_su || ''));
      } catch (err) {
        if (!cancelled) {
          setRows([]);
          setError(err instanceof Error ? err.message : 'Không tải được phiếu lương.');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [month, year]);

  const selectedRow = useMemo(() => rows.find(r => r.ma_nhan_su === selectedCode) || null, [rows, selectedCode]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 print:hidden">
        <div className="flex flex-wrap items-end gap-2">
          <label className="space-y-0.5">
            <span className="block text-[10px] font-black uppercase tracking-wide text-slate-500">Tháng</span>
            <select value={month} onChange={e => setMonth(Number(e.target.value))} className={`${inputCls} w-28`}>
              {Array.from({ length: 12 }, (_, i) => i + 1).map(m => (
                <option key={m} value={m}>Tháng {m}</option>
              ))}
            </select>
          </label>
          <label className="space-y-0.5">
            <span className="block text-[10px] font-black uppercase tracking-wide text-slate-500">Năm</span>
            <input type="number" value={year} onChange={e => setYear(Number(e.target.value) || 2026)} className={`${inputCls} w-24`} />
          </label>
          <label className="space-y-0.5">
            <span className="block text-[10px] font-black uppercase tracking-wide text-slate-500">Lái xe</span>
            <select value={selectedCode} onChange={e => setSelectedCode(e.target.value)} className={`${inputCls} min-w-[220px]`}>
              {rows.length === 0 ? <option value="">Không có dữ liệu</option> : null}
              {rows.map(r => (
                <option key={r.ma_nhan_su} value={r.ma_nhan_su}>
                  {r.ma_nhan_su}{r.ma_nv_excel ? ` (${r.ma_nv_excel})` : ''} · {r.ten_tai_xe}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-slate-700">
            <input
              type="checkbox"
              checked={printAll}
              onChange={e => setPrintAll(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            />
            Hiện tất cả ({rows.length} phiếu)
          </label>
          <button
            type="button"
            disabled={rows.length === 0}
            onClick={() => window.print()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-extrabold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Printer className="h-3.5 w-3.5" />
            {printAll ? `In tất cả (${rows.length})` : 'In phiếu lương'}
          </button>
        </div>
      </div>

      {error ? <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">{error}</p> : null}

      {isLoading ? (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-12 text-center text-sm font-bold text-slate-400">
          Đang tải phiếu lương tháng {month}/{year}...
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-12 text-center text-sm font-bold text-slate-500">
          Chưa có dữ liệu lương tháng {month}/{year}. Hãy mở <b>Bảng lương lái xe</b> và bấm <b>Tổng hợp T{month}/{year}</b> trước.
        </div>
      ) : printAll ? (
        <div className="space-y-6">
          {rows.map((r, idx) => (
            <div key={r.id} className={idx > 0 ? 'print:break-before-page' : ''}>
              <PayrollSlipContent row={r} hideActions />
            </div>
          ))}
        </div>
      ) : selectedRow ? (
        <PayrollSlipContent row={selectedRow} hideActions />
      ) : null}
    </div>
  );
}
