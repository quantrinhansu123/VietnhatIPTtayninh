import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import QRCode from 'qrcode';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Boxes,
  ChevronDown,
  ClipboardCheck,
  Eye,
  Factory,
  FileDown,
  FilePlus2,
  History,
  ImagePlus,
  Loader2,
  Package,
  Pencil,
  Plus,
  Printer,
  QrCode,
  Recycle,
  RefreshCw,
  Save,
  ScanBarcode,
  Search,
  Scale,
  TriangleAlert,
  Trash2,
  Wrench,
  X
} from 'lucide-react';
import { formatNumber, formatMoney, formatPercent, parseMoneyInput, parsePercentInput, sanitizeMoneyInput } from '../../utils';
import { compareShippingCodes } from '../../utils/shippingCode';
import { machineSlipCodeToken, warehouseSlipCodeGroupPrefix } from '../../utils/warehouseSlipCode';
import { formatFractionalQty, formatRollQty, parseRollQty, rollQtyAtLeast, rollQtyExceeds } from '../../utils/rollFraction';
import {
  DEFAULT_WAREHOUSE_OUTBOUND_ACCOUNTING,
  downloadWarehouseOutboundAccountingExcel,
  type WarehouseOutboundAccountingDefaults,
  type WarehouseOutboundAccountingLine
} from '../../utils/warehouseOutboundAccountingExcel';
import {
  DEFAULT_WAREHOUSE_INBOUND_ACCOUNTING,
  downloadWarehouseInboundAccountingExcel,
  type WarehouseInboundAccountingDefaults,
  type WarehouseInboundAccountingLine
} from '../../utils/warehouseInboundAccountingExcel';
import { useTabAccess } from '../../app/useTabAccess';
import type { AuthUser } from '../../app/authUser';
import { BackButton } from '../../components/layout/NavButtons';
import { SearchableSelect } from '../../components/shared/SearchableSelect';
import ProductQrScanner from '../../components/ProductQrScanner';
import {
  FilterCombobox,
  TableSearchInput,
  TableDateFilter,
  TableShell,
  TableHead,
  TableHeadCell,
  TableBody,
  TableRow,
  TableEmptyRow,
  RowActionsMenu,
  StatusBadge
} from '../../components/shared/table';
import { pickText, fileToDataUrl, fileToOptimizedImageDataUrl, uploadImage } from '../_shared/recordHelpers';
import { CAMERA_IMAGE_INPUT_PROPS } from '../../utils/cameraCapture';
import WeighingImagePreviewModal, {
  WeighingImageThumbnail,
  type WeighingPreviewImage
} from '../../components/WeighingImagePreviewModal';
import { ReconciliationPanel } from './ReconciliationPanel';
import { printWarehouseDailyReport, type DailyReportSlip } from './dailyReportPrint';
import WarehouseSlipPrintModal, {
  mergeWarehousePrintLines,
  mergeWarehousePrintSlips,
  type WarehouseSlipPrintData
} from '../../components/WarehouseSlipPrintModal';
import ProductQrPrintModal, { type ProductQrPrintLabel } from '../../components/ProductQrPrintModal';
import {
  STORAGE_WAREHOUSE_SLIP_DRAFT_KEY
} from '../_shared/storageKeys';
import { getProductionShiftOptions, normalizeShiftSettings, shiftNamesMatch } from '../../utils/shiftSettings';
import { findProductByCode, normalizeProducts } from '../san-pham';
import { normalizeProductCodeKey } from '../san-pham/types';
import {
  buildProductionOrderMaterialProposal,
  buildProductionOrderMaterialProposalFromActualWeighing,
  loadProductionOrderProductCatalog
} from '../ke-hoach-san-xuat';
import { normalizeMaterialsInventory } from '../kho-nvl';
import { normalizeShippingOrders, type ShippingOrder } from '../lenh-xuat-hang';
import {
  composeReasonWithProductionOrderCodes,
  extractLinkedProductionOrderCodes,
  stripProductionOrderCodesFromReason,
  type ShiftSummaryWarehouseMovement
} from '../../utils/controlBoardShiftSummary';
import {
  canTuDongShiftMatches,
  parseCanTuDongQrProductCode,
  resolveCanTuDongMachine,
  resolveTrongLuongNhuaKg,
  type CanTuDongWeightRow
} from '../../utils/canTuDongWeights';
import { readApiErrorMessage, showAppToast, showSaveFailure } from '../../lib/appToast';
import type { MaterialOption } from '../san-pham/types';
import {
  convertWarehouseQuantityToKg,
  findMaterialTongKgPerUnit,
  formatWarehouseWeightKg,
  isWarehouseKgUnit as isWarehouseWeightKgUnit,
  mapMaterialToWeightCatalogItem,
  mapProductToWeightCatalogItem,
  type WarehouseWeightCatalogItem
} from '../../utils/warehouseWeight';
import { isCuonUnit } from '../../utils/controlBoardShiftSummary';

export type WarehouseSlipType = 'nhap' | 'xuat';
export type WarehouseKind =
  | 'nvl'
  | 'san_pham'
  | 'tai_che'
  | 'hang_hong'
  | 'hang_hoa'
  | 'cong_cu_dung_cu'
  | 'gia_cong';

function canEditWarehouseHistorySlip(
  slipType: WarehouseSlipType,
  warehouseKind: WarehouseKind,
  daIn = false
) {
  return !daIn && (slipType === 'nhap' || warehouseKind === 'nvl' || warehouseKind === 'hang_hong');
}

const WAREHOUSE_HISTORY_TABS = [
  ['nvl', 'Kho NVL', Boxes],
  ['san_pham', 'Kho thành phẩm', Package],
  ['hang_hong', 'Kho hàng hỏng', TriangleAlert],
  ['hang_hoa', 'Kho hàng hóa', Package],
  ['cong_cu_dung_cu', 'Kho công cụ dụng cụ', Wrench],
  ['gia_cong', 'Kho gia công', Factory],
  ['tai_che', 'Kho tái chế', Recycle]
] as const satisfies ReadonlyArray<readonly [WarehouseKind, string, React.ComponentType<{ className?: string }>]>;

type WarehouseHistoryOption = { name: string; kind: WarehouseKind };

const WAREHOUSE_HISTORY_SLIP_TYPE_TABS = [
  { key: 'xuat' as const, label: 'Xuất kho', hint: 'Phiếu xuất kho đã lưu', Icon: ArrowUpFromLine },
  { key: 'nhap' as const, label: 'Nhập kho', hint: 'Phiếu nhập kho đã lưu', Icon: ArrowDownToLine }
];

export interface WarehouseMovementRow {
  id: string;
  slipCode: string;
  status: 'chua_chot' | 'da_chot';
  slipType: WarehouseSlipType;
  warehouseKind: WarehouseKind;
  warehouseName: string;
  slipDate: string;
  shift: string;
  machine: string;
  itemCode: string;
  itemName: string;
  /** Mã QR đầy đủ của cuộn. Mã SP gốc nằm ở `itemCode`. */
  scannedCode?: string;
  unit: string;
  quantity: number;
  documentQuantity?: number;
  unitPrice: number;
  lineAmount: number;
  reason: string;
  note: string;
  lineNote?: string;
  createdBy: string;
  createdAt: string;
  slipCreatedAt?: string;
  sourceInboundLineId?: string;
  sourceInboundSlipCode?: string;
  damagedReportRowId?: string;
  acceptanceReportRowId?: string;
  treo?: boolean;
  actualWeightImageUrl?: string;
  actualWeightImagePublicId?: string;
  daIn?: boolean;
}

export interface WarehouseSlipLineDraft {
  key: string;
  code: string;
  name: string;
  unit: string;
  quantity: string;
  documentQuantity?: string;
  unitPrice: string;
  quotaQuantity?: string;
  suggestedQuantity?: string;
  /** Kg cho một đơn vị của dòng BOM, dùng khi kho NVL chưa có cột Tổng kg. */
  weightKgPerUnit?: number | null;
  lineNote?: string;
  sourceInboundLineId?: string;
  sourceInboundSlipCode?: string;
  damagedReportRowId?: string;
  /** ID dòng bao_cao_nghiem_thu nguồn (gợi ý nhập kho từ Báo cáo sản lượng). */
  acceptanceReportRowId?: string;
  actualWeightImageUrl?: string;
  actualWeightImagePublicId?: string;
  /** Dòng được tạo/cập nhật bằng quét mã, không cần chụp ảnh số cân. */
  isScanned?: boolean;
}

type WarehouseMachineOption = {
  id: string;
  code: string;
  name: string;
};

type WarehouseMachineSelectOption = WarehouseMachineOption & {
  label: string;
};

export type NvlInboundLotOption = {
  id: string;
  ma_phieu: string;
  ngay_phieu: string;
  ma_npl: string;
  ten_npl: string;
  don_vi: string;
  don_gia: number;
  so_luong_nhap: number;
  so_luong_da_xuat: number;
  so_luong_con: number;
};

export type WarehouseSlipPrefillDraft = {
  slipType: WarehouseSlipType;
  warehouseKind: WarehouseKind;
  warehouseName?: string;
  slipDate?: string;
  reason: string;
  note: string;
  createdBy: string;
  productionOrderRef?: string;
  machine?: string;
  shift?: string;
  recipient?: string;
  deliverer?: string;
  warehouseLocation?: string;
  editSlipCode?: string;
  actualWeightImageUrl?: string;
  actualWeightImagePublicId?: string;
  /** Thời điểm tạo draft (Date.now()) — dùng để bỏ qua draft cũ còn sót lại trong localStorage. */
  createdAt?: number;
  lines: Array<
    Pick<
      WarehouseSlipLineDraft,
      | 'code'
      | 'name'
      | 'unit'
      | 'quantity'
      | 'documentQuantity'
      | 'unitPrice'
      | 'quotaQuantity'
      | 'suggestedQuantity'
      | 'lineNote'
      | 'sourceInboundLineId'
      | 'sourceInboundSlipCode'
      | 'damagedReportRowId'
      | 'acceptanceReportRowId'
      | 'actualWeightImageUrl'
      | 'actualWeightImagePublicId'
      | 'isScanned'
    >
  >;
};

type SavedProductScanRow = {
  id: string | number;
  ma_sp: string;
  ma_sp_quet?: string | null;
  ten_sp?: string | null;
  don_vi?: string | null;
  so_luong?: number | null;
  created_at?: string | null;
};

/** Hàng không quét QR, nhập số lượng tay trên phiếu xuất: túi niêm phong, bao bì tấm, băng keo... (theo tên mặt hàng). */
function isManualQtyProductName(name: string): boolean {
  return /t[úu]i/i.test(name) || /(^|\s)t[ấa]m(\s|$)/i.test(name) || /b[ăa]ng\s*(keo|d[íi]nh)/i.test(name);
}

type SavedProductSummaryRow = {
  ma_sp: string;
  ten_sp: string;
  so_luong: number;
};

type OpenProductSlip = {
  ma_phieu: string;
  ngay?: string | null;
  nhan_su?: string | null;
  ghi_chu?: string | null;
  ca?: string | null;
  may?: string | null;
  status: 'chua_chot';
  created_at?: string | null;
};

/** Draft quá thời gian này (ms) coi như đã cũ/bỏ dở, không tự điền vào phiếu mới nữa. */
const WAREHOUSE_SLIP_DRAFT_MAX_AGE_MS = 5 * 60 * 1000;

export function buildWarehouseSlipDraftFromHistoryRows(
  rows: WarehouseMovementRow[],
  slipCode: string
): WarehouseSlipPrefillDraft | null {
  const header = rows[0];
  if (!header) return null;

  // Bỏ stub lịch sử (header không có mã NVL/SP) — không đưa vào form sửa.
  const detailRows = rows.filter(row => String(row.itemCode || '').trim());
  if (detailRows.length === 0) return null;

  const linkedOrderCodes = extractLinkedProductionOrderCodes(header.reason, header.note);
  const isProductInbound = header.slipType === 'nhap' && header.warehouseKind === 'san_pham';
  const productLines = new Map<string, { code: string; name: string; unit: string; quantity: number; weightedPrice: number }>();
  if (isProductInbound) {
    for (const row of detailRows) {
      const code = warehouseCodePrefix(String(row.itemCode || '').trim());
      const key = normalizeMaterialCodeKey(code);
      if (!key) continue;
      const quantity = Number(row.quantity) || 0;
      const line = productLines.get(key) || { code, name: '', unit: '', quantity: 0, weightedPrice: 0 };
      line.name ||= String(row.itemName || '').trim();
      line.unit ||= String(row.unit || '').trim();
      line.quantity += quantity;
      line.weightedPrice += (Number(row.unitPrice) || 0) * quantity;
      productLines.set(key, line);
    }
  }
  const draftLines = isProductInbound && productLines.size
    ? [...productLines.values()].map(line => ({
        code: line.code,
        name: line.name,
        unit: line.unit,
        quantity: formatNumber(line.quantity, 2),
        documentQuantity: '',
        unitPrice: line.quantity > 0 && line.weightedPrice > 0 ? String(line.weightedPrice / line.quantity) : ''
      }))
    : detailRows.map(row => ({
        code: row.itemCode,
        name: row.itemName,
        unit: row.unit,
        quantity: formatNumber(row.quantity, 2),
        documentQuantity:
          row.documentQuantity != null && Number.isFinite(row.documentQuantity)
            ? formatNumber(row.documentQuantity, 2)
            : '',
        unitPrice: row.unitPrice > 0 ? String(row.unitPrice) : '',
        lineNote: row.lineNote || '',
        sourceInboundLineId: row.sourceInboundLineId || '',
        sourceInboundSlipCode: row.sourceInboundSlipCode || '',
        damagedReportRowId: row.damagedReportRowId || '',
        acceptanceReportRowId: row.acceptanceReportRowId || '',
        actualWeightImageUrl: row.actualWeightImageUrl || '',
        actualWeightImagePublicId: row.actualWeightImagePublicId || ''
      }));

  if (draftLines.length === 0) return null;

  return {
    slipType: header.slipType,
    warehouseKind: header.warehouseKind,
    warehouseName: header.warehouseName,
    slipDate: header.slipDate,
    reason: stripProductionOrderCodesFromReason(header.reason || ''),
    note: header.note || '',
    createdBy: header.createdBy || '',
    productionOrderRef: formatWarehouseProductionOrderSelection(linkedOrderCodes),
    machine: header.machine || '',
    shift: header.shift || '',
    editSlipCode: slipCode,
    lines: draftLines
  };
}

const warehouseFieldClass =
  'h-9 w-full rounded-lg border border-zinc-200 px-2.5 text-xs font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10';

const warehouseLineFieldClass =
  'h-9 w-full rounded-md border border-zinc-200 px-2.5 text-xs font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10';

const warehouseLineHeaderClass =
  'px-0.5 text-[10px] font-semibold tracking-wide text-zinc-700 whitespace-nowrap';

// Mobile: Mã SP, Tên SP, Số lượng, Trọng lượng — min-w cố định để cuộn ngang thay vì bị bóp chữ.
const warehouseMobileLineColsClass =
  'min-w-[26rem] grid-cols-[minmax(5.5rem,1fr)_minmax(5.5rem,1.1fr)_minmax(3.5rem,0.65fr)_minmax(4rem,0.85fr)]';

// Cột Số lượng nằm ngay sau Tên NVL (ĐVT đẩy ra sau), thu nhỏ để gần tên.
const warehouseNhapLineGridClass =
  `grid ${warehouseMobileLineColsClass} items-center gap-1.5 border-b border-zinc-200/80 py-1.5 md:min-w-[50rem] md:grid-cols-[2.25rem_minmax(4.5rem,14rem)_minmax(7rem,18rem)_4rem_3.25rem_5.5rem_7rem_8rem_2rem]`;

const warehouseXuatLineGridClass =
  `grid ${warehouseMobileLineColsClass} items-center gap-1.5 border-b border-zinc-200/80 py-1.5 md:min-w-[56rem] md:grid-cols-[2.25rem_minmax(4.5rem,14rem)_minmax(7rem,18rem)_4rem_5.5rem_3.25rem_5.5rem_7rem_8rem_2rem]`;

const warehouseNhapHeaderGridClass =
  `mb-1 grid ${warehouseMobileLineColsClass} items-center gap-1.5 rounded-lg border border-zinc-200 bg-[#e8f0ed] px-2 py-2 md:min-w-[50rem] md:grid-cols-[2.25rem_minmax(4.5rem,14rem)_minmax(7rem,18rem)_4rem_3.25rem_5.5rem_7rem_8rem_2rem]`;

const warehouseXuatHeaderGridClass =
  `mb-1 grid ${warehouseMobileLineColsClass} items-center gap-1.5 rounded-lg border border-zinc-200 bg-[#e8f0ed] px-2 py-2 md:min-w-[56rem] md:grid-cols-[2.25rem_minmax(4.5rem,14rem)_minmax(7rem,18rem)_4rem_5.5rem_3.25rem_5.5rem_7rem_8rem_2rem]`;

const warehouseNhapFullMobileLineGridClass =
  'grid items-center gap-1.5 border-b border-zinc-200/80 py-1.5 min-w-[50rem] grid-cols-[2.25rem_minmax(4.5rem,14rem)_minmax(7rem,18rem)_4rem_3.25rem_5.5rem_7rem_8rem_2rem]';

const warehouseXuatFullMobileLineGridClass =
  'grid items-center gap-1.5 border-b border-zinc-200/80 py-1.5 min-w-[56rem] grid-cols-[2.25rem_minmax(4.5rem,14rem)_minmax(7rem,18rem)_4rem_5.5rem_3.25rem_5.5rem_7rem_8rem_2rem]';

const warehouseNhapFullMobileHeaderGridClass =
  'mb-1 grid items-center gap-1.5 rounded-lg border border-zinc-200 bg-[#e8f0ed] px-2 py-2 min-w-[50rem] grid-cols-[2.25rem_minmax(4.5rem,14rem)_minmax(7rem,18rem)_4rem_3.25rem_5.5rem_7rem_8rem_2rem]';

const warehouseXuatFullMobileHeaderGridClass =
  'mb-1 grid items-center gap-1.5 rounded-lg border border-zinc-200 bg-[#e8f0ed] px-2 py-2 min-w-[56rem] grid-cols-[2.25rem_minmax(4.5rem,14rem)_minmax(7rem,18rem)_4rem_5.5rem_3.25rem_5.5rem_7rem_8rem_2rem]';

// Xuất kho NVL: không có cột Giá / Thành tiền.
const warehouseNvlXuatCols = 'grid-cols-[2.25rem_minmax(4.5rem,14rem)_minmax(7rem,18rem)_4rem_5.5rem_3.25rem_5.5rem_2rem]';
const warehouseNvlXuatLineGridClass = `grid items-center gap-1.5 border-b border-zinc-200/80 py-1.5 min-w-[40rem] ${warehouseNvlXuatCols}`;
const warehouseNvlXuatHeaderGridClass = `mb-1 grid items-center gap-1.5 rounded-lg border border-zinc-200 bg-[#e8f0ed] px-2 py-2 min-w-[40rem] ${warehouseNvlXuatCols}`;

const warehouseDefaultLineMobileHiddenClass = 'hidden md:block';

export function parseWarehouseShiftSelection(value: string | string[] | undefined): string[] {
  if (Array.isArray(value)) {
    return value.map(item => item.trim()).filter(Boolean);
  }
  return String(value || '')
    .split(/[,;+]/)
    .map(item => item.trim())
    .filter(Boolean);
}

export function formatWarehouseShiftSelection(shifts: string[]): string {
  return shifts.join(', ');
}

/** ĐVT kg (không phân biệt hoa thường) → ưu tiên xếp đầu danh sách xuất kho. */
export function isWarehouseKgUnit(unit?: string | null) {
  return isWarehouseWeightKgUnit(String(unit || ''));
}

/** Xuất kho: ĐVT kg lên đầu, trong mỗi nhóm xếp khối lượng quy đổi giảm dần, rồi theo mã. */
export function sortWarehouseLinesKgFirst<T extends { unit?: string; code?: string; itemCode?: string }>(
  lines: T[],
  options?: { getWeightKg?: (line: T) => number | null }
): T[] {
  return [...lines].sort((a, b) => {
    const aKg = isWarehouseKgUnit(a.unit);
    const bKg = isWarehouseKgUnit(b.unit);
    if (aKg !== bKg) return aKg ? -1 : 1;

    if (options?.getWeightKg) {
      const aWeight = options.getWeightKg(a);
      const bWeight = options.getWeightKg(b);
      const aVal = aWeight !== null && Number.isFinite(aWeight) && aWeight > 0 ? aWeight : -1;
      const bVal = bWeight !== null && Number.isFinite(bWeight) && bWeight > 0 ? bWeight : -1;
      if (aVal !== bVal) return bVal - aVal;
    }

    const aCode = String(a.code || a.itemCode || '');
    const bCode = String(b.code || b.itemCode || '');
    return aCode.localeCompare(bCode, 'vi');
  });
}

export function toggleWarehouseShiftSelection(current: string[], shiftValue: string): string[] {
  return current.includes(shiftValue)
    ? current.filter(item => item !== shiftValue)
    : [...current, shiftValue];
}

export function parseWarehouseProductionOrderSelection(value: string | undefined | null): string[] {
  return String(value || '')
    .split(/[,;|/]+/)
    .map(item => item.trim())
    .filter(Boolean);
}

export function formatWarehouseProductionOrderSelection(codes: string[]): string {
  return codes.join(', ');
}

export function toggleWarehouseProductionOrderSelection(current: string[], orderCode: string): string[] {
  return current.includes(orderCode)
    ? current.filter(item => item !== orderCode)
    : [...current, orderCode];
}

export function warehouseSlipTypeLabel(type: WarehouseSlipType) {
  return type === 'nhap' ? 'Nhập kho' : 'Xuất kho';
}

function sumWarehouseRollQuantity(rows: Array<{ quantity: number; unit?: string }>): number {
  let total = 0;
  for (const row of rows) {
    const unit = String(row.unit || '').trim();
    if (!isCuonUnit(unit)) continue;
    const qty = Number(row.quantity);
    if (!Number.isFinite(qty) || qty <= 0) continue;
    total += qty;
  }
  return total;
}

/** Số cuộn lịch sử: kho thành phẩm hiện phần lẻ dạng phân số (2+1/3); kho khác giữ định dạng số cũ. */
function formatRollCountDisplay(value: number, finishedGoods: boolean): string {
  return (finishedGoods ? formatFractionalQty(Math.round(value * 10000) / 10000) : null) ?? formatNumber(value, Number.isInteger(value) ? 0 : 2);
}

function formatWarehouseRollTotal(total: number, finishedGoods = false): string {
  if (!(total > 0)) return '0 cuộn';
  const fractional = finishedGoods ? formatFractionalQty(Math.round(total * 10000) / 10000) : null;
  if (fractional) return `${fractional} cuộn`;
  const rounded = Math.round(total * 100) / 100;
  const digits = Number.isInteger(rounded) ? 0 : 2;
  return `${formatNumber(rounded, digits)} cuộn`;
}

function normalizeWarehouseNameKey(value?: string | null) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

export function isRecycleWarehouseName(value?: string | null) {
  const key = normalizeWarehouseNameKey(value);
  if (!key) return false;
  return key.includes('tai che') || key.includes('recycle') || key.includes('tai_che') || key.includes('tai-che');
}

/** Kho rác (chứa SP rác từ Báo cáo sản lượng). "trac" (trách) không tính. */
export function isTrashWarehouseName(value?: string | null) {
  const key = normalizeWarehouseNameKey(value);
  if (!key) return false;
  return key.includes('trash') || (key.includes('rac') && !key.includes('trac'));
}

export function isDamagedGoodsWarehouseName(value?: string | null) {
  const key = normalizeWarehouseNameKey(value);
  if (!key) return false;
  return key.includes('hang hong') || key.includes('hang_hong') || key.includes('hang-hong') || key.includes('damaged');
}

export function isGoodsWarehouseName(value?: string | null) {
  const key = normalizeWarehouseNameKey(value);
  return key.includes('hang hoa') || key.includes('hang_hoa') || key.includes('hang-hoa') || key.includes('goods');
}

export function isToolsWarehouseName(value?: string | null) {
  const key = normalizeWarehouseNameKey(value);
  return key.includes('cong cu dung cu') || key.includes('cong_cu_dung_cu') || key.includes('cong-cu-dung-cu') || key.includes('tools');
}

export function isProcessingWarehouseName(value?: string | null) {
  const key = normalizeWarehouseNameKey(value);
  return key.includes('gia cong') || key.includes('gia_cong') || key.includes('gia-cong') || key.includes('processing');
}

export function isFinishedGoodsWarehouseName(value?: string | null) {
  const key = normalizeWarehouseNameKey(value);
  if (!key) return false;
  return (
    key.includes('thanh pham') ||
    key.includes('san pham') ||
    key.includes('finished') ||
    key.includes('kho sp')
  );
}

/** Kho thành phẩm lỗi: nhập/xuất như kho thành phẩm nhưng xuất không cần Lệnh xuất hàng. */
export function isDefectiveFinishedGoodsWarehouseName(value?: string | null) {
  return normalizeWarehouseNameKey(value) === 'kho thanh pham loi';
}

/** Suy loại kho từ tên kho trong Quản lý kho. */
export function inferWarehouseKindFromName(value?: string | null): WarehouseKind {
  if (isFinishedGoodsWarehouseName(value)) return 'san_pham';
  if (isDamagedGoodsWarehouseName(value)) return 'hang_hong';
  if (isGoodsWarehouseName(value)) return 'hang_hoa';
  if (isToolsWarehouseName(value)) return 'cong_cu_dung_cu';
  if (isProcessingWarehouseName(value)) return 'gia_cong';
  if (isRecycleWarehouseName(value)) return 'tai_che';
  return 'nvl';
}

/**
 * Kho vật tư (NVL, tái chế, hàng hỏng, hàng hóa, công cụ dụng cụ, gia công) và Kho thành phẩm
 * do 2 người phụ trách khác nhau theo luồng nghiệp vụ → tách quyền Thêm/Sửa/Xóa theo loại kho.
 */
export function warehouseKindPermissionTab(kind: WarehouseKind): 'warehouse-slip-vat-tu' | 'warehouse-slip-thanh-pham' {
  return kind === 'san_pham' ? 'warehouse-slip-thanh-pham' : 'warehouse-slip-vat-tu';
}

/** Quyền Thêm/Sửa/Xóa của người phụ trách Vật tư và người phụ trách Thành phẩm. */
export function useWarehouseSlipAccess() {
  return {
    vatTu: useTabAccess('warehouse-slip-vat-tu'),
    thanhPham: useTabAccess('warehouse-slip-thanh-pham')
  };
}

/** Chọn bộ quyền tương ứng với loại kho đang thao tác. */
export function pickWarehouseSlipAccess(
  access: ReturnType<typeof useWarehouseSlipAccess>,
  kind: WarehouseKind
) {
  return warehouseKindPermissionTab(kind) === 'warehouse-slip-thanh-pham' ? access.thanhPham : access.vatTu;
}

export function warehouseKindLabel(kind: WarehouseKind) {
  if (kind === 'san_pham') return 'Kho thành phẩm';
  if (kind === 'hang_hong') return 'Kho hàng hỏng';
  if (kind === 'hang_hoa') return 'Kho hàng hóa';
  if (kind === 'cong_cu_dung_cu') return 'Kho công cụ dụng cụ';
  if (kind === 'gia_cong') return 'Kho gia công';
  if (kind === 'tai_che') return 'Kho tái chế';
  return 'Kho NVL';
}

export function warehouseItemCodeLabel(kind: WarehouseKind) {
  if (kind === 'san_pham') return 'Mã TP';
  if (kind === 'hang_hong') return 'Mã hàng hỏng';
  return 'Mã NVL';
}

export function warehouseItemNameLabel(kind: WarehouseKind) {
  if (kind === 'san_pham') return 'Tên TP';
  if (kind === 'hang_hong') return 'Tên hàng hỏng';
  return 'Tên NVL';
}

export function computeWarehouseLineAmount(quantityText: string, unitPriceText: string): number {
  const quantity = parsePercentInput(quantityText);
  const unitPrice = parseMoneyInput(unitPriceText);
  if (!Number.isFinite(quantity) || quantity <= 0) return 0;
  if (!Number.isFinite(unitPrice) || unitPrice < 0) return 0;
  return Math.round(quantity * unitPrice * 100) / 100;
}

export function generateWarehouseSlipPreviewCode(slipType: WarehouseSlipType, machineName = '') {
  const now = new Date();
  const date = now.toISOString().slice(0, 10).replace(/-/g, '');
  const time = now.toISOString().slice(11, 19).replace(/:/g, '');
  const prefix = slipType === 'nhap' ? 'PN' : 'PX';
  const token = machineSlipCodeToken(machineName);
  return token ? `${prefix}-${token}-${date}-${time}` : `${prefix}-${date}-${time}`;
}

export type WarehouseSlipPayloadItem = {
  code: string;
  name: string;
  unit: string;
  quantity: number;
  documentQuantity?: number;
  unitPrice: number;
  quotaQuantity?: number;
  suggestedQuantity?: number;
  lineNote?: string;
  sourceInboundLineId?: string;
  sourceInboundSlipCode?: string;
  damagedReportRowId?: string;
  acceptanceReportRowId?: string;
  actualWeightImageUrl?: string;
  actualWeightImagePublicId?: string;
  isScanned?: boolean;
};

export function parseWarehouseSlipPayloadItems(
  lines: WarehouseSlipLineDraft[],
  warehouseKind: WarehouseKind,
  options?: {
    allowMissingUnitPrice?: boolean;
    requireInboundLot?: boolean;
    includeDocumentQuantity?: boolean;
  }
): { error: string } | { items: WarehouseSlipPayloadItem[] } {
  const itemLabel = warehouseKind === 'san_pham' ? 'sản phẩm' : warehouseKind === 'hang_hong' ? 'hàng hỏng' : 'NVL';
  const codeLabel = warehouseItemCodeLabel(warehouseKind);
  const allowMissingUnitPrice = options?.allowMissingUnitPrice ?? false;
  const requireInboundLot = options?.requireInboundLot ?? false;
  const includeDocumentQuantity = options?.includeDocumentQuantity ?? false;

  const payloadItems = lines
    .map(line => {
      const quantity = parsePercentInput(line.quantity);
      const documentQuantity = parsePercentInput(line.documentQuantity ?? line.suggestedQuantity ?? '');
      const unitPrice = parseMoneyInput(line.unitPrice);
      const quotaQuantity = parsePercentInput(line.quotaQuantity ?? '');
      const suggestedQuantity = parsePercentInput(line.suggestedQuantity ?? '');
      const sourceInboundLineId = String(line.sourceInboundLineId || '').trim();
      const sourceInboundSlipCode = String(line.sourceInboundSlipCode || '').trim();
      const damagedReportRowId = String(line.damagedReportRowId || '').trim();
      const acceptanceReportRowId = String(line.acceptanceReportRowId || '').trim();
      const actualWeightImageUrl = String(line.actualWeightImageUrl || '').trim();
      const actualWeightImagePublicId = String(line.actualWeightImagePublicId || '').trim();
      return {
        code: line.code.trim(),
        name: line.name.trim(),
        unit: line.unit.trim(),
        quantity,
        documentQuantity:
          includeDocumentQuantity && Number.isFinite(documentQuantity) && documentQuantity > 0
            ? documentQuantity
            : undefined,
        unitPrice: Number.isFinite(unitPrice) && unitPrice >= 0 ? unitPrice : 0,
        quotaQuantity: Number.isFinite(quotaQuantity) && quotaQuantity > 0 ? quotaQuantity : undefined,
        suggestedQuantity:
          Number.isFinite(suggestedQuantity) && suggestedQuantity > 0 ? suggestedQuantity : undefined,
        lineNote: line.lineNote?.trim() || undefined,
        sourceInboundLineId: sourceInboundLineId || undefined,
        sourceInboundSlipCode: sourceInboundSlipCode || undefined,
        damagedReportRowId: damagedReportRowId || undefined,
        acceptanceReportRowId: acceptanceReportRowId || undefined,
        actualWeightImageUrl: actualWeightImageUrl || undefined,
        actualWeightImagePublicId: actualWeightImagePublicId || undefined,
        isScanned: line.isScanned === true,
      };
    })
    .filter(line => line.code || line.quantity);

  if (payloadItems.length === 0) {
    return { error: `Vui lòng thêm ít nhất một dòng ${itemLabel}.` };
  }

  for (const item of payloadItems) {
    if (!item.code) {
      return { error: `Mỗi dòng cần chọn ${codeLabel}.` };
    }
    if (!Number.isFinite(item.quantity) || item.quantity <= 0) {
      return { error: `Số lượng của ${item.code} phải lớn hơn 0.` };
    }
    if (!allowMissingUnitPrice && (!Number.isFinite(item.unitPrice) || item.unitPrice < 0)) {
      return { error: `Giá của ${item.code} không hợp lệ.` };
    }
    if (requireInboundLot && !item.sourceInboundLineId) {
      return { error: `Dòng ${item.code} cần chọn lô nhập (giá) khi xuất NVL.` };
    }
  }

  return { items: payloadItems };
}

export function buildWarehouseSlipPrintData(
  items: WarehouseSlipPayloadItem[],
  options: {
    slipCode: string;
    slipType: WarehouseSlipType;
    warehouseKind: WarehouseKind;
    slipDate: string;
    reason: string;
    note: string;
    createdBy: string;
    productionOrderRef?: string;
    machine?: string;
    shift?: string;
    recipient?: string;
    deliverer?: string;
    warehouseLocation?: string;
    warehouseName?: string;
    materials?: WarehouseWeightCatalogItem[];
    products?: WarehouseWeightCatalogItem[];
  }
): WarehouseSlipPrintData {
  const weightKind = options.warehouseKind === 'san_pham' ? 'san_pham' : 'nvl';
  const printLines = items.map(item => {
    const weightKg = convertWarehouseQuantityToKg({
      quantity: item.quantity,
      unit: item.unit,
      itemCode: item.code,
      warehouseKind: weightKind,
      materials: options.materials ?? [],
      products: options.products ?? [],
      preferTongKgOnly: true
    });
    return {
      code: item.code,
      name: item.name,
      unit: item.unit,
      quantity: item.quantity,
      documentQuantity: item.documentQuantity ?? null,
      unitPrice: item.unitPrice,
      lineAmount: Math.round(item.quantity * item.unitPrice * 100) / 100,
      weightKg,
      quotaQuantity: item.quotaQuantity ?? item.quantity ?? null,
      suggestedQuantity: item.suggestedQuantity ?? null,
      lineNote: item.lineNote,
      sourceInboundSlipCode: item.sourceInboundSlipCode
    };
  });

  const mergedLines =
    options.slipType === 'xuat' && options.warehouseKind !== 'san_pham'
      ? mergeWarehousePrintLines(printLines)
      : printLines;

  return {
    slipCode: options.slipCode,
    slipType: options.slipType === 'xuat' ? 'xuat' : 'nhap',
    warehouseKind: options.warehouseKind,
    slipDate: options.slipDate,
    reason: options.reason,
    note: options.note,
    createdBy: options.createdBy,
    productionOrderRef: options.productionOrderRef,
    machine: options.machine,
    shift: options.shift,
    recipient: options.recipient,
    deliverer: options.deliverer,
    warehouseLocation: options.warehouseLocation,
    warehouseName: options.warehouseName,
    totalAmount: mergedLines.reduce((sum, line) => sum + line.lineAmount, 0),
    lines: mergedLines
  };
}

export function formatWarehouseMoney(value: number) {
  return formatMoney(value, 0);
}

/** So khớp mã bỏ qua khoảng trắng/hoa-thường — mã trong kho_nvl đôi khi bị nhập thiếu dấu cách so với mã gốc bên danh mục sản phẩm (VD "MT-MN043" vs "MT- MN043"). */
function normalizeMaterialCodeKey(raw: string) {
  return String(raw ?? '').replace(/\s+/g, '').toUpperCase();
}

function materialWarehouseNameKey(material: { warehouse?: string }) {
  return normalizeWarehouseNameKey(material.warehouse === '-' ? '' : material.warehouse);
}

function materialHasCatalogTotalWeight(material: { totalWeight?: string }) {
  const value = String(material.totalWeight || '').trim();
  return Boolean(value && value !== '-');
}

/** Gộp mã NVL trùng — ưu tiên bản ghi đúng kho phiếu và có cột Tổng kg (quy đổi kg). */
export function dedupeWarehouseSlipMaterials<T extends { code: string; warehouse?: string; totalWeight?: string }>(
  materials: T[],
  selectedWarehouseName: string
): T[] {
  const selectedWarehouseKey = normalizeWarehouseNameKey(selectedWarehouseName);
  const byCode = new Map<string, T>();

  const score = (item: T) => {
    const warehouseKey = materialWarehouseNameKey(item);
    let value = 0;
    if (selectedWarehouseKey && warehouseKey === selectedWarehouseKey) value += 4;
    if (materialHasCatalogTotalWeight(item)) value += 2;
    if (warehouseKey) value += 1;
    return value;
  };

  for (const material of materials) {
    const codeKey = normalizeMaterialCodeKey(material.code);
    if (!codeKey) continue;
    const existing = byCode.get(codeKey);
    if (!existing || score(material) > score(existing)) {
      byCode.set(codeKey, material);
    }
  }

  return [...byCode.values()];
}

function warehouseExportLineDraftMergeKey(line: Pick<WarehouseSlipLineDraft, 'code' | 'unit'>) {
  return `${normalizeMaterialCodeKey(line.code)}|${String(line.unit || '').trim().toLowerCase()}`;
}

function sumWarehouseLineQtyText(left: string, right: string) {
  const total = (parsePercentInput(left) || 0) + (parsePercentInput(right) || 0);
  if (total <= 0) return '';
  const formatted = formatNumber(total, 3);
  return formatted.includes('.') ? formatted.replace(/\.?0+$/, '') : formatted;
}

/** Gộp dòng xuất NVL trùng mã + ĐVT trước khi lưu/in. */
function mergeWarehouseExportLineDrafts(lines: WarehouseSlipLineDraft[]): WarehouseSlipLineDraft[] {
  const map = new Map<string, WarehouseSlipLineDraft>();
  const order: string[] = [];

  for (const line of lines) {
    const code = line.code.trim();
    if (!code) {
      const emptyKey = `__empty__${line.key}`;
      map.set(emptyKey, line);
      order.push(emptyKey);
      continue;
    }
    const key = JSON.stringify([warehouseExportLineDraftMergeKey(line), line.lineNote?.trim() || '']);
    const existing = map.get(key);
    if (existing) {
      existing.quantity = sumWarehouseLineQtyText(existing.quantity, line.quantity);
      existing.documentQuantity = sumWarehouseLineQtyText(existing.documentQuantity, line.documentQuantity);
      existing.quotaQuantity = sumWarehouseLineQtyText(existing.quotaQuantity || '', line.quotaQuantity || '');
      existing.suggestedQuantity = sumWarehouseLineQtyText(
        existing.suggestedQuantity || '',
        line.suggestedQuantity || ''
      );
      if (!existing.name && line.name) existing.name = line.name;
      if (line.lineNote) {
        existing.lineNote = existing.lineNote
          ? [...new Set([existing.lineNote, line.lineNote].filter(Boolean))].join('; ')
          : line.lineNote;
      }
    } else {
      map.set(key, { ...line });
      order.push(key);
    }
  }

  return order.map(key => map.get(key)!);
}

/**
 * Tiền tố trước hậu tố lô/serial — dùng để tra tên/ĐVT trong danh mục khi mã quét có hậu tố.
 * Tem thực tế dùng dấu "_" làm ranh giới (VD "MN-BB332_CXIxxxx" → "MN-BB332"); bản thân mã gốc
 * có thể chứa dấu "-" nên KHÔNG được tách theo "-", chỉ tách theo "_".
 */
/** Gộp SL đã xuất theo tiền tố mã SP (bỏ hậu tố `_…` trên tem QR). */
function normalizeExportedProductQty(exported?: Record<string, number>): Record<string, number> {
  if (!exported) return {};
  const out: Record<string, number> = {};
  for (const [code, qty] of Object.entries(exported)) {
    const key = normalizeMaterialCodeKey(warehouseCodePrefix(code) || code);
    const amount = Number(qty);
    if (!key || !Number.isFinite(amount) || amount <= 0) continue;
    out[key] = (out[key] || 0) + amount;
  }
  return out;
}

/** Tra map đã xuất theo mã lệnh (khớp bỏ khoảng trắng / hoa-thường). */
function resolveExportedByOrderCode(
  exportedByOrder: Record<string, Record<string, number>>,
  maLenh: string
): Record<string, number> | undefined {
  const raw = String(maLenh || '').trim();
  if (!raw) return undefined;
  if (exportedByOrder[raw]) return exportedByOrder[raw];
  const key = normalizeMaterialCodeKey(raw);
  for (const [code, qtyBySp] of Object.entries(exportedByOrder)) {
    if (normalizeMaterialCodeKey(code) === key) return qtyBySp;
  }
  return undefined;
}

/** Lệnh đã xuất đủ khi mọi mặt hàng đều có SL đã xuất (phiếu đã chốt) >= SL lệnh. */
function isShippingOrderFullyExported(order: ShippingOrder, exported?: Record<string, number>) {
  const byPrefix = normalizeExportedProductQty(exported);
  const need = new Map<string, number>();
  for (const line of order.chi_tiet) {
    const key = normalizeMaterialCodeKey(warehouseCodePrefix(line.ma_sp) || line.ma_sp);
    if (key) need.set(key, (need.get(key) || 0) + (Number(line.so_luong) || 0));
  }
  return need.size > 0 && [...need].every(([key, qty]) => (byPrefix[key] || 0) + 1e-9 >= qty);
}

function warehouseCodePrefix(raw: string) {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const plusIdx = trimmed.indexOf('+');
  if (plusIdx > 0) return trimmed.slice(0, plusIdx).trim();
  const underscoreIdx = trimmed.indexOf('_');
  return underscoreIdx > 0 ? trimmed.slice(0, underscoreIdx).trim() : trimmed;
}

export function createWarehouseLineDraft(): WarehouseSlipLineDraft {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    code: '',
    name: '',
    unit: '',
    quantity: '',
    documentQuantity: '',
    unitPrice: '',
    sourceInboundLineId: '',
    sourceInboundSlipCode: '',
    damagedReportRowId: '',
    acceptanceReportRowId: '',
    actualWeightImageUrl: '',
    actualWeightImagePublicId: '',
    isScanned: false
  };
}

export function createWarehouseLineDraftFromPrefill(
  line: Pick<
    WarehouseSlipLineDraft,
    | 'code'
    | 'name'
    | 'unit'
    | 'quantity'
    | 'documentQuantity'
    | 'unitPrice'
    | 'quotaQuantity'
    | 'suggestedQuantity'
    | 'weightKgPerUnit'
    | 'lineNote'
    | 'sourceInboundLineId'
    | 'sourceInboundSlipCode'
    | 'damagedReportRowId'
    | 'acceptanceReportRowId'
    | 'actualWeightImageUrl'
    | 'actualWeightImagePublicId'
    | 'isScanned'
  >
): WarehouseSlipLineDraft {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    code: line.code || '',
    name: line.name || '',
    unit: line.unit || '',
    quantity: line.quantity || '',
    documentQuantity: line.documentQuantity || line.suggestedQuantity || '',
    unitPrice: line.unitPrice || '',
    quotaQuantity: line.quotaQuantity || '',
    suggestedQuantity: line.suggestedQuantity || '',
    weightKgPerUnit: line.weightKgPerUnit ?? null,
    lineNote: line.lineNote || '',
    sourceInboundLineId: line.sourceInboundLineId || '',
    sourceInboundSlipCode: line.sourceInboundSlipCode || '',
    damagedReportRowId: line.damagedReportRowId || '',
    acceptanceReportRowId: line.acceptanceReportRowId || '',
    actualWeightImageUrl: line.actualWeightImageUrl || '',
    actualWeightImagePublicId: line.actualWeightImagePublicId || '',
    isScanned: line.isScanned === true
  };
}

const warehouseHistoryTimeFormatter = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23'
});

function formatWarehouseSlipSavedTime(value: string) {
  const date = new Date(value);
  return value && Number.isFinite(date.getTime()) ? warehouseHistoryTimeFormatter.format(date) : '—';
}

export function normalizeWarehouseMovements(data: unknown): WarehouseMovementRow[] {
  const list = data && typeof data === 'object' && Array.isArray((data as { movements?: unknown }).movements)
    ? (data as { movements: unknown[] }).movements
    : Array.isArray(data)
      ? data
      : [];

  return list
    .map((entry): WarehouseMovementRow | null => {
      if (!entry || typeof entry !== 'object') return null;
      const record = entry as Record<string, unknown>;
      const slipTypeRaw = String(record.loai_phieu ?? record.slipType ?? '')
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      const slipType: WarehouseSlipType =
        slipTypeRaw === 'xuat' ||
        slipTypeRaw === 'export' ||
        slipTypeRaw === 'out' ||
        slipTypeRaw.includes('xuat')
          ? 'xuat'
          : 'nhap';
      const maSp = String(record.ma_sp ?? record.productCode ?? '').trim();
      const maNpl = String(record.ma_npl ?? record.materialCode ?? '').trim();
      const tenSp = String(record.ten_sp ?? record.productName ?? '').trim();
      const tenNpl = String(record.ten_npl ?? record.materialName ?? '').trim();
      const warehouseKindRaw = String(record.loai_kho ?? record.warehouseKind ?? '').trim().toLowerCase();
      const warehouseName = String(record.ten_kho ?? record.warehouseName ?? '').trim();
      // Không để heuristic ma_sp ghi đè loai_kho đã biết (vd nvl) — tránh lọc mất dòng khi sửa phiếu.
      // Chỉ suy thành phẩm từ mã SP khi thiếu loai_kho.
      const warehouseKind: WarehouseKind =
        warehouseKindRaw === 'nvl'
          ? 'nvl'
          : warehouseKindRaw === 'san_pham' || (!warehouseKindRaw && Boolean(maSp) && !maNpl)
          ? 'san_pham'
          : warehouseKindRaw === 'hang_hong' ||
              warehouseKindRaw === 'hang-hong' ||
              warehouseKindRaw === 'damaged' ||
              isDamagedGoodsWarehouseName(warehouseName)
            ? 'hang_hong'
          : warehouseKindRaw === 'hang_hoa' || isGoodsWarehouseName(warehouseName)
            ? 'hang_hoa'
          : warehouseKindRaw === 'cong_cu_dung_cu' || isToolsWarehouseName(warehouseName)
            ? 'cong_cu_dung_cu'
          : warehouseKindRaw === 'gia_cong' || isProcessingWarehouseName(warehouseName)
            ? 'gia_cong'
          : warehouseKindRaw === 'tai_che' ||
              warehouseKindRaw === 'tai-che' ||
              warehouseKindRaw === 'recycle' ||
              isRecycleWarehouseName(warehouseName)
            ? 'tai_che'
            : 'nvl';
      const quantity = Number(record.so_luong ?? record.quantity);
      const documentQuantity = Number(record.so_luong_chung_tu ?? record.documentQuantity);
      const unitPrice = Number(record.don_gia ?? record.unitPrice ?? record.price ?? 0);
      const lineAmountRaw = Number(record.thanh_tien ?? record.lineAmount ?? record.amount);
      const lineAmount = Number.isFinite(lineAmountRaw)
        ? lineAmountRaw
        : Number.isFinite(quantity) && Number.isFinite(unitPrice)
          ? Math.round(quantity * unitPrice * 100) / 100
          : 0;
      const itemCode =
        warehouseKind === 'san_pham'
          ? maSp || String(record.itemCode ?? '').trim()
          : maNpl || maSp || String(record.itemCode ?? '').trim();
      const itemName =
        warehouseKind === 'san_pham'
          ? tenSp || String(record.itemName ?? '').trim()
          : tenNpl || tenSp || String(record.itemName ?? '').trim();

      return {
        id: String(record.id ?? '').trim(),
        slipCode: String(record.ma_phieu ?? record.slipCode ?? '').trim(),
        status: String(record.status ?? '').trim() === 'chua_chot' ? 'chua_chot' : 'da_chot',
        slipType,
        warehouseKind,
        warehouseName,
        slipDate: String(record.ngay_phieu ?? record.slipDate ?? '').trim(),
        shift: String(record.ca ?? record.shift ?? record.ca_san_xuat ?? '').trim(),
        machine: String(record.may ?? record.ma_may ?? record.ten_may ?? record.machine ?? '').trim(),
        itemCode,
        itemName,
        scannedCode: String(record.ma_sp_quet ?? record.scannedCode ?? '').trim() || undefined,
        unit: String(record.don_vi ?? record.unit ?? '').trim() || '-',
        quantity: Number.isFinite(quantity) ? quantity : 0,
        documentQuantity: Number.isFinite(documentQuantity) && documentQuantity > 0 ? documentQuantity : undefined,
        unitPrice: Number.isFinite(unitPrice) ? unitPrice : 0,
        lineAmount: Number.isFinite(lineAmount) ? lineAmount : 0,
        reason: String(record.ly_do ?? record.reason ?? '').trim(),
        note: String(record.ghi_chu ?? record.note ?? '').trim(),
        lineNote: String(record.ghi_chu_dong ?? record.lineNote ?? '').trim(),
        createdBy: String(record.nguoi_lap ?? record.nhan_su ?? record.createdBy ?? '').trim(),
        createdAt: String(record.created_at ?? record.createdAt ?? '').trim(),
        slipCreatedAt: String(record.created_at_phieu ?? record.slipCreatedAt ?? '').trim() || undefined,
        sourceInboundLineId: String(record.id_dong_nhap_nguon ?? record.sourceInboundLineId ?? '').trim() || undefined,
        sourceInboundSlipCode:
          String(record.ma_phieu_nhap_nguon ?? record.sourceInboundSlipCode ?? '').trim() || undefined,
        damagedReportRowId:
          String(record.id_bao_cao_hang_hong ?? record.damagedReportRowId ?? '').trim() || undefined,
        acceptanceReportRowId:
          String(record.id_bao_cao_nghiem_thu ?? record.acceptanceReportRowId ?? '').trim() || undefined,
        treo: record.treo === true,
        actualWeightImageUrl: String(record.link_anh_can_thuc_te ?? record.actualWeightImageUrl ?? '').trim() || undefined,
        actualWeightImagePublicId: String(record.link_anh_can_thuc_te_public_id ?? record.actualWeightImagePublicId ?? '').trim() || undefined,
        daIn: record.da_in === true
      };
    })
    .filter((row): row is WarehouseMovementRow => Boolean(row.id || row.slipCode));
}

export function mapWarehouseMovementsForShiftSummary(rows: WarehouseMovementRow[]): ShiftSummaryWarehouseMovement[] {
  return rows.map(row => ({
    id: row.id,
    slipCode: row.slipCode,
    slipDate: row.slipDate,
    shift: row.shift,
    machine: row.machine || '',
    slipType: row.slipType,
    warehouseKind: row.warehouseKind,
    itemCode: row.itemCode,
    itemName: row.itemName,
    unit: row.unit,
    quantity: row.quantity,
    unitPrice: Number.isFinite(row.unitPrice) ? row.unitPrice : 0,
    createdBy: row.createdBy,
    reason: row.reason || '',
    note: row.note || ''
  }));
}

export type WarehouseProductionOrderOption = {
  id: string;
  orderCode: string;
  shift: string;
  machine: string;
  startDate: string;
  lines: Array<{ code: string; name: string; unit: string; quantity: number | null }>;
};

/** Chuẩn hóa ngày lệnh SX về YYYY-MM-DD (ưu tiên cột `ngay`, không cắt chuỗi datetime thô). */
export function resolveWarehouseProductionOrderDate(record: Record<string, unknown>): string {
  const candidates = [
    pickText(record, ['ngay', 'ngay_san_xuat'], ''),
    pickText(record, ['ngay_bat_dau'], ''),
    pickText(record, ['ngay_gio_bat_dau', 'start_date'], '')
  ];

  for (const raw of candidates) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) continue;

    const iso = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;

    const dmy = trimmed.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/);
    if (dmy) {
      return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
    }

    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      // Dùng UTC date cho chuỗi có offset Z/+00 — tránh lệch ngày local.
      if (/[zZ]|[+\-]\d{2}:\d{2}$/.test(trimmed)) {
        return parsed.toISOString().slice(0, 10);
      }
      const y = parsed.getFullYear();
      const m = String(parsed.getMonth() + 1).padStart(2, '0');
      const d = String(parsed.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
  }

  return '';
}

function parseWarehouseProductionOrderLines(record: Record<string, unknown>) {
  let raw: unknown = record.san_pham ?? record.products;
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw);
    } catch {
      raw = null;
    }
  }
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const nested = (raw as { items?: unknown }).items ?? (raw as { products?: unknown }).products;
    if (Array.isArray(nested)) raw = nested;
  }

  const list = Array.isArray(raw) ? raw : [];
  const lines = list
    .map((item): { code: string; name: string; unit: string; quantity: number | null } | null => {
      if (!item || typeof item !== 'object') return null;
      const row = item as Record<string, unknown>;
      const code = pickText(row, ['ma_sp', 'ma_hang', 'product_code', 'code'], '');
      const name = pickText(row, ['ten_sp', 'ten_hang', 'product_name', 'name'], '');
      if (!code && !name) return null;
      const quantity = Number(row.so_luong ?? row.quantity);
      return {
        code,
        name,
        unit: pickText(row, ['don_vi', 'unit'], ''),
        quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : null
      };
    })
    .filter((line): line is { code: string; name: string; unit: string; quantity: number | null } => Boolean(line));

  if (lines.length > 0) return lines;

  const code = pickText(record, ['ma_hang', 'ma_sp'], '');
  const name = pickText(record, ['ten_hang', 'ten_sp'], '');
  if (!code && !name) return [];
  const quantity = Number(record.so_luong);
  return [
    {
      code,
      name,
      unit: pickText(record, ['don_vi'], ''),
      quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : null
    }
  ];
}

export function normalizeWarehouseProductionOrders(data: unknown): WarehouseProductionOrderOption[] {
  if (!data || typeof data !== 'object') return [];
  const orders = (data as { productionOrders?: unknown }).productionOrders;
  if (!Array.isArray(orders)) return [];

  return orders
    .map((item): WarehouseProductionOrderOption | null => {
      if (!item || typeof item !== 'object') return null;
      const record = item as Record<string, unknown>;
      const orderCode = pickText(record, ['ma_lenh_sx', 'code', 'so_lenh'], '');
      if (!orderCode) return null;
      return {
        id: String(record.id ?? '').trim() || orderCode,
        orderCode,
        shift: pickText(record, ['ca', 'shift'], ''),
        machine: pickText(record, ['may', 'ma_may', 'ten_may', 'machine'], ''),
        startDate: resolveWarehouseProductionOrderDate(record),
        lines: parseWarehouseProductionOrderLines(record)
      };
    })
    .filter((order): order is WarehouseProductionOrderOption => Boolean(order));
}

function normalizeWarehouseMachineText(value: string) {
  return String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function splitWarehouseMachineValues(value: string) {
  return String(value || '')
    .split(/[,;|/]+/)
    .map(item => item.trim())
    .filter(Boolean);
}

function warehouseMachineAliasSet(
  value: string,
  machineOptions: Array<{ code?: string; name?: string; label?: string }> = []
) {
  const parts = splitWarehouseMachineValues(value);
  return new Set(
    parts.flatMap(part => {
      const option = machineOptions.find(item =>
        [item.label, item.code, item.name].some(
          candidate => normalizeWarehouseMachineText(candidate || '') === normalizeWarehouseMachineText(part)
        )
      );
      return [
        part,
        option?.label,
        option?.code,
        option?.name,
        ...part.split(/\s+-\s+/)
      ]
        .filter(Boolean)
        .map(item => normalizeWarehouseMachineText(String(item)));
    })
  );
}

export function warehouseMachineMatchesFilter(
  machineFilter: string,
  orderMachine: string,
  machineOptions: Array<{ code?: string; name?: string; label?: string }> = []
) {
  if (!String(machineFilter || '').trim()) return true;
  const selectedAliases = warehouseMachineAliasSet(machineFilter, machineOptions);
  if (selectedAliases.size === 0) return true;
  const orderAliases = warehouseMachineAliasSet(orderMachine, machineOptions);
  for (const alias of selectedAliases) {
    if (!alias || alias === '-') continue;
    if (orderAliases.has(alias)) return true;
  }
  return false;
}

/** Phiếu mở khớp máy + ngày + ca trên form (Nhập TP — Lưu tất cả). */
export function warehouseOpenSlipMatchesMachineBatch(
  slip: Pick<OpenProductSlip, 'ngay' | 'ca' | 'may'>,
  options: {
    slipDate: string;
    selectedShifts: string[];
    machine: string;
    machineOptions?: Array<{ code?: string; name?: string; label?: string }>;
  }
) {
  const machine = String(options.machine || '').trim();
  const slipDate = String(options.slipDate || '').trim().slice(0, 10);
  if (!machine || !slipDate || options.selectedShifts.length === 0) return false;
  if (String(slip.ngay || '').trim().slice(0, 10) !== slipDate) return false;
  if (!warehouseMachineMatchesFilter(machine, String(slip.may || ''), options.machineOptions || [])) return false;
  const slipShifts = parseWarehouseShiftSelection(slip.ca || '');
  if (slipShifts.length === 0) return false;
  const formMatchesSlip = options.selectedShifts.every(formShift =>
    slipShifts.some(slipShift => shiftNamesMatch(formShift, slipShift) || formShift === slipShift)
  );
  const slipMatchesForm = slipShifts.every(slipShift =>
    options.selectedShifts.some(formShift => shiftNamesMatch(formShift, slipShift) || formShift === slipShift)
  );
  return formMatchesSlip && slipMatchesForm;
}

export function filterWarehouseProductionOrdersByDateShift(
  orders: WarehouseProductionOrderOption[],
  dateIso: string,
  shifts: string[],
  machineFilter = '',
  machineOptions: Array<{ code?: string; name?: string; label?: string }> = []
) {
  const ngay = String(dateIso || '').trim().slice(0, 10);
  return orders.filter(order => {
    if (ngay && order.startDate && order.startDate !== ngay) return false;
    if (machineFilter && !warehouseMachineMatchesFilter(machineFilter, order.machine, machineOptions)) return false;
    if (shifts.length === 0) return true;
    return shifts.some(
      shift => shiftNamesMatch(shift, order.shift) || shift === order.shift || !order.shift
    );
  });
}

function mergeWarehouseProductLinesFromOrders(orders: WarehouseProductionOrderOption[]) {
  const merged = new Map<string, { code: string; name: string; unit: string; quantity: number }>();
  for (const order of orders) {
    for (const line of order.lines) {
      const code = line.code.trim();
      if (!code) continue;
      const key = code.toLowerCase();
      const qty = Number(line.quantity);
      const existing = merged.get(key);
      if (existing) {
        if (Number.isFinite(qty) && qty > 0) existing.quantity += qty;
        if (!existing.name && line.name) existing.name = line.name;
        if (!existing.unit && line.unit) existing.unit = line.unit;
      } else {
        merged.set(key, {
          code,
          name: line.name || code,
          unit: line.unit || '',
          quantity: Number.isFinite(qty) && qty > 0 ? qty : 0
        });
      }
    }
  }
  return [...merged.values()].sort((a, b) => a.code.localeCompare(b.code, 'vi'));
}

export function WarehouseSlipPanel({
  onBack,
  onOpenHistory,
  currentUser
}: {
  onBack: () => void;
  onOpenHistory: () => void;
  currentUser?: AuthUser | null;
}) {
  const loginName = String(currentUser?.name ?? '').trim();
  const [warehouseKind, setWarehouseKind] = useState<WarehouseKind>('nvl');
  const warehouseAccess = useWarehouseSlipAccess();
  const { canCreate, canEdit, canDelete } = pickWarehouseSlipAccess(warehouseAccess, warehouseKind);
  const [warehouseName, setWarehouseName] = useState('');
  const [warehouseOptions, setWarehouseOptions] = useState<string[]>([]);
  const [pageRefreshNonce, setPageRefreshNonce] = useState(0);
  const [slipType, setSlipType] = useState<WarehouseSlipType>('nhap');
  const [newSlipCode, setNewSlipCode] = useState(() => generateWarehouseSlipPreviewCode(slipType));
  const [openProductSlips, setOpenProductSlips] = useState<OpenProductSlip[]>([]);
  const [selectedProductSlipCode, setSelectedProductSlipCode] = useState('');
  const [machineImportOpen, setMachineImportOpen] = useState(false);
  const [machineImportRows, setMachineImportRows] = useState<Array<{ id: string; ma_sp: string; ma_sp_quet: string; ten_sp: string; don_vi: string; so_luong: number }>>([]);
  const [machineImportLoading, setMachineImportLoading] = useState(false);
  const [machineImportSaving, setMachineImportSaving] = useState(false);
  const [machineImportNonce, setMachineImportNonce] = useState(0);
  const [selectedMachineSlipCodes, setSelectedMachineSlipCodes] = useState<Set<string>>(() => new Set());
  const knownMachineMatchedSlipCodesRef = useRef<Set<string>>(new Set());
  const [machineSlipSummaries, setMachineSlipSummaries] = useState<Record<string, SavedProductSummaryRow[]>>({});
  const [loadingMachineBatchSummaries, setLoadingMachineBatchSummaries] = useState(false);
  const [machineBatchSummaryError, setMachineBatchSummaryError] = useState('');
  const [isSavingAllMachineSlips, setIsSavingAllMachineSlips] = useState(false);
  const [machineBatchListOpen, setMachineBatchListOpen] = useState(false);
  /** Dropdown «Phiếu nhập chưa chốt» — tick nhiều để chốt hàng loạt. */
  const [openSlipPickerOpen, setOpenSlipPickerOpen] = useState(false);
  const [isLoadingProductSlips, setIsLoadingProductSlips] = useState(false);
  const [isDeletingProductSlip, setIsDeletingProductSlip] = useState(false);
  /** true = đang ở tab "Xuất kho treo" — form chờ nhận dữ liệu báo cáo hàng hỏng; bấm Lưu sẽ tạo phiếu xuất chính thức. */
  const [isXuatTreoMode, setIsXuatTreoMode] = useState(false);
  const [slipDate, setSlipDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [shippingOrders, setShippingOrders] = useState<ShippingOrder[]>([]);
  const [shippingOrdersLoading, setShippingOrdersLoading] = useState(false);
  const [shippingOrderId, setShippingOrderId] = useState('');
  /** Túi trong lệnh xuất không quét QR: thủ công chọn mã + nhập SL ở tab Lập phiếu (desktop). */
  const [extraBagLines, setExtraBagLines] = useState<Array<{ code: string; quantity: string }>>([]);
  // Sửa trực tiếp SL túi (nhập tay, không QR) trong bảng Tổng hợp: key = mã túi đã chuẩn hóa, value = SL mới.
  const [bagQtyEdits, setBagQtyEdits] = useState<Record<string, string>>({});
  const [exportedByOrder, setExportedByOrder] = useState<Record<string, Record<string, number>>>({});
  const [exportedRefreshNonce, setExportedRefreshNonce] = useState(0);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [createdBy, setCreatedBy] = useState('');
  const [productionOrderCodes, setProductionOrderCodes] = useState<string[]>([]);
  const [productionOrderSearch, setProductionOrderSearch] = useState('');
  const [productionOrderPickerOpen, setProductionOrderPickerOpen] = useState(false);
  const [productionOrderMenuStyle, setProductionOrderMenuStyle] = useState<{ top: number; left: number; width: number } | null>(null);
  const productionOrderTriggerRef = useRef<HTMLButtonElement>(null);
  const productionOrderPanelRef = useRef<HTMLDivElement>(null);
  const [machine, setMachine] = useState('');
  type MaterialRequest = {
    ma_yeu_cau: string;
    ngay: string;
    ca: string | null;
    may: string | null;
    nguoi_yc: string | null;
    lines: Array<{ ma_nvl: string; ten_nvl: string | null; don_vi: string | null; so_luong: number }>;
  };
  const [materialRequests, setMaterialRequests] = useState<MaterialRequest[]>([]);
  const [activeRequestCode, setActiveRequestCode] = useState('');
  const [selectedShifts, setSelectedShifts] = useState<string[]>([]);
  const [recipient, setRecipient] = useState('');
  const [deliverer, setDeliverer] = useState('');
  const [warehouseLocation, setWarehouseLocation] = useState('HCM');
  const [lines, setLines] = useState<WarehouseSlipLineDraft[]>(() => [createWarehouseLineDraft()]);
  const [productLineView, setProductLineView] = useState<'detail' | 'summary'>('detail');
  const [productExportView, setProductExportView] = useState<'thuc-hien' | 'lap-phieu'>('thuc-hien');
  const [manualProductAddOpen, setManualProductAddOpen] = useState(false);
  const [itemOptions, setItemOptions] = useState<MaterialOption[]>([]);
  /** Toàn bộ danh mục SP — dùng điền tên khi mã không nằm trong danh sách chọn của kho. */
  const [productCatalogByKey, setProductCatalogByKey] = useState<Map<string, MaterialOption>>(() => new Map());
  const [weightCatalog, setWeightCatalog] = useState<WarehouseWeightCatalogItem[]>([]);
  const [avgInboundPriceByKey, setAvgInboundPriceByKey] = useState<Record<string, number>>({});
  const [avgPriceLoadingCode, setAvgPriceLoadingCode] = useState<string | null>(null);
  const avgPriceRequestSeqRef = useRef(0);
  const avgPriceAbortRef = useRef<AbortController | null>(null);

  const resolveAvgPriceMonthKey = (dateIso: string) => {
    const match = String(dateIso || '').trim().match(/^(\d{4})-(\d{2})/);
    if (match) return `${match[1]}-${match[2]}`;
    return new Date().toISOString().slice(0, 7);
  };

  const avgPriceCacheKey = (code: string, dateIso: string) =>
    `${code.trim()}|${resolveAvgPriceMonthKey(dateIso)}`;

  const formatAvgPriceMonthLabel = (dateIso: string) => {
    const [year, month] = resolveAvgPriceMonthKey(dateIso).split('-');
    return `${month}/${year}`;
  };
  const [isLoadingItems, setIsLoadingItems] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [printSlip, setPrintSlip] = useState<WarehouseSlipPrintData | null>(null);
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [printAutoTrigger, setPrintAutoTrigger] = useState(false);
  const [pendingQrLabels, setPendingQrLabels] = useState<ProductQrPrintLabel[]>([]);
  const [qrPrintOpen, setQrPrintOpen] = useState(false);
  const [qrPrintAutoTrigger, setQrPrintAutoTrigger] = useState(false);
  const [editSlipCode, setEditSlipCode] = useState<string | null>(null);
  const [uploadingLineImageKey, setUploadingLineImageKey] = useState<string | null>(null);
  const [viewingSlipImage, setViewingSlipImage] = useState<WeighingPreviewImage | null>(null);
  const [shiftSettings, setShiftSettings] = useState<ReturnType<typeof normalizeShiftSettings>>([]);
  const [machineOptions, setMachineOptions] = useState<WarehouseMachineOption[]>([]);
  const [isLoadingMachines, setIsLoadingMachines] = useState(false);
  const [productionOrders, setProductionOrders] = useState<WarehouseProductionOrderOption[]>([]);
  const [isAutofillingFromOrders, setIsAutofillingFromOrders] = useState(false);
  const [isAutofillingFromCanTuDong, setIsAutofillingFromCanTuDong] = useState(false);
  const [isLoadingProductionOrders, setIsLoadingProductionOrders] = useState(true);
  const clearSavedPrint = () => {
    setPrintSlip(null);
    setPrintAutoTrigger(false);
    setPendingQrLabels([]);
  };

  const shiftOptions = useMemo(() => getProductionShiftOptions(shiftSettings), [shiftSettings]);
  const machineSelectOptions = useMemo<WarehouseMachineSelectOption[]>(() => {
    const options = machineOptions
      .map(machineOption => ({
        ...machineOption,
        label: [machineOption.code, machineOption.name].filter(Boolean).join(' - ')
      }))
      .sort((first, second) =>
        first.code.localeCompare(second.code, undefined, { numeric: true, sensitivity: 'base' })
      );
    const currentValue = machine.trim();
    if (
      currentValue &&
      !options.some(option =>
        [option.label, option.code, option.name].some(value => value.trim().toLowerCase() === currentValue.toLowerCase())
      )
    ) {
      options.unshift({ id: `current-${currentValue}`, code: '', name: currentValue, label: currentValue });
    }
    return options;
  }, [machine, machineOptions]);
  const selectedWarehouseName = warehouseName.trim();
  const showNvlShiftAndMachine = Boolean(selectedWarehouseName) && warehouseKind === 'nvl' && slipType === 'xuat';
  const showWarehouseShiftAndMachine =
    showNvlShiftAndMachine ||
    (Boolean(selectedWarehouseName) && (warehouseKind === 'san_pham' || warehouseKind === 'hang_hong') && slipType === 'nhap');
  const showAllWarehouseColumnsOnMobile = warehouseKind === 'nvl' || warehouseKind === 'hang_hong';
  const warehouseLineMobileHiddenClass = showAllWarehouseColumnsOnMobile ? '' : warehouseDefaultLineMobileHiddenClass;
  const hideLinePrice = slipType === 'xuat' && (warehouseKind === 'nvl' || warehouseKind === 'tai_che');
  const warehouseLineGridClass = hideLinePrice
    ? warehouseNvlXuatLineGridClass
    : slipType === 'xuat'
      ? showAllWarehouseColumnsOnMobile
        ? warehouseXuatFullMobileLineGridClass
        : warehouseXuatLineGridClass
      : showAllWarehouseColumnsOnMobile
        ? warehouseNhapFullMobileLineGridClass
        : warehouseNhapLineGridClass;
  const warehouseHeaderGridClass = hideLinePrice
    ? warehouseNvlXuatHeaderGridClass
    : slipType === 'xuat'
      ? showAllWarehouseColumnsOnMobile
        ? warehouseXuatFullMobileHeaderGridClass
        : warehouseXuatHeaderGridClass
      : showAllWarehouseColumnsOnMobile
        ? warehouseNhapFullMobileHeaderGridClass
        : warehouseNhapHeaderGridClass;
  const nvlLineStyle = warehouseKind === 'nvl' ? { gridTemplateColumns: slipType === 'xuat' ? '2.25rem minmax(7rem,1fr) minmax(9rem,1fr) 4rem 5.5rem 3.25rem 5.5rem minmax(12rem,1fr) 2rem' : '2.25rem minmax(7rem,1fr) minmax(9rem,1fr) 4rem 3.25rem 5.5rem 7rem 8rem minmax(12rem,1fr) 2rem', minWidth: '62rem' } : undefined;
  const showFullWarehouseSlipFields = slipType === 'nhap' || warehouseKind === 'san_pham';
  useEffect(() => {
    if (editSlipCode) return;
    if (!loginName) return;
    setCreatedBy(prev => (prev.trim() ? prev : loginName));
  }, [editSlipCode, loginName]);

  useEffect(() => {
    const loadWarehouses = async () => {
      try {
        const res = await fetch('/api/quan-ly-kho');
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return;
        const records: Array<{ ten_kho?: string }> = Array.isArray(data?.records) ? data.records : [];
        setWarehouseOptions(
          Array.from(new Set(records.map(record => String(record.ten_kho ?? '').trim()).filter(Boolean))).sort((a, b) =>
            a.localeCompare(b, 'vi')
          )
        );
      } catch {
        setWarehouseOptions([]);
      }
    };
    void loadWarehouses();
  }, [pageRefreshNonce]);

  useEffect(() => {
    const loadProductionOrders = async () => {
      setIsLoadingProductionOrders(true);
      try {
        const res = await fetch('/api/lenh-sx');
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error();
        setProductionOrders(normalizeWarehouseProductionOrders(data));
      } catch {
        setProductionOrders([]);
      } finally {
        setIsLoadingProductionOrders(false);
      }
    };
    void loadProductionOrders();
  }, [pageRefreshNonce]);

  useEffect(() => {
    const loadShiftSettings = async () => {
      try {
        const res = await fetch('/api/cai-dat');
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          setShiftSettings(normalizeShiftSettings(data));
        }
      } catch {
        setShiftSettings([]);
      }
    };
    void loadShiftSettings();
  }, [pageRefreshNonce]);

  useEffect(() => {
    const loadMachines = async () => {
      setIsLoadingMachines(true);
      try {
        const res = await fetch('/api/danh-sach-may');
        const data = await res.json().catch(() => ({}));
        const records = Array.isArray(data?.machines) ? data.machines : [];
        if (!res.ok) throw new Error();
        setMachineOptions(
          records
            .map((record: unknown, index: number) => {
              if (!record || typeof record !== 'object') return null;
              const source = record as Record<string, unknown>;
              const code = String(source.ma_may ?? source.code ?? '').trim();
              const name = String(source.ten_may ?? source.name ?? '').trim();
              if (!code && !name) return null;
              return { id: String(source.id ?? code ?? name ?? index), code, name };
            })
            .filter((item): item is WarehouseMachineOption => Boolean(item))
        );
      } catch {
        setMachineOptions([]);
      } finally {
        setIsLoadingMachines(false);
      }
    };
    void loadMachines();
  }, [pageRefreshNonce]);

  useEffect(() => {
    const rawDraft = localStorage.getItem(STORAGE_WAREHOUSE_SLIP_DRAFT_KEY);
    if (!rawDraft) return;

    try {
      const draft = JSON.parse(rawDraft) as Partial<WarehouseSlipPrefillDraft>;
      if (!draft || !Array.isArray(draft.lines) || draft.lines.length === 0) return;
      if (!draft.lines.some(line => String(line?.code || '').trim())) return;
      if (!draft.createdAt || Date.now() - draft.createdAt > WAREHOUSE_SLIP_DRAFT_MAX_AGE_MS) return;
      const editingCode = String(draft.editSlipCode || '').trim();
      const draftSlipType = draft.slipType === 'nhap' ? 'nhap' : 'xuat';
      if (editingCode && !canEditWarehouseHistorySlip(
        draftSlipType,
        draft.warehouseKind || inferWarehouseKindFromName(String(draft.warehouseName || ''))
      )) {
        setFormError('Phiếu xuất kho không thể sửa.');
        return;
      }

      const draftName = String(draft.warehouseName || '').trim();
      const draftKind: WarehouseKind =
        draft.warehouseKind === 'san_pham' ||
        draft.warehouseKind === 'tai_che' ||
        draft.warehouseKind === 'hang_hong' ||
        draft.warehouseKind === 'hang_hoa' ||
        draft.warehouseKind === 'cong_cu_dung_cu' ||
        draft.warehouseKind === 'gia_cong'
          ? draft.warehouseKind
          : draft.warehouseKind === 'nvl'
            ? 'nvl'
            : inferWarehouseKindFromName(draftName);
      const resolvedKind = draftName ? inferWarehouseKindFromName(draftName) : draftKind;
      const draftAccess = pickWarehouseSlipAccess(warehouseAccess, resolvedKind);
      if (!(editingCode ? draftAccess.canEdit : draftAccess.canCreate)) {
        setFormError(
          editingCode
            ? 'Bạn không có quyền sửa phiếu thuộc kho này.'
            : 'Bạn không có quyền lập phiếu thuộc kho này.'
        );
        return;
      }
      setWarehouseName(draftName);
      setWarehouseKind(resolvedKind);
      if (editingCode && draftSlipType === 'nhap' && resolvedKind === 'san_pham') {
        setProductExportView('lap-phieu');
        setProductLineView('summary');
      }
      clearSavedPrint();
      setSlipType(draftSlipType);
      setIsXuatTreoMode(false);
      if (draft.slipDate) setSlipDate(draft.slipDate);
      setReason(stripProductionOrderCodesFromReason(draft.reason || ''));
      setNote(draft.note || '');
      setCreatedBy(draft.createdBy?.trim() || loginName);
      {
        const fromRef = parseWarehouseProductionOrderSelection(draft.productionOrderRef);
        const fromText = extractLinkedProductionOrderCodes(draft.reason, draft.note);
        setProductionOrderCodes(fromRef.length > 0 ? fromRef : fromText);
      }
      setProductionOrderSearch('');
      setMachine(draft.machine || '');
      setSelectedShifts(parseWarehouseShiftSelection(draft.shift));
      setRecipient(draft.recipient || '');
      setDeliverer(draft.deliverer || draft.recipient || '');
      setWarehouseLocation(draft.warehouseLocation || 'HCM');
      const draftLines = draft.lines.map(createWarehouseLineDraftFromPrefill);
      setLines(draftSlipType === 'nhap' ? draftLines : sortWarehouseLinesKgFirst(draftLines));
      // Catalog Tổng kg có thể chưa kịp load — xếp lại theo khối lượng khi weightCatalog sẵn sàng.
      if (editingCode) {
        setEditSlipCode(editingCode);
        setActionMessage(`Đang sửa phiếu ${editingCode}. Chỉnh sửa và bấm cập nhật để lưu.`);
      } else {
        setActionMessage('Đã điền sẵn phiếu xuất kho từ hạch toán định mức NVL.');
      }
      setFormError('');
    } catch {
      setFormError('Không thể đọc dữ liệu phiếu xuất kho đã chuyển sang.');
    } finally {
      localStorage.removeItem(STORAGE_WAREHOUSE_SLIP_DRAFT_KEY);
    }
  }, []);

  const reloadWarehouseCatalogRef = useRef<(() => Promise<void>) | null>(null);

  useEffect(() => {
    const refresh = () => {
      setPageRefreshNonce(current => current + 1);
      showAppToast('Đang tải lại danh mục kho, máy, lệnh sản xuất và danh sách phiếu.');
    };
    window.addEventListener('warehouse-slip-refresh', refresh);
    return () => window.removeEventListener('warehouse-slip-refresh', refresh);
  }, []);

  useEffect(() => {
    const loadItems = async () => {
      setIsLoadingItems(true);
      try {
        // Kho hàng hóa cũng dùng danh mục sản phẩm làm mã chuẩn để QR sinh ra
        // luôn giữ đúng `san_pham.ma_sp` (không lấy mã biến thể từ kho NVL).
        if (warehouseKind === 'san_pham' || warehouseKind === 'hang_hoa') {
          const res = await fetch('/api/san-pham?format=table');
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || 'Không thể tải danh sách sản phẩm.');
          const products = normalizeProducts(data);
          const catalog = new Map<string, MaterialOption>();
          for (const product of products) {
            const key = normalizeMaterialCodeKey(product.code);
            if (!key || catalog.has(key)) continue;
            catalog.set(key, {
              code: product.code,
              name: product.name,
              unit: product.unit && product.unit !== '-' ? product.unit : ''
            });
          }
          setProductCatalogByKey(catalog);
          // Chỉ hiển thị sản phẩm đúng nhóm của kho đang chọn.
          const selectableProducts =
            warehouseKind === 'hang_hoa'
              ? products.filter(
                  product => isGoodsWarehouseName(product.warehouse) || isGoodsWarehouseName(product.nature)
                )
              : products.filter(
                  product =>
                    !isGoodsWarehouseName(product.warehouse) &&
                    (isFinishedGoodsWarehouseName(product.nature) ||
                      isFinishedGoodsWarehouseName(product.warehouse))
                );
          setItemOptions(
            selectableProducts.map(product => ({
              code: product.code,
              name: product.name,
              unit: product.unit && product.unit !== '-' ? product.unit : ''
            }))
          );
          setWeightCatalog(selectableProducts.map(mapProductToWeightCatalogItem));
        } else {
          // ?light=1: đủ cột cho ô Mã + Quy đổi kg nhưng BỎ bước tính tồn nhập/xuất toàn bộ phiếu
          // (trước đây form chờ ~8s mới mở được ô MÃ NVL).
          const [khoRes, spRes] = await Promise.all([
            fetch('/api/kho-nvl?light=1'),
            fetch('/api/san-pham?format=table')
          ]);
          const data = await khoRes.json().catch(() => ({}));
          if (!khoRes.ok) throw new Error(data.error || 'Không thể tải kho NVL.');
          const materials = normalizeMaterialsInventory(data);

          // Mã trong kho_nvl đôi khi bị nhập thiếu dấu cách so với mã gốc bên danh mục sản
          // phẩm (VD "MT-MN043" vs "MT- MN043") — quy về đúng mã gốc để khớp giữa các kho.
          const productData = await spRes.json().catch(() => ({}));
          const products = spRes.ok ? normalizeProducts(productData) : [];
          const catalog = new Map<string, MaterialOption>();
          for (const product of products) {
            const key = normalizeMaterialCodeKey(product.code);
            if (!key || catalog.has(key)) continue;
            catalog.set(key, {
              code: product.code,
              name: product.name,
              unit: product.unit && product.unit !== '-' ? product.unit : ''
            });
          }
          setProductCatalogByKey(catalog);
          const canonicalCodeByKey = new Map<string, string>();
          for (const product of products) {
            const key = normalizeMaterialCodeKey(product.code);
            if (key) canonicalCodeByKey.set(key, product.code);
          }

          // kho_nvl hiện có thể chưa được seed; khi đó dùng BOM sản phẩm để vẫn gợi ý mã NVL.
          const bomMaterials = products.flatMap(product =>
            product.nplItems.map(item => ({
              code: item.code,
              name: item.name || item.code,
              unit: item.unit || '-',
              warehouse: '',
              totalWeight: ''
            }))
          );
          const catalogMaterials = materials.length > 0 ? materials : bomMaterials;

          const selectedWarehouseKey = normalizeWarehouseNameKey(warehouseName);
          // Các kho vật tư gợi ý theo tên kho đã chọn trong Quản lý kho; NVL chưa được gán kho
          // (phần lớn danh mục hiện nay) vẫn hiển thị để không chặn việc chọn mã.
          const filteredMaterials = selectedWarehouseKey
            ? catalogMaterials.filter(material => {
                const materialWarehouseKey = normalizeWarehouseNameKey(
                  material.warehouse === '-' ? '' : material.warehouse
                );
                return !materialWarehouseKey || materialWarehouseKey === selectedWarehouseKey;
              })
            : catalogMaterials;
          const selectableMaterials = dedupeWarehouseSlipMaterials(filteredMaterials, warehouseName);
          setItemOptions(
            selectableMaterials.map(material => ({
              code: canonicalCodeByKey.get(normalizeMaterialCodeKey(material.code)) || material.code,
              name: material.name,
              unit: material.unit && material.unit !== '-' ? material.unit : ''
            }))
          );
          setWeightCatalog(selectableMaterials.map(mapMaterialToWeightCatalogItem));
        }
      } catch {
        setItemOptions([]);
        setWeightCatalog([]);
      } finally {
        setIsLoadingItems(false);
      }
    };

    reloadWarehouseCatalogRef.current = loadItems;
    void loadItems();
  }, [warehouseKind, warehouseName, pageRefreshNonce]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      void reloadWarehouseCatalogRef.current?.();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  const handleRefreshWeightCatalog = () => {
    void reloadWarehouseCatalogRef.current?.();
    showAppToast('Đã tải lại Tổng kg từ kho NVL — cột Quy đổi kg cập nhật theo dữ liệu mới.');
  };

  const handleWarehouseNameChange = (name: string) => {
    const nextName = name.trim();
    const nextKind = nextName ? inferWarehouseKindFromName(nextName) : warehouseKind;
    const kindChanged = nextKind !== warehouseKind;
    setWarehouseName(nextName);
    if (kindChanged) {
      setWarehouseKind(nextKind);
      setLines([createWarehouseLineDraft()]);
      setAvgInboundPriceByKey({});
    }
    // Lệnh xuất hàng chỉ gắn xuất thành phẩm — đổi sang NVL/kho khác thì bỏ chọn.
    if (nextKind !== 'san_pham') {
      setShippingOrderId('');
    }
    const showShiftAndMachineForNextWarehouse =
      Boolean(nextName) &&
      ((nextKind === 'nvl' && slipType === 'xuat') ||
        ((nextKind === 'san_pham' || nextKind === 'hang_hong') && slipType === 'nhap'));
    if (!showShiftAndMachineForNextWarehouse) {
      setSelectedShifts([]);
      setMachine('');
    }
    setFormError('');
    setActionMessage('');
  };

  const warehouseSelectOptions = useMemo(() => {
    // Chỉ gợi ý những kho người dùng có quyền lập phiếu (Vật tư / Thành phẩm đúng người phụ trách).
    const names = warehouseOptions.filter(
      name => {
        const access = pickWarehouseSlipAccess(warehouseAccess, inferWarehouseKindFromName(name));
        return editSlipCode ? access.canEdit : access.canCreate;
      }
    );
    return names;
  }, [
    warehouseOptions,
    editSlipCode,
    warehouseAccess.vatTu.canCreate,
    warehouseAccess.vatTu.canEdit,
    warehouseAccess.thanhPham.canCreate,
    warehouseAccess.thanhPham.canEdit
  ]);

  const updateLine = (key: string, patch: Partial<WarehouseSlipLineDraft>) => {
    setLines(current => current.map(line => (line.key === key ? { ...line, ...patch } : line)));
  };

  const formatSuggestedUnitPrice = (avg: number) =>
    avg > 0 ? sanitizeMoneyInput(String(Math.round(avg))) : '';

  const loadNvlAvgInboundPrice = async (
    code: string,
    dateIso: string,
    options?: { lineKey?: string; applySuggestion?: boolean; forceOverwrite?: boolean }
  ) => {
    const materialCode = code.trim();
    if (!materialCode) return 0;
    const cacheKey = avgPriceCacheKey(materialCode, dateIso);
    const lineKey = options?.lineKey;
    const applySuggestion = options?.applySuggestion ?? Boolean(lineKey);
    const forceOverwrite = options?.forceOverwrite ?? Boolean(lineKey);
    const requestSeq = ++avgPriceRequestSeqRef.current;

    avgPriceAbortRef.current?.abort();
    const abortController = new AbortController();
    avgPriceAbortRef.current = abortController;

    setAvgPriceLoadingCode(materialCode);
    try {
      const params = new URLSearchParams({
        ma_npl: materialCode,
        ngay: String(dateIso || new Date().toISOString().slice(0, 10)).slice(0, 10)
      });
      const res = await fetch(`/api/kho/gia-tb-nhap?${params.toString()}`, {
        signal: abortController.signal
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không thể tải giá nhập trung bình.');
      if (requestSeq !== avgPriceRequestSeqRef.current) return 0;

      const donGia = Number(data.don_gia);
      const avg = Number.isFinite(donGia) && donGia > 0 ? donGia : 0;
      const priceText = formatSuggestedUnitPrice(avg);
      setAvgInboundPriceByKey(current => ({ ...current, [cacheKey]: avg }));
      if (applySuggestion && priceText) {
        setLines(current =>
          current.map(line => {
            if (lineKey) {
              if (line.key !== lineKey) return line;
              if (!forceOverwrite && line.unitPrice.trim()) return line;
              return { ...line, unitPrice: priceText };
            }
            if (line.code.trim() !== materialCode) return line;
            if (!forceOverwrite && line.unitPrice.trim()) return line;
            return { ...line, unitPrice: priceText };
          })
        );
      }
      return avg;
    } catch (error: any) {
      if (error?.name === 'AbortError') return 0;
      setAvgInboundPriceByKey(current => ({ ...current, [cacheKey]: 0 }));
      // Không chặn form bằng lỗi gợi ý giá — chỉ báo nhẹ qua console.
      console.warn('[gia-tb-nhap]', error?.message || error);
      return 0;
    } finally {
      setAvgPriceLoadingCode(current => (current === materialCode ? null : current));
    }
  };

  /**
   * Mã có thể mang hậu tố lô/serial (quét QR, VD "L30cm_3701190208G") không khớp đúng danh mục
   * — tra tên/ĐVT theo tiền tố trước "_", nhưng vẫn lưu nguyên mã đầy đủ vào dòng phiếu.
   */
  const resolveLinePatchForCode = (fullCode: string) => {
    const prefixKey = normalizeMaterialCodeKey(warehouseCodePrefix(fullCode));
    const selectable = itemOptions.find(option => normalizeMaterialCodeKey(option.code) === prefixKey);
    const catalogItem = productCatalogByKey.get(prefixKey);
    const item = selectable?.name ? selectable : catalogItem || selectable;
    // Mã quét mang hậu tố lô/serial chỉ dùng để tra danh mục và chống trùng khi quét — dòng
    // phiếu (ô Mã NPL/SP) chỉ lưu đúng mã gốc/tiền tố, không mang hậu tố.
    const canonicalCode = item?.code || warehouseCodePrefix(fullCode);
    const isExportNvl = (warehouseKind === 'nvl' || warehouseKind === 'tai_che') && slipType === 'xuat';
    const cachedAvg =
      isExportNvl && canonicalCode ? avgInboundPriceByKey[avgPriceCacheKey(canonicalCode, slipDate)] : undefined;
    const immediatePrice =
      typeof cachedAvg === 'number' && cachedAvg > 0 ? formatSuggestedUnitPrice(cachedAvg) : '';

    return {
      code: canonicalCode,
      name: item?.name || '',
      unit: item?.unit || '',
      ...(isExportNvl
        ? {
            sourceInboundLineId: '',
            sourceInboundSlipCode: '',
            // Điền cache ngay (nếu có); trống thì chờ API — không để trống sau khi đã có BQ.
            unitPrice: immediatePrice
          }
        : {})
    };
  };

  /**
   * Chọn mã cho 1 dòng. Hỗ trợ chọn hàng loạt (SearchableSelect multiSelect):
   * tick nhiều mã → Áp dụng → tạo thêm các dòng tương ứng ngay sau dòng đang sửa.
   */
  const pickItem = (key: string, codeRaw: string) => {
    const codes = [
      ...new Set(
        String(codeRaw || '')
          .split(/[,;]+/)
          .map(part => part.trim())
          .filter(Boolean)
      )
    ];
    const isExportNvl = (warehouseKind === 'nvl' || warehouseKind === 'tai_che') && slipType === 'xuat';

    if (codes.length === 0) {
      updateLine(key, resolveLinePatchForCode(''));
      return;
    }

    if (codes.length === 1) {
      const materialCode = codes[0];
      setLines(current => {
        const lineIndex = current.findIndex(line => line.key === key);
        if (lineIndex < 0) return current;
        const currentLine = current[lineIndex];
        const patch = resolveLinePatchForCode(materialCode);
        // Cùng mã: chỉ đồng bộ tên/ĐVT, giữ SL (tránh nhảy số khi blur/click dòng khác).
        if (currentLine.code.trim() === patch.code) {
          return current.map((line, index) =>
            index === lineIndex
              ? {
                  ...line,
                  code: patch.code,
                  name: patch.name || line.name,
                  unit: patch.unit || line.unit,
                  ...(isExportNvl && 'unitPrice' in patch ? { unitPrice: patch.unitPrice || line.unitPrice } : {})
                }
              : line
          );
        }
        return current.map((line, index) => (index === lineIndex ? { ...line, ...patch } : line));
      });
      if (isExportNvl && materialCode) {
        void loadNvlAvgInboundPrice(materialCode, slipDate, {
          lineKey: key,
          applySuggestion: true,
          forceOverwrite: true
        });
      }
      return;
    }

    setLines(current => {
      const lineIndex = current.findIndex(line => line.key === key);
      if (lineIndex < 0) return current;
      const currentLine = current[lineIndex];
      const builtLines = codes.map((materialCode, index) => {
        const patch = resolveLinePatchForCode(materialCode);
        const keepQty =
          index === 0 && currentLine.code.trim() === patch.code && Boolean(currentLine.quantity.trim());
        if (index === 0) {
          return {
            ...currentLine,
            ...patch,
            quantity: keepQty ? currentLine.quantity : '',
            documentQuantity: keepQty ? currentLine.documentQuantity || '' : '',
            unitPrice: isExportNvl ? patch.unitPrice || (keepQty ? currentLine.unitPrice : '') : currentLine.unitPrice
          };
        }
        return {
          ...createWarehouseLineDraft(),
          ...patch
        };
      });
      return [...current.slice(0, lineIndex), ...builtLines, ...current.slice(lineIndex + 1)];
    });

    if (isExportNvl) {
      // Gọi tuần tự: API giá BQ abort request trước đó nếu fire song song.
      void (async () => {
        for (const materialCode of codes) {
          await loadNvlAvgInboundPrice(materialCode, slipDate, {
            applySuggestion: true,
            forceOverwrite: true
          });
        }
      })();
    }
  };

  const [qrScannerOpen, setQrScannerOpen] = useState(false);
  const [scannerMode, setScannerMode] = useState<'hardware-v2' | 'camera'>('camera');
  // Theo dõi `lines` bằng ref để quét liên tiếp (nhiều mã trong 1 nhịp camera) không bị đọc dữ
  // liệu cũ khi state React chưa kịp render lại giữa hai lần quét.
  const linesRef = useRef(lines);
  useEffect(() => {
    linesRef.current = lines;
  }, [lines]);

  // Giữ mã QR đầy đủ trong phiếu nháp và chặn quét trùng tuyệt đối.
  const scannedFullCodesByPrefixRef = useRef<Map<string, Map<string, string>>>(new Map());
  const [scannedSavedAtByCode, setScannedSavedAtByCode] = useState<Record<string, string>>({});
  /** SL từng mã QR đầy đủ (xuất TP cho phép phân số 1/2, 1/3…). */
  const [scannedQtyByCode, setScannedQtyByCode] = useState<Record<string, string>>({});
  const [isLoadingExistingProductScans, setIsLoadingExistingProductScans] = useState(false);
  const [savedProductSummary, setSavedProductSummary] = useState<SavedProductSummaryRow[]>([]);
  const [loadingProductSummary, setLoadingProductSummary] = useState(false);
  const [productSummaryError, setProductSummaryError] = useState('');
  const [savedProductBatchCodes, setSavedProductBatchCodes] = useState<Set<string>>(() => new Set());
  const isEditingProductInbound = Boolean(editSlipCode) && warehouseKind === 'san_pham' && slipType === 'nhap';
  const scannedProductDetails = lines.flatMap(line => {
    const prefixKey = normalizeMaterialCodeKey(line.code);
    const codes = scannedFullCodesByPrefixRef.current.get(prefixKey);
    if (codes?.size) {
      return [...codes.values()].map(fullCode => ({
        key: `${prefixKey}:${fullCode}`,
        baseCode: warehouseCodePrefix(fullCode),
        fullCode,
        name: line.name,
        unit: line.unit,
        savedAt: scannedSavedAtByCode[fullCode] || '',
        quantity: scannedQtyByCode[fullCode] || scannedQtyByCode[normalizeMaterialCodeKey(fullCode)] || '1'
      })).filter(detail => !isEditingProductInbound || !savedProductBatchCodes.has(normalizeMaterialCodeKey(detail.fullCode)));
    }
    return !isEditingProductInbound && line.code.trim()
      ? [{ key: line.key, baseCode: line.code, fullCode: line.code, name: line.name, unit: line.unit, savedAt: scannedSavedAtByCode[line.code] || '', quantity: line.quantity }]
      : [];
  });

  const updateScannedProductQuantity = (fullCode: string, nextQtyText: string) => {
    if (slipType !== 'xuat' || warehouseKind !== 'san_pham') return;
    const codeKey = normalizeMaterialCodeKey(fullCode);
    const prefixKey = normalizeMaterialCodeKey(warehouseCodePrefix(fullCode));
    setScannedQtyByCode(current => ({
      ...current,
      [fullCode]: nextQtyText,
      [codeKey]: nextQtyText
    }));
    // Cập nhật tổng dòng gộp theo mã gốc ngay khi gõ (dùng giá trị mới).
    const codes = scannedFullCodesByPrefixRef.current.get(prefixKey);
    let total = 0;
    if (codes?.size) {
      for (const code of codes.values()) {
        const text =
          normalizeMaterialCodeKey(code) === codeKey
            ? nextQtyText
            : scannedQtyByCode[code] || scannedQtyByCode[normalizeMaterialCodeKey(code)] || '1';
        const qty = parsePercentInput(text);
        total += Number.isFinite(qty) && qty > 0 ? qty : 0;
      }
    }
    const current = linesRef.current;
    const lineIndex = current.findIndex(line => normalizeMaterialCodeKey(line.code) === prefixKey && line.isScanned);
    if (lineIndex < 0) return;
    const nextLines = current.map((line, index) =>
      index === lineIndex ? { ...line, quantity: String(Math.round(total * 10000) / 10000) } : line
    );
    linesRef.current = nextLines;
    setLines(nextLines);
  };
  const pendingScannedProductDetails = scannedProductDetails.filter(
    detail => !savedProductBatchCodes.has(normalizeMaterialCodeKey(detail.fullCode))
  );
  const khoScanMaPhieuRef = useRef<string>('');
  const khoScanQueueRef = useRef<Promise<void>>(Promise.resolve());

  const ensureKhoScanMaPhieu = () => {
    const editing = String(editSlipCode || '').trim();
    if (editing) {
      khoScanMaPhieuRef.current = editing;
      return editing;
    }
    if (!khoScanMaPhieuRef.current) khoScanMaPhieuRef.current = newSlipCode || generateWarehouseSlipPreviewCode(slipType);
    return khoScanMaPhieuRef.current;
  };

  useEffect(() => {
    if (editSlipCode || selectedProductSlipCode || savedProductBatchCodes.size > 0) return;
    const prefix = slipType === 'nhap' ? 'PN' : 'PX';
    const token = machineSlipCodeToken(machine);
    if (!newSlipCode.startsWith(`${prefix}-`)) return;
    const parts = newSlipCode.split('-');
    const datePart = parts[parts.length - 2] ?? '';
    const hasToken = parts.length >= 4 && /^\d{8}$/.test(datePart);
    const currentToken = hasToken ? parts.slice(1, -2).join('-') : '';
    if (currentToken === token) return;
    const next = generateWarehouseSlipPreviewCode(slipType, machine);
    if (!khoScanMaPhieuRef.current || khoScanMaPhieuRef.current === newSlipCode) {
      khoScanMaPhieuRef.current = next;
    }
    setNewSlipCode(next);
  }, [machine, slipType, editSlipCode, selectedProductSlipCode, savedProductBatchCodes, newSlipCode]);

  const createNewProductSlip = useCallback(() => {
    const code = generateWarehouseSlipPreviewCode(slipType);
    setProductExportView('thuc-hien');
    setSelectedProductSlipCode('');
    setShippingOrderId('');
    setNewSlipCode(code);
    khoScanMaPhieuRef.current = '';
    scannedFullCodesByPrefixRef.current.clear();
    setSavedProductBatchCodes(new Set());
    setScannedSavedAtByCode({});
    setScannedQtyByCode({});
    const emptyLines = [createWarehouseLineDraft()];
    linesRef.current = emptyLines;
    setLines(emptyLines);
    setSlipDate(new Date().toISOString().slice(0, 10));
    setNote('');
    setSelectedShifts([]);
    setMachine('');
    setCreatedBy(loginName);
    setActionMessage('');
    setFormError('');
  }, [loginName, slipType]);

  const loadOpenProductSlip = useCallback(async (slip: OpenProductSlip) => {
    const slipCode = String(slip.ma_phieu || '').trim();
    const records: SavedProductScanRow[] = [];
    for (let offset = 0; ; offset += 100) {
      const params = new URLSearchParams({
        loai_phieu: slipType,
        ma_phieu: slipCode,
        limit: '100',
        offset: String(offset)
      });
      const response = await fetch(`/api/kho/chi-tiet?${params.toString()}`);
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(readApiErrorMessage(response, data, 'Không tải được mã đã lưu của phiếu.'));
      const page = Array.isArray(data?.records) ? data.records as SavedProductScanRow[] : [];
      records.push(...page);
      if (offset + page.length >= (Number(data?.total) || 0) || !page.length) break;
    }

    const grouped = new Map<string, WarehouseSlipLineDraft>();
    const codesByPrefix = new Map<string, Map<string, string>>();
    const savedAtByCode: Record<string, string> = {};
    const qtyByCode: Record<string, string> = {};
    for (const row of records) {
      const fullCode = String(row.ma_sp_quet || row.ma_sp || '').trim();
      const baseCode = warehouseCodePrefix(String(row.ma_sp || fullCode));
      const prefixKey = normalizeMaterialCodeKey(baseCode);
      if (!fullCode || !prefixKey) continue;
      const fullCodeKey = normalizeMaterialCodeKey(fullCode);
      const rowQty = Number(row.so_luong);
      const qtyText = Number.isFinite(rowQty) && rowQty > 0 ? String(rowQty) : '1';
      let codes = codesByPrefix.get(prefixKey);
      if (!codes) codesByPrefix.set(prefixKey, (codes = new Map()));
      codes.set(fullCodeKey, fullCode);
      savedAtByCode[fullCode] = String(row.created_at || new Date().toISOString());
      qtyByCode[fullCode] = qtyText;
      qtyByCode[fullCodeKey] = qtyText;
      const item =
        productCatalogByKey.get(prefixKey) ||
        itemOptions.find(option => normalizeMaterialCodeKey(option.code) === prefixKey);
      const line = grouped.get(prefixKey);
      if (line) line.quantity = String((Number(line.quantity) || 0) + (Number(row.so_luong) || 1));
      else {
        grouped.set(prefixKey, {
          ...createWarehouseLineDraft(),
          code: baseCode,
          name: String(row.ten_sp || item?.name || ''),
          unit: item?.unit || '',
          quantity: String(Number(row.so_luong) || 1),
          isScanned: true
        });
      }
    }

    scannedFullCodesByPrefixRef.current.clear();
    codesByPrefix.forEach((codes, key) => scannedFullCodesByPrefixRef.current.set(key, codes));
    const loadedLines = [...grouped.values()];
    const nextLines = loadedLines.length ? loadedLines : [createWarehouseLineDraft()];
    linesRef.current = nextLines;
    setLines(nextLines);
    setSavedProductBatchCodes(new Set([...codesByPrefix.values()].flatMap(codes => [...codes.values()]).map(normalizeMaterialCodeKey)));
    setScannedSavedAtByCode(savedAtByCode);
    setScannedQtyByCode(qtyByCode);
    setProductExportView('lap-phieu');
    setSelectedProductSlipCode(slipCode);
    setNewSlipCode(slipCode);
    khoScanMaPhieuRef.current = slipCode;
    setSlipDate(String(slip.ngay || new Date().toISOString().slice(0, 10)).slice(0, 10));
    setCreatedBy(String(slip.nhan_su || loginName));
    setSelectedShifts(parseWarehouseShiftSelection(slip.ca || ''));
    setMachine(String(slip.may || '').trim());
    setNote(String(slip.ghi_chu || ''));
    setActionMessage('');
    setFormError('');
  }, [itemOptions, productCatalogByKey, loginName, slipType]);

  // Effect tải danh sách phiếu chỉ chạy khi đổi kho/loại phiếu/làm mới; không phụ thuộc callback đổi theo dữ liệu tải trễ.
  const loadOpenProductSlipRef = useRef(loadOpenProductSlip);
  const createNewProductSlipRef = useRef(createNewProductSlip);
  const selectedProductSlipCodeRef = useRef(selectedProductSlipCode);
  loadOpenProductSlipRef.current = loadOpenProductSlip;
  createNewProductSlipRef.current = createNewProductSlip;
  selectedProductSlipCodeRef.current = selectedProductSlipCode;

  const handleProductSlipSelection = (code: string) => {
    if (code === selectedProductSlipCode) return;
    if (pendingScannedProductDetails.length && !window.confirm('Các mã mới quét chưa lưu đợt. Đổi phiếu sẽ xóa chúng khỏi danh sách hiện tại. Tiếp tục?')) return;
    if (!code) {
      createNewProductSlip();
      return;
    }
    const selected = openProductSlips.find(slip => slip.ma_phieu === code);
    if (!selected) return;
    setShippingOrderId('');
    setIsLoadingProductSlips(true);
    void loadOpenProductSlip(selected)
      .catch((error: any) => setFormError(showSaveFailure(error, 'Không tải được phiếu chưa chốt.')))
      .finally(() => setIsLoadingProductSlips(false));
  };

  // Phiếu gắn với lệnh qua [LXH:mã] trong ghi chú: đổi lệnh thì chuyển sang phiếu chưa chốt của lệnh đó, không có thì phiếu mới.
  const handleShippingOrderChange = async (id: string) => {
    if (id === shippingOrderId) return;
    const order = shippingOrders.find(item => item.id === id);
    const tag = order ? normalizeMaterialCodeKey(order.ma_lenh) : '';
    const findByTag = (slips: OpenProductSlip[]) =>
      tag
        ? slips.find(slip => {
            const code = String(slip.ghi_chu || '').match(/\[LXH:([^\]]+)\]/i)?.[1]?.trim();
            return code && normalizeMaterialCodeKey(code) === tag;
          })
        : undefined;
    // Luôn tìm phiếu chưa chốt của lệnh (kể cả khi đang ở phiếu trắng) để quét bổ sung vào đúng phiếu cũ, không tạo đợt mới.
    let existing = findByTag(openProductSlips);
    if (!existing && tag && warehouseName.trim()) {
      try {
        const params = new URLSearchParams({ loai_phieu: slipType, kho: warehouseName.trim(), limit: '100' });
        const res = await fetch(`/api/kho/phieu?${params.toString()}`);
        const data = await res.json().catch(() => ({}));
        const fresh = res.ok && Array.isArray(data?.records) ? data.records as OpenProductSlip[] : [];
        if (fresh.length) {
          setOpenProductSlips(fresh);
          existing = findByTag(fresh);
        }
      } catch {
        // Không tải được danh sách thì dùng danh sách hiện có.
      }
    }
    if (existing && existing.ma_phieu === selectedProductSlipCode) {
      setShippingOrderId(id);
      return;
    }
    const hasSlip = Boolean(selectedProductSlipCode) || lines.some(line => line.code.trim());
    if (!existing && !hasSlip && !pendingScannedProductDetails.length) {
      setShippingOrderId(id);
      return;
    }
    if (pendingScannedProductDetails.length && !window.confirm('Các mã mới quét chưa lưu đợt. Đổi lệnh xuất sẽ xóa chúng khỏi danh sách hiện tại. Tiếp tục?')) return;
    if (existing) {
      setIsLoadingProductSlips(true);
      try {
        await loadOpenProductSlip(existing);
        // Ngày phiếu quyết định danh sách lệnh hiển thị; giữ theo ngày của lệnh để không bị bỏ chọn.
        const orderDay = order?.ngay_xuat.slice(0, 10);
        if (orderDay) setSlipDate(orderDay);
        setShippingOrderId(id);
      } catch (error: any) {
        setFormError(showSaveFailure(error, 'Không tải được phiếu chưa chốt.'));
      } finally {
        setIsLoadingProductSlips(false);
      }
      return;
    }
    const day = slipDate;
    createNewProductSlip();
    setSlipDate(day);
    setShippingOrderId(id);
  };

  const handleOpenMachineImport = async () => {
    const maPhieu = selectedProductSlipCode.trim();
    if (!maPhieu) {
      setFormError('Chọn phiếu nhập trước khi nhập từ máy.');
      return;
    }
    setMachineImportOpen(true);
    setMachineImportLoading(true);
    setMachineImportRows([]);
    setFormError('');
    try {
      const res = await fetch(`/api/kho-cho?ma_phieu=${encodeURIComponent(maPhieu)}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(readApiErrorMessage(res, data, 'Không tải được mã từ máy.'));
      const rows = (Array.isArray(data?.records) ? data.records : []).map((row: Record<string, unknown>) => {
        const maSp = String(row.ma_sp || '').trim();
        const maSpQuet = String(row.ma_sp_quet || '').trim();
        const codeKey = normalizeMaterialCodeKey(warehouseCodePrefix(maSp || maSpQuet));
        const catalog =
          productCatalogByKey.get(codeKey) ||
          itemOptions.find(option => normalizeMaterialCodeKey(option.code) === codeKey);
        return {
          id: String(row.id || ''),
          ma_sp: maSp,
          ma_sp_quet: maSpQuet,
          ten_sp: String(row.ten_sp || catalog?.name || '').trim(),
          don_vi: String(row.don_vi || catalog?.unit || '').trim(),
          so_luong: Number(row.so_luong) || 1
        };
      }).filter((row: { ma_sp_quet: string }) => row.ma_sp_quet);
      setMachineImportRows(rows);
    } catch (error: unknown) {
      setMachineImportOpen(false);
      setFormError(error instanceof Error ? error.message : 'Không tải được mã từ máy.');
    } finally {
      setMachineImportLoading(false);
    }
  };

  const handleConfirmMachineImport = async () => {
    const maPhieu = selectedProductSlipCode.trim();
    if (!maPhieu || machineImportRows.length === 0) return;
    setMachineImportSaving(true);
    setFormError('');
    try {
      const res = await fetch('/api/kho-cho/xac-nhan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ma_phieu: maPhieu })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(readApiErrorMessage(res, data, 'Không xác nhận nhập kho được.'));
      const saved = Number(data.saved) || 0;
      const blocked = Array.isArray(data.blocked) ? data.blocked.length : 0;
      setActionMessage(
        blocked
          ? `Đã ghi ${saved} mã vào nhap_kho. ${blocked} mã đã có trên phiếu khác nên giữ lại trong kho chờ.`
          : `Đã ghi ${saved} mã từ máy vào nhap_kho của phiếu ${maPhieu}.`
      );
      setMachineImportOpen(false);
      setMachineImportRows([]);
      setProductExportView('lap-phieu');
      setMachineImportNonce(value => value + 1);
    } catch (error: unknown) {
      setFormError(error instanceof Error ? error.message : 'Không xác nhận nhập kho được.');
    } finally {
      setMachineImportSaving(false);
    }
  };

  const handleDeleteSelectedProductSlip = async () => {
    const slipCode = selectedProductSlipCode.trim();
    const slip = openProductSlips.find(item => item.ma_phieu === slipCode);
    if (!slipCode || slip?.status !== 'chua_chot' || !canDelete) return;
    if (!window.confirm(`Xóa phiếu tạm ${slipCode} cùng toàn bộ mã QR đã lưu và thông tin liên quan? Các mã đang quét chưa lưu cũng sẽ bị xóa khỏi màn hình. Thao tác này không thể hoàn tác.`)) return;

    setIsDeletingProductSlip(true);
    setFormError('');
    try {
      const response = await fetch(`/api/kho/phieu/${encodeURIComponent(slipCode)}?draft=true`, { method: 'DELETE' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(readApiErrorMessage(response, data, 'Không thể xóa phiếu tạm.'));

      setOpenProductSlips(current => current.filter(item => item.ma_phieu !== slipCode));
      createNewProductSlip();
      setReason('');
      setProductionOrderCodes([]);
      setMachine('');
      setSelectedShifts([]);
      setRecipient('');
      setDeliverer('');
      setWarehouseLocation('HCM');
      setProductExportView('lap-phieu');
      showAppToast(`Đã xóa phiếu tạm ${slipCode}.`, 'success');
    } catch (error: any) {
      setFormError(showSaveFailure(error, 'Không thể xóa phiếu tạm.'));
    } finally {
      setIsDeletingProductSlip(false);
    }
  };

  /**
   * Xếp hàng tuần tự POST /api/kho/quet — UI không await.
   * Mỗi job chờ job trước xong (kể cả lỗi) rồi mới gửi, tránh race tồn `kho`.
   */
  const syncScanToKhoDb = (payload: {
    fullCode: string;
    name: string;
    unit: string;
    maPhieu: string;
    loaiPhieu: 'nhap' | 'xuat';
    loai: string;
    nhanSu: string;
    ngay: string;
  }) => {
    khoScanQueueRef.current = khoScanQueueRef.current
      .catch(() => undefined)
      .then(async () => {
        try {
          const res = await fetch('/api/kho/quet', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              loai_phieu: payload.loaiPhieu,
              ma_sp: payload.fullCode,
              ma_phieu: payload.maPhieu || khoScanMaPhieuRef.current,
              loai: payload.loai,
              ten_sp: payload.name || '',
              don_vi: payload.unit || '',
              nhan_su: payload.nhanSu,
              ngay: payload.ngay,
              so_luong: 1
            })
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            console.warn('[kho/quet]', data?.error || res.statusText);
            return;
          }
          if (data?.ma_phieu) {
            khoScanMaPhieuRef.current = String(data.ma_phieu);
          }
          if (data?.line?.created_at) {
            setScannedSavedAtByCode(current => ({ ...current, [payload.fullCode]: String(data.line.created_at) }));
          }
        } catch (err: any) {
          console.warn('[kho/quet]', err?.message || err);
        }
      });
  };

  /**
   * Nhập kho và Xuất kho là hai phiếu độc lập. Không giữ các dòng của form
   * trước khi người dùng đổi loại phiếu, vì điều này làm NVL vừa tự điền cho
   * phiếu xuất xuất hiện nhầm trong phiếu nhập (và ngược lại).
   */
  const handleSlipModeChange = (nextSlipType: WarehouseSlipType, nextIsXuatTreoMode: boolean) => {
    const modeChanged = slipType !== nextSlipType || isXuatTreoMode !== nextIsXuatTreoMode;
    if (!modeChanged) return;

    clearSavedPrint();
    setSlipType(nextSlipType);
    setIsXuatTreoMode(nextIsXuatTreoMode);
    setProductExportView('thuc-hien');
    if (!editSlipCode) {
      const nextSlipCode = generateWarehouseSlipPreviewCode(nextSlipType);
      setNewSlipCode(nextSlipCode);
      khoScanMaPhieuRef.current = nextSlipCode;
    }
    setReason('');
    setNote('');
    setProductionOrderCodes([]);
    setProductionOrderSearch('');
    setProductionOrderPickerOpen(false);
    setMachine('');
    setSelectedShifts([]);
    setRecipient('');
    setDeliverer('');
    setAvgInboundPriceByKey({});
    setFormError('');
    setActionMessage('');
    const emptyLines = [createWarehouseLineDraft()];
    linesRef.current = emptyLines;
    setLines(emptyLines);
    scannedFullCodesByPrefixRef.current.clear();
    setSavedProductBatchCodes(new Set());
    setScannedSavedAtByCode({});
    setScannedQtyByCode({});
  };

  // Tổng SL trên modal: cộng SL từng mã QR (xuất TP có thể là 1/2, 1/3…).
  const scannedItemCount = isEditingProductInbound
    ? scannedProductDetails.length
    : scannedProductDetails.reduce((total, detail) => {
        const qty = parsePercentInput(detail.quantity);
        return total + (Number.isFinite(qty) && qty > 0 ? qty : 0);
      }, 0);

  /** Quét chỉ cập nhật phiếu nháp; mã QR sẽ được ghi vào DB kho khi bấm Lưu đợt. */
  const addLineFromScan = async (raw: string): Promise<boolean | 'duplicate'> => {
    if (editSlipCode && warehouseKind === 'san_pham' && slipType === 'nhap' && isLoadingExistingProductScans) {
      setFormError('Đang tải mã QR cũ của phiếu, vui lòng đợi rồi quét tiếp.');
      return false;
    }
    const fullCode = String(raw ?? '').trim();
    if (!fullCode) return false;
    const current = linesRef.current;
    const prefix = warehouseCodePrefix(fullCode);
    const prefixKey = normalizeMaterialCodeKey(prefix);
    const fullCodeKey = normalizeMaterialCodeKey(fullCode);

    if (
      slipType === 'xuat' &&
      warehouseKind === 'san_pham' &&
      shippingOrderId &&
      !shippingOrderItems.some(item => normalizeMaterialCodeKey(item.code) === prefixKey)
    ) {
      const message = `Mã ${fullCode} không nằm trong lệnh xuất hàng này, không thể quét.`;
      setFormError(message);
      showAppToast(message, 'error');
      return false;
    }

    // Thành phẩm: mã quét phải ra được 1 SP trong danh mục, không thì không ghi (tránh lưu "mã trơn" không tên).
    if (
      warehouseKind === 'san_pham' &&
      productCatalogByKey.size > 0 &&
      !productCatalogByKey.has(prefixKey) &&
      !itemOptions.some(option => normalizeMaterialCodeKey(option.code) === prefixKey)
    ) {
      const message = `Mã ${fullCode} không khớp sản phẩm nào trong danh mục — kiểm tra lại tem/đầu đọc rồi quét lại.`;
      setFormError(message);
      showAppToast(message, 'error');
      return false;
    }

    const scannedForPrefix = scannedFullCodesByPrefixRef.current.get(prefixKey);
    if (scannedForPrefix?.has(fullCodeKey)) {
      return 'duplicate';
    }

    const patch = { ...resolveLinePatchForCode(fullCode), quantity: '1', isScanned: true };
    if (scannedForPrefix) {
      scannedForPrefix.set(fullCodeKey, fullCode);
    } else {
      scannedFullCodesByPrefixRef.current.set(prefixKey, new Map([[fullCodeKey, fullCode]]));
    }
    setScannedQtyByCode(currentQty => ({
      ...currentQty,
      [fullCode]: '1',
      [fullCodeKey]: '1'
    }));

    const canonicalCodeKey = normalizeMaterialCodeKey(patch.code);
    const existingIndex = canonicalCodeKey
      ? current.findIndex(line => line.code.trim() && normalizeMaterialCodeKey(line.code) === canonicalCodeKey)
      : -1;
    const draft = createWarehouseLineDraft();
    const emptyIndex = current.findIndex(line => !line.code.trim());
    let targetKey: string;
    let nextLines: WarehouseSlipLineDraft[];
    if (existingIndex >= 0) {
      targetKey = current[existingIndex].key;
      nextLines = current.map((line, idx) => {
        if (idx !== existingIndex) return line;
        const nextQuantity = (parsePercentInput(line.quantity) || 0) + 1;
        return { ...line, ...patch, quantity: String(nextQuantity), isScanned: true };
      });
    } else if (emptyIndex >= 0) {
      targetKey = current[emptyIndex].key;
      nextLines = current.map((line, idx) => (idx === emptyIndex ? { ...line, ...patch } : line));
    } else {
      targetKey = draft.key;
      nextLines = [...current, { ...draft, ...patch }];
    }
    linesRef.current = nextLines;
    setLines(nextLines);
    setFormError('');

    if (warehouseKind !== 'san_pham') {
      syncScanToKhoDb({
        fullCode,
        name: patch.name || '',
        unit: patch.unit || '',
        maPhieu: ensureKhoScanMaPhieu(),
        loaiPhieu: slipType === 'xuat' ? 'xuat' : 'nhap',
        loai: warehouseKind,
        nhanSu: createdBy.trim() || loginName,
        ngay: slipDate
      });
    }

    if ((warehouseKind === 'nvl' || warehouseKind === 'tai_che') && slipType === 'xuat') {
      void loadNvlAvgInboundPrice(patch.code, slipDate, {
        lineKey: targetKey,
        applySuggestion: true,
        forceOverwrite: true
      });
    }
    return true;
  };

  /** Thêm mã SP thủ công (không quét) vào đợt đang thực hiện — cùng luồng với quét. */
  const handleManualProductAdd = async (codeRaw: string) => {
    const code = String(codeRaw || '').trim();
    if (!code) return;
    const result = await addLineFromScan(code);
    if (result === true) {
      setManualProductAddOpen(false);
      setFormError('');
      return;
    }
    if (result === 'duplicate') {
      const message = `Mã ${code} đã có trong đợt — không thêm trùng.`;
      setFormError(message);
      showAppToast(message, 'error');
    }
  };

  const removeScannedProduct = async (fullCode: string, qtyHint?: string) => {
    const prefixKey = normalizeMaterialCodeKey(warehouseCodePrefix(fullCode));
    const codes = scannedFullCodesByPrefixRef.current.get(prefixKey);
    if (!codes) return;
    const fullCodeKey = normalizeMaterialCodeKey(fullCode);
    if (!codes.has(fullCodeKey)) return;

    if (scannedSavedAtByCode[fullCode]) {
      setIsSaving(true);
      try {
        const params = new URLSearchParams({ loai_phieu: slipType, ma_phieu: ensureKhoScanMaPhieu(), ma_sp_quet: fullCode });
        const res = await fetch(`/api/kho/chi-tiet?${params.toString()}`, { method: 'DELETE' });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(readApiErrorMessage(res, data, `Không thể xóa mã ${fullCode} khỏi đợt.`));
      } catch (error: any) {
        setFormError(showSaveFailure(error, 'Không thể xóa mã khỏi đợt.'));
        setIsSaving(false);
        return;
      }
      setIsSaving(false);
    }

    codes.delete(fullCodeKey);
    if (!codes.size) scannedFullCodesByPrefixRef.current.delete(prefixKey);
    const removedQty = parsePercentInput(
      qtyHint || scannedQtyByCode[fullCode] || scannedQtyByCode[fullCodeKey] || '1'
    );
    setScannedSavedAtByCode(current => {
      const next = { ...current };
      delete next[fullCode];
      return next;
    });
    setScannedQtyByCode(current => {
      const next = { ...current };
      delete next[fullCode];
      delete next[fullCodeKey];
      return next;
    });

    const current = linesRef.current;
    const lineIndex = current.findIndex(line => normalizeMaterialCodeKey(line.code) === prefixKey && line.isScanned);
    if (lineIndex < 0) return;
    const line = current[lineIndex];
    const quantity = parsePercentInput(line.quantity) || 0;
    const subtract = Number.isFinite(removedQty) && removedQty > 0 ? removedQty : 1;
    const nextQty = Math.round((quantity - subtract) * 10000) / 10000;
    const nextLines = nextQty > 0
      ? current.map((item, index) => index === lineIndex ? { ...item, quantity: String(nextQty) } : item)
      : current.filter((_, index) => index !== lineIndex);
    const withBlankLine = nextLines.length ? nextLines : [createWarehouseLineDraft()];
    linesRef.current = withBlankLine;
    setLines(withBlankLine);
  };

  const isMaterialWarehouse = warehouseKind === 'nvl' || warehouseKind === 'tai_che';
  const isNvlExport = isMaterialWarehouse && slipType === 'xuat';
  const isNvlInbound = isMaterialWarehouse && slipType === 'nhap';
  const showQrScanButtons = warehouseKind !== 'nvl' && warehouseKind !== 'hang_hong';
  // Phiếu xuất kho NVL dùng lệnh SX để tự lập các dòng theo định mức BOM.
  // Các loại phiếu xuất khác không có luồng này.
  // Xuất kho NVL không còn tự điền theo lệnh SX — thủ kho lấy dòng từ yêu cầu xuất vật tư của công nhân.
  const showOrderFields = false;
  const showMaterialRequests = isNvlExport && !editSlipCode;

  useEffect(() => {
    if (!showMaterialRequests) return;
    let cancelled = false;
    const params = new URLSearchParams({ trang_thai: 'cho_xu_ly' });
    const day = slipDate.trim().slice(0, 10);
    if (day) {
      params.set('tu_ngay', day);
      params.set('den_ngay', day);
    }
    void fetch(`/api/yeu-cau-xuat-kho?${params.toString()}`)
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (!cancelled && data) setMaterialRequests(Array.isArray(data.requests) ? data.requests : []);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [showMaterialRequests, pageRefreshNonce, exportedRefreshNonce, slipDate]);

  /** Yêu cầu trong ngày phiếu (API đã lọc ngày). */
  const dayMaterialRequests = useMemo(() => {
    const day = slipDate.trim().slice(0, 10);
    if (!day) return materialRequests;
    return materialRequests.filter(request => {
      const reqDay = String(request.ngay || '').trim().slice(0, 10);
      return !reqDay || reqDay === day;
    });
  }, [materialRequests, slipDate]);

  /** Khớp thêm Ca / Máy form (máy: mã ↔ tên qua danh mục). */
  const matchedMaterialRequests = useMemo(() => {
    const formShifts = selectedShifts.map(shift => String(shift || '').trim()).filter(Boolean);
    const formMachine = machine.trim();
    return dayMaterialRequests.filter(request => {
      if (formShifts.length > 0) {
        const reqCa = String(request.ca || '').trim();
        if (!reqCa) return false;
        const caOk = formShifts.some(
          formShift => shiftNamesMatch(formShift, reqCa) || formShift === reqCa
        );
        if (!caOk) return false;
      }
      if (formMachine) {
        const reqMay = String(request.may || '').trim();
        if (!reqMay) return false;
        if (!warehouseMachineMatchesFilter(formMachine, reqMay, machineOptions)) return false;
      }
      return true;
    });
  }, [dayMaterialRequests, selectedShifts, machine, machineOptions]);

  /**
   * Hiện đủ yêu cầu trong ngày: ưu tiên khớp Ca/Máy;
   * nếu form Ca/Máy khác (vd form 12C1 mà phiếu 12C2) vẫn hiện list ngày để chọn.
   */
  const filteredMaterialRequests = useMemo(() => {
    if (matchedMaterialRequests.length > 0) return matchedMaterialRequests;
    return dayMaterialRequests;
  }, [matchedMaterialRequests, dayMaterialRequests]);

  const materialRequestsShowDayFallback =
    matchedMaterialRequests.length === 0 && dayMaterialRequests.length > 0;

  useEffect(() => {
    if (!activeRequestCode) return;
    if (filteredMaterialRequests.some(request => request.ma_yeu_cau === activeRequestCode)) return;
    setActiveRequestCode('');
  }, [filteredMaterialRequests, activeRequestCode]);

  const handleDeleteMaterialRequest = async (code: string) => {
    if (!window.confirm(`Xóa yêu cầu ${code}? Thao tác này không thể hoàn tác.`)) return;
    try {
      const res = await fetch(`/api/yeu-cau-xuat-kho/${encodeURIComponent(code)}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(readApiErrorMessage(res, data, 'Không xóa được yêu cầu.'));
      setMaterialRequests(current => current.filter(request => request.ma_yeu_cau !== code));
      setActiveRequestCode('');
      showAppToast(`Đã xóa yêu cầu ${code}.`);
    } catch (error: any) {
      setFormError(showSaveFailure(error, 'Không xóa được yêu cầu.'));
    }
  };

  const applyMaterialRequest = (request: MaterialRequest) => {
    setActiveRequestCode(request.ma_yeu_cau);
    setSlipDate(request.ngay);
    setSelectedShifts(parseWarehouseShiftSelection(request.ca || undefined));
    setMachine(request.may || '');
    setReason(`Xuất NVL theo yêu cầu ${request.ma_yeu_cau}`);
    setNote(request.nguoi_yc ? `Người yêu cầu: ${request.nguoi_yc}` : '');
    const next = request.lines.map(line => {
      const qty = String(line.so_luong);
      return createWarehouseLineDraftFromPrefill({
        code: line.ma_nvl,
        name: line.ten_nvl || '',
        unit: line.don_vi || '',
        quantity: qty,
        documentQuantity: qty
      } as Parameters<typeof createWarehouseLineDraftFromPrefill>[0]);
    });
    const withBlank = next.length ? next : [createWarehouseLineDraft()];
    linesRef.current = withBlank;
    setLines(withBlank);
    setFormError('');
  };
  const showProductExportTabs = warehouseKind === 'san_pham' && !isXuatTreoMode;
  // Lệnh xuất hàng chỉ dùng cho xuất kho thành phẩm — Kho NVL dùng form thêm dòng thủ công.
  const showShippingOrderPicker =
    slipType === 'xuat' &&
    !isXuatTreoMode &&
    warehouseKind === 'san_pham' &&
    !isDefectiveFinishedGoodsWarehouseName(selectedWarehouseName) &&
    Boolean(selectedWarehouseName);

  // Kho thành phẩm lỗi không theo lệnh xuất: bỏ lệnh đã chọn ở kho trước để không chặn quét/lưu.
  useEffect(() => {
    if (!showShippingOrderPicker && shippingOrderId) setShippingOrderId('');
  }, [showShippingOrderPicker, shippingOrderId]);

  useEffect(() => {
    if (!showShippingOrderPicker) return;
    let cancelled = false;
    setShippingOrdersLoading(true);
    void (async () => {
      try {
        const res = await fetch('/api/lenh-xuat-hang');
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(readApiErrorMessage(res, data, 'Không tải được phiếu xuất hàng.'));
        if (!cancelled) setShippingOrders(normalizeShippingOrders(data));
      } catch {
        if (!cancelled) setShippingOrders([]);
      } finally {
        if (!cancelled) setShippingOrdersLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [showShippingOrderPicker, pageRefreshNonce, exportedRefreshNonce]);

  useEffect(() => {
    if (!showShippingOrderPicker) return;
    let cancelled = false;
    void fetch('/api/kho/lenh-xuat-da-xuat')
      .then((res): Promise<any> => (res.ok ? res.json() : Promise.resolve({})))
      .then(data => {
        if (!cancelled) setExportedByOrder(data?.exported && typeof data.exported === 'object' ? data.exported : {});
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [showShippingOrderPicker, pageRefreshNonce, exportedRefreshNonce]);

  const shippingOrdersForDate = useMemo(() => {
    const day = slipDate.trim().slice(0, 10);
    return shippingOrders
      .filter(order => order.ngay_xuat.slice(0, 10) === day)
      .filter(order => !/^(đã xuất|đang giao|đã giao|(bị )?hủy)$/i.test(order.trang_thai.trim()))
      // Đã xuất đủ (phiếu chốt) → ẩn khỏi sổ, kể cả đang chọn trước đó.
      .filter(
        order =>
          !isShippingOrderFullyExported(order, resolveExportedByOrderCode(exportedByOrder, order.ma_lenh))
      )
      .sort((a, b) => compareShippingCodes(a.ma_lenh, b.ma_lenh));
  }, [shippingOrders, slipDate, exportedByOrder]);

  useEffect(() => {
    const orderCode = selectedProductSlipCode && slipType === 'xuat'
      ? note.match(/\[LXH:([^\]]+)\]/i)?.[1]?.trim()
      : '';
    const linkedOrder = orderCode && shippingOrders.find(order =>
      normalizeMaterialCodeKey(order.ma_lenh) === normalizeMaterialCodeKey(orderCode)
    );
    if (linkedOrder) setShippingOrderId(current => current || linkedOrder.id);
  }, [note, selectedProductSlipCode, shippingOrders, slipType]);

  useEffect(() => {
    if (!shippingOrderId) return;
    if (!shippingOrdersForDate.some(order => order.id === shippingOrderId)) {
      setShippingOrderId('');
    }
  }, [shippingOrderId, shippingOrdersForDate]);

  useEffect(() => {
    setExtraBagLines([]);
  }, [shippingOrderId, newSlipCode]);

  const shippingOrderItems = useMemo(() => {
    const order = shippingOrdersForDate.find(item => item.id === shippingOrderId);
    if (!order) return [];
    const byCode = new Map<string, { code: string; name: string; qty: number }>();
    for (const line of order.chi_tiet) {
      const code = line.ma_sp.trim();
      const name = line.ten_sp.trim();
      if (!code && !name) continue;
      const key = (code || name).replace(/\s+/g, '').toUpperCase();
      const current = byCode.get(key) || { code: code || '—', name, qty: 0 };
      current.qty += Number(line.so_luong) || 0;
      if (!current.name && name) current.name = name;
      byCode.set(key, current);
    }
    return [...byCode.values()];
  }, [shippingOrdersForDate, shippingOrderId]);
  const shippingOrderQtyTotal = shippingOrderItems.reduce((sum, item) => sum + item.qty, 0);
  // "Đã quét" tăng ngay khi quét; Lưu đợt loại mã không hợp lệ (trùng) nên số tự giảm theo.
  const countScansByOrderCode = (details: typeof scannedProductDetails) => {
    const map = new Map<string, number>();
    for (const detail of details) {
      const key = normalizeMaterialCodeKey(warehouseCodePrefix(detail.fullCode) || detail.fullCode);
      const qty = parsePercentInput(detail.quantity);
      if (!key || !Number.isFinite(qty) || qty <= 0) continue;
      map.set(key, (map.get(key) || 0) + qty);
    }
    return map;
  };
  const isDetailSaved = (detail: (typeof scannedProductDetails)[number]) =>
    Boolean(detail.savedAt) || savedProductBatchCodes.has(normalizeMaterialCodeKey(detail.fullCode));
  const savedQtyByOrderCode = countScansByOrderCode(scannedProductDetails.filter(isDetailSaved));
  const pendingQtyByOrderCode = countScansByOrderCode(scannedProductDetails.filter(detail => !isDetailSaved(detail)));
  const bagOptions = shippingOrderItems.filter(item => isManualQtyProductName(item.name));
  const extraBagQtyByCode = new Map<string, number>();
  for (const bag of extraBagLines) {
    const key = normalizeMaterialCodeKey(bag.code);
    extraBagQtyByCode.set(key, (extraBagQtyByCode.get(key) || 0) + (Number(bag.quantity) || 0));
  }
  const selectedShippingOrderCode = shippingOrdersForDate.find(order => order.id === shippingOrderId)?.ma_lenh || '';
  const previouslyExported = normalizeExportedProductQty(resolveExportedByOrderCode(exportedByOrder, selectedShippingOrderCode));
  const shippingOrderScanRows = shippingOrderItems.map(item => {
    const key = normalizeMaterialCodeKey(item.code);
    const editedBagQty = bagQtyEdits[key];
    return {
      ...item,
      scanned: editedBagQty !== undefined
        ? Number(editedBagQty) || 0
        : (savedQtyByOrderCode.get(key) || 0) + (pendingQtyByOrderCode.get(key) || 0) + (extraBagQtyByCode.get(key) || 0),
      exported: previouslyExported[key] || 0,
      pending: 0
    };
  });
  const shippingOrderScanShort = shippingOrderScanRows.filter(item => !rollQtyAtLeast(item.exported + item.scanned, item.qty));
  const shippingOrderScanOver = shippingOrderScanRows.filter(item => rollQtyExceeds(item.exported + item.scanned + item.pending, item.qty));
  // Gắn lệnh xuất hàng vào ghi chú phiếu để biết lệnh nào đã xuất đủ.
  const noteWithoutOrderTag = note.replace(/\s*\[LXH:[^\]]+\]/gi, '').trim();
  const noteWithOrderTag =
    slipType === 'xuat' && warehouseKind === 'san_pham' && selectedShippingOrderCode
      ? `${noteWithoutOrderTag} [LXH:${selectedShippingOrderCode}]`.trim()
      : note.trim();
  const blockOverShippingExport =
    slipType === 'xuat' && warehouseKind === 'san_pham' && Boolean(shippingOrderId) && shippingOrderScanOver.length > 0;
  // Lưu phiếu xuất TP theo lệnh chỉ khi đã xuất đủ (Lưu đợt vẫn cho lưu từng phần).
  const blockShortShippingExport =
    slipType === 'xuat' && warehouseKind === 'san_pham' && Boolean(shippingOrderId) && shippingOrderScanShort.length > 0;
  const productDetailSlipCode = String(editSlipCode || newSlipCode || '').trim();

  useEffect(() => {
    if (!isEditingProductInbound || !editSlipCode) {
      setIsLoadingExistingProductScans(false);
      return;
    }
    let cancelled = false;
    const loadExistingScans = async () => {
      setIsLoadingExistingProductScans(true);
      setSavedProductBatchCodes(new Set());
      setScannedSavedAtByCode({});
      setScannedQtyByCode({});
      scannedFullCodesByPrefixRef.current.clear();
      try {
        const records: SavedProductScanRow[] = [];
        for (let offset = 0; ; offset += 100) {
          const params = new URLSearchParams({
            loai_phieu: 'nhap',
            ma_phieu: editSlipCode,
            limit: '100',
            offset: String(offset)
          });
          const response = await fetch(`/api/kho/chi-tiet?${params.toString()}`);
          const data = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(readApiErrorMessage(response, data, 'Không tải được mã QR đã quét.'));
          const page = Array.isArray(data?.records) ? data.records as SavedProductScanRow[] : [];
          records.push(...page);
          if (offset + page.length >= (Number(data?.total) || 0) || !page.length) break;
        }

        if (cancelled) return;
        const codesByPrefix = new Map<string, Map<string, string>>();
        const savedAtByCode: Record<string, string> = {};
        for (const row of records) {
          const fullCode = String(row.ma_sp_quet || row.ma_sp || '').trim();
          const prefixKey = normalizeMaterialCodeKey(warehouseCodePrefix(String(row.ma_sp || fullCode)));
          const fullCodeKey = normalizeMaterialCodeKey(fullCode);
          if (!fullCode || !prefixKey || !fullCodeKey) continue;
          let codes = codesByPrefix.get(prefixKey);
          if (!codes) codesByPrefix.set(prefixKey, (codes = new Map()));
          codes.set(fullCodeKey, fullCode);
          savedAtByCode[fullCode] = String(row.created_at || '');
        }
        scannedFullCodesByPrefixRef.current = codesByPrefix;
        setSavedProductBatchCodes(new Set([...codesByPrefix.values()].flatMap(codes => [...codes.keys()])));
        setScannedSavedAtByCode(savedAtByCode);
      } catch (error: unknown) {
        if (!cancelled) setFormError(error instanceof Error ? error.message : 'Không tải được mã QR đã quét.');
      } finally {
        if (!cancelled) setIsLoadingExistingProductScans(false);
      }
    };
    void loadExistingScans();
    return () => { cancelled = true; };
  }, [isEditingProductInbound, editSlipCode]);

  useEffect(() => {
    if (!showProductExportTabs || !warehouseName || editSlipCode) return;
    let cancelled = false;
    const loadOpenSlips = async () => {
      setIsLoadingProductSlips(true);
      const params = new URLSearchParams({ loai_phieu: slipType, kho: warehouseName, limit: '100' });
      try {
        const response = await fetch(`/api/kho/phieu?${params.toString()}`);
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(readApiErrorMessage(response, data, 'Không tải được phiếu chưa chốt.'));
        if (cancelled) return;
        const slips = Array.isArray(data?.records) ? data.records as OpenProductSlip[] : [];
        setOpenProductSlips(slips);
        const current = selectedProductSlipCodeRef.current;
        // Đang chọn phiếu còn trong danh sách thì giữ nguyên, không nhảy về phiếu đầu.
        if (current && slips.some(slip => slip.ma_phieu === current)) return;
        if (slips[0]) await loadOpenProductSlipRef.current(slips[0]);
        else createNewProductSlipRef.current();
      } catch (error: any) {
        if (cancelled) return;
        setOpenProductSlips([]);
        createNewProductSlipRef.current();
        setFormError(showSaveFailure(error, 'Không tải được phiếu chưa chốt.'));
      } finally {
        if (!cancelled) setIsLoadingProductSlips(false);
      }
    };
    void loadOpenSlips();
    return () => { cancelled = true; };
  }, [showProductExportTabs, warehouseName, slipType, editSlipCode, pageRefreshNonce]);

  useEffect(() => {
    if (!showProductExportTabs || productExportView !== 'lap-phieu' || !productDetailSlipCode || isEditingProductInbound) return;
    let cancelled = false;
    setLoadingProductSummary(true);
    setProductSummaryError('');
    setLines([]);
    fetch(`/api/kho/chi-tiet?loai_phieu=${slipType}&ma_phieu=${encodeURIComponent(productDetailSlipCode)}&summary=true`)
      .then(async res => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.error || 'Không tải được danh sách tổng hợp sản phẩm.');
        if (!cancelled) setSavedProductSummary(Array.isArray(data?.records) ? data.records : []);
      })
      .catch((err: any) => {
        if (cancelled) return;
        setSavedProductSummary([]);
        setProductSummaryError(err?.message || 'Không tải được danh sách tổng hợp sản phẩm.');
      })
      .finally(() => { if (!cancelled) setLoadingProductSummary(false); });
    return () => { cancelled = true; };
  }, [showProductExportTabs, productExportView, slipType, productDetailSlipCode, scannedSavedAtByCode, isEditingProductInbound, machineImportNonce, pageRefreshNonce]);

  useEffect(() => {
    if (!showProductExportTabs || productExportView !== 'lap-phieu' || isEditingProductInbound || loadingProductSummary || productSummaryError) return;
    setBagQtyEdits({});
    setLines(savedProductSummary.map(row => {
      const code = String(row.ma_sp || '').trim();
      const codeKey = normalizeMaterialCodeKey(warehouseCodePrefix(code));
      const item =
        productCatalogByKey.get(codeKey) ||
        itemOptions.find(option => normalizeMaterialCodeKey(option.code) === codeKey);
      return {
        ...createWarehouseLineDraft(),
        code,
        name: String(row.ten_sp || item?.name || ''),
        unit: item?.unit || '',
        quantity: String(row.so_luong || 0),
        documentQuantity: String(row.so_luong || 0)
      };
    }));
  }, [showProductExportTabs, productExportView, isEditingProductInbound, loadingProductSummary, productSummaryError, savedProductSummary, itemOptions, productCatalogByKey]);

  // Tắt chế độ gộp phiếu chưa chốt theo máy: dùng ô "Chọn phiếu chưa chốt" như trước.
  const showMachineBatchInbound = false as boolean;

  const machineMatchedOpenSlips = useMemo(() => {
    if (!showMachineBatchInbound) return [] as OpenProductSlip[];
    return openProductSlips.filter(slip =>
      warehouseOpenSlipMatchesMachineBatch(slip, {
        slipDate,
        selectedShifts,
        machine,
        machineOptions: machineSelectOptions
      })
    );
  }, [
    showMachineBatchInbound,
    openProductSlips,
    slipDate,
    selectedShifts,
    machine,
    machineSelectOptions
  ]);

  const machineMatchedSlipCodesKey = machineMatchedOpenSlips.map(slip => slip.ma_phieu).join('|');

  useEffect(() => {
    if (!showMachineBatchInbound) {
      knownMachineMatchedSlipCodesRef.current = new Set();
      setSelectedMachineSlipCodes(new Set());
      return;
    }
    const codes = machineMatchedOpenSlips.map(slip => slip.ma_phieu);
    setSelectedMachineSlipCodes(prev => {
      const next = new Set<string>();
      for (const code of codes) {
        if (prev.has(code) || !knownMachineMatchedSlipCodesRef.current.has(code)) {
          next.add(code);
        }
      }
      knownMachineMatchedSlipCodesRef.current = new Set(codes);
      return next;
    });
  }, [showMachineBatchInbound, machineMatchedSlipCodesKey, machineMatchedOpenSlips]);

  const bulkSelectableOpenSlips = useMemo(
    () => (showMachineBatchInbound ? machineMatchedOpenSlips : openProductSlips),
    [showMachineBatchInbound, machineMatchedOpenSlips, openProductSlips]
  );

  const bulkSelectableSlipCodesKey = bulkSelectableOpenSlips.map(slip => slip.ma_phieu).join('|');

  useEffect(() => {
    setSelectedMachineSlipCodes(prev => {
      const allowed = new Set(bulkSelectableOpenSlips.map(slip => slip.ma_phieu));
      let changed = false;
      const next = new Set<string>();
      for (const code of prev) {
        if (allowed.has(code)) next.add(code);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [bulkSelectableSlipCodesKey, bulkSelectableOpenSlips]);

  useEffect(() => {
    const slipsToLoad = showMachineBatchInbound
      ? machineMatchedOpenSlips
      : openProductSlips.filter(slip => selectedMachineSlipCodes.has(slip.ma_phieu));
    if (slipsToLoad.length === 0) {
      if (!showMachineBatchInbound) {
        setMachineSlipSummaries({});
        setMachineBatchSummaryError('');
        setLoadingMachineBatchSummaries(false);
      }
      return;
    }
    let cancelled = false;
    setLoadingMachineBatchSummaries(true);
    setMachineBatchSummaryError('');
    void (async () => {
      try {
        const entries = await Promise.all(
          slipsToLoad.map(async slip => {
            const response = await fetch(
              `/api/kho/chi-tiet?loai_phieu=nhap&ma_phieu=${encodeURIComponent(slip.ma_phieu)}&summary=true`
            );
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
              throw new Error(
                readApiErrorMessage(response, data, `Không tải được tổng hợp phiếu ${slip.ma_phieu}.`)
              );
            }
            const rows = Array.isArray(data?.records) ? (data.records as SavedProductSummaryRow[]) : [];
            return [slip.ma_phieu, rows] as const;
          })
        );
        if (cancelled) return;
        const next: Record<string, SavedProductSummaryRow[]> = {};
        for (const [code, rows] of entries) next[code] = rows;
        setMachineSlipSummaries(next);
      } catch (error: any) {
        if (cancelled) return;
        setMachineSlipSummaries({});
        setMachineBatchSummaryError(error?.message || 'Không tải được tổng hợp phiếu đã chọn.');
      } finally {
        if (!cancelled) setLoadingMachineBatchSummaries(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    showMachineBatchInbound,
    machineMatchedSlipCodesKey,
    machineMatchedOpenSlips,
    openProductSlips,
    selectedMachineSlipCodes,
    machineImportNonce,
    pageRefreshNonce
  ]);

  const machineBatchTotals = useMemo(() => {
    const byCode = new Map<string, SavedProductSummaryRow>();
    for (const slip of bulkSelectableOpenSlips) {
      if (!selectedMachineSlipCodes.has(slip.ma_phieu)) continue;
      for (const row of machineSlipSummaries[slip.ma_phieu] || []) {
        const code = String(row.ma_sp || '').trim();
        if (!code) continue;
        const key = normalizeMaterialCodeKey(warehouseCodePrefix(code));
        const catalogName =
          productCatalogByKey.get(key)?.name ||
          itemOptions.find(option => normalizeMaterialCodeKey(option.code) === key)?.name ||
          '';
        const tenSp = String(row.ten_sp || catalogName || '').trim();
        const current = byCode.get(key);
        if (current) {
          current.so_luong += Number(row.so_luong) || 0;
          if (!current.ten_sp && tenSp) current.ten_sp = tenSp;
        } else {
          byCode.set(key, {
            ma_sp: code,
            ten_sp: tenSp,
            so_luong: Number(row.so_luong) || 0
          });
        }
      }
    }
    return [...byCode.values()].sort((a, b) => a.ma_sp.localeCompare(b.ma_sp, 'vi', { numeric: true }));
  }, [bulkSelectableOpenSlips, selectedMachineSlipCodes, machineSlipSummaries, productCatalogByKey, itemOptions]);

  const machineBatchSelectedCount = useMemo(
    () => bulkSelectableOpenSlips.filter(slip => selectedMachineSlipCodes.has(slip.ma_phieu)).length,
    [bulkSelectableOpenSlips, selectedMachineSlipCodes]
  );

  const bulkOpenSlipsAllSelected =
    bulkSelectableOpenSlips.length > 0 &&
    bulkSelectableOpenSlips.every(slip => selectedMachineSlipCodes.has(slip.ma_phieu));

  const machineBatchTotalQty = useMemo(
    () => machineBatchTotals.reduce((sum, row) => sum + (Number(row.so_luong) || 0), 0),
    [machineBatchTotals]
  );

  const machineBatchAllQty = useMemo(
    () =>
      machineMatchedOpenSlips.reduce((sum, slip) => {
        const rows = machineSlipSummaries[slip.ma_phieu] || [];
        return sum + rows.reduce((rowSum, row) => rowSum + (Number(row.so_luong) || 0), 0);
      }, 0),
    [machineMatchedOpenSlips, machineSlipSummaries]
  );

  const toggleMachineSlipSelection = (slipCode: string) => {
    setSelectedMachineSlipCodes(prev => {
      const next = new Set(prev);
      if (next.has(slipCode)) next.delete(slipCode);
      else next.add(slipCode);
      return next;
    });
  };

  const toggleAllMachineSlipSelection = () => {
    const codes = bulkSelectableOpenSlips.map(slip => slip.ma_phieu);
    const allSelected = codes.length > 0 && codes.every(code => selectedMachineSlipCodes.has(code));
    setSelectedMachineSlipCodes(allSelected ? new Set() : new Set(codes));
  };

  useEffect(() => {
    if (!isNvlExport) return;
    const codes = [...new Set(lines.map(line => String(line.code ?? '').trim()).filter(Boolean))] as string[];
    for (const code of codes) {
      const cacheKey = avgPriceCacheKey(code, slipDate);
      if (avgInboundPriceByKey[cacheKey] === undefined) {
        // Tự điền dòng đang trống giá khi vừa chọn mã / đổi tháng.
        void loadNvlAvgInboundPrice(code, slipDate, { applySuggestion: true });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isNvlExport, editSlipCode, slipDate, lines.map(line => line.code).join('|')]);

  // Khi đã có BQ trong cache mà ô Giá còn trống → điền luôn.
  useEffect(() => {
    if (!isNvlExport) return;
    setLines(current => {
      let changed = false;
      const next = current.map(line => {
        if (!line.code.trim() || line.unitPrice.trim()) return line;
        const cached = avgInboundPriceByKey[avgPriceCacheKey(line.code, slipDate)];
        if (!cached || cached <= 0) return line;
        changed = true;
        return { ...line, unitPrice: formatSuggestedUnitPrice(cached) };
      });
      return changed ? next : current;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isNvlExport, slipDate, avgInboundPriceByKey]);

  const applyProductionOrderSelection = (orderCodes: string[]) => {
    setProductionOrderCodes(orderCodes);
    const selectedOrders = productionOrders.filter(item => orderCodes.includes(item.orderCode));
    if (selectedOrders.length === 0) return;

    const machines = [...new Set(selectedOrders.map(order => order.machine).filter(Boolean))];
    if (machines.length > 0) setMachine(machines.join(', '));

    const matchedShifts = new Set<string>();
    for (const order of selectedOrders) {
      if (!order.shift) continue;
      const matched = shiftOptions
        .filter(option => shiftNamesMatch(option.value, order.shift) || shiftNamesMatch(option.label, order.shift))
        .map(option => option.value);
      if (matched.length > 0) matched.forEach(value => matchedShifts.add(value));
      else matchedShifts.add(order.shift);
    }
    if (matchedShifts.size > 0) {
      const preferred =
        [...matchedShifts].find(value => shiftOptions.some(option => option.value === value)) ||
        [...matchedShifts][0];
      setSelectedShifts(preferred ? [preferred] : []);
    }

    if (warehouseKind === 'san_pham') {
      const mergedLines = selectedOrders.flatMap(order => order.lines);
      if (mergedLines.length > 0) {
        setLines(
          mergedLines.map(line =>
            createWarehouseLineDraftFromPrefill({
              code: line.code,
              name: line.name,
              unit: line.unit,
              quantity: line.quantity != null ? formatNumber(line.quantity, 2) : '',
              documentQuantity: line.quantity != null ? formatNumber(line.quantity, 2) : '',
              unitPrice: ''
            })
          )
        );
      }
    }
  };

  const fillLinesFromMatchedOrders = async (matchedOrders: WarehouseProductionOrderOption[]) => {
    if (warehouseKind === 'san_pham') {
      const productLines = mergeWarehouseProductLinesFromOrders(matchedOrders);
      if (productLines.length === 0) {
        throw new Error('Các lệnh SX khớp ngày/ca chưa có sản phẩm để điền.');
      }
      setLines(
        productLines.map(line =>
          createWarehouseLineDraftFromPrefill({
            code: line.code,
            name: line.name,
            unit: line.unit,
            quantity: line.quantity > 0 ? formatNumber(line.quantity, 2) : '',
            documentQuantity: line.quantity > 0 ? formatNumber(line.quantity, 2) : '',
            unitPrice: ''
          })
        )
      );
      return productLines.length;
    }

    const catalog = await loadProductionOrderProductCatalog();
    const materialMap = new Map<
      string,
      { code: string; name: string; unit: string; quantity: number; quotaQuantity: number; weightKg: number }
    >();

    for (const order of matchedOrders) {
      for (const line of order.lines) {
        const productCode = line.code.trim();
        if (!productCode) continue;
        const product = findProductByCode(catalog, productCode);
        if (!product || product.nplItems.length === 0) continue;
        const orderQty = Number(line.quantity);
        const qty = Number.isFinite(orderQty) && orderQty > 0 ? orderQty : 0;
        const materials = buildProductionOrderMaterialProposal(qty, product.nplItems, product);
        for (const material of materials) {
          const key = material.code.trim().toLowerCase();
          if (!key) continue;
          const existing = materialMap.get(key);
          if (existing) {
            existing.quantity += material.proposedQuantity;
            existing.quotaQuantity += material.proposedQuantity;
            existing.weightKg += material.weightKg ?? 0;
            if (!existing.name && material.name) existing.name = material.name;
            if (!existing.unit && material.unit) existing.unit = material.unit;
          } else {
            materialMap.set(key, {
              code: material.code,
              name: material.name || material.code,
              unit: material.unit || 'kg',
              quantity: material.proposedQuantity,
              quotaQuantity: material.proposedQuantity,
              weightKg: material.weightKg ?? 0
            });
          }
        }
      }
    }

    const materialLines = sortWarehouseLinesKgFirst(
      [...materialMap.values()].filter(line => line.quantity > 0)
    );

    if (materialLines.length === 0) {
      const productCodes = [
        ...new Set(
          matchedOrders.flatMap(order => order.lines.map(line => line.code.trim()).filter(Boolean))
        )
      ];
      throw new Error(
        productCodes.length > 0
          ? `Không tìm được NVL định mức từ SP: ${productCodes.slice(0, 6).join(', ')}${productCodes.length > 6 ? '…' : ''}. Kiểm tra BOM (npl) trong danh mục sản phẩm.`
          : 'Không tìm được NVL định mức từ sản phẩm trong lệnh SX khớp ngày/ca.'
      );
    }

    setLines(
      reorderExportLinesKgFirst(
        materialLines.map(line =>
          createWarehouseLineDraftFromPrefill({
            code: line.code,
            name: line.name,
            unit: line.unit,
            quantity: String(line.quantity),
            documentQuantity: String(line.quantity),
            quotaQuantity: String(line.quotaQuantity),
            suggestedQuantity: String(line.quantity),
            weightKgPerUnit:
              line.weightKg > 0 && line.quantity > 0 ? line.weightKg / line.quantity : null,
            unitPrice: ''
          })
        )
      )
    );
    return materialLines.length;
  };

  const fillLinesFromCanTuDongActual = async (
    matchedOrders: WarehouseProductionOrderOption[],
    shiftValues: string[]
  ) => {
    if (warehouseKind === 'san_pham') {
      throw new Error('Điền từ cân thực tế chỉ dùng cho phiếu xuất kho NVL.');
    }

    const ngay = slipDate.trim().slice(0, 10);
    const params = new URLSearchParams({ from: ngay, to: ngay, limit: '10000', dateBy: 'ngay' });
    const response = await fetch(`/api/can-tu-dong?${params.toString()}`);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(readApiErrorMessage(response, data, 'Không thể tải phiếu cân thực tế (cân tự động).'));
    }

    const records = (Array.isArray(data.records) ? data.records : []) as CanTuDongWeightRow[];
    const machineFilter = machine.trim();
    const shiftFilters = shiftValues.map(value => String(value || '').trim()).filter(Boolean);

    const matchedRecords = records.filter(record => {
      if (shiftFilters.length > 0) {
        const rowCa = String(record.ca ?? '').trim();
        if (!shiftFilters.some(shift => canTuDongShiftMatches(rowCa, shift))) return false;
      }
      if (machineFilter) {
        const rowMachine = resolveCanTuDongMachine(record) || '';
        if (rowMachine) {
          const a = normalizeProductCodeKey(rowMachine);
          const b = normalizeProductCodeKey(machineFilter);
          if (
            a &&
            b &&
            a !== b &&
            !a.includes(b) &&
            !b.includes(a)
          ) {
            return false;
          }
        }
      }
      return true;
    });

    if (matchedRecords.length === 0) {
      throw new Error(
        `Không có phiếu cân thực tế khớp ngày ${ngay}${
          shiftFilters.length > 0 ? ` · ca ${shiftFilters.join(', ')}` : ''
        }${machineFilter ? ` · máy ${machineFilter}` : ''}.`
      );
    }

    const byProduct = new Map<string, { code: string; quantity: number; plasticKg: number }>();
    for (const record of matchedRecords) {
      const maSp = parseCanTuDongQrProductCode(String(record.qr_code ?? ''));
      if (!maSp) continue;
      const key = normalizeProductCodeKey(maSp);
      if (!key) continue;
      const current = byProduct.get(key);
      const plasticKg = resolveTrongLuongNhuaKg(record) ?? 0;
      byProduct.set(key, {
        code: maSp,
        quantity: (current?.quantity ?? 0) + 1,
        plasticKg: (current?.plasticKg ?? 0) + (Number.isFinite(plasticKg) ? plasticKg : 0)
      });
    }

    if (byProduct.size === 0) {
      throw new Error('Phiếu cân thực tế không có mã SP hợp lệ trong QR.');
    }

    const catalog = await loadProductionOrderProductCatalog();
    const materialMap = new Map<
      string,
      { code: string; name: string; unit: string; quantity: number; quotaQuantity: number; weightKg: number }
    >();

    const productCodesFromOrders = new Set(
      matchedOrders.flatMap(order =>
        order.lines.map(line => normalizeProductCodeKey(line.code)).filter(Boolean)
      )
    );

    for (const [productKey, actual] of byProduct.entries()) {
      if (productCodesFromOrders.size > 0 && !productCodesFromOrders.has(productKey)) continue;
      const product = findProductByCode(catalog, actual.code);
      if (!product || product.nplItems.length === 0) continue;
      const materials = buildProductionOrderMaterialProposalFromActualWeighing(
        actual.quantity,
        actual.plasticKg,
        product.nplItems,
        product
      );
      for (const material of materials) {
        const key = material.code.trim().toLowerCase();
        if (!key || !(material.proposedQuantity > 0)) continue;
        const existing = materialMap.get(key);
        if (existing) {
          existing.quantity += material.proposedQuantity;
          existing.quotaQuantity += material.proposedQuantity;
          existing.weightKg += material.weightKg ?? 0;
          if (!existing.name && material.name) existing.name = material.name;
          if (!existing.unit && material.unit) existing.unit = material.unit;
        } else {
          materialMap.set(key, {
            code: material.code,
            name: material.name || material.code,
            unit: material.unit || 'kg',
            quantity: material.proposedQuantity,
            quotaQuantity: material.proposedQuantity,
            weightKg: material.weightKg ?? 0
          });
        }
      }
    }

    // Fallback: lệnh có SP nhưng cân không khớp mã → thử điền theo SP lệnh với qty/kg cân gộp theo ca.
    if (materialMap.size === 0 && productCodesFromOrders.size > 0) {
      for (const order of matchedOrders) {
        for (const line of order.lines) {
          const productCode = line.code.trim();
          if (!productCode) continue;
          const product = findProductByCode(catalog, productCode);
          if (!product || product.nplItems.length === 0) continue;
          const key = normalizeProductCodeKey(productCode);
          const actual = key ? byProduct.get(key) : undefined;
          if (!actual) continue;
          const materials = buildProductionOrderMaterialProposalFromActualWeighing(
            actual.quantity,
            actual.plasticKg,
            product.nplItems,
            product
          );
          for (const material of materials) {
            const mKey = material.code.trim().toLowerCase();
            if (!mKey || !(material.proposedQuantity > 0)) continue;
            const existing = materialMap.get(mKey);
            if (existing) {
              existing.quantity += material.proposedQuantity;
              existing.quotaQuantity += material.proposedQuantity;
              existing.weightKg += material.weightKg ?? 0;
            } else {
              materialMap.set(mKey, {
                code: material.code,
                name: material.name || material.code,
                unit: material.unit || 'kg',
                quantity: material.proposedQuantity,
                quotaQuantity: material.proposedQuantity,
                weightKg: material.weightKg ?? 0
              });
            }
          }
        }
      }
    }

    const materialLines = sortWarehouseLinesKgFirst(
      [...materialMap.values()].filter(line => line.quantity > 0)
    );

    if (materialLines.length === 0) {
      throw new Error(
        'Không ghép được NVL định mức với phiếu cân thực tế. Kiểm tra BOM sản phẩm và mã SP trên QR cân.'
      );
    }

    setLines(
      reorderExportLinesKgFirst(
        materialLines.map(line =>
          createWarehouseLineDraftFromPrefill({
            code: line.code,
            name: line.name,
            unit: line.unit,
            quantity: String(line.quantity),
            documentQuantity: String(line.quantity),
            quotaQuantity: String(line.quotaQuantity),
            suggestedQuantity: String(line.quantity),
            weightKgPerUnit:
              line.weightKg > 0 && line.quantity > 0 ? line.weightKg / line.quantity : null,
            unitPrice: ''
          })
        )
      )
    );
    return { lineCount: materialLines.length, weighingCount: matchedRecords.length };
  };

  const handleAutofillFromProductionOrders = async () => {
    if (!slipDate.trim()) {
      setFormError('Vui lòng chọn Ngày phiếu trước khi tự động điền.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (showNvlShiftAndMachine && !isNvlInbound && selectedShifts.length === 0) {
      setFormError('Vui lòng chọn ca trước khi tự động điền theo lệnh SX.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (!warehouseName.trim()) {
      setFormError('Vui lòng chọn tên kho trước khi tự động điền.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const matchedOrders = filterWarehouseProductionOrdersByDateShift(
      productionOrders,
      slipDate,
      selectedShifts,
      machine,
      machineSelectOptions
    );
    if (matchedOrders.length === 0) {
      const sameDate = productionOrders.filter(order => order.startDate === slipDate.trim().slice(0, 10));
      const machineHint = machine.trim() ? `, máy ${machine.trim()}` : '';
      setFormError(
        selectedShifts.length > 0
          ? sameDate.length > 0
            ? `Có ${sameDate.length} lệnh SX ngày ${slipDate} nhưng không khớp ca/máy đã chọn${machineHint}.`
            : `Không có lệnh SX khớp ngày ${slipDate}, ca đã chọn${machineHint}.`
          : `Không có lệnh SX khớp ngày ${slipDate}${machineHint}.`
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const hasExistingLines = lines.some(line => line.code.trim() || line.name.trim() || line.quantity.trim());
    if (hasExistingLines) {
      const ok = window.confirm(
        `Tìm thấy ${matchedOrders.length} lệnh SX theo ngày/ca/máy.\nĐiền lại sẽ thay danh sách dòng hiện tại. Tiếp tục?`
      );
      if (!ok) return;
    }

    setIsAutofillingFromOrders(true);
    setFormError('');
    setActionMessage('');
    try {
      const orderCodes = matchedOrders.map(order => order.orderCode);
      setProductionOrderCodes(orderCodes);

      const machines = [...new Set(matchedOrders.map(order => order.machine).filter(Boolean))];
      if (machines.length > 0) setMachine(machines.join(', '));

      const resolvedShift =
        selectedShifts[0] ||
        (() => {
          for (const order of matchedOrders) {
            if (!order.shift) continue;
            const matched = shiftOptions.find(
              option =>
                shiftNamesMatch(option.value, order.shift) || shiftNamesMatch(option.label, order.shift)
            );
            if (matched) return matched.value;
          }
          return matchedOrders.find(order => order.shift)?.shift || '';
        })();
      if (resolvedShift) setSelectedShifts([resolvedShift]);

      setReason(
        stripProductionOrderCodesFromReason(
          reason.trim() ||
            (resolvedShift
              ? `Xuất theo lệnh SX · ${slipDate} · ${resolvedShift}`
              : `Theo lệnh SX · ${slipDate}`)
        )
      );
      if (!note.trim()) {
        setNote(`Tự động điền từ ${matchedOrders.length} lệnh SX (${orderCodes.join(', ')}).`);
      }

      const lineCount = await fillLinesFromMatchedOrders(matchedOrders);
      const msg = `Đã tự động điền ${lineCount} dòng từ ${matchedOrders.length} lệnh SX theo ngày/ca/máy.`;
      setActionMessage(msg);
      showAppToast(msg);
    } catch (error: any) {
      setFormError(error?.message || 'Không thể tự động điền từ lệnh SX.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setIsAutofillingFromOrders(false);
    }
  };

  const handleAutofillFromCanTuDong = async () => {
    if (!isNvlExport) {
      setFormError('Nút này chỉ dùng cho phiếu xuất kho NVL.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (!slipDate.trim()) {
      setFormError('Vui lòng chọn Ngày phiếu trước khi điền từ cân thực tế.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (showNvlShiftAndMachine && selectedShifts.length === 0) {
      setFormError('Vui lòng chọn ca trước khi điền NVL từ cân thực tế.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (!warehouseName.trim()) {
      setFormError('Vui lòng chọn tên kho trước khi tự động điền.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const matchedOrders = filterWarehouseProductionOrdersByDateShift(
      productionOrders,
      slipDate,
      selectedShifts,
      machine,
      machineSelectOptions
    );
    if (matchedOrders.length === 0) {
      setFormError(
        `Không có lệnh SX khớp ngày ${slipDate}${
          selectedShifts.length > 0 ? ` và ca đã chọn` : ''
        }${machine.trim() ? ` và máy ${machine.trim()}` : ''} — cần lệnh SX để lấy danh sách NVL định mức.`
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const hasExistingLines = lines.some(line => line.code.trim() || line.name.trim() || line.quantity.trim());
    if (hasExistingLines) {
      const ok = window.confirm(
        `Điền NVL theo định mức BOM, khối lượng lấy từ phiếu cân thực tế (cân tự động).\n` +
          `Tìm thấy ${matchedOrders.length} lệnh SX. Thay danh sách dòng hiện tại?`
      );
      if (!ok) return;
    }

    setIsAutofillingFromCanTuDong(true);
    setFormError('');
    setActionMessage('');
    try {
      const orderCodes = matchedOrders.map(order => order.orderCode);
      setProductionOrderCodes(orderCodes);

      const machines = [...new Set(matchedOrders.map(order => order.machine).filter(Boolean))];
      if (machines.length > 0 && !machine.trim()) setMachine(machines.join(', '));

      const resolvedShift =
        selectedShifts[0] ||
        matchedOrders.find(order => order.shift)?.shift ||
        '';
      if (resolvedShift) setSelectedShifts([resolvedShift]);

      setReason(
        stripProductionOrderCodesFromReason(
          reason.trim() ||
            (resolvedShift
              ? `Xuất theo cân thực tế · ${slipDate} · ${resolvedShift}`
              : `Xuất theo cân thực tế · ${slipDate}`)
        )
      );
      if (!note.trim()) {
        setNote(
          `Tự động điền NVL theo ĐM · KG từ cân thực tế (${matchedOrders.length} lệnh: ${orderCodes.join(', ')}).`
        );
      }

      const { lineCount, weighingCount } = await fillLinesFromCanTuDongActual(
        matchedOrders,
        resolvedShift ? [resolvedShift] : selectedShifts
      );
      const msg = `Đã điền ${lineCount} NVL theo định mức, kg lấy từ ${weighingCount} phiếu cân thực tế.`;
      setActionMessage(msg);
      showAppToast(msg);
    } catch (error: any) {
      setFormError(error?.message || 'Không thể điền NVL từ cân thực tế.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setIsAutofillingFromCanTuDong(false);
    }
  };

  const toggleProductionOrder = (orderCode: string) => {
    applyProductionOrderSelection(toggleWarehouseProductionOrderSelection(productionOrderCodes, orderCode));
  };

  const filteredProductionOrders = useMemo(() => {
    const byDateShift = filterWarehouseProductionOrdersByDateShift(
      productionOrders,
      slipDate,
      selectedShifts,
      machine,
      machineSelectOptions
    );
    const query = productionOrderSearch.trim().toLowerCase();
    if (!query) return byDateShift;
    return byDateShift.filter(order => {
      const hay = `${order.orderCode} ${order.shift} ${order.machine} ${order.startDate}`.toLowerCase();
      return hay.includes(query);
    });
  }, [machine, machineSelectOptions, productionOrders, productionOrderSearch, slipDate, selectedShifts]);

  const productionOrderLabel = formatWarehouseProductionOrderSelection(productionOrderCodes);

  useEffect(() => {
    if (!productionOrderPickerOpen) {
      setProductionOrderMenuStyle(null);
      return;
    }
    const updatePosition = () => {
      const el = productionOrderTriggerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      setProductionOrderMenuStyle({ top: rect.bottom + 4, left: rect.left, width: rect.width });
    };
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [productionOrderPickerOpen]);

  useEffect(() => {
    if (!productionOrderPickerOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (productionOrderTriggerRef.current?.contains(target)) return;
      if (productionOrderPanelRef.current?.contains(target)) return;
      setProductionOrderPickerOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [productionOrderPickerOpen]);

  const resolveLineWeightKg = (line: WarehouseSlipLineDraft) => {
    const quantity = parsePercentInput(line.quantity);
    if (
      Number.isFinite(quantity) &&
      quantity > 0 &&
      !isWarehouseWeightKgUnit(line.unit) &&
      Number.isFinite(line.weightKgPerUnit) &&
      (line.weightKgPerUnit ?? 0) > 0
    ) {
      return quantity * (line.weightKgPerUnit as number);
    }
    return convertWarehouseQuantityToKg({
      quantity,
      unit: line.unit,
      itemCode: line.code,
      warehouseKind: warehouseKind === 'san_pham' ? 'san_pham' : 'nvl',
      materials: warehouseKind === 'san_pham' ? [] : weightCatalog,
      products: warehouseKind === 'san_pham' ? weightCatalog : [],
      // ĐVT ≠ kg: chỉ nhân Tổng kg trong danh mục kho NVL (không suy từ tên).
      preferTongKgOnly: true
    });
  };

  /** Xếp xuất kho: ĐVT kg lên đầu, rồi theo quy đổi kg giảm dần. */
  const reorderExportLinesKgFirst = (list: WarehouseSlipLineDraft[]) =>
    sortWarehouseLinesKgFirst(list, { getWeightKg: resolveLineWeightKg });

  const applyExportLineOrder = () => {
    setLines(current => reorderExportLinesKgFirst(current));
    setActionMessage('Đã xếp lại: ĐVT kg lên đầu, các ĐVT khác theo khối lượng quy đổi.');
  };

  // Phiếu xuất: khi đã có catalog Tổng kg thì xếp lại (draft/autofill thường tới trước lúc load catalog).
  useEffect(() => {
    if (slipType !== 'xuat') return;
    if (weightCatalog.length === 0) return;
    if (lines.length === 0) return;
    setLines(current => {
      const next = sortWarehouseLinesKgFirst<WarehouseSlipLineDraft>(current, {
        getWeightKg: line =>
          convertWarehouseQuantityToKg({
            quantity: parsePercentInput(line.quantity),
            unit: line.unit,
            itemCode: line.code,
            warehouseKind: warehouseKind === 'san_pham' ? 'san_pham' : 'nvl',
            materials: warehouseKind === 'san_pham' ? [] : weightCatalog,
            products: warehouseKind === 'san_pham' ? weightCatalog : [],
            preferTongKgOnly: true
          })
      });
      const unchanged =
        next.length === current.length && next.every((line, index) => line.key === current[index]?.key);
      return unchanged ? current : next;
    });
    // Chỉ chạy lại khi catalog/load loại kho đổi — không sort theo từng lần sửa SL.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slipType, warehouseKind, weightCatalog]);


  const resolveLineWeightHint = (line: WarehouseSlipLineDraft) => {
    const quantity = parsePercentInput(line.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) return undefined;
    const unit = String(line.unit || '').trim();
    if (!unit || unit === '-') return undefined;
    if (isWarehouseWeightKgUnit(unit)) {
      return `ĐVT kg → quy đổi = SL thực (${formatNumber(quantity, 3)} kg)`;
    }
    const tongKg = findMaterialTongKgPerUnit(line.code, weightCatalog);
    if (tongKg === null) {
      return `ĐVT ${unit}: chưa có Tổng kg trong kho NVL cho mã ${line.code || '—'} → không quy đổi`;
    }
    return `ĐVT ${unit} → SL × Tổng kg kho = ${formatNumber(quantity, 3)} × ${formatNumber(tongKg, 6)} = ${formatWarehouseWeightKg(quantity * tongKg)}`;
  };

  const shiftLabel = formatWarehouseShiftSelection(selectedShifts);
  const productionOrderCodesForSave = showOrderFields ? productionOrderCodes : [];
  const shiftLabelForSave = showWarehouseShiftAndMachine ? shiftLabel : '';
  const productionOrderLabelForSave = showOrderFields ? productionOrderLabel : '';
  const savedReason = composeReasonWithProductionOrderCodes(reason, productionOrderCodesForSave);

  const handlePrintSavedSlip = async () => {
    if (!printSlip) {
      setFormError(showSaveFailure('Vui lòng lưu phiếu trước khi in.'));
      return;
    }
    setFormError('');
    try {
      const response = await fetch(`/api/kho/phieu/${encodeURIComponent(printSlip.slipCode)}/danh-dau-da-in`, { method: 'POST' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Không thể khóa phiếu trước khi in.');
    } catch (printError: any) {
      setFormError(showSaveFailure(printError.message || 'Không thể khóa phiếu trước khi in.'));
      return;
    }
    setPrintAutoTrigger(true);
    setPrintModalOpen(true);
  };

  const handleLineActualImageUpload = async (
    lineKey: string,
    file?: File | null
  ) => {
    if (!file) return;

    setUploadingLineImageKey(`${lineKey}-weight`);
    setFormError('');

    try {
      const dataUrl = await fileToOptimizedImageDataUrl(file);
      const uploaded = await uploadImage(dataUrl, 'phieu_xuat_nhap_kho');
      updateLine(
        lineKey,
        { actualWeightImageUrl: uploaded.imageUrl, actualWeightImagePublicId: uploaded.imagePublicId }
      );
      showAppToast('Đã upload ảnh số cân thực tế.');
    } catch (error: unknown) {
      const message = error instanceof Error
        ? error.message
        : 'Không thể upload ảnh số cân thực tế.';
      setFormError(message);
      showAppToast(message, 'error');
    } finally {
      setUploadingLineImageKey(null);
    }
  };

  const discardDuplicateScannedProducts = (fullCodes: string[]) => {
    const duplicateKeys = new Set(fullCodes.map(normalizeMaterialCodeKey));
    const removedByPrefix = new Map<string, number>();
    for (const [prefixKey, codes] of scannedFullCodesByPrefixRef.current) {
      for (const [codeKey] of codes) {
        if (!duplicateKeys.has(codeKey)) continue;
        codes.delete(codeKey);
        removedByPrefix.set(prefixKey, (removedByPrefix.get(prefixKey) || 0) + 1);
      }
      if (!codes.size) scannedFullCodesByPrefixRef.current.delete(prefixKey);
    }
    if (!removedByPrefix.size) return;
    const nextLines = linesRef.current.flatMap(line => {
      const removed = removedByPrefix.get(normalizeMaterialCodeKey(line.code)) || 0;
      if (!removed || !line.isScanned) return [line];
      const quantity = Math.max(0, (Number(line.quantity) || 0) - removed);
      return quantity > 0 ? [{ ...line, quantity: String(quantity) }] : [];
    });
    const withBlankLine = nextLines.length ? nextLines : [createWarehouseLineDraft()];
    linesRef.current = withBlankLine;
    setLines(withBlankLine);
  };

  const handleSaveScannedProductBatch = async () => {
    if (!(editSlipCode ? canEdit : canCreate)) {
      setFormError('Bạn không có quyền lưu mã quét vào kho này.');
      return;
    }
    if (blockOverShippingExport) {
      const over = shippingOrderScanOver
        .map(item => `${item.code}: ${formatNumber(item.exported + item.scanned + item.pending, 3)}/${formatNumber(item.qty, 3)}`)
        .join('; ');
      const message = `Quét vượt số lượng lệnh xuất, không thể lưu đợt. Hãy xóa bớt mã đã quét. ${over}`;
      setFormError(message);
      showAppToast(message, 'error');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setIsSaving(true);
    setFormError('');
    setActionMessage('');
    try {
      const candidates = [...new Map(
        pendingScannedProductDetails.map(detail => {
          // Xuất TP: số lượng sai định dạng/≤0/>1 cuộn trên 1 QR → NaN để chặn (không tự đổi thành 1).
          const qty = slipType === 'xuat' && warehouseKind === 'san_pham'
            ? parseRollQty(detail.quantity, /[_+]/.test(detail.fullCode.slice(1)) ? 1 : Number.MAX_SAFE_INTEGER)
            : parsePercentInput(detail.quantity);
          return [
            normalizeMaterialCodeKey(detail.fullCode),
            {
              fullCode: detail.fullCode,
              name: detail.name,
              unit: detail.unit,
              so_luong: slipType === 'xuat' ? qty : Number.isFinite(qty) && qty > 0 ? qty : 1
            }
          ] as const;
        })
      ).values()];
      if (!candidates.length) return;
      // Dòng nhập tay/dòng thừa không thuộc lệnh không được lọt vào phiếu của lệnh.
      if (slipType === 'xuat' && warehouseKind === 'san_pham' && shippingOrderId) {
        const outside = candidates.filter(
          item => !shippingOrderItems.some(order => normalizeMaterialCodeKey(order.code) === normalizeMaterialCodeKey(warehouseCodePrefix(item.fullCode)))
        );
        if (outside.length) {
          const message = `Mã ${outside.slice(0, 5).map(item => item.fullCode).join(', ')} không nằm trong lệnh xuất hàng này. Xóa dòng đó rồi Lưu đợt lại.`;
          setFormError(message);
          showAppToast(message, 'error');
          return;
        }
      }
      if (slipType === 'xuat' && candidates.some(item => !(item.so_luong > 0))) {
        const message = 'Số lượng xuất mỗi mã QR phải trong khoảng lớn hơn 0 đến 1 cuộn (vd 1, 1/2, 1/3, 1/4, 1/5, 0,25). Kiểm tra các ô số lượng đang báo đỏ.';
        setFormError(message);
        showAppToast(message, 'error');
        return;
      }
      const maPhieu = ensureKhoScanMaPhieu();
      const response = await fetch('/api/kho/quet-dot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          loai_phieu: slipType,
          ma_phieu: maPhieu,
          ngay: slipDate,
          nhan_su: createdBy.trim() || loginName,
          kho: warehouseName.trim(),
          ghi_chu: noteWithOrderTag,
          items: candidates.map(item => ({
            ma_sp_quet: item.fullCode,
            ten_sp: item.name,
            don_vi: item.unit,
            so_luong: item.so_luong
          }))
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(readApiErrorMessage(response, data, 'Không thể lưu đợt mã đã quét.'));
      }
      const savedRows = Array.isArray(data?.saved) ? data.saved : [];
      const savedCodes = savedRows.map((row: { ma_sp_quet?: unknown }) => String(row.ma_sp_quet || '').trim()).filter(Boolean);
      const duplicateCodes = Array.isArray(data?.duplicateCodes)
        ? data.duplicateCodes.map((code: unknown) => String(code || '').trim()).filter(Boolean)
        : [];
      const alreadyExportedCodes = Array.isArray(data?.alreadyExportedCodes)
        ? data.alreadyExportedCodes.map((code: unknown) => String(code || '').trim()).filter(Boolean)
        : [];
      if (duplicateCodes.length) {
        discardDuplicateScannedProducts(duplicateCodes);
        const msg = slipType === 'nhap'
          ? `Mã QR đã tồn tại trong kho, không lưu: ${duplicateCodes.slice(0, 8).join(', ')}${duplicateCodes.length > 8 ? ` và ${duplicateCodes.length - 8} mã khác` : ''}.`
          : `Bỏ qua ${duplicateCodes.length} mã QR đã tồn tại trong phiếu ${slipType}.`;
        setFormError(msg);
        showAppToast(msg, 'error');
      }
      if (alreadyExportedCodes.length) {
        const warning = `Đã xuất hoặc đang có trong phiếu xuất khác, không thể xuất lại: ${alreadyExportedCodes.slice(0, 8).join(', ')}${alreadyExportedCodes.length > 8 ? ` và ${alreadyExportedCodes.length - 8} mã khác` : ''}.`;
        setFormError(warning);
        showAppToast(warning, 'error');
      }
      const notImportedCodes = Array.isArray(data?.notImportedCodes)
        ? data.notImportedCodes.map((code: unknown) => String(code || '').trim()).filter(Boolean)
        : [];
      if (notImportedCodes.length) {
        discardDuplicateScannedProducts(notImportedCodes);
        const warning = `Không thể xuất kho: ${notImportedCodes.length} mã QR chưa được nhập kho. Hãy lập phiếu nhập kho cho các mã này trước: ${notImportedCodes.slice(0, 8).join(', ')}${notImportedCodes.length > 8 ? ` và ${notImportedCodes.length - 8} mã khác` : ''}.`;
        setFormError(warning);
        showAppToast(warning, 'error');
      }
      if (data?.header?.ma_phieu) {
        setSelectedProductSlipCode(maPhieu);
        setOpenProductSlips(current => [
          data.header as OpenProductSlip,
          ...current.filter(slip => slip.ma_phieu !== maPhieu)
        ]);
      }
      if (savedCodes.length) {
        const savedAt = new Date().toISOString();
        setScannedSavedAtByCode(current => ({
          ...current,
          ...Object.fromEntries(savedRows
            .map((row: { ma_sp_quet?: unknown; created_at?: unknown }): [string, string] => [
              String(row.ma_sp_quet || '').trim(),
              String(row.created_at || savedAt)
            ])
            .filter(([code]) => Boolean(code)))
        }));
        setSavedProductBatchCodes(current => new Set([...current, ...savedCodes.map(normalizeMaterialCodeKey)]));
        setActionMessage(`Đã lưu ${savedCodes.length} sản phẩm${duplicateCodes.length ? `; bỏ qua ${duplicateCodes.length} mã đã tồn tại` : ''}.`);
      }
    } catch (error: any) {
      setFormError(showSaveFailure(error, 'Không thể lưu đợt mã đã quét.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleSave = async (autoPrint = false) => {
    if (editSlipCode && !canEditWarehouseHistorySlip(slipType, warehouseKind)) {
      setFormError(showSaveFailure('Phiếu xuất kho không thể sửa.'));
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (!(editSlipCode ? canEdit : canCreate)) {
      setFormError(
        showSaveFailure(
          editSlipCode
            ? 'Bạn không có quyền sửa phiếu thuộc kho này.'
            : 'Bạn không có quyền lập phiếu thuộc kho này.'
        )
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (!warehouseName.trim()) {
      setFormError(showSaveFailure('Vui lòng chọn tên kho từ danh sách Quản lý kho.'));
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (slipType === 'xuat' && warehouseKind === 'san_pham' && showShippingOrderPicker && !shippingOrderId) {
      setFormError(showSaveFailure('Vui lòng chọn lệnh xuất hàng trước khi lưu phiếu.'));
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (blockOverShippingExport) {
      setFormError(showSaveFailure('Số lượng đã xuất và đang quét vượt số lượng lệnh xuất.'));
      return;
    }
    if (blockShortShippingExport) {
      const short = shippingOrderScanShort
        .map(item => `${item.code}: ${formatRollQty(Math.round((item.exported + item.scanned) * 10000) / 10000)}/${formatRollQty(item.qty)}`)
        .join('; ');
      setFormError(showSaveFailure(`Chưa đủ số lượng theo lệnh xuất hàng, không thể lưu phiếu. ${short}`));
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const scannedCodeKeys = new Set(
      [...scannedFullCodesByPrefixRef.current.values()]
        .flatMap(codes => [...codes.values()])
        .map(normalizeMaterialCodeKey)
    );
    if (showProductExportTabs && scannedProductDetails.some(detail =>
      scannedCodeKeys.has(normalizeMaterialCodeKey(detail.fullCode)) && !detail.savedAt
    )) {
      setFormError('Bấm Lưu đợt để lưu toàn bộ mã đã quét trước khi lập phiếu.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const extraBagDrafts = showProductExportTabs && productExportView === 'lap-phieu'
      ? extraBagLines.filter(bag => bag.code && Number(bag.quantity) > 0).map(bag => {
          const item = shippingOrderItems.find(option => option.code === bag.code);
          const catalogItem = productCatalogByKey.get(normalizeMaterialCodeKey(bag.code));
          return {
            ...createWarehouseLineDraft(),
            code: bag.code,
            name: item?.name || catalogItem?.name || '',
            unit: catalogItem?.unit || '',
            quantity: bag.quantity,
            documentQuantity: bag.quantity
          };
        })
      : [];
    const currentLines = [...linesRef.current, ...extraBagDrafts];
    const orderedLines = slipType === 'xuat' ? reorderExportLinesKgFirst(currentLines) : currentLines;
    const mergedLines = isNvlExport && !editSlipCode ? mergeWarehouseExportLineDrafts(orderedLines) : orderedLines;
    if (slipType === 'xuat') setLines(mergedLines);
    // Túi đã gộp vào lines; xóa ô nhập túi để không bị đếm 2 lần (nhập 125 → hiện 250).
    if (extraBagDrafts.length) setExtraBagLines([]);
    const linesForSave = isNvlExport && !editSlipCode
      ? mergedLines.map(line => ({ ...line, sourceInboundLineId: '', sourceInboundSlipCode: '' }))
      : orderedLines;
    const parsed = parseWarehouseSlipPayloadItems(linesForSave, warehouseKind, {
      allowMissingUnitPrice: isNvlExport,
      requireInboundLot: false,
      includeDocumentQuantity: slipType === 'xuat'
    });
    if ('error' in parsed) {
      setFormError(showSaveFailure(parsed.error));
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const payloadItems = parsed.items;
    setIsSaving(true);
    setFormError('');
    setActionMessage('');
    setPendingQrLabels([]);
    setQrPrintOpen(false);
    setQrPrintAutoTrigger(false);

    const isEditing = Boolean(editSlipCode);
    const printSlipType: WarehouseSlipType = slipType === 'xuat' ? 'xuat' : 'nhap';
    const isXuatTreoFlow = isXuatTreoMode && slipType === 'xuat';
    const slipPayload = {
      maPhieu: isEditing ? undefined : newSlipCode,
      loaiPhieu: printSlipType,
      loaiKho: warehouseKind,
      tenKho: warehouseName.trim(),
      ngayPhieu: slipDate,
      lyDo: savedReason,
      // Có thẻ [LXH:…] để phiếu NVL tách ra từ phiếu TP cũng gắn đúng lệnh xuất hàng.
      ghiChu: noteWithOrderTag,
      nguoiLap: createdBy.trim(),
      ca: shiftLabelForSave || null,
      may: showWarehouseShiftAndMachine ? machine.trim() || null : null,
      // "Xuất kho treo" là form chờ lấy dữ liệu báo cáo hàng hỏng; khi lưu phải thành phiếu xuất chính thức.
      treo: false,
      items: payloadItems
    };

    try {
      const res = await fetch(
        isEditing ? `/api/kho/luu-phieu/${encodeURIComponent(editSlipCode!)}` : '/api/kho/luu-phieu',
        {
          method: isEditing ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(slipPayload)
        }
      );
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(
          readApiErrorMessage(
            res,
            data,
            isEditing ? 'Không thể cập nhật phiếu xuất nhập kho.' : 'Không thể lưu phiếu xuất nhập kho.'
          )
        );
      }

      const savedSlipCode = String(data.slipCode || editSlipCode || '').trim();
      if (!savedSlipCode) {
        throw new Error('Máy chủ chưa xác nhận mã phiếu đã lưu. Phiếu sẽ không được in.');
      }
      if (showProductExportTabs) {
        const statusResponse = await fetch('/api/kho/phieu', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            loai_phieu: printSlipType,
            ma_phieu: savedSlipCode,
            ngay: slipDate,
            nhan_su: createdBy.trim() || loginName,
            kho: warehouseName.trim(),
            ca: shiftLabelForSave,
            may: showWarehouseShiftAndMachine ? machine.trim() : '',
            ghi_chu: noteWithOrderTag,
            status: 'da_chot'
          })
        });
        const statusData = await statusResponse.json().catch(() => ({}));
        if (!statusResponse.ok) {
          throw new Error(readApiErrorMessage(statusResponse, statusData, 'Không thể chốt trạng thái phiếu.'));
        }
      }
      const savedProductQrLabels: ProductQrPrintLabel[] = Array.isArray(data.qrCodes)
        ? data.qrCodes
            .map((record: Record<string, unknown>, index: number) => {
              const payload = String(record.code ?? record.ma_sp_day_du ?? '').trim();
              const productCode = String(record.baseCode ?? record.ma_sp_goc ?? '').trim();
              return {
                key: `${savedSlipCode}-${index}-${payload}`,
                payload,
                productCode,
                productName: String(record.name ?? record.ten_npl ?? record.ten_sp ?? '').trim(),
                itemLabel: warehouseKind === 'nvl' ? 'Tên NVL' : undefined
              };
            })
            .filter((label: ProductQrPrintLabel) => Boolean(label.payload))
        : [];
      const savedQrLabels = savedProductQrLabels;
      setPendingQrLabels(savedQrLabels);

      setPrintSlip(
        buildWarehouseSlipPrintData(payloadItems, {
            slipCode: savedSlipCode,
            slipType: printSlipType,
            warehouseKind,
            slipDate,
            reason: savedReason,
            note: note.trim(),
            createdBy: createdBy.trim(),
            productionOrderRef: productionOrderLabelForSave,
            machine: machine.trim(),
            shift: shiftLabelForSave,
            recipient: recipient.trim(),
            deliverer: deliverer.trim(),
            warehouseLocation: warehouseLocation.trim(),
            warehouseName: warehouseName.trim(),
            materials: warehouseKind === 'san_pham' ? [] : weightCatalog,
            products: warehouseKind === 'san_pham' ? weightCatalog : []
        })
      );
      setPrintAutoTrigger(autoPrint);
      if (autoPrint) setPrintModalOpen(true);
      const savedMessage = autoPrint
        ? savedQrLabels.length > 0
          ? `Đã lưu phiếu ${savedSlipCode} và chuẩn bị ${savedQrLabels.length} mã QR. Hệ thống sẽ lần lượt mở phiếu nhập và file tem QR.`
          : `Đã lưu phiếu ${savedSlipCode} (${warehouseKindLabel(warehouseKind)}) vào lịch sử.`
        : `Đã lưu phiếu ${savedSlipCode} (${warehouseKindLabel(warehouseKind)}) vào lịch sử. Bấm “In phiếu” để mở bản in.`;
      const okMsg = isEditing
        ? autoPrint
          ? `Đã cập nhật phiếu ${savedSlipCode} (${warehouseKindLabel(warehouseKind)}). Xem tại Lịch sử xuất nhập kho.`
          : `Đã cập nhật phiếu ${savedSlipCode} (${warehouseKindLabel(warehouseKind)}). Bấm “In phiếu” để mở bản in.`
        : isXuatTreoFlow
          ? autoPrint
            ? `Đã lưu phiếu xuất ${savedSlipCode} từ báo cáo hàng hỏng và cập nhật tồn kho.`
            : `Đã lưu phiếu xuất ${savedSlipCode} từ báo cáo hàng hỏng và cập nhật tồn kho. Bấm “In phiếu” để mở bản in.`
          : savedMessage;
      setActionMessage(okMsg);
      showAppToast(okMsg);
      if (activeRequestCode && isNvlExport && !isEditing) {
        void fetch(`/api/yeu-cau-xuat-kho/${encodeURIComponent(activeRequestCode)}/xac-nhan`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ma_phieu: savedSlipCode })
        }).catch(() => undefined);
        setMaterialRequests(current => current.filter(request => request.ma_yeu_cau !== activeRequestCode));
        setActiveRequestCode('');
      }
      setEditSlipCode(null);
      setReason('');
      setNote('');
      setShippingOrderId('');
      setExportedRefreshNonce(n => n + 1);
      setDeliverer('');
      setCreatedBy(loginName);
      setProductionOrderCodes([]);
      setProductionOrderSearch('');
      scannedFullCodesByPrefixRef.current.clear();
      setScannedSavedAtByCode({});
      setScannedQtyByCode({});
      const nextSlipCode = generateWarehouseSlipPreviewCode(printSlipType);
      setNewSlipCode(nextSlipCode);
      setSelectedProductSlipCode('');
      setOpenProductSlips(current => current.filter(slip => slip.ma_phieu !== savedSlipCode));
      khoScanMaPhieuRef.current = nextSlipCode;
      const emptyLines = [createWarehouseLineDraft()];
      linesRef.current = emptyLines;
      setLines(emptyLines);
      setSavedProductBatchCodes(new Set());
    } catch (error: any) {
      setFormError(showSaveFailure(error, 'Không thể lưu phiếu xuất nhập kho.'));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveAllMachineSlips = async () => {
    if (!canCreate) {
      setFormError(showSaveFailure('Bạn không có quyền lập phiếu thuộc kho này.'));
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (!warehouseName.trim()) {
      setFormError(showSaveFailure('Vui lòng chọn tên kho từ danh sách Quản lý kho.'));
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (showMachineBatchInbound && (!machine.trim() || selectedShifts.length === 0)) {
      setFormError(showSaveFailure('Chọn Máy và Ca trước khi lưu tất cả phiếu theo máy.'));
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const slipsToSave = bulkSelectableOpenSlips.filter(slip => selectedMachineSlipCodes.has(slip.ma_phieu));
    if (slipsToSave.length === 0) {
      setFormError(showSaveFailure('Hãy tick ít nhất một phiếu để chốt.'));
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setIsSavingAllMachineSlips(true);
    setIsSaving(true);
    setFormError('');
    setActionMessage('');

    const savedCodes: string[] = [];
    const errors: string[] = [];

    for (const slip of slipsToSave) {
      const slipCode = String(slip.ma_phieu || '').trim();
      let summaryRows = machineSlipSummaries[slipCode] || [];
      if (summaryRows.length === 0) {
        try {
          const summaryRes = await fetch(
            `/api/kho/chi-tiet?loai_phieu=nhap&ma_phieu=${encodeURIComponent(slipCode)}&summary=true`
          );
          const summaryData = await summaryRes.json().catch(() => ({}));
          if (!summaryRes.ok) {
            throw new Error(
              readApiErrorMessage(summaryRes, summaryData, `Không tải được tổng hợp phiếu ${slipCode}.`)
            );
          }
          summaryRows = Array.isArray(summaryData?.records)
            ? (summaryData.records as SavedProductSummaryRow[])
            : [];
        } catch (error: any) {
          errors.push(`${slipCode}: ${error?.message || 'Không tải được tổng hợp.'}`);
          continue;
        }
      }
      const draftLines = summaryRows.map(row => {
        const code = String(row.ma_sp || '').trim();
        const codeKey = normalizeMaterialCodeKey(warehouseCodePrefix(code));
        const item =
          productCatalogByKey.get(codeKey) ||
          itemOptions.find(option => normalizeMaterialCodeKey(option.code) === codeKey);
        return {
          ...createWarehouseLineDraft(),
          code,
          name: String(row.ten_sp || item?.name || ''),
          unit: item?.unit || '',
          quantity: String(row.so_luong || 0),
          documentQuantity: String(row.so_luong || 0)
        };
      });
      const parsed = parseWarehouseSlipPayloadItems(draftLines, 'san_pham', {
        allowMissingUnitPrice: true,
        requireInboundLot: false,
        includeDocumentQuantity: false
      });
      if ('error' in parsed) {
        errors.push(`${slipCode}: ${parsed.error}`);
        continue;
      }

      const slipCa = String(slip.ca || shiftLabelForSave || '').trim();
      const slipMay = String(slip.may || machine || '').trim();
      const slipNgay = String(slip.ngay || slipDate).slice(0, 10);
      const slipNhanSu = String(slip.nhan_su || createdBy || loginName).trim();
      const slipNote = String(slip.ghi_chu || note || '').trim();

      try {
        const res = await fetch('/api/kho/luu-phieu', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            maPhieu: slipCode,
            loaiPhieu: 'nhap',
            loaiKho: 'san_pham',
            tenKho: warehouseName.trim(),
            ngayPhieu: slipNgay,
            lyDo: reason.trim(),
            ghiChu: slipNote,
            nguoiLap: slipNhanSu,
            ca: slipCa || null,
            may: slipMay || null,
            treo: false,
            items: parsed.items
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(readApiErrorMessage(res, data, 'Không thể lưu phiếu xuất nhập kho.'));
        }
        const savedSlipCode = String(data.slipCode || slipCode).trim() || slipCode;
        const statusResponse = await fetch('/api/kho/phieu', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            loai_phieu: 'nhap',
            ma_phieu: savedSlipCode,
            ngay: slipNgay,
            nhan_su: slipNhanSu,
            kho: warehouseName.trim(),
            ca: slipCa,
            may: slipMay,
            ghi_chu: slipNote,
            status: 'da_chot'
          })
        });
        const statusData = await statusResponse.json().catch(() => ({}));
        if (!statusResponse.ok) {
          throw new Error(readApiErrorMessage(statusResponse, statusData, 'Không thể chốt trạng thái phiếu.'));
        }
        savedCodes.push(savedSlipCode);
      } catch (error: any) {
        errors.push(`${slipCode}: ${error?.message || 'Lưu thất bại.'}`);
      }
    }

    const savedSet = new Set(savedCodes);
    setOpenProductSlips(current => current.filter(slip => !savedSet.has(slip.ma_phieu)));
    setSelectedMachineSlipCodes(prev => {
      const next = new Set(prev);
      for (const code of savedCodes) next.delete(code);
      return next;
    });
    setMachineSlipSummaries(prev => {
      const next = { ...prev };
      for (const code of savedCodes) delete next[code];
      return next;
    });
    if (savedSet.has(selectedProductSlipCode)) {
      setSelectedProductSlipCode('');
      createNewProductSlip();
    }

    setIsSavingAllMachineSlips(false);
    setIsSaving(false);
    setPageRefreshNonce(n => n + 1);

    if (savedCodes.length > 0 && errors.length === 0) {
      const okMsg = showMachineBatchInbound
        ? `Đã chốt ${savedCodes.length}/${slipsToSave.length} phiếu theo máy ${machine.trim()}.`
        : `Đã chốt ${savedCodes.length}/${slipsToSave.length} phiếu nhập.`;
      setActionMessage(okMsg);
      showAppToast(okMsg, 'success');
      setOpenSlipPickerOpen(false);
    } else if (savedCodes.length > 0) {
      const warnMsg = `Đã chốt ${savedCodes.length}/${slipsToSave.length} phiếu. Lỗi: ${errors.join(' | ')}`;
      setActionMessage(warnMsg);
      setFormError(showSaveFailure(warnMsg));
      showAppToast(warnMsg, 'error');
    } else {
      const failMsg = errors.join(' | ') || 'Không chốt được phiếu nào.';
      setFormError(showSaveFailure(failMsg));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const showInlineFormError = !(showProductExportTabs && productExportView === 'thuc-hien');
  const shippingOrderPicker = showShippingOrderPicker ? (
    <section className="min-w-0 max-w-full space-y-1.5 overflow-hidden rounded-lg border border-zinc-100 bg-zinc-50/80 p-2">
      <p className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Lệnh xuất hàng</p>
      <div className="grid min-w-0 grid-cols-1 gap-1.5 sm:grid-cols-2">
        <label className="block min-w-0 space-y-0.5">
          <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Ngày</span>
          <input
            type="date"
            value={slipDate}
            onChange={event => setSlipDate(event.target.value)}
            className={warehouseFieldClass}
          />
        </label>
        <label className="block min-w-0 space-y-0.5">
          <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Lệnh xuất hàng</span>
          <SearchableSelect
            value={shippingOrderId}
            onChange={handleShippingOrderChange}
            options={shippingOrdersForDate}
            getValue={item => (item as ShippingOrder).id}
            getLabel={item => {
              const order = item as ShippingOrder;
              const customer = order.ten_khach_hang.trim();
              return customer ? `${order.ma_lenh} · ${customer}` : order.ma_lenh;
            }}
            placeholder={
              shippingOrdersLoading
                ? 'Đang tải lệnh xuất hàng...'
                : shippingOrdersForDate.length
                  ? '-- Chọn lệnh xuất hàng --'
                  : 'Không có lệnh xuất hàng ngày này'
            }
            disabled={shippingOrdersLoading || shippingOrdersForDate.length === 0}
            maxResults={Math.max(shippingOrdersForDate.length, 1)}
            inputClassName={warehouseFieldClass}
            comboboxMode
            matchDropdownWidth
            autoFlip
          />
        </label>
      </div>
      {shippingOrderId ? (
        <p className="rounded-lg bg-zinc-100 px-2.5 py-1.5 text-sm font-black text-zinc-950">
          Số lượng lệnh xuất: {formatNumber(shippingOrderQtyTotal, Number.isInteger(shippingOrderQtyTotal) ? 0 : 2)}
          {shippingOrderScanShort.length > 0
            ? ` · Chưa đủ, còn thiếu ${formatRollQty(Math.round(shippingOrderScanShort.reduce((sum, item) => sum + (item.qty - item.exported - item.scanned), 0) * 10000) / 10000)}`
            : ''}
        </p>
      ) : null}
      <div className="overflow-hidden rounded-xl border border-zinc-200">
        <table className="w-full table-fixed border-collapse text-left text-xs">
          <colgroup>
            <col style={{ width: '22%' }} />
            <col style={{ width: '40%' }} />
            <col style={{ width: '19%' }} />
            <col style={{ width: '19%' }} />
          </colgroup>
          <thead>
            <tr className="bg-[#e8f0ed] text-[11px] leading-tight font-semibold text-zinc-700">
              <th className="px-2 py-2 text-center font-black">Mã</th>
              <th className="px-2 py-2 text-center font-black">Mặt hàng</th>
              <th className="px-2 py-2 text-center font-black">Số lượng</th>
              <th className="px-2 py-2 text-center font-black">Đã quét</th>
            </tr>
          </thead>
          <tbody>
            {shippingOrderScanRows.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-3 py-6 text-center font-semibold text-zinc-400">
                  {shippingOrderId ? 'Lệnh này chưa có mặt hàng.' : 'Chọn lệnh xuất hàng để hiện mã, mặt hàng và số lượng.'}
                </td>
              </tr>
            ) : (
              shippingOrderScanRows.map(item => {
                const enough = rollQtyAtLeast(item.exported + item.scanned, item.qty);
                const over = rollQtyExceeds(item.exported + item.scanned + item.pending, item.qty);
                return (
                  <tr key={item.code} className="border-t border-zinc-100">
                    <td className="px-2 py-2 text-center font-bold break-all text-zinc-800">{item.code}</td>
                    <td className="px-2 py-2 break-words text-zinc-800">{item.name || '—'}</td>
                    <td className="px-2 py-2 text-center font-bold tabular-nums">
                      {formatNumber(item.qty, Number.isInteger(item.qty) ? 0 : 2)}
                    </td>
                    <td className={`px-1 py-2 text-center font-bold tabular-nums sm:px-2 ${over ? 'text-rose-700' : enough ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {formatRollQty(Math.round((item.exported + item.scanned) * 10000) / 10000)}
                      {over ? <span className="block text-[10px] font-semibold leading-tight sm:inline sm:ml-1 sm:text-xs">(vượt)</span> : null}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  ) : null;

  return (
    <div className="w-full min-w-0 max-w-none space-y-2">
      {((formError && showInlineFormError) || actionMessage) && (
        <section className="rounded-xl border border-zinc-200 bg-white p-2.5 shadow-sm">
          {formError && showInlineFormError && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-700">{formError}</p>
          )}
          {actionMessage && (
            <div className={`${formError && showInlineFormError ? 'mt-1.5' : ''} flex flex-wrap items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5`}>
              <p className="text-xs font-bold text-emerald-700">{actionMessage}</p>
              <button
                type="button"
                onClick={onOpenHistory}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-emerald-300 bg-white px-2.5 text-[11px] font-black text-emerald-800 transition hover:bg-emerald-100"
              >
                <History className="h-3.5 w-3.5" />
                Xem lịch sử
              </button>
            </div>
          )}
        </section>
      )}

      <div className="-mx-2 -mt-2 border-b border-zinc-200 bg-slate-50 px-2 pb-1.5 pt-1.5 md:-mx-3 md:-mt-3 md:px-3">
        <section data-warehouse-slip-form className="space-y-1.5 rounded-xl border border-zinc-200 bg-white p-2 shadow-sm">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="shrink-0 text-[10px] font-black uppercase tracking-wider text-zinc-500">Loại</span>
            <div className="grid min-w-0 flex-1 grid-cols-2 gap-1">
              {([
                { key: 'nhap', label: 'Nhập kho', Icon: ArrowDownToLine, slipType: 'nhap' as const },
                { key: 'xuat', label: 'Xuất kho', Icon: ArrowUpFromLine, slipType: 'xuat' as const }
              ] as const).map(option => {
                const isActive = slipType === option.slipType && !isXuatTreoMode;
                return (
                  <button
                    key={option.key}
                    type="button"
                    onClick={() => handleSlipModeChange(option.slipType, false)}
                    className={`flex h-8 items-center justify-center gap-1 rounded-md border px-2 text-[11px] font-extrabold transition ${
                      isActive
                        ? 'border-[#ef1b2d] bg-red-50 text-[#ef1b2d]'
                        : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400'
                    }`}
                  >
                    <option.Icon className="h-3.5 w-3.5" />
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid items-start gap-1.5 sm:grid-cols-2">
            <label className="block min-w-0 space-y-0.5">
              <span className="flex min-h-[18px] items-center text-[10px] font-black uppercase tracking-wider text-zinc-500">
                Tên kho *{warehouseName ? <span className="ml-1 font-semibold normal-case tracking-normal text-zinc-400">· {isDefectiveFinishedGoodsWarehouseName(warehouseName) ? 'Kho thành phẩm lỗi' : warehouseKindLabel(warehouseKind)}</span> : null}
              </span>
              <SearchableSelect
                value={warehouseName}
                onChange={handleWarehouseNameChange}
                options={warehouseSelectOptions}
                getLabel={item => String(item)}
                getValue={item => String(item)}
                placeholder="-- Chọn tên kho --"
                inputClassName={warehouseFieldClass}
                comboboxMode
                comboboxSearchable={false}
                matchDropdownWidth
                autoFlip
              />
              {!warehouseName && warehouseOptions.length === 0 ? (
                <p className="text-[10px] font-semibold text-amber-700">
                  Chưa có tên kho — thêm tại mục Quản lý kho.
                </p>
              ) : !warehouseName && warehouseSelectOptions.length === 0 ? (
                <p className="text-[10px] font-semibold text-amber-700">
                  Bạn chưa được phân quyền lập phiếu cho kho vật tư hoặc kho thành phẩm nào.
                </p>
              ) : null}
            </label>
            {/* Xuất TP: bỏ «Chọn phiếu xuất chưa chốt» — chỉ giữ Lệnh xuất hàng + quét. Nhập TP vẫn chọn phiếu chưa chốt. */}
            {showProductExportTabs && slipType === 'nhap' && !editSlipCode && warehouseName ? (
              <div className="block min-w-0 space-y-0.5">
                <div className="flex min-h-[18px] items-center justify-between gap-1">
                  <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">
                    Phiếu nhập chưa chốt
                  </span>
                  {machineBatchSelectedCount > 0 ? (
                    <span className="text-[10px] font-bold text-[#ef1b2d]">
                      Đã chọn {machineBatchSelectedCount}/{openProductSlips.length}
                    </span>
                  ) : null}
                </div>
                <div className="relative min-w-0">
                  <button
                    type="button"
                    disabled={isLoadingProductSlips}
                    onClick={() => setOpenSlipPickerOpen(open => !open)}
                    className={`${warehouseFieldClass} flex items-center justify-between gap-2 text-left disabled:cursor-not-allowed disabled:opacity-60`}
                  >
                    <span className="min-w-0 truncate font-semibold text-zinc-800">
                      {selectedProductSlipCode
                        ? `${selectedProductSlipCode} · Chưa chốt`
                        : '+ Tạo phiếu nhập'}
                    </span>
                    <ChevronDown className={`h-4 w-4 shrink-0 text-zinc-400 transition ${openSlipPickerOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {openSlipPickerOpen ? (
                    <>
                      <button
                        type="button"
                        aria-label="Đóng danh sách phiếu"
                        className="fixed inset-0 z-40 cursor-default"
                        onClick={() => setOpenSlipPickerOpen(false)}
                      />
                      <div className="absolute left-0 right-0 z-50 mt-1 overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-lg">
                        <div className="flex items-center gap-2 border-b border-zinc-100 px-2 py-1.5">
                          <label className="inline-flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-[11px] font-bold text-zinc-700">
                            <input
                              type="checkbox"
                              checked={bulkOpenSlipsAllSelected}
                              onChange={toggleAllMachineSlipSelection}
                              disabled={openProductSlips.length === 0}
                              className="h-3.5 w-3.5 rounded border-zinc-300 text-[#ef1b2d] focus:ring-[#ef1b2d]/20"
                            />
                            Chọn tất cả ({openProductSlips.length})
                          </label>
                          {machineBatchSelectedCount > 0 && canCreate ? (
                            <button
                              type="button"
                              onClick={() => void handleSaveAllMachineSlips()}
                              disabled={isSaving || isSavingAllMachineSlips || loadingMachineBatchSummaries}
                              className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md bg-[#ef1b2d] px-2 text-[10px] font-extrabold text-white hover:bg-[#b30d1c] disabled:opacity-60"
                            >
                              {isSavingAllMachineSlips ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Save className="h-3 w-3" />
                              )}
                              Chốt {machineBatchSelectedCount}
                            </button>
                          ) : null}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            handleProductSlipSelection('');
                            setOpenSlipPickerOpen(false);
                          }}
                          className="flex w-full items-center gap-2 border-b border-zinc-100 px-2 py-2 text-left text-[11px] font-extrabold text-[#ef1b2d] hover:bg-red-50"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Tạo phiếu nhập
                        </button>
                        <div className="max-h-56 overflow-y-auto py-0.5">
                          {openProductSlips.length === 0 ? (
                            <p className="px-3 py-3 text-[11px] font-semibold text-zinc-400">Chưa có phiếu chưa chốt.</p>
                          ) : (
                            openProductSlips.map(slip => {
                              const checked = selectedMachineSlipCodes.has(slip.ma_phieu);
                              const active = slip.ma_phieu === selectedProductSlipCode;
                              return (
                                <div
                                  key={slip.ma_phieu}
                                  className={`flex items-center gap-2 px-2 py-1.5 ${
                                    active ? 'bg-red-50' : 'hover:bg-zinc-50'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleMachineSlipSelection(slip.ma_phieu)}
                                    className="h-3.5 w-3.5 shrink-0 rounded border-zinc-300 text-[#ef1b2d] focus:ring-[#ef1b2d]/20"
                                    aria-label={`Chọn ${slip.ma_phieu}`}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      handleProductSlipSelection(slip.ma_phieu);
                                      setOpenSlipPickerOpen(false);
                                    }}
                                    className={`min-w-0 flex-1 truncate text-left text-[11px] font-semibold ${
                                      active ? 'text-[#b30d1c]' : 'text-zinc-800'
                                    }`}
                                  >
                                    {slip.ma_phieu} · Chưa chốt
                                  </button>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>
                    </>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
          {shippingOrderPicker}
          {machineImportOpen ? (
            <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/55 p-4" role="dialog" aria-modal="true">
              <div className="flex h-[min(90vh,40rem)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
                <div className="flex shrink-0 items-center justify-between border-b border-zinc-100 px-4 py-3">
                  <div>
                    <h3 className="text-base font-black text-zinc-950">Nhập từ máy</h3>
                    <p className="text-xs font-semibold text-zinc-500">Phiếu {selectedProductSlipCode} · {machineImportRows.length} mã trong kho chờ</p>
                  </div>
                  <button type="button" onClick={() => setMachineImportOpen(false)} disabled={machineImportSaving} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-zinc-100 disabled:opacity-50">
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
                  {machineImportLoading ? (
                    <p className="inline-flex items-center gap-2 text-sm font-semibold text-zinc-500"><Loader2 className="h-4 w-4 animate-spin" /> Đang tải mã từ máy...</p>
                  ) : machineImportRows.length === 0 ? (
                    <p className="text-sm font-semibold text-zinc-500">Phiếu này chưa có mã từ máy.</p>
                  ) : (
                    <table className="w-full text-left text-sm">
                      <thead className="text-[11px] font-bold uppercase tracking-wide text-zinc-500">
                        <tr>
                          <th className="py-2 pr-3">Mã quét</th>
                          <th className="py-2 pr-3">Mã SP</th>
                          <th className="py-2 pr-3">Tên</th>
                          <th className="py-2 pr-3">ĐVT</th>
                          <th className="py-2 text-right">SL</th>
                        </tr>
                      </thead>
                      <tbody>
                        {machineImportRows.map(row => (
                          <tr key={row.id || row.ma_sp_quet} className="border-t border-zinc-100">
                            <td className="py-2 pr-3 font-mono text-xs font-bold text-zinc-950">{row.ma_sp_quet}</td>
                            <td className="py-2 pr-3 font-mono text-xs">{row.ma_sp || '—'}</td>
                            <td className="py-2 pr-3">
                              {row.ten_sp ||
                                productCatalogByKey.get(normalizeMaterialCodeKey(warehouseCodePrefix(row.ma_sp || row.ma_sp_quet)))?.name ||
                                '—'}
                            </td>
                            <td className="py-2 pr-3">{row.don_vi || 'Cuộn'}</td>
                            <td className="py-2 text-right font-bold">{formatNumber(row.so_luong, 0)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
                <div className="flex shrink-0 justify-end gap-2 border-t border-zinc-100 px-4 py-3">
                  <button type="button" onClick={() => setMachineImportOpen(false)} disabled={machineImportSaving} className="h-10 rounded-lg border border-zinc-200 px-4 text-xs font-bold text-zinc-700 disabled:opacity-60">Hủy</button>
                  <button
                    type="button"
                    onClick={() => void handleConfirmMachineImport()}
                    disabled={machineImportSaving || machineImportLoading || machineImportRows.length === 0}
                    className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#ef1b2d] px-4 text-xs font-extrabold text-white disabled:opacity-60"
                  >
                    {machineImportSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    Xác nhận nhập kho
                  </button>
                </div>
              </div>
            </div>
          ) : null}
        </section>
      </div>

      {showProductExportTabs ? (
        <nav aria-label="Chức năng xuất kho thành phẩm" className="grid grid-cols-2 gap-1 rounded-lg border border-zinc-200 bg-white p-1 shadow-sm">
          {([
            { key: 'thuc-hien', label: 'Thực hiện', Icon: ClipboardCheck },
            { key: 'lap-phieu', label: 'Lập phiếu', Icon: FilePlus2 }
          ] as const).map(tab => (
            <button
              key={tab.key}
              type="button"
              aria-current={productExportView === tab.key ? 'page' : undefined}
              onClick={() => {
                setProductExportView(tab.key);
                if (tab.key === 'lap-phieu') setProductLineView('summary');
              }}
              className={`flex h-9 min-w-0 items-center justify-center gap-1.5 rounded-md border px-2 text-[11px] font-extrabold transition ${
                productExportView === tab.key
                  ? 'border-[#ef1b2d] bg-red-50 text-[#ef1b2d]'
                  : 'border-transparent text-zinc-700 hover:bg-zinc-50'
              }`}
            >
              <tab.Icon className="h-3.5 w-3.5 shrink-0" />
              {tab.label}
            </button>
          ))}
        </nav>
      ) : null}

      {selectedWarehouseName ? (
        <>
      {!showProductExportTabs || productExportView === 'lap-phieu' ? (
        <>
      <section className="space-y-1 rounded-xl border border-zinc-200 bg-white p-2 shadow-sm">
        <div className="flex min-w-0 items-center gap-1.5 border-b border-zinc-100 pb-1">
          <p className="text-xs font-black text-zinc-950">Thông tin phiếu</p>
          <p className="min-w-0 flex-1 truncate text-[10px] font-semibold text-zinc-400">
            {slipType === 'xuat' && isXuatTreoMode ? 'Xuất kho treo' : warehouseSlipTypeLabel(slipType)} ·{' '}
            {warehouseName || warehouseKindLabel(warehouseKind)}
          </p>
          {!editSlipCode && canDelete && openProductSlips.some(slip =>
            slip.ma_phieu === selectedProductSlipCode && slip.status === 'chua_chot'
          ) ? (
            <button
              type="button"
              onClick={() => void handleDeleteSelectedProductSlip()}
              disabled={isDeletingProductSlip || isSaving}
              aria-label={`Xóa phiếu tạm ${selectedProductSlipCode}`}
              title={`Xóa phiếu tạm ${selectedProductSlipCode}`}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-red-200 bg-red-50 text-[#ef1b2d] transition hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/30 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isDeletingProductSlip ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
            </button>
          ) : null}
        </div>

        <div className="grid grid-cols-2 gap-x-2 gap-y-1 sm:grid-cols-3">
          <label className="block min-w-0 w-full max-w-full space-y-0.5 overflow-hidden">
            <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Ngày phiếu *</span>
            <div className="relative min-w-0 w-full max-w-full overflow-hidden">
              <input
                type="date"
                value={slipDate}
                onChange={event => setSlipDate(event.target.value)}
                className={`${warehouseFieldClass} block min-w-0 max-w-full w-full overflow-hidden`}
                style={{
                  minWidth: 0,
                  width: '100%',
                  maxWidth: '100%',
                  boxSizing: 'border-box',
                  color: 'transparent',
                  WebkitTextFillColor: 'transparent',
                  WebkitAppearance: 'none',
                  appearance: 'none'
                }}
              />
              <span
                className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-xs font-semibold text-zinc-800"
                aria-hidden="true"
              >
                {slipDate
                  ? (() => {
                      const [y, m, d] = slipDate.split('-');
                      return y && m && d ? `${d}/${m}/${y}` : slipDate;
                    })()
                  : ''}
              </span>
            </div>
          </label>
          {showWarehouseShiftAndMachine ? (
          <label className="block min-w-0 space-y-0.5">
            <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">
              Ca
            </span>
            <SearchableSelect
              value={selectedShifts[0] ?? ''}
              onChange={value => {
                const nextValue = value.trim();
                setSelectedShifts(nextValue ? [nextValue] : []);
              }}
              options={shiftOptions}
              getLabel={item => (item as { label: string }).label}
              getValue={item => (item as { value: string }).value}
  placeholder={shiftOptions.length === 0 ? 'Chưa có ca trong cài đặt' : '-- Chọn ca --'}
  inputClassName={warehouseFieldClass}
              disabled={shiftOptions.length === 0}
              comboboxMode
              comboboxSearchable={false}
              desktopAutoFlip
              matchDropdownWidth
            />
          </label>
          ) : null}

          <label className="block min-w-0 space-y-0.5">
            <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Người lập</span>
            <input
              value={
                machine.trim() && createdBy.trim() && !createdBy.toLowerCase().includes(machine.trim().toLowerCase())
                  ? `${createdBy.trim()} · ${machine.trim()}`
                  : createdBy
              }
              onChange={event => setCreatedBy(event.target.value)}
              className={warehouseFieldClass}
              placeholder={loginName || 'Tên người lập phiếu'}
              readOnly={Boolean(loginName) && !editSlipCode}
              title={
                machine.trim()
                  ? `${createdBy.trim() || loginName} · ${machine.trim()}`
                  : loginName
                    ? `Theo tài khoản đăng nhập: ${loginName}`
                    : undefined
              }
            />
          </label>
          {slipType === 'xuat' && showFullWarehouseSlipFields ? (
            <label className="block min-w-0 space-y-0.5">
              <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Người giao hàng</span>
              <input
                value={deliverer}
                onChange={event => setDeliverer(event.target.value)}
                className={warehouseFieldClass}
                placeholder="Họ tên người giao hàng"
              />
            </label>
          ) : slipType === 'xuat' ? (
            <label className="block min-w-0 space-y-0.5">
              <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Lý do</span>
              <input value={reason} onChange={event => setReason(event.target.value)} className={warehouseFieldClass} placeholder="VD: Xuất sản xuất..." />
            </label>
          ) : null}

          {showFullWarehouseSlipFields ? (
            <>
              {slipType === 'xuat' ? (
                <>
                  <label className="block min-w-0 space-y-0.5">
                    <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Địa điểm</span>
                    <input
                      value={warehouseLocation}
                      onChange={event => setWarehouseLocation(event.target.value)}
                      className={warehouseFieldClass}
                      placeholder="VD: HCM"
                    />
                  </label>
                  <label className="block min-w-0 space-y-0.5">
                    <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Lý do</span>
                    <input value={reason} onChange={event => setReason(event.target.value)} className={warehouseFieldClass} placeholder="VD: Nhập mua ngoài..." />
                  </label>
                </>
              ) : null}
              <label className="block min-w-0 space-y-0.5">
                <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Ghi chú</span>
                <input value={note} onChange={event => setNote(event.target.value)} className={warehouseFieldClass} placeholder="Số chứng từ gốc kèm theo..." />
              </label>
            </>
          ) : (
            <label className="block min-w-0 space-y-0.5">
              <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Ghi chú</span>
              <input value={note} onChange={event => setNote(event.target.value)} className={warehouseFieldClass} placeholder="Ghi chú thêm (tuỳ chọn)" />
            </label>
          )}

          {showWarehouseShiftAndMachine ? (
            <label className="block min-w-0 w-full space-y-0.5 sm:col-span-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Máy</span>
              <SearchableSelect
                value={machine}
                onChange={setMachine}
                options={machineSelectOptions}
                getLabel={item => (item as WarehouseMachineSelectOption).label}
                getValue={item => (item as WarehouseMachineSelectOption).label}
                getSearchText={item => {
                  const option = item as WarehouseMachineSelectOption;
                  return `${option.code} ${option.name} ${option.label}`;
                }}
                resolveSelectedItem={(options, value) => {
                  const normalized = value.trim().toLowerCase();
                  return (
                    options.find(item => {
                      const option = item as WarehouseMachineSelectOption;
                      return [option.label, option.code, option.name].some(
                        candidate => candidate.trim().toLowerCase() === normalized
                      );
                    }) ?? null
                  );
                }}
                placeholder="Chọn máy..."
                searchPlaceholder="Tìm máy..."
                inputClassName={warehouseFieldClass}
                isLoading={isLoadingMachines}
                comboboxMode
                comboboxSearchable={false}
                desktopAutoFlip
                matchDropdownWidth
              />
            </label>
          ) : null}

          {showMaterialRequests ? (
            <div className="col-span-2 min-w-0 space-y-1 sm:col-span-3">
              <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">
                Yêu cầu xuất vật tư chờ xử lý ({filteredMaterialRequests.length}
                {matchedMaterialRequests.length !== dayMaterialRequests.length
                  ? ` · khớp Ca/Máy ${matchedMaterialRequests.length}/${dayMaterialRequests.length}`
                  : ''}
                )
              </span>
              {filteredMaterialRequests.length === 0 ? (
                <p className="text-xs font-semibold text-zinc-400">
                  Chưa có yêu cầu chờ xử lý trong ngày phiếu.
                </p>
              ) : (
                <div className="space-y-1">
                  {materialRequestsShowDayFallback ? (
                    <p className="text-[11px] font-semibold text-amber-800">
                      Không có phiếu khớp đúng Ca/Máy form — đang hiện tất cả yêu cầu chờ xử lý trong ngày.
                      Chọn phiếu sẽ tự điền Ca/Máy.
                    </p>
                  ) : null}
                  <div className="flex w-full items-center gap-2">
                    <select
                      value={activeRequestCode}
                      onChange={event => {
                        const request = filteredMaterialRequests.find(
                          item => item.ma_yeu_cau === event.target.value
                        );
                        if (request) applyMaterialRequest(request);
                        else setActiveRequestCode('');
                      }}
                      className={`${warehouseFieldClass} min-w-0 flex-1`}
                    >
                      <option value="">Chọn yêu cầu xuất vật tư...</option>
                      {filteredMaterialRequests.map(request => (
                        <option key={request.ma_yeu_cau} value={request.ma_yeu_cau}>
                          {request.ma_yeu_cau} · {request.ngay} ·{' '}
                          {[request.ca, request.may, request.nguoi_yc].filter(Boolean).join(' · ')} ·{' '}
                          {request.lines.length} NVL
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!activeRequestCode}
                      onClick={() => void handleDeleteMaterialRequest(activeRequestCode)}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-zinc-200 text-zinc-500 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40"
                      title="Xóa yêu cầu đang chọn"
                      aria-label="Xóa yêu cầu đang chọn"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : null}

          {showOrderFields ? (
            <div className={`relative block min-w-0 space-y-0.5 ${!showFullWarehouseSlipFields ? 'col-span-2 sm:col-span-3' : 'col-span-2'}`}>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">
                Lệnh SX{' '}
                <span className="font-semibold normal-case tracking-normal text-zinc-400">(nhiều)</span>
              </span>
              <button
                type="button"
                onClick={() => void handleAutofillFromProductionOrders()}
                disabled={isAutofillingFromOrders || isLoadingProductionOrders}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-[#ef1b2d]/25 bg-red-50 px-2 text-[10px] font-extrabold text-[#ef1b2d] transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
                title="Điền máy, lệnh SX và dòng NVL theo định mức BOM × SL lệnh SX"
              >
                {isAutofillingFromOrders ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <ClipboardCheck className="h-3 w-3" />
                )}
                Tự điền theo lệnh SX
              </button>
            </div>
            <button
              type="button"
              ref={productionOrderTriggerRef}
              onClick={() => setProductionOrderPickerOpen(prev => !prev)}
              className={`${warehouseFieldClass} flex items-center justify-between gap-2 text-left`}
            >
              <span className={`truncate ${productionOrderCodes.length > 0 ? 'text-zinc-800' : 'text-zinc-400'}`}>
                {productionOrderCodes.length > 0
                  ? `Đã chọn (${productionOrderCodes.length}): ${productionOrderLabel}`
                  : 'Chọn mã lệnh SX...'}
              </span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-zinc-400 transition-transform ${
                  productionOrderPickerOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
            {(editSlipCode ? canEdit : canCreate) && showQrScanButtons ? (
              <button
                type="button"
                onClick={() => {
                  setScannerMode('hardware-v2');
                  setQrScannerOpen(true);
                }}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-[#ef1b2d] bg-[#ef1b2d] px-5 text-sm font-black uppercase tracking-wide text-white shadow-sm transition hover:bg-[#b30d1c] sm:h-14 sm:text-base"
                title="Quét máy: mã trùng sẽ không được thêm"
              >
                <ScanBarcode className="h-5 w-5 sm:h-6 sm:w-6" />
                Quét máy
              </button>
            ) : null}
            {productionOrderPickerOpen && productionOrderMenuStyle
              ? createPortal(
                  <div
                    ref={productionOrderPanelRef}
                    className="fixed z-[200] space-y-2 rounded-lg border border-zinc-200 bg-white p-2.5 shadow-lg"
                    style={productionOrderMenuStyle}
                  >
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                      <input
                        autoFocus
                        value={productionOrderSearch}
                        onChange={event => setProductionOrderSearch(event.target.value)}
                        className={`${warehouseFieldClass} pl-8`}
                        placeholder="Gõ để lọc mã lệnh SX..."
                      />
                    </div>
                    {isLoadingProductionOrders ? (
                      <p className="flex items-center gap-1.5 text-xs font-semibold text-zinc-400">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Đang tải lệnh SX...
                      </p>
                    ) : filteredProductionOrders.length === 0 ? (
                      <p className="text-xs font-semibold text-zinc-400">
                        {productionOrders.length === 0 ? 'Chưa có lệnh SX.' : 'Không khớp bộ lọc.'}
                      </p>
                    ) : (
                      <div className="scrollbar-hidden max-h-52 overflow-y-auto">
                        <div className="flex flex-wrap gap-1.5">
                          {filteredProductionOrders.map(order => {
                            const checked = productionOrderCodes.includes(order.orderCode);
                            const extras = [order.startDate, order.shift, order.machine].filter(Boolean).join(' · ');
                            return (
                              <label
                                key={order.id || order.orderCode}
                                className={`inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
                                  checked
                                    ? 'border-[#ef1b2d] bg-red-50 text-[#ef1b2d]'
                                    : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300'
                                }`}
                                title={extras || order.orderCode}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleProductionOrder(order.orderCode)}
                                  className="h-3.5 w-3.5 shrink-0 rounded border-zinc-300 text-[#ef1b2d] focus:ring-[#ef1b2d]/20"
                                />
                                <span className="truncate">
                                  {order.orderCode}
                                  {extras ? <span className="font-semibold text-zinc-400"> · {extras}</span> : null}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2 border-t border-zinc-100 pt-2">
                      <p className="text-[11px] font-semibold text-zinc-500">
                        {productionOrderCodes.length > 0
                          ? `Đã chọn ${productionOrderCodes.length} lệnh SX`
                          : slipDate
                            ? `Lọc theo ngày ${slipDate}${selectedShifts.length > 0 ? ` · ${selectedShifts.length} ca` : ''}`
                            : `Tick nhiều mã lệnh SX${warehouseKind === 'san_pham' ? ' — sẽ gộp dòng sản phẩm' : ''}.`}
                      </p>
                      <button
                        type="button"
                        onClick={() => setProductionOrderPickerOpen(false)}
                        className="h-7 shrink-0 rounded-lg border border-zinc-200 px-2.5 text-[11px] font-bold text-zinc-600 transition hover:bg-zinc-50"
                      >
                        Xong
                      </button>
                    </div>
                  </div>,
                  document.body
                )
              : null}
            </div>
          ) : (editSlipCode ? canEdit : canCreate) && showQrScanButtons && !(showProductExportTabs && productExportView === 'lap-phieu') ? (
            <div className="relative col-span-2 block min-w-0">
              <button
                type="button"
                onClick={() => {
                  setScannerMode('hardware-v2');
                  setQrScannerOpen(true);
                }}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-[#ef1b2d] bg-[#ef1b2d] px-5 text-sm font-black uppercase tracking-wide text-white shadow-sm transition hover:bg-[#b30d1c] sm:h-14 sm:text-base"
                title="Quét máy: mã trùng sẽ không được thêm"
              >
                <ScanBarcode className="h-5 w-5 sm:h-6 sm:w-6" />
                Quét máy
              </button>
            </div>
          ) : null}
        </div>
      </section>

      <section className={
        showProductExportTabs && productExportView === 'lap-phieu' && !isEditingProductInbound
          ? '-mx-2 space-y-3 border-y border-zinc-200 bg-white py-3 shadow-sm md:-mx-3'
          : 'space-y-3 rounded-xl border border-zinc-200 bg-white p-4 shadow-sm'
      }>
        <div className={
          showProductExportTabs && productExportView === 'lap-phieu' && !isEditingProductInbound
            ? 'space-y-2'
            : 'space-y-2 rounded-xl border border-zinc-200 bg-zinc-50 p-2.5'
        }>
          <div className={`flex flex-wrap items-center justify-between gap-2 ${showProductExportTabs && productExportView === 'lap-phieu' && !isEditingProductInbound ? 'px-3' : ''}`}>
            <div>
              <p className="text-xs font-black uppercase tracking-wider text-zinc-500">
                {isEditingProductInbound
                  ? 'Chỉnh sửa sản phẩm trong phiếu nhập'
                  : showMachineBatchInbound && machineMatchedOpenSlips.length > 0
                    ? 'Tổng hợp theo máy (các phiếu đã tick)'
                    : showProductExportTabs && productExportView === 'lap-phieu'
                      ? 'Tổng hợp sản phẩm đã quét'
                      : `Chi tiết ${warehouseKind === 'san_pham' ? 'sản phẩm' : warehouseKind === 'hang_hong' ? 'hàng hỏng' : 'NVL'}`}
              </p>
            </div>
            {warehouseKind === 'san_pham' && !(showProductExportTabs && productExportView === 'lap-phieu') ? (
              <div role="tablist" aria-label="Cách xem chi tiết sản phẩm" className="flex rounded-lg bg-zinc-200/70 p-1">
                {(['detail', 'summary'] as const).map(view => (
                  <button
                    key={view}
                    type="button"
                    role="tab"
                    aria-selected={productLineView === view}
                    onClick={() => setProductLineView(view)}
                    className={`rounded-md px-3 py-1.5 text-[11px] font-extrabold transition ${
                      productLineView === view ? 'bg-white text-[#ef1b2d] shadow-sm' : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    {view === 'detail' ? 'Chi tiết' : 'Tổng hợp'}
                  </button>
                ))}
              </div>
            ) : null}
            {showProductExportTabs && productExportView === 'lap-phieu' && !isEditingProductInbound && slipType === 'xuat' && bagOptions.length > 0 && extraBagLines.length < bagOptions.length && (editSlipCode ? canEdit : canCreate) ? (
              <button
                type="button"
                onClick={() => setExtraBagLines(current => [...current, { code: '', quantity: '' }])}
                className="ml-auto hidden h-8 items-center gap-1 rounded-lg border border-[#ef1b2d] bg-white px-2.5 text-[11px] font-extrabold text-[#ef1b2d] hover:bg-red-50 md:flex"
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm túi / tấm / băng keo
              </button>
            ) : null}
            {(editSlipCode ? canEdit : canCreate) && !(showProductExportTabs && productExportView === 'lap-phieu') ? (
              <div className="flex w-full flex-wrap items-center gap-1.5 sm:w-auto">
                {showQrScanButtons ? (
                  <button
                    type="button"
                    onClick={() => {
                      setScannerMode('camera');
                      setQrScannerOpen(true);
                    }}
                    className="flex h-8 items-center gap-1 rounded-lg border border-[#ef1b2d] bg-[#ef1b2d] px-2.5 text-[11px] font-extrabold text-white transition hover:bg-[#b30d1c]"
                    title="Quét ĐT: mã trùng sẽ không được thêm"
                  >
                    <ScanBarcode className="h-3.5 w-3.5" />
                    Quét ĐT
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    setProductLineView('summary');
                    setLines(current => [...current, createWarehouseLineDraft()]);
                  }}
                  className={`flex h-8 items-center gap-1 rounded-lg px-2.5 text-[11px] font-extrabold transition ${
                    warehouseKind === 'nvl' || warehouseKind === 'tai_che' || warehouseKind === 'hang_hong'
                      ? 'border border-[#ef1b2d] bg-[#ef1b2d] text-white hover:bg-[#b30d1c]'
                      : 'border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100'
                  }`}
                >
                  <Plus className="h-3.5 w-3.5" />
                  {warehouseKind === 'nvl' || warehouseKind === 'tai_che' || warehouseKind === 'hang_hong'
                    ? 'Thêm mới'
                    : 'Thêm dòng'}
                </button>
                {showQrScanButtons && slipType === 'xuat' && warehouseKind !== 'san_pham' ? (
                  <button
                    type="button"
                    onClick={handleRefreshWeightCatalog}
                    disabled={isLoadingItems}
                    className="flex h-8 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-[11px] font-extrabold text-emerald-800 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60"
                    title="Tải lại cột Tổng kg từ kho NVL sau khi sửa định lượng"
                  >
                    {isLoadingItems ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                    Làm mới Tổng kg
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          {showProductExportTabs && productExportView === 'lap-phieu' && !isEditingProductInbound ? (
            <div className="w-full min-w-0">
              {(() => {
                // Tick ≥1 phiếu → bảng hạch toán gộp tất cả phiếu đã chọn; không tick → theo phiếu đang mở.
                const useBulkSlipTotals = machineBatchSelectedCount > 0;
                const summaryRows = useBulkSlipTotals ? machineBatchTotals : savedProductSummary;
                const loadingSummary = useBulkSlipTotals ? loadingMachineBatchSummaries : loadingProductSummary;
                const summaryError = useBulkSlipTotals ? machineBatchSummaryError : productSummaryError;
                const emptyLabel = useBulkSlipTotals
                  ? 'Các phiếu đã tick chưa có sản phẩm.'
                  : 'Chưa có sản phẩm đã quét cho phiếu này.';
                return (
                  <>
              <div
                role="region"
                aria-label="Tổng hợp sản phẩm đã quét"
                tabIndex={0}
                className="max-h-[min(50dvh,24rem)] overflow-y-auto [-webkit-overflow-scrolling:touch] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-zinc-400 md:max-h-none md:overflow-visible"
              >
              <table className="w-full table-fixed border-separate border-spacing-0 text-left text-xs">
                <colgroup>
                  <col style={{ width: '12%' }} />
                  <col style={{ width: '26%' }} />
                  <col style={{ width: '38%' }} />
                  <col style={{ width: '24%' }} />
                </colgroup>
                <thead className="sticky top-0 z-[1] md:static">
                  <tr className="bg-[#e8f0ed] text-[11px] leading-tight font-semibold text-zinc-700">
                    <th className="overflow-hidden px-1 py-2 text-center font-black">STT</th>
                    <th className="overflow-hidden px-1 py-2 text-center font-black">Mã TP</th>
                    <th className="overflow-hidden px-1 py-2 text-center font-black">Tên TP</th>
                    <th className="overflow-hidden px-1 py-2 text-center font-black">Số lượng</th>
                  </tr>
                </thead>
                <tbody>
                  {summaryRows.map((row, index) => {
                    const codeKey = normalizeMaterialCodeKey(warehouseCodePrefix(row.ma_sp));
                    const item =
                      productCatalogByKey.get(codeKey) ||
                      itemOptions.find(option => normalizeMaterialCodeKey(option.code) === codeKey);
                    return (
                      <tr key={`${row.ma_sp}-${index}`} className="border-b border-zinc-100 even:bg-zinc-50/70">
                        <td className="px-1 py-2 text-center text-zinc-500">{index + 1}</td>
                        <td className="px-1 py-2 text-center font-bold break-all text-zinc-800">{row.ma_sp}</td>
                        <td className="px-1.5 py-2 align-top">
                          <div className="line-clamp-4 whitespace-normal break-words leading-snug" title={row.ten_sp || item?.name || ''}>
                            {row.ten_sp || item?.name || '—'}
                          </div>
                        </td>
                        <td className="px-1 py-2 text-center font-bold tabular-nums">
                          {(() => {
                            const bagKey = normalizeMaterialCodeKey(warehouseCodePrefix(row.ma_sp));
                            const isBagRow = isManualQtyProductName(String(row.ten_sp || item?.name || ''));
                            if (!isBagRow || useBulkSlipTotals || slipType !== 'xuat' || !(editSlipCode ? canEdit : canCreate)) {
                              return formatNumber(Number(row.so_luong) || 0);
                            }
                            const editedValue = bagQtyEdits[bagKey] ?? String(row.so_luong ?? 0);
                            return (
                              <input
                                type="number"
                                min={0}
                                value={editedValue}
                                title="Hàng nhập tay (túi/tấm): sửa số lượng rồi bấm Lưu phiếu"
                                aria-label={`Số lượng ${row.ma_sp}`}
                                onChange={event => {
                                  const next = event.target.value;
                                  setBagQtyEdits(current => ({ ...current, [bagKey]: next }));
                                  setLines(current => current.map(line =>
                                    normalizeMaterialCodeKey(warehouseCodePrefix(line.code)) === bagKey
                                      ? { ...line, quantity: next, documentQuantity: next }
                                      : line
                                  ));
                                }}
                                className={`${warehouseFieldClass} mx-auto w-full max-w-24 min-w-0 text-center font-bold tabular-nums`}
                              />
                            );
                          })()}
                        </td>
                      </tr>
                    );
                  })}
                  {!summaryRows.length ? (
                    <tr><td colSpan={4} className="px-3 py-8 text-center text-zinc-500">{loadingSummary ? 'Đang tải hạch toán…' : summaryError || emptyLabel}</td></tr>
                  ) : null}
                </tbody>
              </table>
              </div>
              {slipType === 'xuat' && bagOptions.length > 0 && (editSlipCode ? canEdit : canCreate) ? (
                <div className="mt-2 hidden space-y-1.5 px-3 md:block">
                  {extraBagLines.map((bag, index) => {
                    const taken = new Set(extraBagLines.map((other, i) => (i === index ? '' : other.code)));
                    const options = bagOptions.filter(option => !taken.has(option.code));
                    const name = bagOptions.find(option => option.code === bag.code)?.name || '';
                    return (
                      <div key={index} className="grid grid-cols-[1fr_2fr_8rem_2rem] items-center gap-2">
                        <SearchableSelect
                          value={bag.code}
                          onChange={code => setExtraBagLines(current => current.map((row, i) => (i === index ? { ...row, code } : row)))}
                          options={options}
                          placeholder="Chọn mã túi / tấm / băng keo"
                          preferValueMatch
                          inputClassName={warehouseFieldClass}
                          desktopAutoFlip
                          getLabel={item => `${(item as (typeof options)[number]).code} · ${(item as (typeof options)[number]).name}`}
                          getValue={item => (item as (typeof options)[number]).code}
                        />
                        <input value={name} readOnly placeholder="Tên hàng" title={name} className={`${warehouseFieldClass} bg-zinc-50`} />
                        <input
                          type="number"
                          min={0}
                          value={bag.quantity}
                          placeholder="Số lượng"
                          onChange={event => setExtraBagLines(current => current.map((row, i) => (i === index ? { ...row, quantity: event.target.value } : row)))}
                          className={warehouseFieldClass}
                        />
                        <button
                          type="button"
                          onClick={() => setExtraBagLines(current => current.filter((_, i) => i !== index))}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-red-600 hover:bg-red-50"
                          title="Xóa dòng"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : null}
              {useBulkSlipTotals ? (
                <p className="mt-2 px-3 text-[11px] font-semibold text-zinc-600">
                  Hạch toán {machineBatchSelectedCount} phiếu đã tick · {summaryRows.length} mã TP · tổng cuộn{' '}
                  {formatNumber(machineBatchTotalQty, 0)}
                  {loadingSummary ? ' · đang tải…' : ''}
                </p>
              ) : null}
                  </>
                );
              })()}
            </div>
          ) : warehouseKind === 'san_pham' && productLineView === 'detail' ? (
            <div className="scrollbar-hidden -mx-0.5 overflow-x-auto">
              <table className="w-full min-w-[620px] border-separate border-spacing-0 text-left text-xs">
                <thead>
                  <tr className="bg-[#e8f0ed] font-semibold text-zinc-700">
                    {['STT', 'Mã gốc', 'Mã chi tiết', 'Tên sản phẩm', 'ĐVT', 'Số lượng'].map(label => (
                      <th key={label} className="px-3 py-2 font-black first:rounded-tl-lg last:rounded-tr-lg">{label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {scannedProductDetails.map((detail, index) => (
                    <tr key={detail.key} className="border-b border-zinc-100 even:bg-zinc-50/70">
                      <td className="px-3 py-2 text-zinc-500">{index + 1}</td>
                      <td className="px-3 py-2 font-bold text-zinc-800">{detail.baseCode}</td>
                      <td className="px-3 py-2 font-mono font-bold text-[#ef1b2d]">{detail.fullCode}</td>
                      <td className="px-3 py-2">{detail.name || '—'}</td>
                      <td className="px-3 py-2">{detail.unit || '—'}</td>
                      <td className="px-3 py-2 text-right font-bold tabular-nums">{detail.quantity}</td>
                    </tr>
                  ))}
                  {!scannedProductDetails.length ? (
                    <tr><td colSpan={6} className="px-3 py-8 text-center text-zinc-500">Quét mã QR để hiện từng mã chi tiết tại đây.</td></tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          ) : (
          <div className="scrollbar-hidden -mx-0.5 overflow-x-auto">
            <div
              className={warehouseHeaderGridClass}
              style={nvlLineStyle}
            >
              <span className={`${warehouseLineHeaderClass} ${warehouseLineMobileHiddenClass} text-center`}>STT</span>
              <span className={warehouseLineHeaderClass}>
                <span className="md:hidden">{warehouseItemCodeLabel(warehouseKind)} *</span>
                <span className="hidden md:inline">{warehouseItemCodeLabel(warehouseKind)} *</span>
              </span>
              <span className={warehouseLineHeaderClass}>{warehouseItemNameLabel(warehouseKind)}</span>
              {slipType === 'xuat' ? (
                <>
                  <span className={`${warehouseLineHeaderClass} ${warehouseLineMobileHiddenClass}`}>SL CT</span>
                  <span className={warehouseLineHeaderClass}>
                    {showAllWarehouseColumnsOnMobile ? 'SL THỰC *' : (
                      <>
                        <span className="md:hidden">Số lượng *</span>
                        <span className="hidden md:inline">SL THỰC *</span>
                      </>
                    )}
                  </span>
                </>
              ) : (
                <span className={warehouseLineHeaderClass}>Số lượng *</span>
              )}
              <span className={`${warehouseLineHeaderClass} ${warehouseLineMobileHiddenClass}`}>ĐVT</span>
              <span className={warehouseLineHeaderClass}>
                {showAllWarehouseColumnsOnMobile ? 'Quy đổi kg' : (
                  <>
                    <span className="md:hidden">Trọng lượng</span>
                    <span className="hidden md:inline">Quy đổi kg</span>
                  </>
                )}
              </span>
              {hideLinePrice ? null : (
                <>
                  <span className={`${warehouseLineHeaderClass} ${warehouseLineMobileHiddenClass}`}>Giá</span>
                  <span className={`${warehouseLineHeaderClass} ${warehouseLineMobileHiddenClass} text-right`}>Thành tiền</span>
                </>
              )}
              {warehouseKind === 'nvl' ? <span className={warehouseLineHeaderClass}>Ghi chú</span> : null}
              <span className={warehouseLineMobileHiddenClass} />
            </div>

            <div>
              {lines.map((line, index) => (
                <React.Fragment key={line.key}>
                  <div className={warehouseLineGridClass} style={nvlLineStyle}>
                  <div className={`${showAllWarehouseColumnsOnMobile ? 'flex' : 'hidden md:flex'} min-w-0 items-center justify-center text-xs font-bold text-zinc-500`}>
                    {index + 1}
                  </div>
                  <div className="min-w-0">
                    <SearchableSelect
                      value={line.code}
                      onChange={code => pickItem(line.key, code)}
                      options={itemOptions}
                      placeholder={
                        warehouseKind !== 'san_pham' ? 'Gõ mã / tên (tick nhiều)' : ''
                      }
                      preferValueMatch
                      emptyInputText=""
                      isLoading={isLoadingItems}
                      disabled={isLoadingItems}
                      inputClassName={warehouseLineFieldClass}
                      desktopAutoFlip
                      multiSelect={warehouseKind !== 'san_pham'}
                      maxResults={
                        warehouseKind !== 'san_pham'
                          ? Math.min(Math.max(itemOptions.length, 50), 400)
                          : 50
                      }
                      getLabel={item => {
                        const option = item as MaterialOption;
                        return `${option.code} · ${option.name}`;
                      }}
                      getValue={item => (item as MaterialOption).code}
                      getSearchText={item => {
                        const option = item as MaterialOption;
                        return `${option.code} ${option.name}`;
                      }}
                    />
                  </div>
                  <div className="min-w-0">
                    <input
                      value={line.name}
                      onChange={event => updateLine(line.key, { name: event.target.value })}
                      readOnly={hideLinePrice}
                      className={`${warehouseLineFieldClass} ${hideLinePrice ? 'bg-zinc-50' : ''}`}
                    />
                  </div>
                  {slipType === 'xuat' ? (
                    <>
                      <div className={`min-w-0 ${warehouseLineMobileHiddenClass}`}>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={line.documentQuantity || ''}
                          onChange={event => updateLine(line.key, { documentQuantity: event.target.value })}
                          className={warehouseLineFieldClass}
                        />
                      </div>
                      <div className="min-w-0">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={line.quantity}
                          onChange={event => updateLine(line.key, { quantity: event.target.value })}
                          className={warehouseLineFieldClass}
                        />
                      </div>
                    </>
                  ) : (
                    <div className="min-w-0">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={line.quantity}
                        onChange={event => updateLine(line.key, { quantity: event.target.value })}
                        className={warehouseLineFieldClass}
                      />
                    </div>
                  )}
                  <div className={`min-w-0 ${warehouseLineMobileHiddenClass}`}>
                    <input
                      value={line.unit}
                      onChange={event => updateLine(line.key, { unit: event.target.value })}
                      readOnly={hideLinePrice}
                      className={`${warehouseLineFieldClass} ${hideLinePrice ? 'bg-zinc-50' : ''}`}
                    />
                  </div>
                  <div className="min-w-0">
                    <div
                      className={`${warehouseLineFieldClass} flex items-center whitespace-nowrap bg-emerald-50/60 font-mono font-bold text-emerald-800`}
                      title={resolveLineWeightHint(line)}
                    >
                      {(() => {
                        const weightKg = resolveLineWeightKg(line);
                        return weightKg === null ? '' : formatWarehouseWeightKg(weightKg);
                      })()}
                    </div>
                  </div>
                  {hideLinePrice ? null : (
                  <>
                  <div className={`min-w-0 ${warehouseLineMobileHiddenClass}`}>
                    <div className="relative">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={line.unitPrice}
                        onChange={event => updateLine(line.key, { unitPrice: sanitizeMoneyInput(event.target.value) })}
                        onBlur={event => updateLine(line.key, { unitPrice: sanitizeMoneyInput(event.target.value) })}
                        className={`${warehouseLineFieldClass} pr-6 ${
                          isNvlExport && avgPriceLoadingCode === line.code.trim()
                            ? 'border-amber-300 bg-amber-50/70'
                            : isNvlExport && line.unitPrice.trim()
                              ? 'border-emerald-200 bg-emerald-50/40'
                              : ''
                        }`}
                        title={
                          isNvlExport
                            ? `Gợi ý BQ nhập tháng ${formatAvgPriceMonthLabel(slipDate)} — có thể sửa`
                            : undefined
                        }
                      />
                      {isNvlExport && avgPriceLoadingCode === line.code.trim() ? (
                        <Loader2 className="pointer-events-none absolute right-1.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-amber-600" />
                      ) : null}
                    </div>
                  </div>
                  <div className={`min-w-0 ${warehouseLineMobileHiddenClass}`}>
                    <div
                      className={`${warehouseLineFieldClass} flex items-center justify-end whitespace-nowrap bg-zinc-50 font-mono font-bold tabular-nums text-zinc-900`}
                    >
                      {formatWarehouseMoney(computeWarehouseLineAmount(line.quantity, line.unitPrice))}
                    </div>
                  </div>
                  </>
                  )}
                  {warehouseKind === 'nvl' ? (
                    <input aria-label={`Ghi chú NVL dòng ${index + 1}`} value={line.lineNote || ''}
                      onChange={event => updateLine(line.key, { lineNote: event.target.value })}
                      className={warehouseLineFieldClass} placeholder="Ghi chú từng NVL" />
                  ) : null}
                  {lines.length > 1 && canDelete ? (
                    <button
                      type="button"
                      onClick={() => setLines(current => current.filter(item => item.key !== line.key))}
                      className={`${showAllWarehouseColumnsOnMobile ? 'flex' : 'hidden md:flex'} h-8 w-8 items-center justify-center rounded-md border border-zinc-200 text-zinc-500 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600`}
                      title="Xóa dòng"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <span className={warehouseLineMobileHiddenClass} />
                  )}
                  </div>
                </React.Fragment>
              ))}
            </div>
          </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <p className="mr-auto text-[11px] font-semibold text-zinc-500">
            Phiếu chỉ cập nhật tồn kho sau khi bấm nút lưu.
          </p>
          <>
            {canCreate &&
            showProductExportTabs &&
            slipType === 'nhap' &&
            machineBatchSelectedCount > 0 ? (
              <button
                type="button"
                onClick={() => void handleSaveAllMachineSlips()}
                disabled={isSaving || isSavingAllMachineSlips || loadingMachineBatchSummaries}
                className="flex h-11 items-center gap-1.5 rounded-xl border border-[#ef1b2d] bg-white px-5 text-xs font-extrabold text-[#ef1b2d] transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSavingAllMachineSlips ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                {isSavingAllMachineSlips
                  ? 'Đang chốt...'
                  : `Chốt ${machineBatchSelectedCount} phiếu`}
              </button>
            ) : null}
            {(editSlipCode ? canEdit : canCreate) ? (
            <button
              type="button"
              onClick={() => void handleSave(false)}
              disabled={isSaving || blockOverShippingExport || blockShortShippingExport}
              title={blockOverShippingExport ? 'Vượt số lượng lệnh xuất' : blockShortShippingExport ? 'Chưa đủ số lượng theo lệnh xuất' : undefined}
              className="flex h-11 items-center gap-1.5 rounded-xl bg-[#ef1b2d] px-5 text-xs font-extrabold text-white transition hover:bg-[#b30d1c] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {isSaving ? (editSlipCode ? 'Đang cập nhật...' : 'Đang lưu...') : editSlipCode ? 'Cập nhật phiếu' : 'Lưu phiếu'}
            </button>
            ) : null}
            <button
              type="button"
              onClick={handlePrintSavedSlip}
              disabled={isSaving || !printSlip}
              className="hidden h-11 items-center gap-1.5 rounded-xl border border-[#ef1b2d] bg-white px-5 text-xs font-extrabold text-[#ef1b2d] transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60 sm:flex"
            >
              <Printer className="h-4 w-4" />
              In phiếu
            </button>
          </>
        </div>
      </section>
        </>
      ) : null}

      {showProductExportTabs && productExportView === 'thuc-hien' ? (
        <>
          {actionMessage ? (
            <div role="status" aria-live="polite" className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700">
              <ClipboardCheck className="h-4 w-4 shrink-0" />
              {actionMessage}
            </div>
          ) : null}
          {slipType === 'nhap' && !editSlipCode && warehouseName ? (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => void handleOpenMachineImport()}
                disabled={machineImportLoading || isSaving}
                title="Nhập từ máy"
                aria-label="Nhập từ máy"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-sky-300 bg-white text-sky-700 transition hover:bg-sky-50 disabled:opacity-60"
              >
                {machineImportLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : <ScanBarcode className="h-5 w-5" />}
              </button>
            </div>
          ) : null}
          <section className="rounded-2xl border border-zinc-200 bg-white p-3 shadow-sm sm:p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="text-sm font-black text-zinc-900">Thông tin phiếu {slipType === 'nhap' ? 'nhập' : 'xuất'}</h2>
              {(editSlipCode ? canEdit : canCreate) ? (
                <button
                  type="button"
                  onClick={() => void handleSaveScannedProductBatch()}
                  disabled={isSaving || pendingScannedProductDetails.length === 0}
                  title={blockOverShippingExport ? 'Quét vượt số lượng lệnh xuất, không thể lưu đợt' : undefined}
                  className="inline-flex h-11 w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-[#ef1b2d] px-4 text-sm font-bold text-white transition hover:bg-[#b30d1c] disabled:cursor-not-allowed disabled:opacity-60 sm:h-10 sm:w-auto sm:text-xs"
                >
                  {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  {isSaving ? 'Đang lưu...' : 'Lưu đợt'}
                </button>
              ) : null}
            </div>
          </section>

          <section className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
            <div className="flex flex-col gap-3 border-b border-zinc-100 px-3 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-2 sm:px-4 sm:py-2.5">
              <div className="min-w-0">
                <h2 className="text-sm font-black text-zinc-900">Danh sách mã sản phẩm</h2>
                <p className="mt-1 rounded-lg bg-zinc-100 px-2.5 py-1.5 text-lg font-black leading-tight text-black sm:w-fit">
                  SL mã QR đã quét: {scannedItemCount}
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2 sm:flex">
                <button
                  type="button"
                  onClick={() => { setScannerMode('hardware-v2'); setQrScannerOpen(true); }}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-[#ef1b2d] px-3 text-xs font-extrabold text-white transition hover:bg-[#b30d1c]"
                >
                  <ScanBarcode className="h-4 w-4" /> Quét máy
                </button>
                <button
                  type="button"
                  onClick={() => { setScannerMode('camera'); setQrScannerOpen(true); }}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-[#ef1b2d] bg-white px-3 text-xs font-extrabold text-[#ef1b2d] transition hover:bg-red-50"
                >
                  <ScanBarcode className="h-4 w-4" /> Quét ĐT
                </button>
                <button
                  type="button"
                  onClick={() => setManualProductAddOpen(current => !current)}
                  disabled={isSaving}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-extrabold text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" /> Thêm mới
                </button>
              </div>
            </div>
            {manualProductAddOpen ? (
              <div className="border-b border-zinc-100 px-3 py-3 sm:px-4">
                <label className="block space-y-1.5">
                  <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">Chọn mã sản phẩm</span>
                  <SearchableSelect
                    value=""
                    onChange={code => {
                      void handleManualProductAdd(code);
                    }}
                    options={
                      shippingOrderId && shippingOrderItems.length
                        ? shippingOrderItems.map(item => {
                            const catalog =
                              productCatalogByKey.get(normalizeMaterialCodeKey(item.code)) ||
                              itemOptions.find(option => normalizeMaterialCodeKey(option.code) === normalizeMaterialCodeKey(item.code));
                            return {
                              code: item.code,
                              name: item.name || catalog?.name || '',
                              unit: catalog?.unit || ''
                            } satisfies MaterialOption;
                          })
                        : itemOptions
                    }
                    placeholder={
                      shippingOrderId
                        ? shippingOrderItems.length
                          ? 'Gõ mã / tên trong lệnh xuất'
                          : 'Lệnh xuất chưa có mặt hàng'
                        : 'Gõ mã / tên sản phẩm'
                    }
                    preferValueMatch
                    isLoading={isLoadingItems}
                    disabled={isSaving || isLoadingItems || (Boolean(shippingOrderId) && shippingOrderItems.length === 0)}
                    inputClassName="min-h-11 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10"
                    desktopAutoFlip
                    maxResults={Math.min(Math.max(shippingOrderItems.length || itemOptions.length, 50), 400)}
                    getLabel={item => {
                      const option = item as MaterialOption;
                      return `${option.code} · ${option.name}`;
                    }}
                    getValue={item => (item as MaterialOption).code}
                    getSearchText={item => {
                      const option = item as MaterialOption;
                      return `${option.code} ${option.name}`;
                    }}
                  />
                </label>
                <p className="mt-1.5 text-[11px] font-semibold text-zinc-500">
                  Chọn mã để thêm vào đợt (không cần quét QR). Bấm Lưu đợt để ghi vào phiếu.
                </p>
              </div>
            ) : null}
            {pendingScannedProductDetails.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[400px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="bg-[#e8f0ed] text-[11px] font-semibold text-zinc-700">
                      <th className="px-2 py-2 text-center font-semibold">STT</th>
                      <th className="px-2 py-2 font-semibold">Mã quét</th>
                      <th className="px-2 py-2 font-semibold">Tên TP</th>
                      <th className="min-w-[7.5rem] px-2 py-2 text-center font-semibold">Số lượng</th>
                      <th className="px-2 py-2 text-center font-semibold">Xóa</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pendingScannedProductDetails.map((detail, index) => {
                      const allowFractionQty = slipType === 'xuat' && warehouseKind === 'san_pham';
                      return (
                        <tr key={detail.key} className="border-b border-zinc-100 even:bg-zinc-50/70">
                          <td className="px-2 py-1.5 text-center tabular-nums text-zinc-500">{index + 1}</td>
                          <td className="max-w-[9rem] px-2 py-1.5 font-mono text-[11px] font-bold break-all text-[#ef1b2d]" title={detail.fullCode}>
                            {detail.fullCode}
                          </td>
                          <td className="max-w-[12rem] px-2 py-1.5 text-zinc-700">
                            <div className="line-clamp-2 break-words" title={detail.name || ''}>{detail.name || '—'}</div>
                          </td>
                          <td className="px-2 py-1.5">
                            {allowFractionQty ? (
                              <div className="space-y-1">
                                <input
                                  value={detail.quantity}
                                  onChange={event => updateScannedProductQuantity(detail.fullCode, event.target.value)}
                                  disabled={isSaving}
                                  inputMode="text"
                                  autoComplete="off"
                                  placeholder="1/4"
                                  aria-invalid={!Number.isFinite(parseRollQty(detail.quantity, /[_+]/.test(detail.fullCode.slice(1)) ? 1 : Number.MAX_SAFE_INTEGER))}
                                  className={`h-8 w-full rounded-md border bg-white px-2 text-center text-xs font-bold text-zinc-800 outline-none focus:ring-2 focus:ring-red-500/10 disabled:opacity-60 ${Number.isFinite(parseRollQty(detail.quantity, /[_+]/.test(detail.fullCode.slice(1)) ? 1 : Number.MAX_SAFE_INTEGER)) ? 'border-zinc-200 focus:border-[#ef1b2d]' : 'border-rose-400 bg-rose-50 text-rose-700'}`}
                                  title="Phân số cuộn tùy ý a/b (1/4, 1/5, 2/7…) hoặc số thập phân (0,25); tối đa 1 cuộn mỗi mã QR"
                                />
                                <div className="flex flex-wrap justify-center gap-0.5">
                                  {(['1', '1/2', '1/3', '2/3', '1/4', '1/5'] as const).map(preset => (
                                    <button
                                      key={preset}
                                      type="button"
                                      disabled={isSaving}
                                      onClick={() => updateScannedProductQuantity(detail.fullCode, preset)}
                                      className={`rounded border px-1.5 py-0.5 text-[9px] font-extrabold transition disabled:opacity-50 ${
                                        detail.quantity.trim() === preset
                                          ? 'border-[#ef1b2d] bg-red-50 text-[#ef1b2d]'
                                          : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50'
                                      }`}
                                    >
                                      {preset}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            ) : (
                              <div className="text-center font-bold tabular-nums">{detail.quantity}</div>
                            )}
                          </td>
                          <td className="px-2 py-1.5 text-center">
                            <button
                              type="button"
                              onClick={() => removeScannedProduct(detail.fullCode, detail.quantity)}
                              disabled={isSaving}
                              aria-label={`Xóa mã quét ${detail.fullCode}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-3 text-center text-xs font-semibold text-zinc-500">
                {scannedProductDetails.length
                  ? 'Các mã trong đợt đã được lưu. Quét hoặc Thêm mới nếu cần.'
                  : isEditingProductInbound
                    ? 'Quét hoặc Thêm mới tại đây. Các mã QR đã lưu xem trong tab Lập phiếu.'
                    : 'Quét mã QR hoặc bấm Thêm mới để chọn mã. Mã chỉ được lưu vào kho khi bấm Lưu đợt.'}
              </div>
            )}
          </section>
        </>
      ) : null}
        </>
      ) : null}

      <WarehouseSlipPrintModal
        open={printModalOpen}
        data={printSlip}
        autoPrint={printAutoTrigger}
        onClose={() => {
          setPrintModalOpen(false);
          setPrintSlip(null);
          setPrintAutoTrigger(false);
          if (pendingQrLabels.length > 0) {
            setQrPrintOpen(true);
            setQrPrintAutoTrigger(true);
          }
        }}
        onAfterPrint={pendingQrLabels.length > 0 ? () => {
          setPrintModalOpen(false);
          setPrintSlip(null);
          setPrintAutoTrigger(false);
          setQrPrintOpen(true);
          setQrPrintAutoTrigger(true);
        } : undefined}
      />

      <ProductQrPrintModal
        open={qrPrintOpen}
        labels={pendingQrLabels}
        autoPrint={qrPrintAutoTrigger}
        trackProductPrint={warehouseKind === 'san_pham'}
        trackMaterialPrint={warehouseKind === 'nvl'}
        showPayload={false}
        title={warehouseKind === 'nvl' ? 'Mã QR NVL nhập kho' : warehouseKind === 'hang_hoa' ? 'Mã QR hàng hóa nhập kho' : undefined}
        description={
          warehouseKind === 'nvl'
            ? `${pendingQrLabels.length} tem · mỗi tem là một đơn vị NVL đã lưu trong CSDL`
            : warehouseKind === 'hang_hoa'
              ? `${pendingQrLabels.length} tem · mỗi tem là một đơn vị hàng hóa`
              : undefined
        }
        onClose={() => {
          setQrPrintOpen(false);
          setQrPrintAutoTrigger(false);
          setPendingQrLabels([]);
        }}
      />

      <ProductQrScanner
        open={qrScannerOpen}
        onClose={() => setQrScannerOpen(false)}
        onScan={addLineFromScan}
        hardwareOnly={scannerMode !== 'camera'}
        hardwareV2={scannerMode === 'hardware-v2'}
        closeAfterScan={false}
        requireConfirm={false}
        scannedCount={scannedItemCount}
      />

      <WeighingImagePreviewModal image={viewingSlipImage} onClose={() => setViewingSlipImage(null)} />
    </div>
  );
}

const HISTORY_ROW_GRID =
  'grid-cols-[auto_minmax(0,1fr)_auto] md:grid-cols-[28px_minmax(0,1fr)_70px_90px_90px_150px_120px_80px]';
/** Phiếu xuất thành phẩm không hiện cột Ca, Máy. */
const HISTORY_ROW_GRID_NO_SHIFT_MACHINE =
  'grid-cols-[auto_minmax(0,1fr)_auto] md:grid-cols-[28px_minmax(0,1fr)_70px_90px_120px_80px]';

function formatWarehouseHistoryDay(day: string) {
  const [y, m, d] = day.split('-');
  return y && m && d ? `${d}/${m}/${y}` : day || '—';
}

function warehouseHistoryDefaultDates() {
  // Vietnam calendar date, independent of the browser's timezone.
  const today = new Date(Date.now() + 7 * 60 * 60 * 1000);
  const offset = (days: number) => {
    const date = new Date(today);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  };
  return { from: offset(-2), to: offset(2) };
}

export function WarehouseHistoryPanel({
  onBack,
  onOpenSlip,
  initialFilters,
  initialWarehouseTab = 'nvl',
  initialSlipType = 'nhap',
  standaloneSlipCode,
  currentUser
}: {
  currentUser?: AuthUser | null;
  onBack: () => void;
  onOpenSlip: () => void;
  initialFilters?: {
    dateFrom?: string;
    dateTo?: string;
    shift?: string;
    machineCode?: string;
  };
  initialWarehouseTab?: WarehouseKind;
  /** Tab loại phiếu mở sẵn: chỉ load đúng loại này (không preload loại kia). */
  initialSlipType?: WarehouseSlipType;
  /** Khi có: chỉ hiển thị chi tiết đúng 1 phiếu (trang mở ở tab mới), ẩn bộ lọc & danh sách. */
  standaloneSlipCode?: string;
}) {
  const isStandalone = Boolean(standaloneSlipCode);
  const warehouseAccess = useWarehouseSlipAccess();
  const accessibleWarehouseTabs = WAREHOUSE_HISTORY_TABS.filter(([kind]) =>
    pickWarehouseSlipAccess(warehouseAccess, kind).canView
  );
  const [warehouseTab, setWarehouseTab] = useState<WarehouseKind>(() =>
    accessibleWarehouseTabs.some(([kind]) => kind === initialWarehouseTab)
      ? initialWarehouseTab
      : accessibleWarehouseTabs[0]?.[0] ?? initialWarehouseTab
  );
  const [warehouseOptions, setWarehouseOptions] = useState<WarehouseHistoryOption[]>([]);
  const [selectedWarehouseName, setSelectedWarehouseName] = useState('');
  const { canView, canCreate, canEdit, canDelete } = pickWarehouseSlipAccess(warehouseAccess, warehouseTab);
  const [movements, setMovements] = useState<WarehouseMovementRow[]>([]);
  /** Đếm lần gọi loadMovements — bỏ kết quả cũ khi đổi kho/loại/ngày nhanh. */
  const loadMovementsSeqRef = useRef(0);
  const [searchText, setSearchText] = useState('');
  const [selectedType, setSelectedType] = useState<WarehouseSlipType>(() =>
    initialSlipType === 'xuat' ? 'xuat' : 'nhap'
  );
  const [defaultDates] = useState(warehouseHistoryDefaultDates);
  const [fromDate, setFromDate] = useState(() => initialFilters?.dateFrom?.trim() || defaultDates.from);
  const [toDate, setToDate] = useState(() => initialFilters?.dateTo?.trim() || defaultDates.to);
  const [filterShift, setFilterShift] = useState(() => {
    const shift = initialFilters?.shift?.trim() || '';
    return !shift || shift === 'all' ? '' : shift;
  });
  const [filterMachine, setFilterMachine] = useState(() => {
    const machine = initialFilters?.machineCode?.trim() || '';
    return !machine || machine === 'all' ? '' : machine;
  });
  const [historyMachineCatalog, setHistoryMachineCatalog] = useState<
    Array<{ code?: string; name?: string; label?: string }>
  >([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [viewingSlipCode, setViewingSlipCode] = useState<string | null>(null);
  const [deletingSlipCode, setDeletingSlipCode] = useState<string | null>(null);
  const [selectedSlipCodes, setSelectedSlipCodes] = useState<Set<string>>(new Set());
  const [detailSlipCode, setDetailSlipCode] = useState<string | null>(null);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [excelExportOpen, setExcelExportOpen] = useState(false);
  const [excelExportDraft, setExcelExportDraft] = useState<WarehouseOutboundAccountingDefaults>(() => ({
    ...DEFAULT_WAREHOUSE_OUTBOUND_ACCOUNTING
  }));
  const [excelInboundDraft, setExcelInboundDraft] = useState<WarehouseInboundAccountingDefaults>(() => ({
    ...DEFAULT_WAREHOUSE_INBOUND_ACCOUNTING
  }));
  const [excelExportDonGiaText, setExcelExportDonGiaText] = useState('0');
  const [historyPrintSlips, setHistoryPrintSlips] = useState<WarehouseSlipPrintData[]>([]);
  const [historyPrintOpen, setHistoryPrintOpen] = useState(false);
  const [historyPrintAutoTrigger, setHistoryPrintAutoTrigger] = useState(false);
  const [historyQrLabels, setHistoryQrLabels] = useState<ProductQrPrintLabel[]>([]);
  const [historyQrPrintOpen, setHistoryQrPrintOpen] = useState(false);
  const [historyQrTrackMaterial, setHistoryQrTrackMaterial] = useState(false);
  const [isLoadingHistoryQr, setIsLoadingHistoryQr] = useState(false);
  const [historyQrError, setHistoryQrError] = useState('');
  const [viewingHistoryImage, setViewingHistoryImage] = useState<WeighingPreviewImage | null>(null);
  const [weightCatalogMaterials, setWeightCatalogMaterials] = useState<WarehouseWeightCatalogItem[]>([]);
  const [weightCatalogProducts, setWeightCatalogProducts] = useState<WarehouseWeightCatalogItem[]>([]);
  /** Đơn giá theo mã NPL — cùng nguồn với /bang-gia-nvl (`kho_nvl.don_gia`). */
  const [nvlCatalogUnitPriceByCode, setNvlCatalogUnitPriceByCode] = useState<Map<string, number>>(() => new Map());
  const [customerByOrderCode, setCustomerByOrderCode] = useState<Map<string, string>>(new Map());
  /** Lệnh xuất hàng + SL đã xuất — dùng bảng Tổng hợp theo ngày khi tab Xuất kho TP. */
  const [historyShippingOrders, setHistoryShippingOrders] = useState<ShippingOrder[]>([]);
  const [historyExportedByOrder, setHistoryExportedByOrder] = useState<Record<string, Record<string, number>>>({});
  const [historyOrdersLoading, setHistoryOrdersLoading] = useState(false);
  /** Mã lệnh xuất hàng nằm trong ghi chú phiếu dạng [LXH:LXH291]. */
  const orderCodeOfRow = (row?: WarehouseMovementRow) => row?.note?.match(/\[LXH:([^\]]+)\]/i)?.[1]?.trim() || '';
  const orderLabelOfRow = (row?: WarehouseMovementRow) => {
    const code = orderCodeOfRow(row);
    return code ? [code, customerByOrderCode.get(code)].filter(Boolean).join(' · ') : '';
  };

  useEffect(() => {
    void fetch('/api/lenh-xuat-hang')
      .then(res => (res.ok ? res.json() : {}))
      .then(data => setCustomerByOrderCode(new Map(normalizeShippingOrders(data).map(order => [order.ma_lenh, order.ten_khach_hang.trim()] as const))))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (warehouseTab !== 'san_pham' || selectedType !== 'xuat') {
      setHistoryShippingOrders([]);
      setHistoryExportedByOrder({});
      setHistoryOrdersLoading(false);
      return;
    }
    const controller = new AbortController();
    setHistoryOrdersLoading(true);
    void (async () => {
      try {
        const params = new URLSearchParams();
        if (fromDate) params.set('tu_ngay', fromDate);
        if (toDate) params.set('den_ngay', toDate);
        const query = params.toString();
        const [orderRes, exportedRes] = await Promise.all([
          fetch(`/api/lenh-xuat-hang${query ? `?${query}` : ''}`, { signal: controller.signal }),
          fetch('/api/kho/lenh-xuat-da-xuat', { signal: controller.signal })
        ]);
        const orderData = await orderRes.json().catch(() => ({}));
        const exportedData = await exportedRes.json().catch(() => ({}));
        if (controller.signal.aborted) return;
        if (!orderRes.ok) throw new Error(orderData.error || 'Không tải được lệnh xuất hàng.');
        setHistoryShippingOrders(normalizeShippingOrders(orderData));
        setHistoryExportedByOrder(
          exportedData?.exported && typeof exportedData.exported === 'object' ? exportedData.exported : {}
        );
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setHistoryShippingOrders([]);
        setHistoryExportedByOrder({});
      } finally {
        if (!controller.signal.aborted) setHistoryOrdersLoading(false);
      }
    })();
    return () => controller.abort();
  }, [warehouseTab, selectedType, fromDate, toDate]);

  const loadWeightCatalog = async () => {
    try {
      const [materialRes, productRes] = await Promise.all([
        fetch('/api/kho-nvl?light=1'),
        fetch('/api/san-pham?format=table')
      ]);
      const materialData = await materialRes.json().catch(() => ({}));
      const productData = await productRes.json().catch(() => ({}));

      if (materialRes.ok) {
        const materials = normalizeMaterialsInventory(materialData);
        setWeightCatalogMaterials(materials.map(mapMaterialToWeightCatalogItem));
        const priceMap = new Map<string, number>();
        for (const material of materials) {
          const key = normalizeMaterialCodeKey(material.code);
          if (!key) continue;
          const price = Number(String(material.unitPrice || '').replace(/,/g, ''));
          if (!Number.isFinite(price) || price < 0) continue;
          const existing = priceMap.get(key);
          if (existing == null || (existing <= 0 && price > 0)) {
            priceMap.set(key, price);
          }
        }
        setNvlCatalogUnitPriceByCode(priceMap);
      } else {
        setWeightCatalogMaterials([]);
        setNvlCatalogUnitPriceByCode(new Map());
      }

      if (productRes.ok) {
        setWeightCatalogProducts(normalizeProducts(productData).map(mapProductToWeightCatalogItem));
      } else {
        setWeightCatalogProducts([]);
      }
    } catch {
      setWeightCatalogMaterials([]);
      setWeightCatalogProducts([]);
      setNvlCatalogUnitPriceByCode(new Map());
    }
  };

  const lookupNvlCatalogUnitPrice = (code: string) => {
    const key = normalizeMaterialCodeKey(warehouseCodePrefix(code) || code);
    if (!key) return 0;
    const price = nvlCatalogUnitPriceByCode.get(key);
    return typeof price === 'number' && Number.isFinite(price) && price > 0 ? price : 0;
  };

  const resolveWarehouseRowWeightKg = (row: WarehouseMovementRow) =>
    convertWarehouseQuantityToKg({
      quantity: row.quantity,
      unit: row.unit,
      itemCode: row.itemCode,
      warehouseKind: row.warehouseKind === 'san_pham' ? 'san_pham' : 'nvl',
      materials: weightCatalogMaterials,
      products: weightCatalogProducts,
      preferTongKgOnly: true
    });

  const productNameByKey = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of weightCatalogProducts) {
      const key = normalizeMaterialCodeKey(item.code);
      const name = String(item.name || '').trim();
      if (key && name && !map.has(key)) map.set(key, name);
    }
    return map;
  }, [weightCatalogProducts]);

  const resolveCatalogProductName = (code: string, fallback = '') => {
    const trimmed = String(fallback || '').trim();
    if (trimmed && trimmed !== '-') return trimmed;
    const key = normalizeMaterialCodeKey(warehouseCodePrefix(code) || code);
    return key ? productNameByKey.get(key) || '' : '';
  };

  useEffect(() => {
    void loadWeightCatalog();
  }, []);

  useEffect(() => {
    const loadWarehouses = async () => {
      try {
        const res = await fetch('/api/quan-ly-kho');
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return;
        const records: Array<{ ten_kho?: string }> = Array.isArray(data?.records) ? data.records : [];
        const allowedKinds = new Set(accessibleWarehouseTabs.map(([kind]) => kind));
        const options = Array.from(
          new Set(records.map(record => String(record.ten_kho ?? '').trim()).filter(Boolean))
        )
          .map(name => ({ name, kind: inferWarehouseKindFromName(name) }))
          .filter(option => allowedKinds.has(option.kind))
          .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
        setWarehouseOptions(options);
        const initialOption = options.find(option => option.kind === initialWarehouseTab) || options[0];
        if (initialOption) {
          setSelectedWarehouseName(initialOption.name);
          setWarehouseTab(initialOption.kind);
        }
      } catch {
        setWarehouseOptions([]);
      }
    };
    void loadWarehouses();
  }, [warehouseAccess.vatTu.canView, warehouseAccess.thanhPham.canView]);

  useEffect(() => {
    if (canView) return;
    const firstAllowed = accessibleWarehouseTabs[0]?.[0];
    if (firstAllowed && firstAllowed !== warehouseTab) setWarehouseTab(firstAllowed);
  }, [canView, warehouseTab, warehouseAccess.vatTu.canView, warehouseAccess.thanhPham.canView]);

  const [isPrintingDailyReport, setIsPrintingDailyReport] = useState(false);

  /** In biên bản cuối ngày: tồn đầu/nhập/xuất/cuối + danh sách phiếu nhập, xuất của ngày đang chọn (mặc định hôm nay). */
  const handlePrintDailyReport = async () => {
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const day = (fromDate || toDate || today).slice(0, 10);
    setIsPrintingDailyReport(true);
    setError('');
    try {
      const slipParams = (loai: 'nhap' | 'xuat') => {
        const params = new URLSearchParams({ loai_kho: warehouseTab, loai, from: day, to: day });
        if (selectedWarehouseName) params.set('ten_kho', selectedWarehouseName);
        return params.toString();
      };
      const balanceParams = new URLSearchParams({ loai_kho: warehouseTab, from: day, to: day, gom_het: '1' });
      if (selectedWarehouseName) balanceParams.set('ten_kho', selectedWarehouseName);

      const [inRes, outRes, balRes] = await Promise.all([
        fetch(`/api/kho/lich-su?${slipParams('nhap')}`),
        fetch(`/api/kho/lich-su?${slipParams('xuat')}`),
        fetch(`/api/ton-kho/tong-hop?${balanceParams.toString()}`)
      ]);
      const [inData, outData, balData] = await Promise.all([
        inRes.json().catch(() => ({})),
        outRes.json().catch(() => ({})),
        balRes.json().catch(() => ({}))
      ]);
      if (!inRes.ok || !outRes.ok) throw new Error(inData.error || outData.error || 'Không thể tải phiếu trong ngày.');
      if (!balRes.ok) throw new Error(balData.error || 'Không thể tính tồn kho trong ngày.');

      const groupSlips = (data: unknown): DailyReportSlip[] => {
        const bySlip = new Map<string, DailyReportSlip>();
        for (const row of normalizeWarehouseMovements(data)) {
          if (row.warehouseKind !== warehouseTab) continue;
          if (selectedWarehouseName && row.warehouseName !== selectedWarehouseName) continue;
          if ((row.slipDate || '').slice(0, 10) !== day) continue;
          const current = bySlip.get(row.slipCode) || { slipCode: row.slipCode, lineCount: 0, quantity: 0, createdBy: row.createdBy };
          current.lineCount += 1;
          current.quantity += Number(row.quantity) || 0;
          bySlip.set(row.slipCode, current);
        }
        return [...bySlip.values()].sort((a, b) => a.slipCode.localeCompare(b.slipCode, 'vi', { numeric: true }));
      };

      const records: Array<Record<string, unknown>> = Array.isArray(balData?.records) ? balData.records : [];
      printWarehouseDailyReport({
        date: day,
        warehouseName: selectedWarehouseName,
        balances: records.map(record => ({
          ma: String(record.ma ?? ''),
          ten: String(record.ten ?? ''),
          don_vi: String(record.don_vi ?? ''),
          ton_dau_ky: Number(record.ton_dau_ky) || 0,
          nhap_trong_ky: Number(record.nhap_trong_ky) || 0,
          xuat_trong_ky: Number(record.xuat_trong_ky) || 0,
          ton_cuoi_ky: Number(record.ton_cuoi_ky) || 0
        })),
        inboundSlips: groupSlips(inData),
        outboundSlips: groupSlips(outData)
      });
    } catch (printError: any) {
      setError(printError?.message || 'Không thể in biên bản cuối ngày.');
    } finally {
      setIsPrintingDailyReport(false);
    }
  };

  const loadMovements = async () => {
    if (!canView) {
      setMovements([]);
      setIsLoading(false);
      setError('Bạn không có quyền xem dữ liệu kho này.');
      return;
    }
    // Chống race: chỉ áp dụng kết quả của lần gọi mới nhất (đổi kho/loại/ngày nhanh).
    const requestSeq = ++loadMovementsSeqRef.current;
    setIsLoading(true);
    setError('');

    try {
      const params = new URLSearchParams();
      if (standaloneSlipCode) {
        params.set('ma_phieu', standaloneSlipCode);
        params.set('treo', 'all');
      } else {
        params.set('loai_kho', warehouseTab);
        params.set('loai', selectedType);
        if (selectedWarehouseName) params.set('ten_kho', selectedWarehouseName);
        if (fromDate) params.set('from', fromDate);
        if (toDate) params.set('to', toDate);
      }

      const [res, orderRes] = await Promise.all([
        fetch(`/api/kho/lich-su?${params.toString()}`),
        fetch('/api/lenh-sx')
      ]);
      const [data, orderData] = await Promise.all([
        res.json().catch(() => ({})),
        orderRes.json().catch(() => ({}))
      ]);

      if (!res.ok) {
        throw new Error(data.error || 'Không thể tải lịch sử xuất nhập kho.');
      }

      const orderMachineByCode = new Map(
        (orderRes.ok ? normalizeWarehouseProductionOrders(orderData) : [])
          .map(order => [order.orderCode.trim().toUpperCase(), order.machine] as const)
      );
      const rows = normalizeWarehouseMovements(data)
        .filter(row => {
          if (standaloneSlipCode) return row.slipCode === standaloneSlipCode;
          // Tab Nhập chỉ giữ phiếu nhập; tab Xuất chỉ giữ phiếu xuất.
          if (row.slipType !== selectedType) return false;
          if (row.warehouseKind !== warehouseTab) return false;
          if (selectedWarehouseName && row.warehouseName !== selectedWarehouseName) return false;
          return true;
        })
        .map(row => {
          if (row.machine) return row;
          const linkedCodes = extractLinkedProductionOrderCodes(row.reason, row.note);
          const machines = [...new Set(
            linkedCodes.map(code => orderMachineByCode.get(code.trim().toUpperCase()) || '').filter(Boolean)
          )];
          return machines.length > 0 ? { ...row, machine: machines.join(', ') } : row;
        });
      // Bỏ kết quả cũ nếu đã có lần gọi mới hơn (tránh đè dữ liệu kho khác).
      if (requestSeq !== loadMovementsSeqRef.current) return;
      setMovements(rows);
      if (standaloneSlipCode && rows[0]) {
        setViewingSlipCode(standaloneSlipCode);
        if (rows[0].warehouseKind !== warehouseTab) setWarehouseTab(rows[0].warehouseKind);
        if (rows[0].slipType !== selectedType) setSelectedType(rows[0].slipType);
      }
    } catch (loadError: any) {
      if (requestSeq !== loadMovementsSeqRef.current) return;
      setMovements([]);
      setError(loadError.message || 'Không thể tải lịch sử xuất nhập kho.');
    } finally {
      if (requestSeq === loadMovementsSeqRef.current) setIsLoading(false);
    }
  };

  useEffect(() => {
    setViewingSlipCode(null);
    setSelectedSlipCodes(new Set());
    loadMovements();
  }, [warehouseTab, selectedWarehouseName, selectedType, fromDate, toDate]);

  useEffect(() => {
    if (selectedType === 'xuat') setFilterMachine('');
  }, [selectedType]);

  const isFinishedGoodsHistory = warehouseTab === 'san_pham';
  // Kho thành phẩm lỗi: không đối chiếu Cân AI, không gom theo lệnh xuất hàng.
  const isDefectiveHistory = isDefectiveFinishedGoodsWarehouseName(selectedWarehouseName);
  const hasActiveFilters =
    fromDate !== defaultDates.from ||
    toDate !== defaultDates.to ||
    Boolean(filterShift) ||
    Boolean(filterMachine) ||
    Boolean(searchText);

  const resetFilters = () => {
    const dates = warehouseHistoryDefaultDates();
    setFromDate(dates.from);
    setToDate(dates.to);
    setFilterShift('');
    setFilterMachine('');
    setSearchText('');
  };

  const shiftOptions = useMemo(() => {
    const shifts = new Set<string>();
    for (const row of movements) {
      const raw = String(row.shift || '').trim();
      if (!raw) continue;
      raw.split(',').forEach(part => {
        const shift = part.trim();
        if (shift) shifts.add(shift);
      });
    }
    return [...shifts].sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));
  }, [movements]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch('/api/danh-sach-may');
        const data = await response.json().catch(() => ({}));
        if (!response.ok || cancelled) return;
        const rows = Array.isArray(data?.machines) ? data.machines : [];
        const options = rows
          .map((record: any) => {
            const code = String(record?.ma_may ?? record?.code ?? '').trim();
            const name = String(record?.ten_may ?? record?.name ?? '').trim();
            const label = [code, name].filter(Boolean).join(' - ') || name || code;
            return label ? { code, name, label } : null;
          })
          .filter(Boolean) as Array<{ code?: string; name?: string; label?: string }>;
        if (!cancelled) setHistoryMachineCatalog(options);
      } catch {
        if (!cancelled) setHistoryMachineCatalog([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const machineFilterOptions = useMemo(() => {
    const byKey = new Map<string, string>();
    const addMachine = (raw: string, code = '', name = '') => {
      const value = String(raw || '').trim();
      if (!value) return;
      const key = normalizeWarehouseMachineText(
        [code, name].filter(Boolean).join(' ') || value.split(/\s+-\s+/)[0] || value
      );
      if (!key || byKey.has(key)) return;
      byKey.set(key, value);
    };
    for (const option of historyMachineCatalog) {
      addMachine(option.label || '', option.code || '', option.name || '');
    }
    for (const row of movements) {
      const raw = String(row.machine || '').trim();
      if (!raw) continue;
      const [codePart, ...nameParts] = raw.split(/\s+-\s+/);
      addMachine(raw, codePart || '', nameParts.join(' - '));
    }
    return [...byKey.values()].sort((a, b) => a.localeCompare(b, 'vi', { numeric: true, sensitivity: 'base' }));
  }, [historyMachineCatalog, movements]);

  const movementMatchesShiftFilter = (rowShift: string | undefined, shiftFilter: string) => {
    if (!shiftFilter) return true;
    const raw = String(rowShift || '').trim();
    if (!raw) return false;
    return raw
      .split(',')
      .map(part => part.trim())
      .filter(Boolean)
      .some(part => shiftNamesMatch(part, shiftFilter));
  };

  const normalizedSearch = searchText.trim().toLowerCase();
  const filteredMovements = useMemo(() => {
    return movements
      .map(row => {
        if (row.warehouseKind !== 'san_pham') return row;
        const itemName = resolveCatalogProductName(row.scannedCode || row.itemCode, row.itemName);
        return itemName && itemName !== row.itemName ? { ...row, itemName } : row;
      })
      .filter(row => {
        if (row.slipType !== selectedType) return false;
        const day = row.slipDate.slice(0, 10);
        if (fromDate && day < fromDate) return false;
        if (toDate && day > toDate) return false;
        if (!movementMatchesShiftFilter(row.shift, filterShift)) return false;
        // Xuất kho không lọc theo máy (lệnh xuất / phiếu xuất không gắn máy).
        if (
          selectedType !== 'xuat' &&
          filterMachine &&
          !warehouseMachineMatchesFilter(filterMachine, String(row.machine || ''), historyMachineCatalog)
        ) {
          return false;
        }
        if (!normalizedSearch) return true;
        const productCode = warehouseCodePrefix(row.scannedCode?.trim() || row.itemCode);
        return `${row.slipCode} ${warehouseSlipCodeGroupPrefix(row.slipCode)} ${row.scannedCode || ''} ${productCode} ${row.shift} ${row.machine} ${row.itemCode} ${row.itemName} ${row.reason} ${row.createdBy}`
          .toLowerCase()
          .includes(normalizedSearch);
      });
  }, [movements, fromDate, toDate, filterShift, filterMachine, selectedType, normalizedSearch, historyMachineCatalog, productNameByKey]);

  useEffect(() => {
    setSelectedSlipCodes(new Set());
  }, [normalizedSearch, filterShift, filterMachine, fromDate, toDate]);

  const slipGroups = useMemo(() => {
    const map = new Map<string, WarehouseMovementRow[]>();
    filteredMovements.forEach(row => {
      const key = row.slipCode || row.id;
      const current = map.get(key) || [];
      current.push(row);
      map.set(key, current);
    });
    return [...map.entries()]
      .map(([slipCode, rows]) => ({
        slipCode,
        rows,
        header: rows[0],
        createdAt: rows.find(row => row.slipCreatedAt)?.slipCreatedAt || rows.reduce(
          (latest, row) => row.createdAt.localeCompare(latest) > 0 ? row.createdAt : latest,
          ''
        ),
        totalAmount: rows.reduce((sum, row) => sum + row.lineAmount, 0)
      }))
      .sort((a, b) => {
        const byPrefix = warehouseSlipCodeGroupPrefix(a.slipCode).localeCompare(
          warehouseSlipCodeGroupPrefix(b.slipCode),
          'vi',
          { numeric: true, sensitivity: 'base' }
        );
        if (byPrefix !== 0) return byPrefix;
        return (a.slipCode || '').localeCompare(b.slipCode || '', 'vi', { numeric: true });
      });
  }, [filteredMovements]);

  const historyPrefixGroups = useMemo(() => {
    const bySlip = new Map<string, WarehouseMovementRow[]>();
    for (const row of filteredMovements) {
      const slipCode = row.slipCode || '—';
      const current = bySlip.get(slipCode) || [];
      current.push(row);
      bySlip.set(slipCode, current);
    }
    const slips = [...bySlip.entries()].map(([slipCode, lines]) => {
      const products = new Map<string, { code: string; name: string; quantity: number }>();
      for (const row of lines) {
        const rollSource = row.scannedCode?.trim() || row.itemCode;
        const code = warehouseCodePrefix(rollSource) || row.itemCode || '—';
        const key = normalizeMaterialCodeKey(code) || code;
        const current = products.get(key) || { code, name: '', quantity: 0 };
        if (!current.name && row.itemName.trim()) current.name = row.itemName.trim();
        current.quantity += Number(row.quantity) || 0;
        products.set(key, current);
      }
      const createdAt = lines.find(row => row.slipCreatedAt)?.slipCreatedAt
        || lines.reduce((latest, row) => row.createdAt.localeCompare(latest) > 0 ? row.createdAt : latest, '');
      return {
        prefix: warehouseSlipCodeGroupPrefix(slipCode),
        slipCode,
        lines,
        header: lines[0],
        createdAt,
        products: [...products.values()].sort((a, b) => a.code.localeCompare(b.code, 'vi', { numeric: true }))
      };
    }).sort((a, b) => {
      const byPrefix = a.prefix.localeCompare(b.prefix, 'vi', { numeric: true, sensitivity: 'base' });
      if (byPrefix !== 0) return byPrefix;
      return a.slipCode.localeCompare(b.slipCode, 'vi', { numeric: true });
    });
    const groups: Array<{ prefix: string; totalRolls: number; slips: typeof slips }> = [];
    for (const slip of slips) {
      const slipRolls = slip.products.reduce((sum, product) => sum + product.quantity, 0);
      const last = groups[groups.length - 1];
      if (last && last.prefix === slip.prefix) {
        last.slips.push(slip);
        last.totalRolls += slipRolls;
      } else {
        groups.push({ prefix: slip.prefix, totalRolls: slipRolls, slips: [slip] });
      }
    }
    return groups;
  }, [filteredMovements]);

  const historyDayGroups = useMemo(() => {
    const byDay = new Map<string, { day: string; totalAmount: number; slips: Array<(typeof historyPrefixGroups)[number]['slips'][number] & { totalAmount: number }> }>();
    for (const slip of historyPrefixGroups.flatMap(group => group.slips)) {
      const day = (slip.header.slipDate || '').slice(0, 10);
      const totalAmount = slip.lines.reduce((sum, row) => sum + (Number(row.lineAmount) || 0), 0);
      const entry = byDay.get(day) || { day, totalAmount: 0, slips: [] };
      entry.slips.push({ ...slip, totalAmount });
      entry.totalAmount += totalAmount;
      byDay.set(day, entry);
    }
    return [...byDay.values()]
      .sort((a, b) => b.day.localeCompare(a.day))
      .map(entry => ({ ...entry, slips: entry.slips.sort((a, b) => b.createdAt.localeCompare(a.createdAt)) }));
  }, [historyPrefixGroups]);

  const toggleDaySelection = (codes: string[]) => {
    setSelectedSlipCodes(prev => {
      const next = new Set(prev);
      const all = codes.every(code => next.has(code));
      codes.forEach(code => (all ? next.delete(code) : next.add(code)));
      return next;
    });
  };

  const historyColumnCount = isFinishedGoodsHistory ? 9 : 11;

  // Tổng tab đang mở: theo bộ lọc hiện tại (ngày / ca / máy / tìm kiếm). Tab kia vẫn theo kho + ngày.
  type SlipTypeTotals = { slips: number; rolls: number };
  const summarizeSlipTotals = (rows: WarehouseMovementRow[]): SlipTypeTotals => {
    const slips = new Set<string>();
    let rolls = 0;
    for (const row of rows) {
      slips.add(row.slipCode || row.id);
      const quantity = Number(row.quantity);
      if (Number.isFinite(quantity) && quantity > 0 && (warehouseTab === 'san_pham' || isCuonUnit(row.unit))) rolls += quantity;
    }
    return { slips: slips.size, rolls };
  };
  const currentTypeTotals = useMemo(
    () => summarizeSlipTotals(filteredMovements),
    [filteredMovements, warehouseTab]
  );
  // Chỉ hiện tổng trên tab đang mở — không gọi API loại phiếu kia.
  const typeTotals: Partial<Record<WarehouseSlipType, SlipTypeTotals>> = isLoading
    ? {}
    : { [selectedType]: currentTypeTotals };

  const productRollSummary = useMemo(() => {
    const byCode = new Map<string, { code: string; name: string; rolls: number }>();
    for (const row of filteredMovements) {
      const code = warehouseCodePrefix(row.scannedCode?.trim() || row.itemCode).trim() || row.itemCode.trim();
      if (!code) continue;
      const quantity = Number(row.quantity);
      if (!Number.isFinite(quantity) || quantity <= 0) continue;
      const countAsRolls = isFinishedGoodsHistory || isCuonUnit(row.unit);
      if (!countAsRolls) continue;
      const key = code.replace(/\s+/g, '').toUpperCase();
      const current = byCode.get(key) || { code, name: '', rolls: 0 };
      current.rolls += quantity;
      const name = row.itemName.trim();
      if (!current.name && name && name !== '-') current.name = name;
      byCode.set(key, current);
    }
    const rows = [...byCode.values()].sort((a, b) => a.code.localeCompare(b.code, 'vi', { numeric: true }));
    const total = rows.reduce((sum, row) => sum + row.rolls, 0);
    return { rows, total };
  }, [filteredMovements, isFinishedGoodsHistory]);

  /** Tổng hợp theo ngày phiếu (tab Nhập kho / Xuất kho NVL…): số phiếu, số cuộn, tổng số lượng. */
  const dailySummary = useMemo(() => {
    const byDay = new Map<string, { day: string; slips: Set<string>; rolls: number; total: number }>();
    for (const row of filteredMovements) {
      const day = (row.slipDate || '').slice(0, 10) || '—';
      const entry = byDay.get(day) || { day, slips: new Set<string>(), rolls: 0, total: 0 };
      entry.slips.add(row.slipCode || row.id);
      const quantity = Number(row.quantity);
      if (Number.isFinite(quantity) && quantity > 0) {
        entry.total += quantity;
        if (isFinishedGoodsHistory || isCuonUnit(row.unit)) entry.rolls += quantity;
      }
      byDay.set(day, entry);
    }
    const rows = [...byDay.values()]
      .sort((a, b) => b.day.localeCompare(a.day))
      .map(entry => ({ day: entry.day, slipCount: entry.slips.size, rolls: entry.rolls, total: entry.total }));
    return {
      rows,
      slipCount: rows.reduce((sum, row) => sum + row.slipCount, 0),
      rolls: rows.reduce((sum, row) => sum + row.rolls, 0),
      total: rows.reduce((sum, row) => sum + row.total, 0)
    };
  }, [filteredMovements, isFinishedGoodsHistory]);

  /**
   * Tổng hợp theo ngày · Xuất kho TP: từng Lệnh xuất hàng trong khoảng ngày,
   * cột Số lượng lệnh / Số lượng đã xuất (phiếu đã chốt gắn [LXH:…]).
   */
  const outboundOrderDailySummary = useMemo(() => {
    const search = searchText.trim().toLowerCase();
    const rows = historyShippingOrders
      .filter(order => {
        if (/h[uủ]y/i.test(String(order.trang_thai || ''))) return false;
        const day = (order.ngay_xuat || '').slice(0, 10);
        if (fromDate && day && day < fromDate) return false;
        if (toDate && day && day > toDate) return false;
        if (!search) return true;
        return `${order.ma_lenh} ${order.ten_khach_hang} ${order.trang_thai}`
          .toLowerCase()
          .includes(search);
      })
      .map(order => {
        const day = (order.ngay_xuat || '').slice(0, 10) || '—';
        let orderQty = 0;
        const needKeys = new Set<string>();
        for (const line of order.chi_tiet) {
          const qty = Number(line.so_luong) || 0;
          if (qty > 0) orderQty += qty;
          const key = normalizeMaterialCodeKey(warehouseCodePrefix(line.ma_sp) || line.ma_sp);
          if (key) needKeys.add(key);
        }
        const exportedMap = normalizeExportedProductQty(
          resolveExportedByOrderCode(historyExportedByOrder, order.ma_lenh)
        );
        let exportedQty = 0;
        if (needKeys.size === 0) {
          exportedQty = Object.values(exportedMap).reduce((sum, qty) => sum + qty, 0);
        } else {
          for (const key of needKeys) exportedQty += exportedMap[key] || 0;
        }
        return {
          day,
          maLenh: order.ma_lenh,
          khach: order.ten_khach_hang.trim(),
          orderQty,
          exportedQty,
          diff: Math.round((exportedQty - orderQty) * 100) / 100
        };
      })
      .sort(
        (a, b) =>
          b.day.localeCompare(a.day) ||
          compareShippingCodes(a.maLenh, b.maLenh)
      );
    return {
      rows,
      orderCount: rows.length,
      orderQty: rows.reduce((sum, row) => sum + row.orderQty, 0),
      exportedQty: rows.reduce((sum, row) => sum + row.exportedQty, 0)
    };
  }, [historyShippingOrders, historyExportedByOrder, fromDate, toDate, searchText]);

  const showOutboundOrderDailySummary = isFinishedGoodsHistory && !isDefectiveHistory && selectedType === 'xuat';

  const selectableSlips = useMemo(
    () => slipGroups.filter(group => group.slipCode && group.rows.some(row => row.id)),
    [slipGroups]
  );
  const allSelected =
    selectableSlips.length > 0 && selectableSlips.every(group => selectedSlipCodes.has(group.slipCode));
  const selectedCount = selectedSlipCodes.size;

  const toggleSlipSelection = (slipCode: string) => {
    setSelectedSlipCodes(prev => {
      const next = new Set(prev);
      if (next.has(slipCode)) next.delete(slipCode);
      else next.add(slipCode);
      return next;
    });
  };

  const toggleSelectAll = () => {
    setSelectedSlipCodes(
      allSelected ? new Set() : new Set(selectableSlips.map(group => group.slipCode))
    );
  };

  const viewingRows = useMemo(() => {
    if (!viewingSlipCode) return [];
    const rows = filteredMovements.filter(row => row.slipCode === viewingSlipCode);
    if (rows[0]?.warehouseKind === 'san_pham') {
      const byProduct = new Map<string, WarehouseMovementRow>();
      const productUnitByCode = new Map(
        weightCatalogProducts.map(product => [normalizeMaterialCodeKey(product.code), product.unit] as const)
      );
      const groupedRows: WarehouseMovementRow[] = [];
      for (const row of rows) {
        const itemCode = warehouseCodePrefix(row.itemCode);
        const key = normalizeMaterialCodeKey(itemCode);
        const catalogUnit = productUnitByCode.get(key);
        const unit = row.unit && row.unit !== '-' ? row.unit : catalogUnit || '-';
        const existing = key ? byProduct.get(key) : undefined;
        if (existing) {
          if ((!existing.unit || existing.unit === '-') && unit !== '-') existing.unit = unit;
          existing.quantity += row.quantity;
          existing.lineAmount += row.lineAmount;
          if (existing.documentQuantity !== undefined || row.documentQuantity !== undefined) {
            existing.documentQuantity = (existing.documentQuantity || 0) + (row.documentQuantity || 0);
          }
          if (existing.quantity > 0) existing.unitPrice = existing.lineAmount / existing.quantity;
          continue;
        }

        const grouped = { ...row, itemCode, unit };
        groupedRows.push(grouped);
        if (key) byProduct.set(key, grouped);
      }
      return sortWarehouseLinesKgFirst(groupedRows, { getWeightKg: resolveWarehouseRowWeightKg });
    }
    return sortWarehouseLinesKgFirst(
      rows,
      { getWeightKg: resolveWarehouseRowWeightKg }
    );
  }, [viewingSlipCode, filteredMovements, weightCatalogMaterials, weightCatalogProducts]);

  const viewingSlipTotal = useMemo(
    () => viewingRows.reduce((sum, row) => sum + row.lineAmount, 0),
    [viewingRows]
  );

  const viewingSlipTotalWeightKg = useMemo(() => {
    let total = 0;
    let hasWeight = false;
    for (const row of viewingRows) {
      const weight = convertWarehouseQuantityToKg({
        quantity: row.quantity,
        unit: row.unit,
        itemCode: row.itemCode,
        warehouseKind: row.warehouseKind === 'san_pham' ? 'san_pham' : 'nvl',
        materials: weightCatalogMaterials,
        products: weightCatalogProducts,
        preferTongKgOnly: true
      });
      if (weight !== null) {
        total += weight;
        hasWeight = true;
      }
    }
    return hasWeight ? total : 0;
  }, [viewingRows, weightCatalogMaterials, weightCatalogProducts]);

  const viewingSlipTotalRolls = useMemo(
    () => sumWarehouseRollQuantity(viewingRows),
    [viewingRows]
  );

  const buildHistoryPrintSlip = (slipCode: string): WarehouseSlipPrintData | null => {
    const rows = filteredMovements.filter(row => row.slipCode === slipCode);
    const header = rows[0];
    if (!header) return null;

    const totalAmount = rows.reduce((sum, row) => sum + row.lineAmount, 0);
    const rawLines = rows.map(row => ({
      code: row.itemCode,
      name: row.itemName,
      unit: row.unit,
      quantity: row.quantity,
      documentQuantity: row.documentQuantity ?? null,
      unitPrice: row.unitPrice,
      lineAmount: row.lineAmount,
      weightKg: resolveWarehouseRowWeightKg(row),
      sourceInboundSlipCode: row.sourceInboundSlipCode
    }));
    const lines =
      header.slipType === 'xuat' && header.warehouseKind !== 'san_pham'
        ? sortWarehouseLinesKgFirst(mergeWarehousePrintLines(rawLines), {
            getWeightKg: line => line.weightKg ?? null
          })
        : sortWarehouseLinesKgFirst(rawLines, {
            getWeightKg: line => line.weightKg ?? null
          });
    return {
      slipCode,
      slipType: header.slipType === 'xuat' ? 'xuat' : 'nhap',
      warehouseKind: header.warehouseKind,
      slipDate: header.slipDate,
      shift: header.shift,
      machine: header.machine,
      reason: header.reason,
      note: header.note,
      createdBy: header.createdBy,
      warehouseName: header.warehouseName,
      totalAmount: lines.reduce((sum, line) => sum + line.lineAmount, 0),
      lines
    };
  };

  const markSlipsPrinted = async (slipCodes: string[]) => {
    const codes = [...new Set(slipCodes.filter(Boolean))];
    if (codes.length === 0) return;
    await Promise.all(codes.map(async code => {
      const response = await fetch(`/api/kho/phieu/${encodeURIComponent(code)}/danh-dau-da-in`, { method: 'POST' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || `Không thể khóa phiếu ${code} sau khi in.`);
      setMovements(prev => prev.map(row => row.slipCode === code ? { ...row, daIn: true } : row));
    }));
  };

  const handlePrintSlipByCode = async (slipCode: string, autoPrint = false) => {
    if (autoPrint) {
      const alreadyPrinted = movements.some(row => row.slipCode === slipCode && row.daIn);
      if (!alreadyPrinted) {
        if (!window.confirm('In phiếu sẽ khóa việc sửa phiếu này. Bạn có chắc chắn muốn in?')) {
          return;
        }
        try {
          await markSlipsPrinted([slipCode]);
        } catch (printError: any) {
          setError(printError.message || 'Không thể khóa phiếu trước khi in.');
          return;
        }
      }
    }
    const slip = buildHistoryPrintSlip(slipCode);
    if (!slip) return;
    setHistoryPrintSlips([slip]);
    setHistoryPrintAutoTrigger(autoPrint);
    setHistoryPrintOpen(true);
  };

  const resolveAccountingMaHang = (row: WarehouseMovementRow) => {
    const rawCode = (row.itemCode || '').trim();
    if (!rawCode) return '';
    return row.warehouseKind === 'san_pham' || isFinishedGoodsHistory
      ? warehouseCodePrefix(rawCode).trim() || rawCode
      : rawCode;
  };

  const buildSelectedOutboundAccountingLines = (): WarehouseOutboundAccountingLine[] => {
    const byKey = new Map<string, WarehouseOutboundAccountingLine>();
    for (const row of filteredMovements) {
      if (!selectedSlipCodes.has(row.slipCode)) continue;
      if (row.slipType !== 'xuat') continue;
      const maHang = resolveAccountingMaHang(row);
      if (!maHang) continue;
      const key = `${normalizeMaterialCodeKey(maHang)}|${(row.unit || '').trim().toLowerCase()}`;
      const qty = Number(row.quantity);
      if (!Number.isFinite(qty) || qty === 0) continue;
      const catalogPrice = lookupNvlCatalogUnitPrice(maHang);
      const existing = byKey.get(key);
      if (existing) {
        existing.soLuong += qty;
        if (!existing.tenHang && row.itemName.trim() && row.itemName.trim() !== '-') {
          existing.tenHang = row.itemName.trim();
        }
        if ((!existing.donGia || existing.donGia <= 0) && catalogPrice > 0) {
          existing.donGia = catalogPrice;
        }
        continue;
      }
      byKey.set(key, {
        maHang,
        tenHang: row.itemName.trim() && row.itemName.trim() !== '-' ? row.itemName.trim() : '',
        dvt: row.unit && row.unit !== '-' ? row.unit : '',
        soLuong: qty,
        donGia: catalogPrice
      });
    }
    return [...byKey.values()].sort((a, b) => a.maHang.localeCompare(b.maHang, 'vi', { numeric: true }));
  };

  const buildSelectedInboundAccountingLines = (): WarehouseInboundAccountingLine[] => {
    const byKey = new Map<string, WarehouseInboundAccountingLine>();
    for (const row of filteredMovements) {
      if (!selectedSlipCodes.has(row.slipCode)) continue;
      if (row.slipType !== 'nhap') continue;
      const maHang = resolveAccountingMaHang(row);
      if (!maHang) continue;
      const key = `${normalizeMaterialCodeKey(maHang)}|${(row.unit || '').trim().toLowerCase()}`;
      const qty = Number(row.quantity);
      if (!Number.isFinite(qty) || qty === 0) continue;
      const catalogPrice = lookupNvlCatalogUnitPrice(maHang);
      const slipUnitPrice = Number(row.unitPrice);
      const slipLineAmount = Number(row.lineAmount);
      const slipPrice =
        Number.isFinite(slipUnitPrice) && slipUnitPrice > 0
          ? slipUnitPrice
          : Number.isFinite(slipLineAmount) && qty > 0
            ? Math.round((slipLineAmount / qty) * 100) / 100
            : 0;
      // Ưu tiên Bảng giá NVL (/bang-gia-nvl); không có thì mới lấy giá trên phiếu.
      const donGia = catalogPrice > 0 ? catalogPrice : slipPrice;
      const amount = Math.round(qty * donGia * 100) / 100;
      const existing = byKey.get(key);
      if (existing) {
        existing.soLuong += qty;
        existing.thanhTien += amount;
        existing.donGia =
          existing.soLuong > 0 ? Math.round((existing.thanhTien / existing.soLuong) * 100) / 100 : existing.donGia;
        if (!existing.tenHang && row.itemName.trim() && row.itemName.trim() !== '-') {
          existing.tenHang = row.itemName.trim();
        }
        continue;
      }
      byKey.set(key, {
        maHang,
        tenHang: row.itemName.trim() && row.itemName.trim() !== '-' ? row.itemName.trim() : '',
        dvt: row.unit && row.unit !== '-' ? row.unit : '',
        soLuong: qty,
        donGia,
        thanhTien: amount
      });
    }
    return [...byKey.values()].sort((a, b) => a.maHang.localeCompare(b.maHang, 'vi', { numeric: true }));
  };

  const suggestInboundTenDoiTuong = () => {
    const machines = new Set<string>();
    for (const row of filteredMovements) {
      if (!selectedSlipCodes.has(row.slipCode) || row.slipType !== 'nhap') continue;
      const machine = (row.machine || '').trim();
      if (machine && machine !== '-') machines.add(machine);
    }
    if (machines.size === 1) return [...machines][0];
    return '';
  };

  const openExcelExportPopup = () => {
    if (selectedSlipCodes.size === 0) {
      setError(`Vui lòng tích chọn ít nhất một phiếu ${selectedType === 'xuat' ? 'xuất' : 'nhập'} để tải Excel.`);
      return;
    }
    if (selectedType === 'xuat') {
      const lines = buildSelectedOutboundAccountingLines();
      if (lines.length === 0) {
        setError('Các phiếu đã chọn không có dòng hàng để xuất Excel.');
        return;
      }
      setExcelExportDraft({ ...DEFAULT_WAREHOUSE_OUTBOUND_ACCOUNTING });
      setExcelExportDonGiaText('0');
    } else {
      const lines = buildSelectedInboundAccountingLines();
      if (lines.length === 0) {
        setError('Các phiếu đã chọn không có dòng hàng để xuất Excel.');
        return;
      }
      setExcelInboundDraft({
        ...DEFAULT_WAREHOUSE_INBOUND_ACCOUNTING,
        tenDoiTuong: suggestInboundTenDoiTuong()
      });
      setExcelExportDonGiaText('');
    }
    setError('');
    setExcelExportOpen(true);
  };

  const handleConfirmExcelExport = () => {
    const dayPart =
      fromDate && toDate
        ? fromDate === toDate
          ? fromDate.replace(/-/g, '')
          : `${fromDate.replace(/-/g, '')}_${toDate.replace(/-/g, '')}`
        : (fromDate || toDate || '').replace(/-/g, '') || 'all';
    if (selectedType === 'xuat') {
      const lines = buildSelectedOutboundAccountingLines();
      if (lines.length === 0) {
        setError('Các phiếu đã chọn không có dòng hàng để xuất Excel.');
        setExcelExportOpen(false);
        return;
      }
      const donGia = Number.parseFloat(excelExportDonGiaText.replace(',', '.'));
      const defaults: WarehouseOutboundAccountingDefaults = {
        ...excelExportDraft,
        donGia: Number.isFinite(donGia) ? donGia : 0
      };
      downloadWarehouseOutboundAccountingExcel(
        lines,
        defaults,
        `danh-sach-xuat-kho_${dayPart}_${selectedCount}phieu.xlsx`
      );
      setExcelExportOpen(false);
      setMessage(`Đã tải Excel ${lines.length} dòng từ ${selectedCount} phiếu xuất.`);
      return;
    }

    const lines = buildSelectedInboundAccountingLines();
    if (lines.length === 0) {
      setError('Các phiếu đã chọn không có dòng hàng để xuất Excel.');
      setExcelExportOpen(false);
      return;
    }
    const overrideRaw = excelExportDonGiaText.trim();
    const override = overrideRaw ? Number.parseFloat(overrideRaw.replace(',', '.')) : 0;
    const defaults: WarehouseInboundAccountingDefaults = {
      ...excelInboundDraft,
      donGiaOverride: Number.isFinite(override) && override > 0 ? override : 0
    };
    downloadWarehouseInboundAccountingExcel(
      lines,
      defaults,
      `danh-sach-nhap-kho_${dayPart}_${selectedCount}phieu.xlsx`
    );
    setExcelExportOpen(false);
    setMessage(`Đã tải Excel ${lines.length} dòng từ ${selectedCount} phiếu nhập.`);
  };

  const handlePrintSelectedSlips = async (autoPrint = true) => {
    const slips = slipGroups
      .filter(group => selectedSlipCodes.has(group.slipCode))
      .map(group => buildHistoryPrintSlip(group.slipCode))
      .filter((slip): slip is WarehouseSlipPrintData => Boolean(slip));
    if (slips.length === 0) {
      setError('Vui lòng tích chọn ít nhất một phiếu để in gộp.');
      return;
    }

    if (autoPrint) {
      const unprintedCodes = slips
        .map(slip => slip.slipCode)
        .filter(code => !movements.some(row => row.slipCode === code && row.daIn));
      if (unprintedCodes.length > 0) {
        if (!window.confirm('In phiếu sẽ khóa việc sửa các phiếu này. Bạn có chắc chắn muốn in?')) {
          return;
        }
        try {
          await markSlipsPrinted(unprintedCodes);
        } catch (printError: any) {
          setError(printError.message || 'Không thể khóa phiếu trước khi in.');
          return;
        }
      }
    }

    // Mọi phiếu xuất/nhập khi in gộp → 1 bảng; trùng mã (+ ĐVT) thì cộng SL.
    const printSlips = slips.length > 1 ? [mergeWarehousePrintSlips(slips)] : slips;

    setError('');
    setHistoryPrintSlips(printSlips);
    setHistoryPrintAutoTrigger(autoPrint);
    setHistoryPrintOpen(true);
  };

  const handlePrintViewingSlip = (autoPrint = false) => {
    if (!viewingSlipCode) return;
    handlePrintSlipByCode(viewingSlipCode, autoPrint);
  };

  const handlePrintViewingQrCodes = async () => {
    if (!viewingSlipCode || !viewingRows[0]) return;
    setIsLoadingHistoryQr(true);
    setHistoryQrError('');
    try {
      const response = await fetch(
        `/api/kho/phieu/${encodeURIComponent(viewingSlipCode)}/ma-qr`
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Không thể tải mã QR của phiếu nhập.');
      const records: Array<Record<string, unknown>> = Array.isArray(data.records) ? data.records : [];
      const labels = records.map((record, index) => {
        const payload = String(record.ma_qr ?? record.ma_sp_day_du ?? '').trim();
        const productCode = String(record.ma_npl_goc ?? record.ma_sp_goc ?? '').trim();
        const movement = viewingRows.find(row => row.itemCode === payload)
          || viewingRows.find(row => row.itemCode.startsWith(`${productCode}_`));
        return {
          key: `${viewingSlipCode}-${index}-${payload}`,
          payload,
          productCode,
          productName: movement?.itemName || String(record.ten_npl ?? record.ten_sp ?? '').trim(),
          itemLabel: viewingRows[0].warehouseKind === 'nvl' ? 'Tên NVL' : undefined,
          unit: movement?.unit && movement.unit !== '-' ? movement.unit : undefined
        };
      }).filter(label => Boolean(label.payload));
      if (labels.length === 0) throw new Error('Phiếu nhập này chưa có mã QR chi tiết để in.');
      setHistoryQrLabels(labels);
      setHistoryQrTrackMaterial(viewingRows[0].warehouseKind === 'nvl');
      setHistoryQrPrintOpen(true);
    } catch (reason: unknown) {
      setHistoryQrError(reason instanceof Error ? reason.message : 'Không thể tải mã QR của phiếu nhập.');
    } finally {
      setIsLoadingHistoryQr(false);
    }
  };

  const handleEditSlip = async (slipCode: string) => {
    if (!canEdit) {
      setError('Bạn không có quyền sửa phiếu thuộc kho này.');
      return;
    }
    const cachedRows = filteredMovements.filter(row => row.slipCode === slipCode);
    const cachedHeader = cachedRows[0];
    if (cachedHeader && !canEditWarehouseHistorySlip(cachedHeader.slipType, cachedHeader.warehouseKind)) {
      setError('Phiếu xuất kho không thể sửa.');
      return;
    }
    if (cachedRows.some(row => row.daIn)) {
      setError('Phiếu đã in, không thể sửa nữa.');
      return;
    }

    setError('');
    setIsLoading(true);
    try {
      // Luôn tải lại đủ dòng theo mã phiếu (không lọc loai_kho) — tránh form sửa trống từ stub lịch sử.
      const slipTypeHint =
        cachedHeader?.slipType || (slipCode.toUpperCase().startsWith('PN-') ? 'nhap' : 'xuat');
      const params = new URLSearchParams({
        ma_phieu: slipCode,
        loai: slipTypeHint,
        status: 'all'
      });
      const res = await fetch(`/api/kho/lich-su?${params.toString()}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không tải được chi tiết phiếu để sửa.');

      let rows = normalizeWarehouseMovements(data).filter(row => row.slipCode === slipCode);
      if (!rows.some(row => String(row.itemCode || '').trim())) {
        // Fallback: đọc trực tiếp bảng dòng nếu lich-su chỉ trả stub.
        const header = rows[0] || cachedHeader;
        if (!header) throw new Error(`Không tìm thấy phiếu ${slipCode}.`);
        const detailRecords: Record<string, unknown>[] = [];
        for (let offset = 0; ; offset += 100) {
          const chiTietRes = await fetch(
            `/api/kho/chi-tiet?ma_phieu=${encodeURIComponent(slipCode)}&loai_phieu=${encodeURIComponent(slipTypeHint)}&limit=100&offset=${offset}`
          );
          const chiTietData = await chiTietRes.json().catch(() => ({}));
          if (!chiTietRes.ok) {
            throw new Error(chiTietData.error || 'Không tải được chi tiết phiếu để sửa.');
          }
          const batch = Array.isArray(chiTietData.records) ? chiTietData.records : [];
          detailRecords.push(...batch);
          if (batch.length < 100) break;
        }
        if (detailRecords.length > 0) {
          rows = detailRecords.map((record, index) => {
            const code = String(record.ma_sp ?? record.ma_npl ?? '').trim();
            return {
              ...header,
              id: String(record.id ?? `${slipCode}-${index}`),
              itemCode: code,
              itemName: String(record.ten_sp ?? record.ten_npl ?? '').trim(),
              unit: String(record.don_vi ?? '-').trim() || '-',
              quantity: Number(record.so_luong) || 0,
              documentQuantity: undefined,
              unitPrice: 0,
              lineAmount: 0,
              scannedCode: String(record.ma_sp_quet ?? '').trim() || undefined
            } satisfies WarehouseMovementRow;
          });
        }
      }

      if (rows.some(row => row.daIn)) {
        setError('Phiếu đã in, không thể sửa nữa.');
        return;
      }
      if (rows.length && !canEditWarehouseHistorySlip(rows[0].slipType, rows[0].warehouseKind || warehouseTab)) {
        setError('Phiếu xuất kho không thể sửa.');
        return;
      }

      const productUnitByCode = new Map(
        weightCatalogProducts.map(product => [normalizeMaterialCodeKey(product.code), product.unit] as const)
      );
      const rowsWithCatalogUnits = rows[0]?.warehouseKind === 'san_pham'
        ? rows.map(row => ({
            ...row,
            unit: row.unit && row.unit !== '-'
              ? row.unit
              : productUnitByCode.get(normalizeMaterialCodeKey(warehouseCodePrefix(row.itemCode))) || row.unit
          }))
        : rows;
      const draft = buildWarehouseSlipDraftFromHistoryRows(rowsWithCatalogUnits, slipCode);
      if (!draft) {
        setError(
          `Phiếu ${slipCode} không còn dòng chi tiết trong hệ thống. Không mở sửa để tránh ghi đè mất dữ liệu.`
        );
        return;
      }

      localStorage.setItem(STORAGE_WAREHOUSE_SLIP_DRAFT_KEY, JSON.stringify({ ...draft, createdAt: Date.now() }));
      setViewingSlipCode(null);
      onOpenSlip();
    } catch (editError: unknown) {
      setError(editError instanceof Error ? editError.message : 'Không thể mở phiếu để sửa.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteSlip = async (slipCode: string, lineCount: number) => {
    if (!canDelete) {
      setError('Bạn không có quyền xóa phiếu thuộc kho này.');
      return;
    }
    if (!slipCode) return;
    if (!window.confirm(`Xóa phiếu ${slipCode} (${lineCount} dòng)? Phiếu đã chốt chỉ bị đánh dấu xóa, phiếu chưa chốt sẽ xóa hẳn.`)) return;

    setDeletingSlipCode(slipCode);
    setError('');
    try {
      const res = await fetch(`/api/kho/phieu/${encodeURIComponent(slipCode)}?nguoi_xoa_id=${encodeURIComponent(currentUser?.id ?? '')}`, {
        method: 'DELETE'
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không thể xóa phiếu.');
      setSelectedSlipCodes(prev => {
        const next = new Set(prev);
        next.delete(slipCode);
        return next;
      });
      if (viewingSlipCode === slipCode) setViewingSlipCode(null);
      await loadMovements();
    } catch (deleteError: any) {
      setError(deleteError.message || 'Không thể xóa phiếu.');
    } finally {
      setDeletingSlipCode(null);
    }
  };

  const handleBulkDelete = async () => {
    if (!canDelete) {
      setError('Bạn không có quyền xóa phiếu thuộc kho này.');
      return;
    }
    if (selectedCount === 0) return;
    if (!window.confirm(`Bạn có chắc muốn xóa ${selectedCount} phiếu đã chọn?`)) return;

    setIsBulkDeleting(true);
    setError('');
    try {
      for (const slipCode of selectedSlipCodes) {
        const res = await fetch(`/api/kho/phieu/${encodeURIComponent(slipCode)}?nguoi_xoa_id=${encodeURIComponent(currentUser?.id ?? '')}`, {
          method: 'DELETE'
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Không thể xóa phiếu.');
      }
      if (viewingSlipCode && selectedSlipCodes.has(viewingSlipCode)) {
        setViewingSlipCode(null);
      }
      setSelectedSlipCodes(new Set());
      await loadMovements();
    } catch (deleteError: any) {
      setError(deleteError.message || 'Không thể xóa các phiếu đã chọn.');
    } finally {
      setIsBulkDeleting(false);
    }
  };

  return (
    <div className="w-full min-w-0 max-w-none space-y-4">
      {!isStandalone && (
      <>
      <nav
        aria-label="Loại phiếu xuất / nhập kho"
        className="grid grid-cols-2 gap-1.5 rounded-2xl border border-zinc-200 bg-white p-1.5 shadow-sm sm:gap-2 sm:p-2"
      >
        {WAREHOUSE_HISTORY_SLIP_TYPE_TABS.map(tab => {
          const isActive = selectedType === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => setSelectedType(tab.key)}
              className={`group flex min-h-[56px] min-w-0 items-center justify-center gap-2 rounded-xl border px-3 py-2 text-left transition sm:min-h-[64px] sm:justify-start sm:gap-3 sm:px-4 ${
                isActive
                  ? 'border-[#ef1b2d] bg-red-50 shadow-sm'
                  : 'border-zinc-200 bg-white hover:border-zinc-300 hover:bg-zinc-50'
              }`}
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg sm:h-9 sm:w-9 ${
                  isActive ? 'bg-[#ef1b2d] text-white' : 'bg-zinc-100 text-zinc-500'
                }`}
              >
                <tab.Icon className="h-4 w-4 sm:h-5 sm:w-5" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-black leading-tight text-zinc-900">{tab.label}</span>
                <span className="mt-0.5 hidden text-xs font-semibold text-zinc-500 sm:block">{tab.hint}</span>
              </span>
              {isActive ? (
                (() => {
                  const totals = typeTotals[tab.key];
                  const rollsText = formatRollCountDisplay(totals?.rolls ?? 0, isFinishedGoodsHistory);
                  return (
                    <span
                      className="ml-auto flex shrink-0 flex-col items-end rounded-lg bg-white px-2.5 py-1 leading-tight text-[#ef1b2d] ring-1 ring-red-200"
                      title={`${tab.label}: số phiếu · tổng cuộn (theo bộ lọc đang chọn)`}
                    >
                      <span className="font-mono text-lg font-black tabular-nums">
                        {totals ? rollsText : '…'}
                      </span>
                      <span className="text-[10px] font-bold uppercase tracking-wide opacity-80">
                        {totals ? `${totals.slips} phiếu · cuộn` : 'đang tính'}
                      </span>
                    </span>
                  );
                })()
              ) : null}
            </button>
          );
        })}
      </nav>

      <section className="rounded-2xl border border-zinc-200 bg-white p-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2 [&_button]:!h-9 [&_button]:!rounded-lg [&_button]:!text-xs [&_label]:!h-9 [&_label]:!rounded-lg [&_label]:!text-[11px] [&_input]:!text-xs">
          <div className="w-full min-w-0 sm:w-[13.5rem] [&_button]:!w-full [&_button]:!justify-between [&_button]:!px-2.5">
            <FilterCombobox
              label="Chọn kho"
              options={warehouseOptions.map(option => option.name)}
              value={selectedWarehouseName || 'all'}
              onChange={value => {
                const option = warehouseOptions.find(item => item.name === value);
                if (!option) return;
                setSelectedWarehouseName(option.name);
                setWarehouseTab(option.kind);
              }}
              searchPlaceholder="Tìm kho..."
              includeAll={false}
              matchButtonWidth
              dropdownWidth="min-w-0 max-w-none"
              className="w-full"
            />
          </div>
          <div className="min-w-0 flex-1 basis-[12rem]">
            <TableSearchInput
              value={searchText}
              onChange={setSearchText}
              placeholder="Tìm mã phiếu, mã hàng, tên..."
              disabled={isLoading}
              fullWidthOnMobile={false}
            />
          </div>
          <TableDateFilter
            label="Từ ngày"
            value={fromDate}
            onChange={value => {
              setFromDate(value);
              if (value && toDate && value > toDate) setToDate(value);
            }}
            className="!h-9 !w-[10.5rem] !min-w-0 !shrink-0 !px-2.5 !text-[11px]"
            inputMinWidthClassName="min-w-0"
          />
          <TableDateFilter
            label="Đến ngày"
            value={toDate}
            onChange={value => {
              setToDate(value);
              if (value && fromDate && value < fromDate) setFromDate(value);
            }}
            className="!h-9 !w-[10.5rem] !min-w-0 !shrink-0 !px-2.5 !text-[11px]"
            inputMinWidthClassName="min-w-0"
          />
          <div className="w-[8.5rem] shrink-0 [&_button]:!w-full [&_button]:!justify-between [&_button]:!px-2.5">
            <FilterCombobox
              label="Ca"
              options={shiftOptions}
              value={filterShift || 'all'}
              onChange={value => setFilterShift(value === 'all' ? '' : value)}
              searchPlaceholder="Tìm ca..."
              className="w-full"
              matchButtonWidth
              dropdownWidth="min-w-0 max-w-none"
            />
          </div>
          {selectedType !== 'xuat' ? (
            <div className="w-[10rem] shrink-0 [&_button]:!w-full [&_button]:!justify-between [&_button]:!px-2.5">
              <FilterCombobox
                label="Máy"
                options={machineFilterOptions}
                value={filterMachine || 'all'}
                onChange={value => setFilterMachine(value === 'all' ? '' : value)}
                searchPlaceholder="Tìm máy..."
                className="w-full"
                matchButtonWidth
                dropdownWidth="min-w-0 max-w-none"
              />
            </div>
          ) : null}
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={resetFilters}
              disabled={!hasActiveFilters}
              className="inline-flex h-9 items-center justify-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-xs font-bold text-zinc-600 transition hover:border-[#ef1b2d] hover:text-[#ef1b2d] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-zinc-200 disabled:hover:text-zinc-600"
            >
              Xóa lọc
            </button>
            {canCreate ? (
              <button
                type="button"
                onClick={onOpenSlip}
                className="inline-flex h-9 items-center justify-center gap-1 rounded-lg bg-[#ef1b2d] px-3 text-xs font-extrabold text-white transition hover:bg-[#b30d1c]"
              >
                <Plus className="h-3.5 w-3.5" />
                Lập phiếu
              </button>
            ) : null}
          </div>
        </div>
        {isLoading ? (
          <p className="mt-2 text-[11px] font-semibold text-zinc-500">Đang tải...</p>
        ) : null}
        {error ? (
          <p className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1.5 text-[11px] font-bold text-rose-700">{error}</p>
        ) : null}
        {message ? (
          <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1.5 text-[11px] font-bold text-amber-800">{message}</p>
        ) : null}
      </section>

      <section className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-2xl border border-zinc-200 bg-white px-3 py-2.5 shadow-sm">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex items-baseline gap-1.5 rounded-xl bg-sky-50 px-3 py-1.5 ring-1 ring-sky-200">
            <span className="font-mono text-xl font-black tabular-nums text-sky-950">
              {isLoading ? '…' : formatWarehouseRollTotal(productRollSummary.total, isFinishedGoodsHistory)}
            </span>
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-zinc-800">
              {isDefectiveHistory ? selectedWarehouseName : warehouseKindLabel(warehouseTab)} · {warehouseSlipTypeLabel(selectedType)}
              {selectedWarehouseName && !isDefectiveHistory && selectedWarehouseName !== warehouseKindLabel(warehouseTab)
                ? ` · ${selectedWarehouseName}`
                : ''}
            </p>
            {selectableSlips.length > 0 ? (
              <p className="truncate text-[11px] font-semibold text-zinc-500">
                {selectedCount > 0
                  ? `Đã chọn ${selectedCount} phiếu`
                  : 'Tích chọn phiếu để tải Excel'}
              </p>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {selectableSlips.length > 0 ? (
            <>
            <button
              type="button"
              disabled={selectedCount === 0 || isBulkDeleting || Boolean(deletingSlipCode)}
              onClick={openExcelExportPopup}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-black text-emerald-800 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
              title={
                selectedType === 'xuat'
                  ? 'Tải Excel mẫu kế toán xuất kho'
                  : 'Tải Excel mẫu kế toán nhập kho'
              }
            >
              <FileDown className="h-3.5 w-3.5" />
              Tải Excel{selectedCount > 0 ? ` (${selectedCount})` : ''}
            </button>
            </>
          ) : null}
          <button
            type="button"
            disabled={isLoading || isPrintingDailyReport}
            onClick={() => void handlePrintDailyReport()}
            title="In biên bản xuất nhập kho cuối ngày (theo ngày đang chọn, mặc định hôm nay)"
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-black text-sky-800 transition hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isPrintingDailyReport ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Printer className="h-3.5 w-3.5" />}
            In biên bản cuối ngày
          </button>
          <button
            type="button"
            disabled={isLoading}
            onClick={() => void loadMovements()}
            title="Tải lại danh sách phiếu"
            aria-label="Tải lại danh sách phiếu"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 transition hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </section>

      {isFinishedGoodsHistory && !isDefectiveHistory && !isLoading ? (
        <ReconciliationPanel
          mode={selectedType}
          movements={filteredMovements}
          fromDate={fromDate}
          toDate={toDate}
          filterShift={filterShift}
          filterMachine={selectedType === 'xuat' ? '' : filterMachine}
          productNames={productNameByKey}
        />
      ) : null}

      {isLoading ? (
        <TableShell minWidthClassName="min-w-[980px]">
          <TableHead>
            <TableHeadCell className="w-10" align="center"> </TableHeadCell>
            <TableHeadCell>{isFinishedGoodsHistory ? 'Mã SP' : warehouseItemCodeLabel(warehouseTab)}</TableHeadCell>
            <TableHeadCell>{isFinishedGoodsHistory ? 'Tên SP' : warehouseItemNameLabel(warehouseTab)}</TableHeadCell>
            <TableHeadCell>{isFinishedGoodsHistory ? 'Mã cuộn' : 'Mã dòng'}</TableHeadCell>
            <TableHeadCell align="center">Số lượng</TableHeadCell>
            <TableHeadCell>Mã phiếu</TableHeadCell>
            <TableHeadCell>{selectedType === 'xuat' ? 'Giờ xuất' : 'Giờ nhập'}</TableHeadCell>
            {!isFinishedGoodsHistory ? <TableHeadCell>Ca</TableHeadCell> : null}
            {!isFinishedGoodsHistory ? <TableHeadCell>Máy</TableHeadCell> : null}
            <TableHeadCell>Người lập</TableHeadCell>
            <TableHeadCell align="center">Thao tác</TableHeadCell>
          </TableHead>
          <TableBody>
            <TableEmptyRow colSpan={historyColumnCount}>Đang tải Supabase...</TableEmptyRow>
          </TableBody>
        </TableShell>
      ) : historyPrefixGroups.length === 0 ? (
        <TableShell minWidthClassName="min-w-[980px]">
          <TableHead>
            <TableHeadCell className="w-10" align="center"> </TableHeadCell>
            <TableHeadCell>{isFinishedGoodsHistory ? 'Mã SP' : warehouseItemCodeLabel(warehouseTab)}</TableHeadCell>
            <TableHeadCell>{isFinishedGoodsHistory ? 'Tên SP' : warehouseItemNameLabel(warehouseTab)}</TableHeadCell>
            <TableHeadCell>{isFinishedGoodsHistory ? 'Mã cuộn' : 'Mã dòng'}</TableHeadCell>
            <TableHeadCell align="center">Số lượng</TableHeadCell>
            <TableHeadCell>Mã phiếu</TableHeadCell>
            <TableHeadCell>{selectedType === 'xuat' ? 'Giờ xuất' : 'Giờ nhập'}</TableHeadCell>
            {!isFinishedGoodsHistory ? <TableHeadCell>Ca</TableHeadCell> : null}
            {!isFinishedGoodsHistory ? <TableHeadCell>Máy</TableHeadCell> : null}
            <TableHeadCell>Người lập</TableHeadCell>
            <TableHeadCell align="center">Thao tác</TableHeadCell>
          </TableHead>
          <TableBody>
            <TableEmptyRow colSpan={historyColumnCount}>
              {hasActiveFilters || movements.length > 0
                ? `Không có phiếu ${warehouseSlipTypeLabel(selectedType).toLowerCase()} khớp bộ lọc (ca / máy / ngày / tìm kiếm). Thử tab ${selectedType === 'xuat' ? 'Nhập kho' : 'Xuất kho'} hoặc bấm Xóa.`
                : `Chưa có phiếu ${warehouseSlipTypeLabel(selectedType).toLowerCase()} tại ${isDefectiveHistory ? selectedWarehouseName : warehouseKindLabel(warehouseTab)}.`}
            </TableEmptyRow>
          </TableBody>
        </TableShell>
      ) : (
        <div className="space-y-4">
          {historyDayGroups.map(day => {
            const hideShiftMachine = selectedType === 'xuat' && isFinishedGoodsHistory;
            const rowGrid = hideShiftMachine ? HISTORY_ROW_GRID_NO_SHIFT_MACHINE : HISTORY_ROW_GRID;
            return (
            <section key={day.day} className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm">
              <div className="flex items-center justify-between gap-3 bg-zinc-100 px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Ngày</span>
                  <span className="text-sm font-black text-zinc-950">{formatWarehouseHistoryDay(day.day)}</span>
                  <span className="rounded-full border border-zinc-200 bg-white px-2 py-0.5 text-[10px] font-bold text-zinc-600">{day.slips.length} phiếu</span>
                </div>
                <div className="text-right">
                  <p className="text-[9px] font-black uppercase tracking-wider text-emerald-700">Tổng ngày</p>
                  <p className="font-mono text-sm font-black tabular-nums text-emerald-800">{formatNumber(day.totalAmount, 0)} đ</p>
                </div>
              </div>
              <div className={`hidden items-center gap-3 bg-[#e8f0ed] px-4 py-2 text-[11px] font-semibold tracking-wide text-zinc-700 md:grid ${rowGrid}`}>
                <input
                  type="checkbox"
                  checked={day.slips.every(slip => selectedSlipCodes.has(slip.slipCode))}
                  onChange={() => toggleDaySelection(day.slips.map(slip => slip.slipCode))}
                  disabled={isBulkDeleting || Boolean(deletingSlipCode)}
                  className="h-3.5 w-3.5 rounded border-zinc-300 text-[#ef1b2d]"
                  title="Chọn cả ngày"
                />
                <span>Mã phiếu</span>
                <span title="Thời điểm lưu phiếu theo giờ Việt Nam">Giờ</span>
                <span>Trạng thái</span>
                {hideShiftMachine ? null : <span>Ca</span>}
                {hideShiftMachine ? null : <span>Máy</span>}
                <span>Người lập</span>
                <span className="text-center">Thao tác</span>
              </div>
              <div className="divide-y divide-zinc-100">
                {day.slips.map(slip => {
                  const isSelected = selectedSlipCodes.has(slip.slipCode);
                  const isDeleting = deletingSlipCode === slip.slipCode;
                  const shown = slip.products.slice(0, 4);
                  const rollTotal = slip.products.reduce((sum, product) => sum + (Number(product.quantity) || 0), 0);
                  const isClosed = slip.header.status !== 'chua_chot';
                  return (
                    <div key={slip.slipCode}>
                    <div
                      className={`grid items-center gap-x-3 gap-y-1 px-4 py-3 ${rowGrid} ${isSelected ? 'bg-red-50/40' : ''}`}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        disabled={!slip.slipCode || isBulkDeleting || isDeleting}
                        onChange={() => toggleSlipSelection(slip.slipCode)}
                        className="h-3.5 w-3.5 rounded border-zinc-300 text-[#ef1b2d] focus:ring-[#ef1b2d]/20 disabled:opacity-40"
                        title="Chọn phiếu"
                      />
                      <div className="min-w-0">
                        <div className="flex min-w-0 items-start justify-between gap-2">
                          <a
                            href={`/lich-su-xuat-nhap-kho/phieu?ma_phieu=${encodeURIComponent(slip.slipCode)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-w-0 break-all font-mono text-sm font-black text-[#ef1b2d] transition-colors hover:text-[#b30d1c]"
                          >
                            {slip.slipCode}
                          </a>
                          <span className="flex shrink-0 items-center gap-1.5">
                            <span className="font-mono text-sm font-black tabular-nums text-zinc-950">
                              × {formatNumber(rollTotal, Number.isInteger(rollTotal) ? 0 : 2)}
                            </span>
                            <button
                              type="button"
                              onClick={() => setDetailSlipCode(slip.slipCode)}
                              aria-haspopup="dialog"
                              title="Xem chi tiết phiếu"
                              className="flex h-6 w-6 items-center justify-center rounded-md border border-zinc-200 text-zinc-600 transition hover:bg-zinc-100"
                            >
                              <ChevronDown className="h-4 w-4" />
                            </button>
                          </span>
                        </div>
                        <p className="truncate text-[11px] font-semibold text-zinc-700">
                          {shown.map(product => product.code).join(' · ')}
                          {slip.products.length > shown.length ? ` · +${slip.products.length - shown.length}` : ''}
                        </p>
                        {orderLabelOfRow(slip.header) ? (
                          <p className="truncate text-[11px] font-bold text-sky-700">Lệnh xuất: {orderLabelOfRow(slip.header)}</p>
                        ) : null}
                        <div className="mt-1 md:hidden">
                          <StatusBadge
                            label={isClosed ? 'Đã chốt' : 'Chưa chốt'}
                            color={isClosed ? 'emerald' : 'amber'}
                          />
                        </div>
                        <p className="text-[11px] font-semibold text-zinc-500 md:hidden">
                          {formatWarehouseSlipSavedTime(slip.createdAt)}{hideShiftMachine ? '' : ` · ${slip.header.shift || '—'} · ${slip.header.machine || '—'}`} · {slip.header.createdBy || '—'}
                        </p>
                      </div>
                      <span className="font-mono text-xs font-bold tabular-nums text-zinc-700 max-md:hidden">{formatWarehouseSlipSavedTime(slip.createdAt)}</span>
                      <span className="max-md:hidden">
                        <StatusBadge
                          label={isClosed ? 'Đã chốt' : 'Chưa chốt'}
                          color={isClosed ? 'emerald' : 'amber'}
                        />
                      </span>
                      {hideShiftMachine ? null : <span className="text-xs font-bold text-zinc-800 max-md:hidden">{slip.header.shift || '—'}</span>}
                      {hideShiftMachine ? null : <span className="text-xs font-semibold text-zinc-800 max-md:hidden">{slip.header.machine || '—'}</span>}
                      <span className="text-xs font-semibold text-zinc-600 max-md:hidden">{slip.header.createdBy || '—'}</span>
                      <div className="flex items-center justify-center gap-1.5">
                        <RowActionsMenu label={`Thao tác phiếu ${slip.slipCode}`}>
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => setDetailSlipCode(slip.slipCode)}
                              aria-label={`Xem phiếu ${slip.slipCode}`}
                              aria-haspopup="dialog"
                              title="Xem chi tiết phiếu"
                              className="inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-lg border border-sky-200 bg-white px-2 text-xs font-bold text-sky-700 transition hover:bg-sky-50"
                            >
                              <Eye className="h-4 w-4" />
                              Xem
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteSlip(slip.slipCode, slip.lines.length)}
                              disabled={Boolean(deletingSlipCode) || isBulkDeleting}
                              aria-label={`Xóa phiếu ${slip.slipCode}`}
                              title="Xóa phiếu"
                              className="inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-lg border border-rose-200 bg-white px-2 text-xs font-bold text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {isDeleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                              Xóa
                            </button>
                            {canEdit && canEditWarehouseHistorySlip(slip.header.slipType, slip.header.warehouseKind, slip.header.daIn) ? (
                              <button type="button" onClick={() => handleEditSlip(slip.slipCode)} title="Sửa phiếu" className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-amber-700 transition hover:bg-amber-50">
                                <Pencil className="h-4 w-4" />
                              </button>
                            ) : null}
                            <button type="button" onClick={() => handlePrintSlipByCode(slip.slipCode, true)} title="In phiếu" className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-[#ef1b2d] transition hover:bg-red-50">
                              <Printer className="h-4 w-4" />
                            </button>
                          </div>
                        </RowActionsMenu>
                      </div>
                    </div>
                    </div>
                  );
                })}
              </div>
            </section>
            );
          })}
        </div>
      )}

      {!isLoading ? (
        <section className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
          <div className="border-b border-zinc-200 bg-zinc-50 px-4 py-3">
            <h2 className="text-sm font-black text-zinc-950">Tổng hợp theo ngày · {warehouseSlipTypeLabel(selectedType)}</h2>
            <p className="text-[11px] font-semibold text-zinc-500">
              {showOutboundOrderDailySummary
                ? historyOrdersLoading
                  ? 'Đang tải lệnh xuất…'
                  : `${outboundOrderDailySummary.orderCount} lệnh · SL lệnh ${formatNumber(outboundOrderDailySummary.orderQty, Number.isInteger(outboundOrderDailySummary.orderQty) ? 0 : 2)} · Đã xuất ${formatNumber(outboundOrderDailySummary.exportedQty, Number.isInteger(outboundOrderDailySummary.exportedQty) ? 0 : 2)}`
                : `${dailySummary.rows.length} ngày · ${dailySummary.slipCount} phiếu · ${formatWarehouseRollTotal(dailySummary.rolls, isFinishedGoodsHistory)}`}
            </p>
          </div>
          <div className="w-full min-w-0 overflow-x-auto">
            {showOutboundOrderDailySummary ? (
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-[#e8f0ed] text-[11px] leading-tight font-semibold text-zinc-700">
                    <th className="px-2 py-2 text-center font-black">STT</th>
                    <th className="px-2 py-2 text-center font-black">Ngày</th>
                    <th className="px-2 py-2 font-black">Lệnh xuất</th>
                    <th className="px-2 py-2 text-right font-black">Số lượng lệnh</th>
                    <th className="px-2 py-2 text-right font-black">Số lượng đã xuất</th>
                    <th className="px-2 py-2 text-right font-black">Chênh lệch</th>
                  </tr>
                </thead>
                <tbody>
                  {historyOrdersLoading ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-8 text-center text-zinc-500">
                        Đang tải lệnh xuất hàng…
                      </td>
                    </tr>
                  ) : null}
                  {!historyOrdersLoading &&
                    outboundOrderDailySummary.rows.map((row, index) => (
                      <tr key={`${row.day}-${row.maLenh}`} className="border-b border-zinc-100 even:bg-zinc-50/70">
                        <td className="px-2 py-2 text-center text-zinc-500">{index + 1}</td>
                        <td className="px-2 py-2 text-center font-bold text-zinc-800">
                          {row.day.length === 10 ? row.day.split('-').reverse().join('/') : row.day}
                        </td>
                        <td className="px-2 py-2">
                          <p className="font-mono font-black text-zinc-900">{row.maLenh}</p>
                          {row.khach ? <p className="text-[11px] font-semibold text-zinc-500">{row.khach}</p> : null}
                        </td>
                        <td className="px-2 py-2 text-right font-bold tabular-nums">
                          {formatNumber(row.orderQty, Number.isInteger(row.orderQty) ? 0 : 2)}
                        </td>
                        <td className="px-2 py-2 text-right font-bold tabular-nums">
                          {formatNumber(row.exportedQty, Number.isInteger(row.exportedQty) ? 0 : 2)}
                        </td>
                        <td
                          className={`px-2 py-2 text-right font-black tabular-nums ${
                            row.diff === 0 ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {row.diff > 0 ? '+' : ''}
                          {formatNumber(row.diff, Number.isInteger(row.diff) ? 0 : 2)}
                        </td>
                      </tr>
                    ))}
                  {!historyOrdersLoading && outboundOrderDailySummary.rows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-8 text-center text-zinc-500">
                        Không có lệnh xuất hàng trong khoảng ngày đang chọn.
                      </td>
                    </tr>
                  ) : null}
                  {!historyOrdersLoading && outboundOrderDailySummary.rows.length > 0 ? (
                    <tr className="bg-zinc-100">
                      <td colSpan={3} className="px-2 py-2 text-right text-[11px] font-black uppercase tracking-wide text-zinc-600">
                        Tổng · {outboundOrderDailySummary.orderCount} lệnh
                      </td>
                      <td className="px-2 py-2 text-right font-black tabular-nums text-zinc-950">
                        {formatNumber(
                          outboundOrderDailySummary.orderQty,
                          Number.isInteger(outboundOrderDailySummary.orderQty) ? 0 : 2
                        )}
                      </td>
                      <td className="px-2 py-2 text-right font-black tabular-nums text-zinc-950">
                        {formatNumber(
                          outboundOrderDailySummary.exportedQty,
                          Number.isInteger(outboundOrderDailySummary.exportedQty) ? 0 : 2
                        )}
                      </td>
                      <td
                        className={`px-2 py-2 text-right font-black tabular-nums ${
                          outboundOrderDailySummary.exportedQty === outboundOrderDailySummary.orderQty
                            ? 'text-emerald-600'
                            : 'text-rose-600'
                        }`}
                      >
                        {(() => {
                          const diff =
                            Math.round(
                              (outboundOrderDailySummary.exportedQty - outboundOrderDailySummary.orderQty) * 100
                            ) / 100;
                          return `${diff > 0 ? '+' : ''}${formatNumber(diff, Number.isInteger(diff) ? 0 : 2)}`;
                        })()}
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            ) : (
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-[#e8f0ed] text-[11px] leading-tight font-semibold text-zinc-700">
                    <th className="px-2 py-2 text-center font-black">STT</th>
                    <th className="px-2 py-2 text-center font-black">Ngày</th>
                    <th className="px-2 py-2 text-center font-black">Tổng phiếu</th>
                    <th className="px-2 py-2 text-center font-black">Tổng cuộn</th>
                    <th className="px-2 py-2 text-center font-black">Tổng</th>
                  </tr>
                </thead>
                <tbody>
                  {dailySummary.rows.map((row, index) => (
                    <tr key={row.day} className="border-b border-zinc-100 even:bg-zinc-50/70">
                      <td className="px-2 py-2 text-center text-zinc-500">{index + 1}</td>
                      <td className="px-2 py-2 text-center font-bold text-zinc-800">
                        {row.day.length === 10 ? row.day.split('-').reverse().join('/') : row.day}
                      </td>
                      <td className="px-2 py-2 text-center font-bold tabular-nums">{row.slipCount}</td>
                      <td className="px-2 py-2 text-center font-bold tabular-nums">
                        {formatRollCountDisplay(row.rolls, isFinishedGoodsHistory)}
                      </td>
                      <td className="px-2 py-2 text-center font-black tabular-nums">
                        {formatNumber(row.total, Number.isInteger(row.total) ? 0 : 2)}
                      </td>
                    </tr>
                  ))}
                  {dailySummary.rows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-8 text-center text-zinc-500">
                        Không có phiếu trong bộ lọc hiện tại.
                      </td>
                    </tr>
                  ) : (
                    <tr className="bg-zinc-100">
                      <td colSpan={2} className="px-2 py-2 text-right text-[11px] font-black uppercase tracking-wide text-zinc-600">
                        Tổng
                      </td>
                      <td className="px-2 py-2 text-center font-black tabular-nums text-zinc-950">{dailySummary.slipCount}</td>
                      <td className="px-2 py-2 text-center font-black tabular-nums text-zinc-950">
                        {formatRollCountDisplay(dailySummary.rolls, isFinishedGoodsHistory)}
                      </td>
                      <td className="px-2 py-2 text-center font-black tabular-nums text-zinc-950">
                        {formatNumber(dailySummary.total, Number.isInteger(dailySummary.total) ? 0 : 2)}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </div>
        </section>
      ) : null}

      {!isLoading ? (
        <section className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
          <div className="border-b border-zinc-200 bg-zinc-50 px-4 py-3">
            <h2 className="text-sm font-black text-zinc-950">Tổng hợp theo Mã SP</h2>
            <p className="text-[11px] font-semibold text-zinc-500">
              {productRollSummary.rows.length} mã · {formatWarehouseRollTotal(productRollSummary.total, isFinishedGoodsHistory)}
            </p>
          </div>
          <div className="w-full min-w-0 overflow-x-hidden">
            <table className="w-full table-fixed border-collapse text-left text-xs">
              <colgroup>
                <col style={{ width: '12%' }} />
                <col style={{ width: '28%' }} />
                <col style={{ width: '40%' }} />
                <col style={{ width: '20%' }} />
              </colgroup>
              <thead>
                <tr className="bg-[#e8f0ed] text-[11px] leading-tight font-semibold text-zinc-700">
                  <th className="overflow-hidden px-1 py-2 text-center font-black">STT</th>
                  <th className="overflow-hidden px-1 py-2 text-center font-black">Mã SP</th>
                  <th className="overflow-hidden px-1 py-2 text-center font-black">Tên SP</th>
                  <th className="overflow-hidden px-1 py-2 text-center font-black">Số cuộn</th>
                </tr>
              </thead>
              <tbody>
                {productRollSummary.rows.map((row, index) => (
                  <tr key={row.code} className="border-b border-zinc-100 even:bg-zinc-50/70">
                    <td className="px-1 py-2 text-center text-zinc-500">{index + 1}</td>
                    <td className="px-1 py-2 text-center font-bold break-all text-zinc-800">{row.code}</td>
                    <td className="px-1.5 py-2 align-top">
                      <div className="line-clamp-3 whitespace-normal break-words leading-snug" title={row.name}>
                        {row.name || '—'}
                      </div>
                    </td>
                    <td className="px-1 py-2 text-center font-bold tabular-nums">{formatRollCountDisplay(row.rolls, isFinishedGoodsHistory)}</td>
                  </tr>
                ))}
                {productRollSummary.rows.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-3 py-8 text-center text-zinc-500">
                      Không có cuộn trong bộ lọc hiện tại.
                    </td>
                  </tr>
                ) : (
                  <tr className="bg-zinc-100">
                    <td colSpan={3} className="px-2 py-2 text-right text-[11px] font-black uppercase tracking-wide text-zinc-600">
                      Tổng
                    </td>
                    <td className="px-1 py-2 text-center font-black tabular-nums text-zinc-950">
                      {formatNumber(productRollSummary.total, Number.isInteger(productRollSummary.total) ? 0 : 2)}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      </>
      )}

      {isStandalone && !(viewingSlipCode && viewingRows[0]) && (
        <div className="rounded-2xl border border-zinc-200 bg-white p-6 text-sm font-bold text-zinc-500">
          {isLoading ? (
            <span className="inline-flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              Đang tải phiếu…
            </span>
          ) : error ? (
            <span className="text-rose-700">{error}</span>
          ) : (
            <span>Không tìm thấy phiếu {standaloneSlipCode}.</span>
          )}
        </div>
      )}

      {viewingSlipCode && viewingRows[0] && (
        <div className={isStandalone ? 'w-full' : 'fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-2 backdrop-blur-sm sm:p-4'}>
          <div className={isStandalone
            ? 'flex w-full flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-card'
            : 'flex h-[90dvh] max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl sm:h-[85vh] sm:max-h-[85vh]'}>
            <div className="flex shrink-0 items-center justify-between border-b border-zinc-200 px-4 py-3">
              <div>
                <h3 className="text-sm font-black uppercase tracking-wider text-zinc-950">Chi tiết phiếu</h3>
                <p className="mt-0.5 text-xs font-semibold text-zinc-500">
                  {viewingSlipCode} · {viewingRows.length} dòng{' '}
                  {warehouseTab === 'san_pham' ? 'SP' : warehouseTab === 'hang_hong' ? 'hàng hỏng' : warehouseTab === 'tai_che' ? 'NVL tái chế' : 'NVL'}
                </p>
              </div>
              {isStandalone ? (
                <div className="flex flex-wrap items-center gap-2">
                  {canEdit && canEditWarehouseHistorySlip(viewingRows[0].slipType, viewingRows[0].warehouseKind, viewingRows[0].daIn) ? (
                    <button
                      type="button"
                      onClick={() => handleEditSlip(viewingSlipCode!)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 text-xs font-extrabold text-amber-800 transition hover:bg-amber-100"
                    >
                      <Pencil className="h-4 w-4" />
                      Sửa phiếu
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => handlePrintViewingSlip(true)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#ef1b2d] px-3 text-xs font-extrabold text-white transition hover:bg-[#b30d1c]"
                  >
                    <Printer className="h-4 w-4" />
                    In phiếu
                  </button>
                  {viewingRows[0].warehouseKind === 'san_pham' && viewingRows[0].slipType === 'nhap' ? (
                    <button
                      type="button"
                      onClick={() => void handlePrintViewingQrCodes()}
                      disabled={isLoadingHistoryQr}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#ef1b2d] bg-white px-3 text-xs font-extrabold text-[#ef1b2d] transition hover:bg-red-50 disabled:opacity-60"
                    >
                      {isLoadingHistoryQr ? <Loader2 className="h-4 w-4 animate-spin" /> : <QrCode className="h-4 w-4" />}
                      {isLoadingHistoryQr ? 'Đang tải QR...' : 'In mã QR'}
                    </button>
                  ) : null}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setViewingSlipCode(null)}
                  className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-3 text-xs font-bold text-slate-600 transition hover:bg-slate-50"
                >
                  <X className="h-4 w-4" />
                  Đóng
                </button>
              )}
            </div>
            <div className={isStandalone ? '' : 'flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-y-contain touch-pan-y'}>
              <div className="grid shrink-0 grid-cols-2 gap-2 p-4 sm:grid-cols-3">
                {[
                  ['Kho', warehouseKindLabel(viewingRows[0].warehouseKind)],
                  ['Loại', warehouseSlipTypeLabel(viewingRows[0].slipType)],
                  ['Ngày', viewingRows[0].slipDate || '-'],
                  ['Ca', viewingRows[0].shift || '-'],
                  ['Máy', viewingRows[0].machine || '-'],
                  ['Tổng tiền', `${formatWarehouseMoney(viewingSlipTotal)} đ`],
                  ['Tổng cuộn', formatWarehouseRollTotal(viewingSlipTotalRolls)],
                  ['Tổng trọng lượng', formatWarehouseWeightKg(viewingSlipTotalWeightKg > 0 ? viewingSlipTotalWeightKg : null)],
                  ['Lý do', viewingRows[0].reason || '-'],
                  ['Ghi chú', viewingRows[0].note || '-'],
                  ['Người lập', viewingRows[0].createdBy || '-'],
                  ...(orderCodeOfRow(viewingRows[0])
                    ? [
                        ['Lệnh xuất hàng', orderCodeOfRow(viewingRows[0])],
                        ['Khách hàng', customerByOrderCode.get(orderCodeOfRow(viewingRows[0])) || '-']
                      ]
                    : [])
                ].map(([label, value]) => (
                  <div key={label} className="rounded-xl border border-zinc-100 bg-zinc-50 px-3 py-2">
                    <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400">{label}</p>
                    <p className="mt-0.5 text-sm font-bold text-zinc-900">{value}</p>
                  </div>
                ))}
              </div>
              <div className={`border-t border-zinc-200 px-4 py-3 ${isStandalone ? 'overflow-x-auto' : 'shrink-0 overflow-x-auto'}`}>
              <table className={`text-left text-sm ${isStandalone ? 'w-full' : 'min-w-[640px]'}`}>
                <thead className="bg-[#e8f0ed] text-[10px] font-semibold tracking-wide text-zinc-700">
                  <tr>
                    <th className="py-2 pr-3 text-center font-black">STT</th>
                    <th className="py-2 pr-3 font-black">{warehouseItemCodeLabel(viewingRows[0].warehouseKind)}</th>
                    <th className="py-2 pr-3 font-black">{warehouseItemNameLabel(viewingRows[0].warehouseKind)}</th>
                    <th className="py-2 pr-3 font-black">SL</th>
                    <th className="py-2 pr-3 font-black">ĐVT</th>
                    <th className="py-2 pr-3 text-right font-black">Trọng lượng</th>
                    {viewingRows[0].slipType === 'xuat' && viewingRows[0].warehouseKind === 'nvl' ? (
                      <th className="py-2 pr-3 font-black">PN nhập</th>
                    ) : null}
                    {viewingRows[0].slipType === 'xuat' && viewingRows[0].warehouseKind === 'nvl' ? (
                      <th className="py-2 pr-3 font-black">Ảnh thực tế</th>
                    ) : null}
                    <th className="py-2 pr-3 font-black">Giá</th>
                    <th className="py-2 font-black">Thành tiền</th>
                    {viewingRows[0].warehouseKind === 'nvl' ? <th className="px-3 py-2 font-black">Ghi chú</th> : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {viewingRows.map((row, index) => (
                    <tr key={row.id || `${row.itemCode}-${row.quantity}`}>
                      <td className="py-2 pr-3 text-center font-bold text-zinc-500">{index + 1}</td>
                      <td className="py-2 pr-3 font-bold text-zinc-900">{row.itemCode}</td>
                      <td className="py-2 pr-3 text-zinc-700">{row.itemName || '-'}</td>
                      <td className="py-2 pr-3 font-mono font-bold text-zinc-800">{(row.warehouseKind === 'san_pham' ? formatFractionalQty(row.quantity) : null) ?? formatNumber(row.quantity, 2)}</td>
                      <td className="py-2 pr-3 text-zinc-700">{row.unit}</td>
                      <td className="py-2 pr-3 text-right font-mono font-bold text-emerald-800">
                        {formatWarehouseWeightKg(resolveWarehouseRowWeightKg(row))}
                      </td>
                      {viewingRows[0].slipType === 'xuat' && viewingRows[0].warehouseKind === 'nvl' ? (
                        <td className="py-2 pr-3 font-mono text-xs font-bold text-indigo-700">
                          {row.sourceInboundSlipCode || '—'}
                        </td>
                      ) : null}
                      {viewingRows[0].slipType === 'xuat' && viewingRows[0].warehouseKind === 'nvl' ? (
                        <td className="py-2 pr-3">
                          <div className="flex flex-wrap gap-1">
                            {row.actualWeightImageUrl ? (
                              <button
                                type="button"
                                onClick={() => setViewingHistoryImage({ url: row.actualWeightImageUrl!, title: `Ảnh số cân · ${row.itemCode}` })}
                                className="rounded border border-red-200 bg-red-50 px-1.5 py-1 text-[10px] font-bold text-[#ef1b2d] hover:bg-red-100"
                              >
                                Cân
                              </button>
                            ) : null}
                            {!row.actualWeightImageUrl ? <span className="text-zinc-400">—</span> : null}
                          </div>
                        </td>
                      ) : null}
                      <td className="py-2 pr-3 font-mono font-bold text-zinc-800">{formatWarehouseMoney(row.unitPrice)} đ</td>
                      <td className="py-2 font-mono font-bold text-zinc-900">{formatWarehouseMoney(row.lineAmount)} đ</td>
                      {row.warehouseKind === 'nvl' ? <td className="min-w-48 whitespace-pre-wrap break-words px-3 py-2">{row.lineNote || '—'}</td> : null}
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#ef1b2d]/20 bg-red-50 px-4 py-3">
              <div>
                <p className="text-sm font-black text-zinc-950">
                  Tổng cuộn:{' '}
                  <span className="text-[#ef1b2d]">{formatWarehouseRollTotal(viewingSlipTotalRolls)}</span>
                  <span className="mx-2 font-normal text-zinc-400">·</span>
                  Tổng tiền: <span className="text-[#ef1b2d]">{formatWarehouseMoney(viewingSlipTotal)} đ</span>
                </p>
                {historyQrError ? <p className="mt-1 text-xs font-semibold text-rose-700">{historyQrError}</p> : null}
              </div>
              <div className={`flex-wrap items-center gap-2 ${isStandalone ? 'hidden' : 'flex'}`}>
                {canEdit && canEditWarehouseHistorySlip(viewingRows[0].slipType, viewingRows[0].warehouseKind, viewingRows[0].daIn) ? (
                  <button
                    type="button"
                    onClick={() => handleEditSlip(viewingSlipCode!)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 text-xs font-extrabold text-amber-800 transition hover:bg-amber-100"
                  >
                    <Pencil className="h-4 w-4" />
                    Sửa phiếu
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => handlePrintViewingSlip(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#ef1b2d] px-3 text-xs font-extrabold text-white transition hover:bg-[#b30d1c]"
                >
                  <Printer className="h-4 w-4" />
                  In phiếu
                </button>
                {(viewingRows[0].warehouseKind === 'san_pham' || viewingRows[0].warehouseKind === 'nvl') && viewingRows[0].slipType === 'nhap' ? (
                  <button
                    type="button"
                    onClick={() => void handlePrintViewingQrCodes()}
                    disabled={isLoadingHistoryQr}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#ef1b2d] bg-white px-3 text-xs font-extrabold text-[#ef1b2d] transition hover:bg-red-50 disabled:opacity-60"
                  >
                    {isLoadingHistoryQr ? <Loader2 className="h-4 w-4 animate-spin" /> : <QrCode className="h-4 w-4" />}
                    {isLoadingHistoryQr ? 'Đang tải QR...' : 'In mã QR'}
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      )}

      {detailSlipCode ? (() => {
        const slip = historyPrefixGroups.flatMap(group => group.slips).find(item => item.slipCode === detailSlipCode);
        if (!slip) return null;
        const totalQty = slip.lines.reduce((sum, line) => sum + (Number(line.quantity) || 0), 0);
        const verb = slip.header.slipType === 'xuat' ? 'xuất' : 'nhập';
        return (
          <div
            className="fixed inset-0 z-[80] flex items-center justify-center bg-zinc-950/50 p-3 backdrop-blur-sm"
            onClick={() => setDetailSlipCode(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl"
              onClick={event => event.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 border-b border-zinc-200 px-4 py-3">
                <div className="min-w-0">
                  <p className="text-xs font-black uppercase tracking-wide text-zinc-500">Chi tiết phiếu {verb} kho</p>
                  <p className="break-all font-mono text-base font-black text-[#ef1b2d]">{slip.slipCode}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailSlipCode(null)}
                  aria-label="Đóng"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:bg-zinc-50"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2 border-b border-zinc-100 bg-zinc-50 px-4 py-3 text-xs sm:grid-cols-3 lg:grid-cols-6">
                {([
                  ['Ngày', (slip.header.slipDate || '').slice(0, 10).split('-').reverse().join('/') || '—'],
                  [`Giờ ${verb}`, formatWarehouseSlipSavedTime(slip.createdAt)],
                  [`Người ${verb}`, slip.header.createdBy || '—'],
                  ['Kho', slip.header.warehouseName || '—'],
                  ['Ca', slip.header.shift || '—'],
                  ['Máy', slip.header.machine || '—']
                ] as const).map(([label, value]) => (
                  <div key={label} className="min-w-0">
                    <p className="text-[10px] font-black uppercase tracking-wide text-zinc-500">{label}</p>
                    <p className="truncate font-bold text-zinc-900" title={value}>{value}</p>
                  </div>
                ))}
              </div>
              <div className="min-h-0 flex-1 overflow-auto p-3">
                <div className="overflow-x-auto rounded-lg border border-zinc-200">
                  <table className="w-full min-w-[760px] text-left text-xs">
                    <thead className="bg-[#e8f0ed] text-[11px] font-semibold text-zinc-700">
                      <tr>
                        <th className="px-3 py-2 text-center font-black">STT</th>
                        <th className="px-3 py-2 font-black">{isFinishedGoodsHistory ? 'Mã cuộn / Mã SP' : 'Mã dòng'}</th>
                        <th className="px-3 py-2 font-black">{isFinishedGoodsHistory ? 'Tên SP' : warehouseItemNameLabel(warehouseTab)}</th>
                        <th className="px-3 py-2 text-right font-black">SL</th>
                        <th className="px-3 py-2 font-black">ĐVT</th>
                        <th className="px-3 py-2 font-black">Ngày giờ {verb}</th>
                        <th className="px-3 py-2 font-black">Người {verb}</th>
                        {slip.header.warehouseKind === 'nvl' ? <th className="px-3 py-2 font-black">Ghi chú</th> : null}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {slip.lines.map((line, index) => (
                        <tr key={line.id || `${line.itemCode}-${index}`}>
                          <td className="px-3 py-1.5 text-center font-bold text-zinc-500">{index + 1}</td>
                          <td className="whitespace-nowrap px-3 py-1.5 font-mono font-bold text-zinc-900">
                            {line.scannedCode?.trim() || line.itemCode}
                          </td>
                          <td className="px-3 py-1.5 text-zinc-700">{line.itemName || '—'}</td>
                          <td className="px-3 py-1.5 text-right font-mono font-bold text-zinc-800">
                            {formatNumber(Number(line.quantity) || 0, Number.isInteger(Number(line.quantity)) ? 0 : 2)}
                          </td>
                          <td className="px-3 py-1.5 text-zinc-700">{line.unit || '—'}</td>
                          <td className="whitespace-nowrap px-3 py-1.5 font-mono text-zinc-700">
                            {(line.slipDate || '').slice(0, 10).split('-').reverse().join('/')}{' '}
                            {formatWarehouseSlipSavedTime(line.createdAt || slip.createdAt)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-1.5 text-zinc-700">{line.createdBy || slip.header.createdBy || '—'}</td>
                          {slip.header.warehouseKind === 'nvl' ? <td className="min-w-48 whitespace-pre-wrap break-words px-3 py-1.5">{line.lineNote || '—'}</td> : null}
                        </tr>
                      ))}
                      <tr className="bg-zinc-100 font-black">
                        <td colSpan={3} className="px-3 py-2 text-right uppercase text-zinc-600">Tổng {slip.lines.length} dòng</td>
                        <td className="px-3 py-2 text-right font-mono text-zinc-950">
                          {formatNumber(totalQty, Number.isInteger(totalQty) ? 0 : 2)}
                        </td>
                        <td colSpan={slip.header.warehouseKind === 'nvl' ? 4 : 3}></td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        );
      })() : null}

      <WarehouseSlipPrintModal
        open={historyPrintOpen}
        slips={historyPrintSlips}
        autoPrint={historyPrintAutoTrigger}
        onClose={() => {
          setHistoryPrintOpen(false);
          setHistoryPrintSlips([]);
          setHistoryPrintAutoTrigger(false);
        }}
      />

      <ProductQrPrintModal
        open={historyQrPrintOpen}
        labels={historyQrLabels}
        trackProductPrint={!historyQrTrackMaterial}
        trackMaterialPrint={historyQrTrackMaterial}
        showPayload={false}
        title={historyQrTrackMaterial ? 'Mã QR NVL' : undefined}
        onClose={() => {
          setHistoryQrPrintOpen(false);
          setHistoryQrTrackMaterial(false);
          setHistoryQrLabels([]);
        }}
      />

      <WeighingImagePreviewModal image={viewingHistoryImage} onClose={() => setViewingHistoryImage(null)} />

      {excelExportOpen ? (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/55 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3">
              <div>
                <h3 className="text-base font-black text-zinc-950">
                  {selectedType === 'xuat' ? 'Xuất Excel xuất kho kế toán' : 'Xuất Excel nhập kho kế toán'}
                </h3>
                <p className="text-xs font-semibold text-zinc-500">
                  Áp dụng cho mọi dòng · {selectedCount} phiếu đã chọn
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExcelExportOpen(false)}
                className="grid h-9 w-9 place-items-center rounded-lg hover:bg-zinc-100"
                aria-label="Đóng"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-3 px-4 py-4">
              {selectedType === 'xuat' ? (
                <>
                  <label className="block space-y-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Kho</span>
                    <input
                      value={excelExportDraft.kho}
                      onChange={e => setExcelExportDraft(prev => ({ ...prev, kho: e.target.value }))}
                      className="h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm font-semibold text-zinc-900 outline-none focus:border-[#ef1b2d]"
                      placeholder="KSX"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">TK Nợ</span>
                      <input
                        value={excelExportDraft.tkNo}
                        onChange={e => setExcelExportDraft(prev => ({ ...prev, tkNo: e.target.value }))}
                        className="h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm font-semibold text-zinc-900 outline-none focus:border-[#ef1b2d]"
                        placeholder="154"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">TK Có</span>
                      <input
                        value={excelExportDraft.tkCo}
                        onChange={e => setExcelExportDraft(prev => ({ ...prev, tkCo: e.target.value }))}
                        className="h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm font-semibold text-zinc-900 outline-none focus:border-[#ef1b2d]"
                        placeholder="152"
                      />
                    </label>
                  </div>
                  <label className="block space-y-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">
                      Đơn giá (ghi đè)
                    </span>
                    <input
                      value={excelExportDonGiaText}
                      onChange={e => setExcelExportDonGiaText(e.target.value)}
                      inputMode="decimal"
                      className="h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm font-semibold text-zinc-900 outline-none focus:border-[#ef1b2d]"
                      placeholder="Để trống / 0 = bảng giá NVL"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Đối tượng THCP</span>
                      <input
                        value={excelExportDraft.doiTuongThcp}
                        onChange={e => setExcelExportDraft(prev => ({ ...prev, doiTuongThcp: e.target.value }))}
                        className="h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm font-semibold text-zinc-900 outline-none focus:border-[#ef1b2d]"
                        placeholder="168B"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Khoản mục CP</span>
                      <input
                        value={excelExportDraft.khoanMucCp}
                        onChange={e => setExcelExportDraft(prev => ({ ...prev, khoanMucCp: e.target.value }))}
                        className="h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm font-semibold text-zinc-900 outline-none focus:border-[#ef1b2d]"
                        placeholder="NVLTT"
                      />
                    </label>
                  </div>
                  <p className="text-[11px] font-semibold text-zinc-500">
                    Đơn giá từng dòng lấy từ Bảng giá NVL; điền ô ghi đè thì áp dụng cùng một giá mọi dòng. Thành tiền = SL ×
                    Đơn giá.
                  </p>
                </>
              ) : (
                <>
                  <label className="block space-y-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Kho</span>
                    <input
                      value={excelInboundDraft.kho}
                      onChange={e => setExcelInboundDraft(prev => ({ ...prev, kho: e.target.value }))}
                      className="h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm font-semibold text-zinc-900 outline-none focus:border-[#ef1b2d]"
                      placeholder="KTP"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">TK Nợ</span>
                      <input
                        value={excelInboundDraft.tkNo}
                        onChange={e => setExcelInboundDraft(prev => ({ ...prev, tkNo: e.target.value }))}
                        className="h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm font-semibold text-zinc-900 outline-none focus:border-[#ef1b2d]"
                        placeholder="155"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">TK Có</span>
                      <input
                        value={excelInboundDraft.tkCo}
                        onChange={e => setExcelInboundDraft(prev => ({ ...prev, tkCo: e.target.value }))}
                        className="h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm font-semibold text-zinc-900 outline-none focus:border-[#ef1b2d]"
                        placeholder="154"
                      />
                    </label>
                  </div>
                  <label className="block space-y-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">
                      Đơn giá (ghi đè)
                    </span>
                    <input
                      value={excelExportDonGiaText}
                      onChange={e => setExcelExportDonGiaText(e.target.value)}
                      inputMode="decimal"
                      className="h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm font-semibold text-zinc-900 outline-none focus:border-[#ef1b2d]"
                      placeholder="Để trống = bảng giá NVL"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Lệnh sản xuất</span>
                    <input
                      value={excelInboundDraft.lenhSanXuat}
                      onChange={e => setExcelInboundDraft(prev => ({ ...prev, lenhSanXuat: e.target.value }))}
                      className="h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm font-semibold text-zinc-900 outline-none focus:border-[#ef1b2d]"
                      placeholder="(trống)"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Khoản mục CP</span>
                      <input
                        value={excelInboundDraft.khoanMucCp}
                        onChange={e => setExcelInboundDraft(prev => ({ ...prev, khoanMucCp: e.target.value }))}
                        className="h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm font-semibold text-zinc-900 outline-none focus:border-[#ef1b2d]"
                        placeholder="(trống)"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Đối tượng THCP</span>
                      <input
                        value={excelInboundDraft.doiTuongThcp}
                        onChange={e => setExcelInboundDraft(prev => ({ ...prev, doiTuongThcp: e.target.value }))}
                        className="h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm font-semibold text-zinc-900 outline-none focus:border-[#ef1b2d]"
                        placeholder="12NP"
                      />
                    </label>
                  </div>
                  <label className="block space-y-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Tên đối tượng</span>
                    <input
                      value={excelInboundDraft.tenDoiTuong}
                      onChange={e => setExcelInboundDraft(prev => ({ ...prev, tenDoiTuong: e.target.value }))}
                      className="h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm font-semibold text-zinc-900 outline-none focus:border-[#ef1b2d]"
                      placeholder="Máy …"
                    />
                  </label>
                  <p className="text-[11px] font-semibold text-zinc-500">
                    Đơn giá / thành tiền từng dòng lấy từ Bảng giá NVL (Kế toán → Bảng giá NVL); không có giá danh mục thì
                    mới lấy từ phiếu. Điền ô ghi đè thì áp dụng cùng một giá mọi dòng. Các cột kho / TK / THCP điền giống
                    nhau.
                  </p>
                </>
              )}
            </div>
            <div className="flex justify-end gap-2 border-t border-zinc-100 px-4 py-3">
              <button
                type="button"
                onClick={() => setExcelExportOpen(false)}
                className="h-10 rounded-lg border border-zinc-200 px-4 text-xs font-bold text-zinc-700"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleConfirmExcelExport}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#ef1b2d] px-4 text-xs font-extrabold text-white"
              >
                <FileDown className="h-4 w-4" />
                Tải xuống
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
