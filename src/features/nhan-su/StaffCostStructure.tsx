import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, Pencil, Trash2 } from 'lucide-react';
import { useTabAccess } from '../../app/useTabAccess';

const FIELDS = [
  { key: 'lcb', label: 'LCB' },
  { key: 'luong_bhxh', label: 'Lương BHXH' },
  { key: 'phu_cap_giam_doc', label: 'Phụ cấp giám đốc' },
  { key: 'phu_cap_trach_nhiem', label: 'Phụ cấp trách nhiệm' },
  { key: 'chuyen_can', label: 'Chuyên cần' },
  { key: 'an_trua', label: 'Ăn trưa' },
  { key: 'dien_thoai', label: 'Điện thoại' },
  { key: 'xa_nha', label: 'Xa nhà do chuyển cty' },
  { key: 'khac', label: 'Khác' },
  { key: 'doanh_so', label: 'Doanh số' }
] as const;

type FieldKey = (typeof FIELDS)[number]['key'];
type Amounts = Record<FieldKey, number>;

type CostRow = Amounts & {
  id: string;
  ap_dung_tu: string;
  ghi_chu: string;
};

type MonthlyDriverSummary = {
  key: string;
  nam: number;
  thang: number;
  vehicles: number;
  tong_cong_quy_doi: number;
  so_chuyen_di: number;
  tong_km_thuc_te: number;
  tien_thuong_luat: number;
  tien_thuong_chuyen: number;
  thuong_doanh_so: number;
  doanh_so: number;
};

type FormState = Amounts & { id: string; ap_dung_tu: string; ghi_chu: string };

const inputClass =
  'h-9 w-full rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-semibold text-zinc-800 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100';
const labelClass = 'block truncate text-[10px] font-black uppercase tracking-wide text-zinc-500';

function emptyAmounts(): Amounts {
  return Object.fromEntries(FIELDS.map(field => [field.key, 0])) as Amounts;
}

