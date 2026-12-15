import React, { useEffect, useState } from 'react';
import { BackButton } from '../../components/layout/NavButtons';
import { normalizeOrders } from '../don-hang';
import { DailyProductionSummary } from '../don-hang/DailyProductionSummary';
import type { OrderRow } from '../_shared/orderRecordHelpers';

export function OrderSummaryPanel({ onBack, title = 'Tổng hợp đơn hàng' }: { onBack: () => void; title?: string }) {
  const [reload, setReload] = useState(0);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setOrders([]);
    setError('');
    setLoading(true);
    fetch('/api/don-hang', { signal: controller.signal })
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'Không thể tải đơn hàng.');
        if (!controller.signal.aborted) setOrders(normalizeOrders(data));
      })
      .catch(err => {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [reload]);

  return (
    <section className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <BackButton onClick={onBack} />
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-black text-slate-900">{title}</h1>
          <p className="text-sm text-slate-500">
            Tổng hợp số lượng từ đơn hàng theo ngày giao hàng, sale và mã sản phẩm.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setReload(n => n + 1)}
          disabled={loading}
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold disabled:opacity-50"
        >
          Tải lại
        </button>
      </div>
      {error ? (
        <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">
          {error}
        </p>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <DailyProductionSummary orders={orders} isLoading={loading} defaultOrderType="Đơn bán" />
        </div>
      )}
    </section>
  );
}
