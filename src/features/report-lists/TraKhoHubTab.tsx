import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { BbTraKhoPanel } from '../../components/BbTraKhoPanel';
import { normalizeTraKhoSlips, type TraKhoSlip } from '../../utils/bbTraKhoTonDau';
import type { ReportListsHubFilters } from './ReportListsSharedFilters';

/** Tab «Trả kho» ở hub Xem báo cáo: phiếu Trả kho NVL đã chốt theo bộ lọc chung (ngày · ca · máy). */
export default function TraKhoHubTab({ filters }: { filters: ReportListsHubFilters }) {
  const [slips, setSlips] = useState<TraKhoSlip[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ include_lines: '1', status: 'da_chot' });
    if (filters.dateFrom) params.set('from', filters.dateFrom);
    if (filters.dateTo) params.set('to', filters.dateTo);
    setLoading(true);
    setError('');
    fetch(`/api/tra-kho-nvl?${params.toString()}`)
      .then(async res => {
        const data = await res.json().catch(() => null);
        if (!res.ok) throw new Error((data as { error?: string } | null)?.error || 'Không tải được phiếu trả kho.');
        if (!cancelled) setSlips(normalizeTraKhoSlips(data));
      })
      .catch(err => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Không tải được phiếu trả kho.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [filters.dateFrom, filters.dateTo]);

  return (
    <div>
      {loading ? (
        <div className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-500">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Đang tải phiếu trả kho...
        </div>
      ) : null}
      <BbTraKhoPanel
        slips={slips}
        error={error}
        dateFrom={filters.dateFrom || ''}
        dateTo={filters.dateTo || ''}
        shiftFilter={filters.shift || 'all'}
        machineFilter={filters.machineCode || 'all'}
      />
    </div>
  );
}