function todayIso(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function emptyForm(): FormState {
  return { id: '', ap_dung_tu: todayIso(), ghi_chu: '', ...emptyAmounts() };
}

function formatMoney(value: number): string {
  return value ? new Intl.NumberFormat('vi-VN').format(value) : '—';
}

function formatDate(iso: string): string {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

/** Tổng thu nhập cố định của một mức (không gồm doanh số vì là khoản biến động). */
function fixedTotal(row: Amounts): number {
  return FIELDS.filter(field => field.key !== 'doanh_so' && field.key !== 'luong_bhxh').reduce(
    (sum, field) => sum + row[field.key],
    0
  );
}

export function DriverMonthlyRevenueSummary({ maNhanSu }: { maNhanSu: string }) {
  const [driverSummaries, setDriverSummaries] = useState<MonthlyDriverSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!maNhanSu) {
      setDriverSummaries([]);
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    setError('');
    void (async () => {
      try {
        const res = await fetch(`/api/doi-chieu-lai-xe?ma_nhan_su=${encodeURIComponent(maNhanSu)}`);
        const reconData = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(String(reconData?.error || 'Không tải được tổng hợp doanh số lái xe.'));
        if (cancelled) return;
        const rawRecon: Record<string, unknown>[] = Array.isArray(reconData?.rows) ? reconData.rows : [];
        const byMonth = new Map<string, MonthlyDriverSummary & { vehicleSet: Set<string> }>();
        for (const r of rawRecon) {
          const nam = Number(r.nam) || 0;
          const thang = Number(r.thang) || 0;
          if (!nam || !thang) continue;
          const key = `${nam}-${String(thang).padStart(2, '0')}`;
          if (!byMonth.has(key)) {
            byMonth.set(key, {
              key,
              nam,
              thang,
              vehicles: 0,
              tong_cong_quy_doi: 0,
              so_chuyen_di: 0,
              tong_km_thuc_te: 0,
              tien_thuong_luat: 0,
              tien_thuong_chuyen: 0,
              thuong_doanh_so: 0,
              doanh_so: 0,
              vehicleSet: new Set()
            });
          }
          const g = byMonth.get(key)!;
          const plate = String(r.bien_so_xe ?? '').trim();
          if (plate) g.vehicleSet.add(plate);
          g.tong_cong_quy_doi += Number(r.tong_cong_quy_doi) || 0;
          g.so_chuyen_di += Number(r.so_chuyen_di) || 0;
          g.tong_km_thuc_te += Number(r.tong_km_thuc_te) || 0;
          g.tien_thuong_luat += Number(r.tien_thuong_luat) || 0;
          g.tien_thuong_chuyen += Number(r.tien_thuong_chuyen) || 0;
          g.thuong_doanh_so += Number(r.thuong_doanh_so) || 0;
          g.doanh_so += Number(r.doanh_so) || 0;
        }
        const summaries = [...byMonth.values()]
          .map(({ vehicleSet, ...rest }) => ({ ...rest, vehicles: vehicleSet.size }))
          .sort((a, b) => b.key.localeCompare(a.key));
        setDriverSummaries(summaries);
      } catch (err) {
        if (!cancelled) {
          setDriverSummaries([]);
          setError(err instanceof Error ? err.message : 'Không tải được tổng hợp doanh số lái xe.');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [maNhanSu]);

  if (!maNhanSu) {
    return (
      <p className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-4 py-6 text-center text-sm font-semibold text-zinc-500">
        Hãy lưu nhân sự để có mã NV trước khi xem tổng hợp doanh số lái xe.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {error ? (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">{error}</p>
      ) : null}
      <div className="overflow-x-auto rounded-xl border border-emerald-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-100 bg-emerald-50/70 px-3 py-2">
          <p className="text-[11px] font-black uppercase tracking-wider text-emerald-900">
            Tổng hợp doanh số & thưởng lái xe theo tháng (gộp các xe)
          </p>
          <span className="text-[11px] font-semibold text-emerald-700">
            {driverSummaries.length} tháng · Nguồn: Bảng đối chiếu lái xe
          </span>
        </div>
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-zinc-50 text-left text-[10px] font-black uppercase tracking-wide text-zinc-500">
              <th className="whitespace-nowrap px-2.5 py-2">Tháng</th>
              <th className="whitespace-nowrap px-2 py-2 text-right">Số xe</th>
              <th className="whitespace-nowrap px-2 py-2 text-right">Công QĐ</th>
              <th className="whitespace-nowrap px-2 py-2 text-right">Chuyến</th>
              <th className="whitespace-nowrap px-2 py-2 text-right">KM</th>
              <th className="whitespace-nowrap px-2 py-2 text-right">Thưởng luật</th>
              <th className="whitespace-nowrap px-2 py-2 text-right">Thưởng chuyến</th>
              <th className="whitespace-nowrap px-2 py-2 text-right">Doanh số</th>
              <th className="whitespace-nowrap px-2.5 py-2 text-right">Thưởng DS</th>
            </tr>
          </thead>
          <tbody>
            {driverSummaries.map(s => (
              <tr key={s.key} className="border-t border-zinc-100">
                <td className="whitespace-nowrap px-2.5 py-1.5 font-semibold text-zinc-900">
                  T{s.thang}/{s.nam}
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right font-mono tabular-nums text-zinc-600">
                  {s.vehicles}
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right font-mono tabular-nums">
                  {new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(s.tong_cong_quy_doi)}
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right font-mono tabular-nums">
                  {new Intl.NumberFormat('vi-VN').format(s.so_chuyen_di)}
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right font-mono tabular-nums">
                  {new Intl.NumberFormat('vi-VN').format(Math.round(s.tong_km_thuc_te))}
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right font-mono tabular-nums">
                  {formatMoney(Math.round(s.tien_thuong_luat))}
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right font-mono tabular-nums">
                  {formatMoney(Math.round(s.tien_thuong_chuyen))}
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right font-mono tabular-nums text-zinc-800">
                  {formatMoney(Math.round(s.doanh_so))}
                </td>
                <td className="whitespace-nowrap px-2.5 py-1.5 text-right font-mono font-black tabular-nums text-emerald-700">
                  {formatMoney(Math.round(s.thuong_doanh_so))}
                </td>
              </tr>
            ))}
            {isLoading ? (
              <tr>
                <td colSpan={9} className="px-3 py-6 text-center text-xs font-bold text-zinc-400">
                  Đang tải tổng hợp doanh số lái xe...
                </td>
              </tr>
            ) : null}
            {!isLoading && driverSummaries.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-3 py-6 text-center text-xs font-bold text-zinc-400">
                  Chưa có dữ liệu chạy xe / doanh số cho nhân sự này.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Tab «Cơ cấu chi phí» của nhân sự: lịch sử các mức lương/phụ cấp theo ngày áp dụng. */
export default function StaffCostStructure({
  maNhanSu,
  readOnly = false
}: {
  maNhanSu: string;
  readOnly?: boolean;
}) {
  const { canCreate, canEdit, canDelete } = useTabAccess('hr');
  const [rows, setRows] = useState<CostRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState<FormState>(emptyForm);

  const load = useCallback(async () => {
    if (!maNhanSu) {
      setRows([]);
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError('');
    try {
      const response = await fetch(`/api/nhan-su-co-cau-chi-phi?ma_nhan_su=${encodeURIComponent(maNhanSu)}`);
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(String(data?.error || 'Không tải được cơ cấu chi phí.'));
      const list: CostRow[] = (Array.isArray(data.rows) ? data.rows : []).map((raw: Record<string, unknown>) => ({
        id: String(raw.id ?? ''),
        ap_dung_tu: String(raw.ap_dung_tu ?? '').slice(0, 10),
        ghi_chu: String(raw.ghi_chu ?? ''),
        ...(Object.fromEntries(FIELDS.map(field => [field.key, Number(raw[field.key]) || 0])) as Amounts)
      }));
      list.sort((a, b) => b.ap_dung_tu.localeCompare(a.ap_dung_tu) || Number(b.id) - Number(a.id));
      setRows(list);
      if (data.warning) setError(String(data.warning));
    } catch (err) {
      setRows([]);
      setError(err instanceof Error ? err.message : 'Không tải được cơ cấu chi phí.');
    } finally {
      setIsLoading(false);
    }
  }, [maNhanSu]);

  useEffect(() => {
    setForm(emptyForm());
    void load();
  }, [load]);

  const currentId = rows[0]?.id;
  const formTotal = useMemo(() => fixedTotal(form), [form]);

  const save = async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.ap_dung_tu)) {
      setError('Vui lòng chọn ngày áp dụng.');
      return;
    }
    setIsSaving(true);
    setError('');
    try {
      const { id, ...body } = form;
      const response = await fetch(id ? `/api/nhan-su-co-cau-chi-phi/${encodeURIComponent(id)}` : '/api/nhan-su-co-cau-chi-phi', {
        method: id ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, ma_nhan_su: maNhanSu })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(String(data?.error || 'Không lưu được cơ cấu chi phí.'));
      setForm(emptyForm());
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được cơ cấu chi phí.');
    } finally {
      setIsSaving(false);
    }
  };

  const remove = async (row: CostRow) => {
    if (!window.confirm(`Xóa mức áp dụng từ ${formatDate(row.ap_dung_tu)}?`)) return;
    setError('');
    try {
      const response = await fetch(`/api/nhan-su-co-cau-chi-phi/${encodeURIComponent(row.id)}`, { method: 'DELETE' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(String(data?.error || 'Không xóa được cơ cấu chi phí.'));
      if (form.id === row.id) setForm(emptyForm());
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không xóa được cơ cấu chi phí.');
    }
  };

  const startEdit = (row: CostRow) => setForm({ ...row });

  if (!maNhanSu) {
    return (
      <p className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-4 py-6 text-center text-sm font-semibold text-zinc-500">
        Hãy lưu nhân sự để có mã NV trước, sau đó mở lại để nhập cơ cấu chi phí.
      </p>
    );
  }

  const canSubmit = form.id ? canEdit : canCreate;

  return (
    <div className="space-y-3">
      <p className="text-xs font-semibold text-zinc-500">
        Mỗi dòng là một mức áp dụng từ một ngày. Mức có ngày mới nhất là mức hiện hành.
      </p>

      {error ? (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">{error}</p>
      ) : null}

      {!readOnly && (canCreate || canEdit) ? (
        <div className="rounded-xl border border-zinc-200 bg-white p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-black uppercase tracking-wider text-zinc-700">
              {form.id ? 'Sửa mức áp dụng' : 'Thêm mức mới'}
            </p>
            <span className="text-[11px] font-semibold text-zinc-500">
              Tổng cố định (LCB + phụ cấp):{' '}
              <b className="font-mono text-zinc-900">{new Intl.NumberFormat('vi-VN').format(formTotal)} đ</b>
              {form.doanh_so > 0 ? (
                <>
                  {' '}· Thưởng DS:{' '}
                  <b className="font-mono text-emerald-700">{new Intl.NumberFormat('vi-VN').format(form.doanh_so)} đ</b>
                </>
              ) : null}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            <label className="space-y-0.5">
              <span className={labelClass} title="Áp dụng từ ngày *">Áp dụng từ ngày *</span>
              <input
                type="date"
                value={form.ap_dung_tu}
                onChange={event => setForm(prev => ({ ...prev, ap_dung_tu: event.target.value }))}
                className={inputClass}
              />
            </label>
            {FIELDS.map(field => (
              <label key={field.key} className="space-y-0.5">
                <span className={labelClass} title={field.label}>{field.label}</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={form[field.key] ? new Intl.NumberFormat('vi-VN').format(form[field.key]) : ''}
                  onChange={event => {
                    const digits = event.target.value.replace(/\D/g, '');
                    setForm(prev => ({ ...prev, [field.key]: digits ? Number(digits) : 0 }));
                  }}
                  placeholder="0"
                  className={`${inputClass} text-right`}
                />
              </label>
            ))}
            <label className="space-y-0.5">
              <span className={labelClass} title="Ghi chú">Ghi chú</span>
              <input
                value={form.ghi_chu}
                onChange={event => setForm(prev => ({ ...prev, ghi_chu: event.target.value }))}
                placeholder="Ghi chú..."
                className={inputClass}
              />
            </label>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isSaving || !canSubmit}
              onClick={() => void save()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#ef1b2d] px-4 text-xs font-extrabold text-white transition hover:bg-[#b30d1c] disabled:opacity-60"
            >
              {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              {isSaving ? 'Đang lưu...' : form.id ? 'Lưu mức này' : 'Thêm mức'}
            </button>
            {form.id ? (
              <button
                type="button"
                onClick={() => setForm(emptyForm())}
                className="h-9 rounded-lg border border-zinc-200 px-3 text-xs font-bold text-zinc-700 hover:bg-zinc-50"
              >
                Hủy sửa
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-zinc-50 text-left text-[10px] font-black uppercase tracking-wide text-zinc-500">
              <th className="whitespace-nowrap px-2.5 py-2">Áp dụng từ</th>
              {FIELDS.map(field => (
                <th key={field.key} className="whitespace-nowrap px-2 py-2 text-right">
                  {field.label}
                </th>
              ))}
              <th className="min-w-[200px] px-2.5 py-2">Ghi chú</th>
              {!readOnly ? <th className="px-2 py-2" /> : null}
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.id} className="border-t border-zinc-100">
                <td className="whitespace-nowrap px-2.5 py-1.5 font-semibold text-zinc-900">
                  {formatDate(row.ap_dung_tu)}
                  {row.id === currentId ? (
                    <span className="ml-1.5 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-black text-emerald-700">
                      Hiện hành
                    </span>
                  ) : null}
                </td>
                {FIELDS.map(field => (
                  <td key={field.key} className="whitespace-nowrap px-2 py-1.5 text-right font-mono tabular-nums">
                    {formatMoney(row[field.key])}
                  </td>
                ))}
                <td className="min-w-[200px] max-w-[320px] px-2.5 py-1.5 text-zinc-600" title={row.ghi_chu}>
                  {row.ghi_chu || '—'}
                </td>
                {!readOnly ? (
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    {canEdit ? (
                      <button
                        type="button"
                        aria-label="Sửa"
                        onClick={() => startEdit(row)}
                        className="mr-1 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 hover:border-zinc-900"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                    {canDelete ? (
                      <button
                        type="button"
                        aria-label="Xóa"
                        onClick={() => void remove(row)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </td>
                ) : null}
              </tr>
            ))}
            {isLoading ? (
              <tr>
                <td colSpan={FIELDS.length + 3} className="px-3 py-6 text-center text-xs font-bold text-zinc-400">
                  Đang tải cơ cấu chi phí...
                </td>
              </tr>
            ) : null}
            {!isLoading && rows.length === 0 ? (
              <tr>
                <td colSpan={FIELDS.length + 3} className="px-3 py-6 text-center text-xs font-bold text-zinc-400">
                  Chưa có cơ cấu chi phí cho nhân sự này.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
