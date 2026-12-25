import { useCallback, useEffect, useState } from 'react';

export interface OrderDayLock {
  date: string;
  user: string;
  lockedAt: string;
  confirmedBy: string;
  confirmedAt: string;
}

export function normalizeOrderDayLocks(data: unknown): OrderDayLock[] {
  const list = (data as { locks?: unknown } | null)?.locks;
  if (!Array.isArray(list)) return [];
  return list
    .map((item): OrderDayLock | null => {
      const r = item as Record<string, unknown>;
      const date = String(r?.ngay_giao ?? '').match(/^\d{4}-\d{2}-\d{2}/)?.[0];
      if (!date) return null;
      return { date, user: String(r.nguoi_chot ?? ''), lockedAt: String(r.chot_luc ?? ''),
        confirmedBy: String(r.xac_nhan_boi ?? ''),
        confirmedAt: String(r.xac_nhan_luc ?? '')
      };
    })
    .filter((lock): lock is OrderDayLock => Boolean(lock));
}

export function formatLockTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso || '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())} ${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
}

/** Danh sách ngày giao hàng đã chốt tổng hợp (khóa sửa/xóa đơn của ngày đó). */
export function useOrderDayLocks() {
  const [locks, setLocks] = useState<OrderDayLock[]>([]);

  const reload = useCallback(async () => {
    try {
      const res = await fetch('/api/don-hang-chot-ngay');
      if (res.ok) setLocks(normalizeOrderDayLocks(await res.json().catch(() => ({}))));
    } catch {
      /* giữ danh sách cũ; server vẫn chặn sửa/xóa */
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { locks, reload, setLocks };
}
