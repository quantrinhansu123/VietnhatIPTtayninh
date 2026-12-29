import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { Loader2, Pencil, Plus, Printer, Save, Trash2 } from 'lucide-react';
import { useTabAccess } from '../../app/useTabAccess';
import { formatNumber, formatMoney, formatPercent, parseMoneyInput, parsePercentInput, sanitizeMoneyInput } from '../../utils';
import { waitForPrintImagesReady, enablePortraitPrintPage, disablePortraitPrintPage } from '../../utils/printReady';
import { BackButton } from '../../components/layout/NavButtons';
import { RepeatableLineRow, RepeatableLinesBlock } from '../../components/RepeatableLinesBlock';
import { pickText, fileToDataUrl, uploadImage, formatCell } from '../_shared/recordHelpers';
import { SearchableSelect, SimpleSelect } from '../../components/shared/SearchableSelect';
import {
  ORDER_TYPE_OPTIONS,
  ORDER_STATUS_OPTIONS,
  ORDER_STATUS_DEFAULT,
  ORDER_PRODUCT_WAREHOUSES,
  orderFieldClass,
  normalizeOrderProducts,
  findOrderProductByCode,
  resolveOrderProductFields,
  resolveStaffNameFromLogin,
  readUnitSuggestions,
  saveUnitSuggestion,
  type OrderProductOption,
  type StaffOption,
  type CustomerOption
} from '../_shared/orderHelpers';
import {
  parseOrderProductsFromRecord,
  summarizeOrderProducts,
  getOrderProductLines,
  formatOrderProductsSummary,
  type OrderRow,
  type OrderProductLine
} from '../_shared/orderRecordHelpers';
import { normalizeHcmBusinessStaffOptions, normalizeCustomerOptions } from '../khach-hang';
import {
  tokenizeSearchQuery,
  matchSearchTokens,
  normalizeSearchText as normalizeProductSearchText
} from '../_shared/productSearchMatch';
import type { AuthUser } from '../../app/authUser';
import { useOrderDayLocks } from '../_shared/orderDayLocks';
import OrderPrintSheet from '../../components/OrderPrintSheet';
import { OrderFormModal } from './OrderFormModal';
import { PRODUCT_GROUP_OPTIONS, productGroupOf } from '../_shared/productGroup';
import {
  FilterCombobox,
  TableToolbar,
  TableSearchInput,
  TableDateFilter,
  TableShell,
  TableHead,
  TableHeadCell,
  TableBody,
  TableRow,
  TableEmptyRow,
  StatusBadge,
  RowActionsMenu
} from '../../components/shared/table';

export type { OrderProductLine, OrderRow };

const orderProductGridClass =
  'grid-cols-2 md:grid-cols-[minmax(7rem,0.9fr)_minmax(12rem,2.4fr)_5rem_5rem_minmax(0,0.9fr)_6rem_2.5rem]';
export {
  parseOrderProductsFromRecord,
  summarizeOrderProducts,
  getOrderProductLines,
  formatOrderProductsSummary
};

export function generateNextOrderCode(existingCodes: Iterable<string>) {
  let max = 0;
  for (const raw of existingCodes) {
    const code = String(raw || '').trim().toUpperCase();
    const match = code.match(/^DH(\d+)$/);
    if (!match) continue;
    const num = Number(match[1]);
    if (Number.isFinite(num) && num > max) max = num;
  }
  const next = max + 1;
  const width = Math.max(3, String(next).length);
  return `DH${String(next).padStart(width, '0')}`;
}

/** Chuẩn hóa chuỗi tìm kiếm đơn hàng (không dấu, không phân biệt hoa thường). */
export function normalizeOrderSearchText(value: string) {
  return normalizeProductSearchText(value);
}

function formatOrderCreatedAt(value: string): string {
  const trimmed = String(value || '').trim();
  if (!trimmed) return '—';
  const iso = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return trimmed;
  const day = String(parsed.getDate()).padStart(2, '0');
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const year = parsed.getFullYear();
  return `${day}/${month}/${year}`;
}

export function normalizeOrders(data: unknown): OrderRow[] {
  if (!data || typeof data !== 'object') return [];
  const orders = (data as { orders?: unknown }).orders;
  if (!Array.isArray(orders)) return [];

  return orders
    .map((item): OrderRow | null => {
      if (!item || typeof item !== 'object') return null;
      const record = item as Record<string, unknown>;
      const orderCode = pickText(record, ['ma_don_hang', 'order_code', 'code'], '');
      const products = parseOrderProductsFromRecord(record);
      const summary = summarizeOrderProducts(products);
      if (!orderCode && products.length === 0) return null;

      return {
        id: String(record.id ?? '').trim() || orderCode || summary.productCode || summary.productName,
        orderCode,
        orderType: pickText(record, ['loai_don_hang', 'order_type', 'type'], '-'),
        status: pickText(record, ['trang_thai', 'status', 'trang_thai_don'], ORDER_STATUS_DEFAULT),
        staffName: pickText(record, ['nhan_vien', 'staff', 'nv'], '-'),
        customer: pickText(record, ['khach_hang', 'customer'], '-'),
        products,
        productCode: summary.productCode,
        productName: summary.productName,
        unit: summary.unit,
        quantity: summary.quantity,
        note: pickText(record, ['ghi_chu', 'note'], ''),
        productionOrder: pickText(record, ['lenh_sx', 'production_order', 'productionOrder'], '-'),
        orderDate: (() => {
          const raw =
            pickText(record, ['ngay_don_hang', 'ngay_dat_hang', 'order_date', 'ngay'], '') ||
            formatCell(record.created_at);
          const direct = raw.match(/^(\d{4}-\d{2}-\d{2})/);
          if (direct) return direct[1];
          const parsed = new Date(raw);
          if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
          return '';
        })(),
        deliveryDate: pickText(record, ['ngay_giao_hang', 'ngay_giao', 'delivery_date'], '')
          .match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? '',
        createdAt: formatCell(record.created_at),
        daIn: record.da_in === true
      };
    })
    .filter((order): order is OrderRow => Boolean(order))
    .sort((left, right) => {
      const leftCreatedAt = Date.parse(left.createdAt);
      const rightCreatedAt = Date.parse(right.createdAt);
      if (Number.isFinite(leftCreatedAt) && Number.isFinite(rightCreatedAt) && leftCreatedAt !== rightCreatedAt) {
        return rightCreatedAt - leftCreatedAt;
      }
      if (Number.isFinite(rightCreatedAt) !== Number.isFinite(leftCreatedAt)) {
        return Number.isFinite(rightCreatedAt) ? 1 : -1;
      }
      const byId = right.id.localeCompare(left.id, 'vi', { numeric: true });
      if (byId !== 0) return byId;
      return right.orderCode.localeCompare(left.orderCode, 'vi', { numeric: true });
    });
}

export type OrderProductFormLine = {
  key: string;
  productCode: string;
  productName: string;
  unit: string;
  quantity: string;
  note: string;
};

