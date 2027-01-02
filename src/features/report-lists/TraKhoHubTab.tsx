import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useTabAccess } from '../../app/useTabAccess';
import { BbTraKhoPanel } from '../../components/BbTraKhoPanel';
import { normalizeTraKhoSlips, type TraKhoSlip } from '../../utils/bbTraKhoTonDau';
import type { ReportListsHubFilters } from './ReportListsSharedFilters';

export default function TraKhoHubTab({ filters }: { filters: ReportListsHubFilters }) {
  const { canCreate, canEdit } = useTabAccess('tra-kho-nvl');
  const [posting, setPosting] = useState('');
  const [slips, setSlips] = useState<TraKhoSlip[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ lines: '1' });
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

  async function postSlip(code: string) {
    if (posting || !window.confirm(`Chốt phiếu ${code} và ghi nhập lại kho?`)) return;
    setPosting(code);
    setError('');
    try {
      const res = await fetch(`/api/tra-kho-nvl/${encodeURIComponent(code)}/chot`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Không chốt được phiếu trả kho.');
      setSlips(current => current.map(slip => slip.maPhieu === code ? { ...slip, status: 'da_chot' } : slip));
      window.dispatchEvent(new Event('tra-kho-nvl-saved'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không chốt được phiếu trả kho.');
    } finally {
      setPosting('');
    }
  }

  return (
    <div>
      {loading ? (
        <div className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-500">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Đang tải phiếu trả kho...
        </div>
      ) : null}
      <BbTraKhoPanel
        onPost={canCreate || canEdit ? postSlip : undefined}
        posting={posting}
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