export function newOrderProductFormLine(): OrderProductFormLine {
  return {
    key: `order-product-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    productCode: '',
    productName: '',
    unit: '',
    quantity: '',
    note: ''
  };
}

export type OrderFormState = {
  orderCode: string;
  orderType: string;
  staffName: string;
  customer: string;
  productLines: OrderProductFormLine[];
  note: string;
  status: string;
  createdAt: string;
  deliveryDate: string;
};

export const emptyOrderForm = (): OrderFormState => ({
  orderCode: '',
  orderType: ORDER_TYPE_OPTIONS[0],
  staffName: '',
  customer: '',
  productLines: [newOrderProductFormLine()],
  note: '',
  status: ORDER_STATUS_DEFAULT,
  createdAt: new Date().toISOString().slice(0, 10),
  deliveryDate: ''
});

function orderCreatedAtToInput(value: string): string {
  const trimmed = String(value || '').trim();
  if (!trimmed) return new Date().toISOString().slice(0, 10);
  const iso = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  if (iso) return iso[1];
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
  return new Date().toISOString().slice(0, 10);
}

export function orderProductLinesToPayload(lines: OrderProductFormLine[], productOptions: OrderProductOption[]) {
  return lines
    .filter(line => line.productCode.trim() || line.productName.trim())
    .map(line => {
      const resolved = resolveOrderProductFields(productOptions, line.productCode, {
        productName: line.productName,
        unit: line.unit
      });
      const productCode = line.productCode.trim();
      const productName = resolved.productName || line.productName.trim();
      const unit = line.unit.trim() || resolved.unit;
      const quantity = parsePercentInput(line.quantity);

      const ghi_chu = line.note.trim();
      return {
        ma_sp: productCode,
        ten_sp: productName,
        don_vi: unit,
        so_luong: Number.isFinite(quantity) && quantity > 0 ? quantity : null,
        ...(ghi_chu ? { ghi_chu } : {})
      };
    })
    .filter(item => item.ma_sp || item.ten_sp);
}

export function orderCellToInput(value: string) {
  return value === '-' ? '' : value;
}

export function orderHasProductionOrder(order: OrderRow) {
  return Boolean(order.productionOrder && order.productionOrder !== '-');
}

export function orderToForm(order: OrderRow): OrderFormState {
  const orderType = (ORDER_TYPE_OPTIONS as readonly string[]).includes(order.orderType)
    ? order.orderType
    : ORDER_TYPE_OPTIONS[0];

  const productLines = getOrderProductLines(order).map(line => ({
    key: `order-product-${line.productCode}-${Math.random().toString(36).slice(2, 7)}`,
    productCode: orderCellToInput(line.productCode),
    productName: orderCellToInput(line.productName),
    unit: orderCellToInput(line.unit),
    quantity: orderCellToInput(line.quantity),
    note: orderCellToInput(line.note || '')
  }));

  return {
    orderCode: orderCellToInput(order.orderCode),
    orderType,
    staffName: orderCellToInput(order.staffName),
    customer: orderCellToInput(order.customer),
    productLines: productLines.length > 0 ? productLines : [newOrderProductFormLine()],
    note: orderCellToInput(order.note),
    status: (ORDER_STATUS_OPTIONS as readonly string[]).includes(order.status)
      ? order.status
      : order.status && order.status !== '-'
        ? order.status
        : ORDER_STATUS_DEFAULT,
    createdAt: orderCreatedAtToInput(order.createdAt || order.orderDate),
    deliveryDate: String(order.deliveryDate || '')
  };
}

/** Trang chi tiết đơn hàng mở ở tab mới trên màn hình desktop. */
export function OrderDetailPage() {
  const { canEdit } = useTabAccess('orders');
  const orderId = useMemo(() => {
    try {
      return new URLSearchParams(window.location.search).get('id') || '';
    } catch {
      return '';
    }
  }, []);
  const [order, setOrder] = useState<OrderRow | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [printOrder, setPrintOrder] = useState<OrderRow | null>(null);
  const [pendingPrint, setPendingPrint] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setError('');
    fetch('/api/don-hang')
      .then(async res => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Không thể tải đơn hàng.');
        return normalizeOrders(data);
      })
      .then(rows => {
        if (cancelled) return;
        const found = rows.find(item => item.id === orderId) || null;
        setOrder(found);
        if (!found) setError('Không tìm thấy đơn hàng.');
      })
      .catch((err: any) => {
        if (!cancelled) setError(err?.message || 'Không thể tải đơn hàng.');
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [orderId]);

  useEffect(() => {
    if (order) document.title = `Chi tiết đơn hàng · ${order.orderCode || '-'}`;
  }, [order]);

  const handlePrint = async () => {
    if (!order) return;
    if (!order.daIn) {
      if (!window.confirm('In phiếu sẽ khóa việc sửa đơn hàng này. Bạn có chắc chắn muốn in?')) return;
      setOrder(prev => (prev ? { ...prev, daIn: true } : prev));
      fetch('/api/don-hang/danh-dau-da-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: order.id })
      }).catch(() => {});
    }
    setPendingPrint(false);
    setPrintOrder({ ...order, daIn: true });
    setPendingPrint(true);
  };

  useEffect(() => {
    if (!pendingPrint || !printOrder) return;
    let cancelled = false;
    enablePortraitPrintPage('order-print-page-portrait');
    const timer = window.setTimeout(() => {
      waitForPrintImagesReady().then(() => {
        if (!cancelled) window.print();
      });
    }, 150);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      disablePortraitPrintPage('order-print-page-portrait');
    };
  }, [pendingPrint, printOrder]);

  useEffect(() => {
    const handleAfterPrint = () => {
      setPendingPrint(false);
      setPrintOrder(null);
      disablePortraitPrintPage('order-print-page-portrait');
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => window.removeEventListener('afterprint', handleAfterPrint);
  }, []);

  return (
    <div className="w-full space-y-4">
      <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-card">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-200 px-4 py-3 sm:px-6">
          <div>
            <h3 className="text-sm font-black uppercase tracking-wider text-zinc-950">Chi tiết đơn hàng</h3>
            <p className="mt-0.5 text-xs font-semibold text-zinc-500">
              {order ? order.orderCode || '-' : isLoading ? 'Đang tải…' : '-'}
            </p>
          </div>
          {order ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handlePrint()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-extrabold text-zinc-700 transition hover:bg-zinc-50"
              >
                <Printer className="h-4 w-4" />
                In phiếu
              </button>
              {canEdit && !order.daIn ? (
                <button
                  type="button"
                  onClick={() => setIsEditOpen(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 text-xs font-extrabold text-amber-800 transition hover:bg-amber-100"
                >
                  <Pencil className="h-4 w-4" />
                  Sửa
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
        {isLoading ? (
          <div className="flex items-center gap-2 p-6 text-sm font-bold text-zinc-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Đang tải đơn hàng…
          </div>
        ) : error ? (
          <p className="p-6 text-sm font-bold text-red-600">{error}</p>
        ) : order ? (
          <div className="grid grid-cols-1 gap-3 p-4 text-sm sm:grid-cols-2 lg:grid-cols-3 sm:px-6">
            {[
              ['Mã đơn', order.orderCode],
              ['Ngày tạo', formatOrderCreatedAt(order.createdAt)],
              ['Ngày giao hàng', formatOrderCreatedAt(order.deliveryDate || '')],
              ['Loại đơn', order.orderType],
              ['Trạng thái', order.status],
              ['Nhân viên', order.staffName],
              ['Khách hàng', order.customer],
              ['Ghi chú', order.note || '-']
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-zinc-100 bg-zinc-50 px-3 py-2.5">
                <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400">{label}</p>
                <p className="mt-1 whitespace-pre-wrap font-bold text-zinc-900">{value || '-'}</p>
              </div>
            ))}
            <div className="rounded-xl border border-zinc-100 bg-zinc-50 px-3 py-2.5 sm:col-span-2 lg:col-span-3">
              <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400">Sản phẩm</p>
              <div className="mt-2 overflow-hidden rounded-lg border border-zinc-200 bg-white">
                <div className="hidden border-b border-zinc-200 bg-[#e8f0ed] px-3 py-2 text-[10px] font-semibold tracking-wide text-zinc-700 sm:grid sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_6rem_7rem] sm:gap-3">
                  <span>Mã SP</span>
                  <span>Tên sản phẩm</span>
                  <span>ĐVT</span>
                  <span className="text-right">Số lượng</span>
                </div>
                {getOrderProductLines(order).map((line, index) => (
                  <div key={`${line.productCode}-${line.productName}-${index}`} className="grid grid-cols-1 gap-1 border-b border-zinc-100 px-3 py-2 text-sm last:border-b-0 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_6rem_7rem] sm:gap-3">
                    <span className="font-black text-zinc-950">{line.productCode || '-'}</span>
                    <span className="font-semibold text-zinc-800">{line.productName || '-'}</span>
                    <span className="font-bold text-zinc-600">{line.unit || '-'}</span>
                    <span className="font-mono font-bold text-zinc-900 sm:text-right">{line.quantity || '-'}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : null}
      </div>
      <OrderFormModal
        open={isEditOpen}
        mode="edit"
        editingOrder={order}
        onClose={() => setIsEditOpen(false)}
        onSaved={updatedOrder => {
          setOrder(updatedOrder);
          setIsEditOpen(false);
        }}
      />
      {printOrder ? createPortal(<OrderPrintSheet order={printOrder} />, document.body) : null}
    </div>
  );
}

export function OrdersPanel({
  onBack,
  currentUser = null
}: {
  onBack: () => void;
  currentUser?: AuthUser | null;
}) {
  const { canCreate, canEdit, canDelete } = useTabAccess('orders');
  const { locks: dayLocks } = useOrderDayLocks();
  const isDayLocked = (order: OrderRow) => Boolean(order.deliveryDate && dayLocks.some(lock => lock.date === order.deliveryDate));
  const isDayConfirmed = (order: OrderRow) => dayLocks.some(lock => lock.date === order.deliveryDate && Boolean(lock.confirmedAt));
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [searchText, setSearchText] = useState('');
  const [selectedType, setSelectedType] = useState('all');
  const [selectedGroup, setSelectedGroup] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [isLoadingOrders, setIsLoadingOrders] = useState(true);
  const [ordersError, setOrdersError] = useState('');
  const [formMode, setFormMode] = useState<'add' | 'edit' | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [viewingOrder, setViewingOrder] = useState<OrderRow | null>(null);
  const [printOrder, setPrintOrder] = useState<OrderRow | null>(null);
  const [pendingPrint, setPendingPrint] = useState(false);
  const [deletingOrderId, setDeletingOrderId] = useState<string | null>(null);
  const [isSavingOrder, setIsSavingOrder] = useState(false);
  const [formError, setFormError] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [staffOptions, setStaffOptions] = useState<StaffOption[]>([]);
  const [customerOptions, setCustomerOptions] = useState<CustomerOption[]>([]);
  // 2 KH trùng tên khác mã: dùng khóa mã+tên cho ô chọn; đơn vẫn lưu tên.
  const [pickedCustomer, setPickedCustomer] = useState<CustomerOption | null>(null);
  const customerKey = (c: CustomerOption) => `${c.code}||${c.name}`;
  const [productOptions, setProductOptions] = useState<OrderProductOption[]>([]);
  /** Danh mục SP để tìm đơn theo tên khi dòng đơn chỉ lưu mã SP. */
  const [productCatalog, setProductCatalog] = useState<OrderProductOption[]>([]);
  const [stockByProduct, setStockByProduct] = useState<Record<string, number>>({});
  const [loadingStockByProduct, setLoadingStockByProduct] = useState<Record<string, boolean>>({});
  const [stockErrorByProduct, setStockErrorByProduct] = useState<Record<string, boolean>>({});
  const [isLoadingLookups, setIsLoadingLookups] = useState(false);

  const openOrderDetail = (order: OrderRow) => {
    const isMobile =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(max-width: 767px)').matches;
    if (isMobile) {
      setViewingOrder(order);
      return;
    }
    window.open(`/don-hang/chi-tiet?id=${encodeURIComponent(order.id)}`, '_blank', 'noopener');
  };
  const [lookupError, setLookupError] = useState('');
  const [orderForm, setOrderForm] = useState<OrderFormState>(emptyOrderForm);
  const customerSelectValue = (() => {
    const name = orderForm.customer;
    if (!name) return "";
    const match =
      pickedCustomer && pickedCustomer.name === name
        ? pickedCustomer
        : customerOptions.find(o => o.name === name);
    return match ? customerKey(match) : name;
  })();

  const loadOrders = async () => {
    setIsLoadingOrders(true);
    setOrdersError('');

    try {
      const res = await fetch('/api/don-hang');
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || 'Không thể tải đơn hàng từ Supabase.');
      }

      setOrders(normalizeOrders(data));
    } catch (error: any) {
      setOrders([]);
      setOrdersError(error.message || 'Không thể tải đơn hàng từ Supabase.');
    } finally {
      setIsLoadingOrders(false);
    }
  };

  // Sau thêm/sửa: cập nhật thẳng dòng trong danh sách bằng bản ghi server trả về, không tải lại cả danh sách.
  const upsertOrderLocal = (raw: unknown): boolean => {
    const [saved] = normalizeOrders({ orders: [raw] });
    if (!saved) return false;
    setOrders(prev => {
      const index = prev.findIndex(o => o.id === saved.id);
      if (index < 0) return [saved, ...prev];
      const next = [...prev];
      next[index] = saved;
      return next;
    });
    return true;
  };

  useEffect(() => {
    if (!printOrder) return;
    document.body.classList.add('production-order-print-active');
    return () => document.body.classList.remove('production-order-print-active');
  }, [printOrder]);

  useEffect(() => {
    loadOrders();
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadProductCatalog = async () => {
      try {
        const res = await fetch('/api/san-pham?format=table&include_nvl=1');
        const data = await res.json().catch(() => ({}));
        if (cancelled || !res.ok) return;
        setProductCatalog(normalizeOrderProducts(data));
      } catch {
        if (!cancelled) setProductCatalog([]);
      }
    };
    void loadProductCatalog();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!formMode) return;

    let cancelled = false;

    const loadLookups = async () => {
      setIsLoadingLookups(true);
      setLookupError('');
      setProductOptions([]);

      try {
        const [staffRes, customerRes, productRes] = await Promise.all([
          fetch('/api/nhan-su?format=groups&scope=all'),
          fetch('/api/khach-hang'),
          fetch('/api/san-pham?format=table&include_nvl=1')
        ]);

        const staffData = await staffRes.json().catch(() => ({}));
        const customerData = await customerRes.json().catch(() => ({}));
        const productData = await productRes.json().catch(() => ({}));

        if (!staffRes.ok) {
          throw new Error(staffData.error || 'Không thể tải nhân sự.');
        }
        if (!customerRes.ok) {
          throw new Error(customerData.error || 'Không thể tải khách hàng.');
        }
        if (!productRes.ok) {
          throw new Error(productData.error || 'Không thể tải hàng hóa.');
        }

        if (!cancelled) {
          const nextStaff = normalizeHcmBusinessStaffOptions(staffData);
          setStaffOptions(nextStaff);
          setCustomerOptions(normalizeCustomerOptions(customerData));
          setProductOptions(normalizeOrderProducts(productData, formMode === 'add' ? ORDER_PRODUCT_WAREHOUSES : undefined));
          if (formMode === 'add' && currentUser?.name) {
            setOrderForm(prev => ({
              ...prev,
              staffName: resolveStaffNameFromLogin(currentUser.name, nextStaff) || prev.staffName
            }));
          }
        }
      } catch (error: any) {
        if (!cancelled) {
          setStaffOptions([]);
          setCustomerOptions([]);
          setProductOptions([]);
          setLookupError(error.message || 'Không thể tải dữ liệu tham chiếu.');
        }
      } finally {
        if (!cancelled) {
          setIsLoadingLookups(false);
        }
      }
    };

    loadLookups();

    return () => {
      cancelled = true;
    };
  }, [currentUser?.name, formMode]);

  const openAddForm = () => {
    if (!canCreate) return;
    setFormError('');
    setActionMessage('');
    setEditingId(null);
    setOrderForm({
      ...emptyOrderForm(),
      orderCode: generateNextOrderCode(orders.map(order => order.orderCode)),
      staffName: resolveStaffNameFromLogin(currentUser?.name, staffOptions)
    });
    setFormMode('add');
  };

  const openEditForm = (order: OrderRow) => {
    if (!canEdit) return;
    if (isDayConfirmed(order)) {
      setActionMessage('Ngày giao hàng của đơn này đã được xác nhận, không thể sửa.');
      return;
    }
    if (order.daIn) {
      setActionMessage('Đơn hàng đã in, không thể sửa nữa.');
      return;
    }
    setFormError('');
    setActionMessage('');
    setViewingOrder(null);
    setEditingId(order.id);
    setOrderForm(orderToForm(order));
    setFormMode('edit');
  };

  const closeForm = () => {
    setFormMode(null);
    setEditingId(null);
    setFormError('');
  };

  const unitSuggestions = useMemo(() => {
    const fromProducts = productOptions.map(product => product.unit).filter(Boolean);
    const fromOrders = orders
      .flatMap(order => getOrderProductLines(order).map(line => line.unit))
      .filter(unit => unit && unit !== '-');
    return [...new Set([...fromProducts, ...fromOrders, ...readUnitSuggestions()])].sort((a, b) =>
      a.localeCompare(b, 'vi')
    );
  }, [orders, productOptions]);

  const selectedStockCodes = JSON.stringify([...new Set(orderForm.productLines
    .map(line => findOrderProductByCode(productOptions, line.productCode)?.code || line.productCode.trim())
    .filter(Boolean))]);

  useEffect(() => {
    if (!formMode) return;
    const codes = JSON.parse(selectedStockCodes) as string[];
    if (!codes.length) return;
    let cancelled = false;

    const refreshStock = async (showLoading = false) => {
      if (showLoading) {
        setLoadingStockByProduct(prev => ({ ...prev, ...Object.fromEntries(codes.map(code => [code, true])) }));
      }
      await Promise.all(codes.map(async code => {
        try {
          const params = new URLSearchParams({ ma_sp_goc: code });
          const res = await fetch(`/api/chi-tiet-san-pham/ton-kho?${params.toString()}`);
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || 'Không tải được tồn kho.');
          if (cancelled) return;
          setStockByProduct(prev => ({ ...prev, [code]: Number(data.so_luong) || 0 }));
          setStockErrorByProduct(prev => ({ ...prev, [code]: false }));
        } catch {
          if (!cancelled) setStockErrorByProduct(prev => ({ ...prev, [code]: true }));
        } finally {
          if (!cancelled) setLoadingStockByProduct(prev => ({ ...prev, [code]: false }));
        }
      }));
    };

    void refreshStock(true);
    const interval = window.setInterval(() => { if (!document.hidden) void refreshStock(); }, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [formMode, selectedStockCodes]);

  const handlePrintOrder = async (order: OrderRow) => {
    if (!order.daIn) {
      if (!window.confirm('In phiếu sẽ khóa việc sửa đơn hàng này. Bạn có chắc chắn muốn in?')) {
        return;
      }
      setOrders(prev => prev.map(o => (o.id === order.id ? { ...o, daIn: true } : o)));
      fetch('/api/don-hang/danh-dau-da-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: order.id })
      }).catch(() => {});
    }
    setPendingPrint(false);
    setPrintOrder({ ...order, daIn: true });
    setPendingPrint(true);
  };

  useEffect(() => {
    if (!pendingPrint || !printOrder) return;
    let cancelled = false;
    enablePortraitPrintPage('order-print-page-portrait');
    const timer = window.setTimeout(() => {
      waitForPrintImagesReady().then(() => {
        if (cancelled) return;
        window.print();
      });
    }, 150);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      disablePortraitPrintPage('order-print-page-portrait');
    };
  }, [pendingPrint, printOrder]);

  useEffect(() => {
    const handleAfterPrint = () => {
      setPendingPrint(false);
      setPrintOrder(null);
      disablePortraitPrintPage('order-print-page-portrait');
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => window.removeEventListener('afterprint', handleAfterPrint);
  }, []);

  const updateProductLine = (key: string, patch: Partial<OrderProductFormLine>) => {
    setOrderForm(prev => ({
      ...prev,
      productLines: prev.productLines.map(line => (line.key === key ? { ...line, ...patch } : line))
    }));
  };

  const pickOrderProduct = (key: string, productCode: string) => {
    const resolved = resolveOrderProductFields(productOptions, productCode, {});
    const match = findOrderProductByCode(productOptions, productCode);
    updateProductLine(key, {
      productCode,
      productName: resolved.productName,
      unit: resolved.unit || match?.unit || ''
    });
  };

  const handleSaveOrder = async () => {
    if (!orderForm.orderCode.trim()) {
      setFormError('Vui lòng nhập mã đơn hàng.');
      return;
    }
    if (!orderForm.createdAt.trim()) {
      setFormError('Vui lòng chọn ngày tạo.');
      return;
    }
    if (!orderForm.customer.trim()) {
      setFormError('Vui lòng chọn khách hàng từ danh mục.');
      return;
    }

    const products = orderProductLinesToPayload(orderForm.productLines, productOptions);
    if (products.length === 0) {
      setFormError('Vui lòng thêm ít nhất một sản phẩm.');
      return;
    }

    for (const product of products) {
      if (!product.ma_sp && !product.ten_sp) {
        setFormError('Mỗi dòng sản phẩm cần có mã SP hoặc tên SP.');
        return;
      }
      if (!product.so_luong || product.so_luong <= 0) {
        setFormError(`Số lượng phải lớn hơn 0 cho sản phẩm ${product.ma_sp || product.ten_sp}.`);
        return;
      }
    }

    const payload = {
      orderCode: orderForm.orderCode.trim(),
      orderType: orderForm.orderType,
      staffName: orderForm.staffName,
      customer: orderForm.customer,
      products,
      note: orderForm.note,
      status: orderForm.status,
      createdAt: orderForm.createdAt,
      deliveryDate: orderForm.deliveryDate
    };

    setIsSavingOrder(true);
    setFormError('');

    try {
      const isEdit = formMode === 'edit' && editingId;
      const res = await fetch(isEdit ? `/api/don-hang/${editingId}` : '/api/don-hang', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || (isEdit ? 'Không thể cập nhật đơn hàng.' : 'Không thể thêm đơn hàng mới.'));
      }

      orderForm.productLines.forEach(line => {
        if (line.unit.trim()) saveUnitSuggestion(line.unit.trim());
      });

      closeForm();
      setActionMessage(typeof data.warning === 'string' && data.warning ? data.warning : isEdit ? 'Đã cập nhật đơn hàng.' : 'Đã thêm đơn hàng mới.');
      if (!upsertOrderLocal((data as { order?: unknown }).order)) await loadOrders();
    } catch (error: any) {
      setFormError(error.message || 'Không thể lưu đơn hàng.');
    } finally {
      setIsSavingOrder(false);
    }
  };

  const handleDeleteOrder = async (order: OrderRow) => {
    if (!order.id) {
      setOrdersError('Không tìm thấy ID để xóa.');
      return;
    }
    if (isDayLocked(order)) {
      setActionMessage('Ngày giao hàng của đơn này đã chốt, không thể xóa.');
      return;
    }

    if (!window.confirm(`Bạn có chắc muốn xóa đơn "${order.orderCode || order.productCode}"?`)) return;

    setDeletingOrderId(order.id);
    setActionMessage('');

    try {
      const res = await fetch(`/api/don-hang/${order.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || 'Không thể xóa đơn hàng.');
      }

      if (viewingOrder?.id === order.id) setViewingOrder(null);
      setActionMessage('Đã xóa đơn hàng.');
      setOrders(prev => prev.filter(o => o.id !== order.id));
    } catch (error: any) {
      setOrdersError(error.message || 'Không thể xóa đơn hàng.');
    } finally {
      setDeletingOrderId(null);
    }
  };

  const orderTypeOptions = useMemo(() => {
    const types = orders
      .map(order => order.orderType)
      .filter((type): type is string => type !== '-' && type.length > 0);
    return [...new Set(types)].sort((a, b) => String(a).localeCompare(String(b), 'vi'));
  }, [orders]);
  const searchTokens = useMemo(() => tokenizeSearchQuery(searchText), [searchText]);

  /** Trường của 1 dòng sản phẩm — mã khớp nặng hơn tên để xếp hạng đúng. */
  const buildLineSearchFields = (line: { productCode?: string; productName?: string }) => {
    const catalog = findOrderProductByCode(productCatalog, line.productCode || '');
    return [
      { value: line.productCode || '', weight: 3, kind: 'code' as const },
      { value: catalog?.code || '', weight: 3, kind: 'code' as const },
      { value: catalog?.newCode || '', weight: 3, kind: 'code' as const },
      { value: line.productName || '', weight: 2, kind: 'name' as const },
      { value: catalog?.name || '', weight: 2, kind: 'name' as const }
    ].filter(field => field.value.trim());
  };

  const lineMatchesSearch = (line: { productCode?: string; productName?: string }) => {
    if (searchTokens.length === 0) return false;
    return matchSearchTokens(searchTokens, [{ fields: buildLineSearchFields(line) }]).matched;
  };

  const filteredOrders = useMemo(() => {
    const queryActive = searchTokens.length > 0;
    const scored: Array<{ order: (typeof orders)[number]; score: number }> = [];

    for (const order of orders) {
      const matchesType = selectedType === 'all' || order.orderType === selectedType;
      const matchesGroup =
        selectedGroup === 'all' || order.products.some(line => productGroupOf(line.productCode) === selectedGroup);
      const orderDate = order.orderDate || order.createdAt.slice(0, 10);
      const matchesDateFrom = !dateFrom || Boolean(orderDate && orderDate >= dateFrom);
      const matchesDateTo = !dateTo || Boolean(orderDate && orderDate <= dateTo);
      if (!matchesType || !matchesGroup || !matchesDateFrom || !matchesDateTo) continue;
      if (!queryActive) {
        scored.push({ order, score: 0 });
        continue;
      }

      const productLines = getOrderProductLines(order);
      // Mỗi dòng sản phẩm là 1 nhóm riêng → mọi từ khoá phải khớp TRONG CÙNG 1 dòng,
      // tránh trường hợp đơn có "BB453" dòng 1 và "6.28kg" dòng 2 vẫn bị coi là khớp.
      const lineGroups = productLines.map(line => ({ fields: buildLineSearchFields(line) }));
      // Thông tin cấp đơn (mã đơn, khách, nhân viên, ghi chú, tổng SL) cũng là 1 nhóm.
      const headerGroup = {
        fields: [
          { value: order.orderCode || '', weight: 3, kind: 'code' as const },
          { value: order.customer || '', weight: 2, kind: 'name' as const },
          { value: order.staffName || '', weight: 1, kind: 'name' as const },
          { value: order.orderType && order.orderType !== '-' ? order.orderType : '', weight: 1, kind: 'name' as const },
          { value: order.status && order.status !== '-' ? order.status : '', weight: 1, kind: 'name' as const },
          { value: order.note || '', weight: 1, kind: 'name' as const },
          { value: formatOrderProductsSummary(productLines), weight: 1, kind: 'name' as const }
        ].filter(field => field.value.trim())
      };

      const lineResult = matchSearchTokens(searchTokens, lineGroups);
      const headerResult = matchSearchTokens(searchTokens, [headerGroup]);
      if (!lineResult.matched && !headerResult.matched) continue;

      scored.push({
        order,
        score: Math.max(lineResult.score, headerResult.score)
      });
    }

    if (!queryActive) return scored.map(item => item.order);
    // Giữ nguyên thứ tự gốc khi điểm bằng nhau; điểm cao (mã khớp khít) lên trước.
    return scored
      .map((item, index) => ({ ...item, index }))
      .sort((a, b) => b.score - a.score || a.index - b.index)
      .map(item => item.order);
  }, [dateFrom, dateTo, orders, searchTokens, productCatalog, selectedType, selectedGroup]);

  const hasActiveFilters = selectedType !== 'all' || selectedGroup !== 'all' || Boolean(searchText) || Boolean(dateFrom) || Boolean(dateTo);

  const resetFilters = () => {
    setSelectedType('all');
    setSelectedGroup('all');
    setSearchText('');
    setDateFrom('');
    setDateTo('');
  };

  const customerCount = new Set(orders.map(order => order.customer).filter(customer => customer && customer !== '-')).size;
  const totalQuantity = orders.reduce((sum, order) => {
    const value = Number(order.quantity);
    return Number.isFinite(value) ? sum + value : sum;
  }, 0);

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white">
      {formMode && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/40 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="flex max-h-[92dvh] w-full max-w-6xl flex-col overflow-hidden rounded-t-2xl border border-zinc-200 bg-white shadow-2xl sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3 shrink-0">
              <div>
                <h3 className="text-sm font-black uppercase tracking-wider text-zinc-950">
                  {formMode === 'edit' ? 'Sửa đơn hàng' : 'Thêm đơn hàng mới'}
                </h3>
              </div>
              <button
                type="button"
                onClick={closeForm}
                className="h-9 rounded-lg border border-zinc-200 px-3 text-xs font-bold text-zinc-600 transition hover:bg-zinc-50"
              >
                Đóng
              </button>
            </div>
            {(formError || lookupError) && (
              <div className="mx-4 mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-semibold leading-5 text-rose-700">
                {formError || lookupError}
              </div>
            )}
            <div className="min-h-0 flex-1 overflow-y-auto">
              <div className="grid grid-cols-2 gap-3 p-4">
              <label className="space-y-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Mã đơn *</span>
                <input
                  value={orderForm.orderCode}
                  onChange={e => setOrderForm(prev => ({ ...prev, orderCode: e.target.value }))}
                  className={orderFieldClass}
                  placeholder="DH001"
                />
                {formMode === 'add' ? (
                  <p className="text-[11px] font-semibold text-zinc-400">Mã tự tăng theo thứ tự DH001, DH002, DH003...</p>
                ) : null}
              </label>
              <label className="space-y-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Ngày tạo *</span>
                <input
                  type="date"
                  value={orderForm.createdAt}
                  onChange={e => setOrderForm(prev => ({ ...prev, createdAt: e.target.value }))}
                  className={orderFieldClass}
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Ngày giao hàng</span>
                <input
                  type="date"
                  value={orderForm.deliveryDate}
                  onChange={e => setOrderForm(prev => ({ ...prev, deliveryDate: e.target.value }))}
                  className={orderFieldClass}
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Loại đơn</span>
                <SearchableSelect
                  value={orderForm.orderType}
                  onChange={orderType => setOrderForm(prev => ({ ...prev, orderType }))}
                  options={[...ORDER_TYPE_OPTIONS]}
                  placeholder="Gõ để tìm loại đơn"
                  getLabel={item => String(item)}
                  getValue={item => String(item)}
                  allowEmpty={false}
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Trạng thái</span>
                {formMode === 'add' ? (
                  <input
                    value={ORDER_STATUS_DEFAULT}
                    readOnly
                    className={`${orderFieldClass} bg-amber-50 font-black text-amber-800`}
                  />
                ) : (
                  <SearchableSelect
                    value={orderForm.status}
                    onChange={status => setOrderForm(prev => ({ ...prev, status }))}
                    options={[...ORDER_STATUS_OPTIONS]}
                    placeholder="Gõ để tìm trạng thái"
                    getLabel={item => String(item)}
                    getValue={item => String(item)}
                    allowEmpty={false}
                  />
                )}
              </label>
              <label className="space-y-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Nhân viên</span>
                <SearchableSelect
                  value={orderForm.staffName}
                  onChange={staffName => setOrderForm(prev => ({ ...prev, staffName }))}
                  options={staffOptions}
                  placeholder="Chọn hoặc nhập tên nhân viên"
                  searchPlaceholder="Tìm / nhập nhân viên..."
                  isLoading={isLoadingLookups}
                  allowCustomValue
                  getValue={item => (item as StaffOption).name}
                  getLabel={item => (item as StaffOption).name}
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Khách hàng *</span>
                <SearchableSelect
                  value={customerSelectValue}
                  onChange={key => {
                    const picked = customerOptions.find(o => customerKey(o) === key);
                    setPickedCustomer(picked ?? null);
                    setOrderForm(prev => ({ ...prev, customer: picked ? picked.name : key }));
                  }}
                  options={customerOptions}
                  placeholder="Gõ mã hoặc tên khách hàng"
                  isLoading={isLoadingLookups}
                  getValue={item => customerKey(item as CustomerOption)}
                  getLabel={item => {
                    const customer = item as CustomerOption;
                    return customer.code ? `${customer.code} · ${customer.name}` : customer.name;
                  }}
                />
                {!isLoadingLookups && customerOptions.length === 0 ? (
                  <span className="block text-[11px] font-semibold text-amber-700">
                    Chưa có khách hàng trong danh mục /khach-hang.
                  </span>
                ) : null}
              </label>

              <label className="col-span-2 space-y-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Ghi chú</span>
                <textarea
                  value={orderForm.note}
                  onChange={e => setOrderForm(prev => ({ ...prev, note: e.target.value }))}
                  className={`${orderFieldClass} min-h-24 resize-y py-2.5`}
                  placeholder="Nhập ghi chú cho đơn hàng"
                />
              </label>

              <RepeatableLinesBlock
                className="col-span-2"
                title="Sản phẩm"
                required
                showColumnHeaders
                gridTemplateClass={orderProductGridClass}
                onAdd={() =>
                  setOrderForm(prev => ({
                    ...prev,
                    productLines: [...prev.productLines, newOrderProductFormLine()]
                  }))
                }
                addButtonClassName="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-extrabold text-emerald-800 transition hover:bg-emerald-100"
                columns={[
                  { key: 'code', label: 'Mã SP', required: true },
                  { key: 'name', label: 'Tên SP' },
                  { key: 'unit', label: 'ĐVT' },
                  { key: 'qty', label: 'SL', required: true },
                  { key: 'note', label: 'Ghi chú' },
                  { key: 'stock', label: 'Còn trong kho' },
                  { key: 'actions', label: '' }
                ]}
              >
                {orderForm.productLines.map(line => {
                  const matchedLineProduct = findOrderProductByCode(productOptions, line.productCode);
                  const stockCode = matchedLineProduct?.code || line.productCode.trim();
                  return (
                    <RepeatableLineRow
                      key={line.key}
                      gridTemplateClass={orderProductGridClass}
                      className="!items-start"
                    >
                      <div className="col-span-2 min-w-0 md:col-span-1">
                        <SearchableSelect
                          value={line.productCode}
                          onChange={productCode => pickOrderProduct(line.key, productCode)}
                          options={productOptions}
                          placeholder="Gõ để tìm mã / tên SP"
                          isLoading={isLoadingLookups}
                          inputClassName={orderFieldClass}
                          openUpward
                          dropdownMinWidth={420}
                          displaySelectedAsValue
                          getValue={item => (item as OrderProductOption).code}
                          getSearchText={item => {
                            const product = item as OrderProductOption;
                            return `${product.code} ${product.newCode} ${product.name}`;
                          }}
                          getLabel={item => {
                            const product = item as OrderProductOption;
                            return `${product.code} · ${product.name}`;
                          }}
                          resolveSelectedItem={(options, value) =>
                            findOrderProductByCode(options as OrderProductOption[], value)
                          }
                        />
                      </div>
                      <div className="col-span-2 min-w-0 md:col-span-1">
                        <textarea
                          value={matchedLineProduct ? matchedLineProduct.name : line.productName}
                          readOnly={Boolean(matchedLineProduct)}
                          rows={2}
                          onChange={e => updateProductLine(line.key, { productName: e.target.value })}
                          className={`${orderFieldClass} h-auto min-h-11 resize-y py-2.5 leading-snug ${matchedLineProduct ? 'bg-zinc-50 text-zinc-800' : 'bg-white'}`}
                          placeholder={matchedLineProduct ? '' : 'Tự động theo mã SP'}
                          title={matchedLineProduct ? matchedLineProduct.name : line.productName}
                        />
                      </div>
                      <div className="col-span-1 min-w-0">
                        <input
                          list="order-unit-suggestions"
                          value={line.unit}
                          onChange={e => updateProductLine(line.key, { unit: e.target.value })}
                          onBlur={e => {
                            const trimmed = e.target.value.trim();
                            if (trimmed) saveUnitSuggestion(trimmed);
                          }}
                          className={`${orderFieldClass} bg-white`}
                          placeholder="ĐVT"
                        />
                      </div>
                      <div className="col-span-1 min-w-0">
                        <input
                          type="number"
                          value={line.quantity}
                          onChange={e => updateProductLine(line.key, { quantity: e.target.value })}
                          className={`${orderFieldClass} bg-white`}
                          placeholder="0"
                        />
                      </div>
                      <div className="col-span-2 min-w-0 md:col-span-1">
                        <input
                          value={line.note}
                          onChange={e => updateProductLine(line.key, { note: e.target.value })}
                          className={`${orderFieldClass} bg-white`}
                          placeholder="Ghi chú dòng"
                        />
                      </div>
                      <div className="col-span-1 min-w-0">
                        <div
                          className={`${orderFieldClass} flex items-center bg-zinc-50 text-zinc-700`}
                          title={stockErrorByProduct[stockCode] ? 'Không thể cập nhật tồn kho hiện tại.' : undefined}
                        >
                          {stockByProduct[stockCode] !== undefined
                            ? stockByProduct[stockCode].toLocaleString('vi-VN')
                            : loadingStockByProduct[stockCode]
                              ? 'Đang tải…'
                              : stockErrorByProduct[stockCode]
                                ? 'Lỗi tải'
                                : '—'}
                        </div>
                      </div>
                      {orderForm.productLines.length > 1 ? (
                        <button
                          type="button"
                          onClick={() =>
                            setOrderForm(prev => ({
                              ...prev,
                              productLines: prev.productLines.filter(item => item.key !== line.key)
                            }))
                          }
                          title="Xóa dòng"
                          className="col-span-2 flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-rose-200 text-rose-600 transition hover:bg-rose-50 md:col-span-1 md:h-10 md:w-10"
                        >
                          <Trash2 className="h-4 w-4" />
                          <span className="text-xs font-bold md:hidden">Xóa dòng này</span>
                        </button>
                      ) : null}
                    </RepeatableLineRow>
                  );
                })}
              </RepeatableLinesBlock>

              <datalist id="order-unit-suggestions">
                {unitSuggestions.map(unit => (
                  <option key={unit} value={unit} />
                ))}
              </datalist>
              </div>
            </div>
            <div className="flex shrink-0 items-center justify-end gap-2 border-t border-zinc-200 bg-zinc-50 px-4 py-3">
              <button
                type="button"
                onClick={closeForm}
                className="h-10 rounded-lg border border-zinc-200 bg-white px-4 text-xs font-bold text-zinc-600 transition hover:bg-zinc-50"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleSaveOrder}
                disabled={isSavingOrder}
                className="flex h-10 items-center gap-1.5 rounded-lg bg-[#ef1b2d] px-4 text-xs font-extrabold text-white transition hover:bg-[#b30d1c] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSavingOrder ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                {isSavingOrder ? 'Đang lưu...' : formMode === 'edit' ? 'Cập nhật' : 'Lưu đơn'}
              </button>
            </div>
          </div>
        </div>
      )}

      {viewingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4 backdrop-blur-sm">
          <div className="max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-zinc-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
              <div>
                <h3 className="text-sm font-black uppercase tracking-wider text-zinc-950">Chi tiết đơn hàng</h3>
                <p className="mt-0.5 text-xs font-semibold text-zinc-500">{viewingOrder.orderCode}</p>
              </div>
              <button type="button" onClick={() => setViewingOrder(null)} className="h-9 rounded-lg border border-zinc-200 px-3 text-xs font-bold text-zinc-600 transition hover:bg-zinc-50">
                Đóng
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 p-4 text-sm">
              {[
                ['Mã đơn', viewingOrder.orderCode],
                ['Ngày tạo', formatOrderCreatedAt(viewingOrder.createdAt)],
                ['Ngày giao hàng', formatOrderCreatedAt(viewingOrder.deliveryDate || '')],
                ['Loại đơn', viewingOrder.orderType],
                ['Trạng thái', viewingOrder.status],
                ['Nhân viên', viewingOrder.staffName],
                ['Khách hàng', viewingOrder.customer],
                ['Ghi chú', viewingOrder.note || '-']
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl border border-zinc-100 bg-zinc-50 px-3 py-2.5">
                  <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400">{label}</p>
                  <p className="mt-1 font-bold text-zinc-900">{value || '-'}</p>
                </div>
              ))}
              <div className="col-span-2 rounded-xl border border-zinc-100 bg-zinc-50 px-3 py-2.5">
                <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400">Sản phẩm</p>
                <div className="mt-2 space-y-2">
                  {getOrderProductLines(viewingOrder).map(line => (
                    <div key={`${line.productCode}-${line.quantity}`} className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm">
                      <p className="font-bold text-zinc-900">{line.productCode || '-'} · {line.productName || '-'}</p>
                      <p className="mt-0.5 text-zinc-600">
                        SL: {line.quantity || '-'}
                        {line.unit && line.unit !== '-' ? ` ${line.unit}` : ''}
                      </p>
                      {line.note ? (
                        <p className="mt-0.5 text-xs font-semibold text-zinc-500">Ghi chú: {line.note}</p>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-zinc-200 bg-zinc-50 px-4 py-3">
              <button
                type="button"
                onClick={() => handlePrintOrder(viewingOrder)}
                className="flex h-10 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 text-xs font-extrabold text-emerald-800 transition hover:bg-emerald-100"
              >
                <Printer className="h-4 w-4" />
                In phiếu
              </button>
              {canEdit && !viewingOrder.daIn && !isDayConfirmed(viewingOrder) ? (
                <button type="button" onClick={() => openEditForm(viewingOrder)} className="flex h-10 items-center gap-1.5 rounded-lg border border-[#ef1b2d]/20 bg-red-50 px-4 text-xs font-extrabold text-[#ef1b2d] transition hover:bg-red-100">
                  <Pencil className="h-4 w-4" />
                  Sửa
                </button>
              ) : null}
              {canDelete && !isDayLocked(viewingOrder) ? (
                <button
                  type="button"
                  onClick={() => handleDeleteOrder(viewingOrder)}
                  disabled={deletingOrderId === viewingOrder.id}
                  className="flex h-10 items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-4 text-xs font-extrabold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {deletingOrderId === viewingOrder.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                  Xóa
                </button>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {printOrder
        ? createPortal(<OrderPrintSheet order={printOrder} />, document.body)
        : null}

      <div className="min-h-0 flex-1 space-y-3 overflow-auto p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 text-[11px] font-bold text-zinc-500">
            <span>{orders.length} đơn</span>
            <span>{customerCount} KH</span>
            <span>SL {formatNumber(totalQuantity)}</span>
          </div>

          {canCreate ? (
            <button
              type="button"
              onClick={openAddForm}
              className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#ef1b2d] px-3 text-xs font-extrabold text-white transition hover:bg-[#b30d1c]"
            >
              <Plus className="h-4 w-4" />
              Thêm mới
            </button>
          ) : null}
        </div>

        <TableToolbar
          isLoading={isLoadingOrders}
          hasActiveFilters={hasActiveFilters}
          onResetFilters={resetFilters}
          loadError={ordersError}
          actionMessage={actionMessage}
        >
          <div className="w-full min-w-0 lg:flex-1">
            <TableSearchInput
            value={searchText}
            onChange={setSearchText}
            placeholder="Tìm mã đơn, khách hàng, mã SP, tên SP..."
            disabled={isLoadingOrders}
          />
          </div>

          <div className="w-full min-w-0 sm:w-auto">
            <TableDateFilter label="Từ ngày" value={dateFrom} onChange={setDateFrom} />
          </div>

          <div className="w-full min-w-0 sm:w-auto">
            <TableDateFilter label="Đến ngày" value={dateTo} onChange={setDateTo} />
          </div>

          <div className="w-full min-w-0 sm:w-auto">
            <FilterCombobox
            label="Loại đơn"
            options={orderTypeOptions}
            value={selectedType}
            onChange={setSelectedType}
            compact
            searchable={false}
            className="w-full sm:w-auto"
            buttonClassName="w-full justify-between sm:w-auto"
            matchButtonWidth
          />
          </div>

          <div className="w-full min-w-0 sm:w-auto">
            <FilterCombobox
              label="Nhóm hàng"
              options={[...PRODUCT_GROUP_OPTIONS]}
              value={selectedGroup}
              onChange={setSelectedGroup}
              allLabel="Nhóm hàng"
              compact
              searchable={false}
              className="w-full sm:w-auto"
              buttonClassName="w-full justify-between sm:w-auto"
              matchButtonWidth
            />
          </div>
        </TableToolbar>

        <TableShell
          minWidthClassName="min-w-[1300px]"
        >
          <TableHead>
            <TableHeadCell>Mã đơn</TableHeadCell>
            <TableHeadCell className="whitespace-nowrap">Ngày tạo</TableHeadCell>
            <TableHeadCell className="whitespace-nowrap">Ngày giao hàng</TableHeadCell>
            <TableHeadCell className="w-24 min-w-24 whitespace-nowrap">Loại đơn</TableHeadCell>
            <TableHeadCell>Trạng thái</TableHeadCell>
            <TableHeadCell>Nhân viên</TableHeadCell>
            <TableHeadCell>Khách hàng</TableHeadCell>
            <TableHeadCell className="min-w-[520px]">
              <div className="grid grid-cols-[minmax(72px,0.8fr)_minmax(100px,1.2fr)_56px_48px_minmax(80px,1fr)] gap-2">
                <span>Mã SP</span>
                <span>Tên sản phẩm</span>
                <span className="text-right">SL</span>
                <span>ĐVT</span>
                <span>Ghi chú</span>
              </div>
            </TableHeadCell>
            <TableHeadCell>Ghi chú</TableHeadCell>
            <TableHeadCell className="w-28" align="center">Thao tác</TableHeadCell>
          </TableHead>
          <TableBody>
            {filteredOrders.map(order => (
              <React.Fragment key={order.id}>
                <TableRow>
                  <td className="px-3 py-2.5 align-top font-black">
                    <button
                      type="button"
                      onClick={() => openOrderDetail(order)}
                      className="text-left text-[#ef1b2d] transition hover:text-[#b30d1c]"
                    >
                      {order.orderCode || '-'}
                    </button>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 align-top font-mono text-xs font-semibold text-zinc-600">
                    {formatOrderCreatedAt(order.createdAt)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 align-top font-mono text-xs font-semibold text-zinc-600">
                    {formatOrderCreatedAt(order.deliveryDate || '')}
                  </td>
                  <td className="w-24 min-w-24 whitespace-nowrap px-3 py-2.5 align-top">
                    <StatusBadge label={order.orderType} color="rose" />
                  </td>
                  <td className="px-3 py-2.5 align-top">
                    <StatusBadge label={order.status} color="amber" />
                  </td>
                  <td className="px-3 py-2.5 align-top font-semibold text-zinc-700">{order.staffName}</td>
                  <td className="px-3 py-2.5 align-top font-bold text-zinc-800">{order.customer}</td>
                  <td className="px-3 py-2.5 align-top">
                    <div className="divide-y divide-zinc-100">
                      {getOrderProductLines(order).map((line, index) => {
                        const lineMatches = lineMatchesSearch(line);
                        return (
                        <div
                          key={`${order.id}-${line.productCode}-${line.productName}-${index}`}
                          className={`grid grid-cols-[minmax(72px,0.8fr)_minmax(100px,1.2fr)_56px_48px_minmax(80px,1fr)] gap-2 py-1.5 text-xs font-semibold text-zinc-700 first:pt-0 last:pb-0 ${
                            searchTokens.length === 0
                              ? ''
                              : lineMatches
                                ? 'rounded bg-amber-100/70'
                                : 'opacity-40'
                          }`}
                        >
                          <span className="font-black text-zinc-950">{line.productCode || '-'}</span>
                          <span className="text-zinc-800">{line.productName || '-'}</span>
                          <span className="text-right font-mono font-bold text-zinc-900">{line.quantity || '-'}</span>
                          <span className="font-bold text-zinc-600">{line.unit || '-'}</span>
                          <span className="text-zinc-500">{line.note || '-'}</span>
                        </div>
                        );
                      })}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 align-top font-semibold text-zinc-500">{order.note || '-'}</td>
                  <td className="px-3 py-2.5 align-top">
                    <RowActionsMenu label={`Thao tác ${order.orderCode || 'đơn hàng'}`}>
                    <div className="flex items-center justify-center gap-1">
                      <button
                        type="button"
                        onClick={() => handlePrintOrder(order)}
                        title="In phiếu"
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-emerald-700 transition hover:bg-emerald-50"
                      >
                        <Printer className="h-4 w-4" />
                      </button>
                      {canEdit && !order.daIn && !isDayConfirmed(order) ? (
                        <button
                          type="button"
                          onClick={() => openEditForm(order)}
                          title="Sửa"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-[#ef1b2d] transition hover:bg-red-50"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      ) : null}
                      {canDelete && !isDayLocked(order) ? (
                        <button
                          type="button"
                          onClick={() => handleDeleteOrder(order)}
                          disabled={deletingOrderId === order.id}
                          title="Xóa"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {deletingOrderId === order.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Trash2 className="h-4 w-4" />
                          )}
                        </button>
                      ) : null}
                    </div>
                    </RowActionsMenu>
                  </td>
                </TableRow>
              </React.Fragment>
            ))}

            {!isLoadingOrders && filteredOrders.length === 0 && (
              <TableEmptyRow colSpan={9}>
                Bảng don_hang chưa có dữ liệu hoặc không có đơn phù hợp bộ lọc.
              </TableEmptyRow>
            )}
          </TableBody>
        </TableShell>
      </div>
    </div>
  );
}

export { formatTimeCell } from '../_shared/recordHelpers';
