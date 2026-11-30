import React, { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { formatMoney, formatNumber } from '../utils';

/** Bản nháp lý do / ghi chú khi gõ trên xem trước — đọc khi Lưu/In (không chờ re-render). */
export const bbPrintLyDoDraftRef: { current: Record<string, string> } = { current: {} };
export const bbPrintNoteDraftRef: { current: Record<string, string> } = { current: {} };
import {
  computeMaterialUsageKg,
  computePercentRatio,
  isWarehouseBagExportItem,
  isWarehouseCoreExportItem,
  isWarehouseFilmItem,
  isWarehousePlasticNvlLine,
  isWarehouseTapeExportItem,
  machineValueMatchesFilter
} from '../utils/controlBoardShiftSummary';
import { normalizeProductCodeKey, type ProductRow } from '../features/san-pham/types';
import type { MaterialRow } from '../features/kho-nvl';
import type { AcceptanceReport } from './AcceptanceReportForm';
import { PRINT_COMPANY_NAME, vietNhatLogoUrl } from './layout/constants';
import { parseProductionOrderFilterDate } from '../features/cai-dat-thoi-gian';
import { shiftNamesMatch, type ShiftSetting } from '../utils/shiftSettings';
import type { ShiftSummaryWarehouseMovement } from '../utils/controlBoardShiftSummary';
import {
  isWarehouseKgUnit,
  mapMaterialToWeightCatalogItem,
  normalizeWarehouseCodeKey,
  type WarehouseWeightCatalogItem
} from '../utils/warehouseWeight';
import { machinesMatchForConversion } from '../utils/bbMaterialConversion';
import { resolveProductMaterialBaseKg } from '../features/san-pham';
import {
  allocateBbKgByWeightShare,
  buildBbMaterialKgMapsFromTabLines,
  isBbMachineText,
  isNnsTronMaterial,
  lookupBbMaterialKgByCodeOrName,
  lookupNnsTronTonDauKg,
  isInsulationMachineText,
  resolveBbDamagedPlasticLoiHongKg,
  resolveBbDamagedOtherLoiHongKg,
  buildBbWarehouseExportMaterialTotalsForOrderFromExportTab,
  buildOrderBomMaterialMatchKeys,
  isMaterialInProductBom,
  type BbCuoiCaGroup,
  type BbDamagedGoodsGroup,
  type BbDanhGiaHaoHutGroup,
  type BbDauCaGroup,
  type BbInboundReportRow,
  type BbMixingRatioGroup,
  type BbProductionOrderGroup,
  type BbSanLuongGroup,
  type BbSanLuongProductGroup,
  type BbThucDungGroup,
  type BbWarehouseExportGroup,
  type BbWarehouseExportLineRow,
  splitBbDanhGiaSummaryRowsBySection,
  splitBbDanhGiaSummaryRowsRatioVsDetail,
  resolveBbThucDungUsageQty,
  resolveBbThucDungChenhLechQty,
} from '../utils/controlBoardBbMachineReport';
import { isBbTieuHaoPlasticRow, resolveBbTieuHaoChenhLechKg } from '../utils/bbTieuHaoNvlPrintRows';
import type { CanTuDongRecord } from '../features/can-tu-dong';
import {
  collectCanTuDongProductMatchKeys,
  computeInsulationFilmWeightKg,
  filterCanTuDongRecordsForBoard,
  parseCanTuDongQrProductCode,
  resolveInsulationFilmKgPerRoll,
  sumCanTuDongSanLuongTotals,
  sumCanTuDongThucTeTotals
} from '../utils/canTuDongWeights';
import { printLyDoLineKey } from '../utils/bbBaoCaoLyDo';

type PrintProps = {
  orderGroups: BbProductionOrderGroup[];
  exportGroups: BbWarehouseExportGroup[];
  /** Dòng tab «Phiếu xuất kho» (đã lọc ca khi Tính toán). */
  exportRows?: BbWarehouseExportLineRow[];
  dauCaGroups: BbDauCaGroup[];
  cuoiCaGroups: BbCuoiCaGroup[];
  damagedGroups: BbDamagedGoodsGroup[];
  mixingGroups: BbMixingRatioGroup[];
  danhGiaGroups: BbDanhGiaHaoHutGroup[];
  /** Tab tiêu hao NVL — mục 3.1/3.2 chỉ mirror, không tính lại. */
  thucDungGroups?: BbThucDungGroup[];
  inboundRows: BbInboundReportRow[];
  acceptanceReports: AcceptanceReport[];
  products: ProductRow[];
  materials: MaterialRow[];
  phanTichMap: Record<string, string>;
  noteByOrder?: Record<string, string>;
  /**
   * Lý do giải trình theo từng dòng SP.
   * Key: `${order.groupKey}::${line.key}`
   */
  lyDoByLine?: Record<string, string>;
  /** Cho phép gõ lý do trên màn xem trước (trước khi in). */
  editableLyDo?: boolean;
  onLyDoChange?: (lineKey: string, value: string) => void;
  /** Cho phép sửa ghi chú trên màn xem trước (trước khi in). */
  editableNote?: boolean;
  onNoteChange?: (orderGroupKey: string, value: string) => void;
  /** Cùng nguồn thẻ Báo cáo sản lượng trên bảng điều khiển. */
  sanLuongSource?: 'acceptance' | 'can-tu-dong';
  /** Snapshot tab Báo cáo sản lượng (NVL từ `bao_cao_san_luong_nvl_dinh_muc`). */
  sanLuongGroups?: BbSanLuongGroup[];
  canTuDongRecords?: CanTuDongRecord[];
  /** Nhãn máy đang lọc, vd: "máy cách nhiệt". */
  machineReportLabel?: string;
  /** Phiếu xuất/nhập kho — lấy đơn giá NVL theo ngày lệnh (mọi ca). */
  warehouseMovements?: ShiftSummaryWarehouseMovement[];
  /** Xuất kho mục 3.1/3.2: gom theo ngày (mọi ca), không lọc ca hiện tại. */
  warehouseMovementsByDate?: ShiftSummaryWarehouseMovement[];
  shiftSettings?: Array<ShiftSetting | { name?: string; label?: string }>;
};

type MaterialPrintRow = {
  key: string;
  code: string;
  name: string;
  unit: string;
  normPercents: number[];
  actualPercent: number | null;
  actualMixedKg: number;
  openingKg: number;
  exportKg: number;
  /** SL xuất từ phiếu xuất NVL (ĐVT gốc). */
  exportQty: number;
  /**
   * Số lượng thành phẩm mục 3.2 (ĐVT gốc) =
   * Σ theo từng mã SP: (SL sản lượng SP × định mức thành phần NVL / 1 SP).
   */
  actualQty: number;
  finishedKg: number;
  damagedKg: number;
  closingKg: number;
};

type MaterialPrintTotals = {
  openingKg: number;
  exportKg: number;
  finishedKg: number;
  damagedKg: number;
  closingKg: number;
  actualUsedKg: number;
  finishedAndDamagedKg: number;
  varianceKg: number;
};

/** 3.1 NVL nhựa và phụ gia trộn: ĐVT kg hoặc Lít và không phải lõi/túi/băng dính. */
function isPlasticMaterialPrintRow(row: Pick<MaterialPrintRow, 'code' | 'name' | 'unit'>) {
  return isWarehousePlasticNvlLine({
    warehouseKind: 'nvl',
    itemCode: row.code,
    itemName: row.name,
    unit: row.unit
  });
}

/** Túi / lõi / tem — không nhận phân bổ «Trọng lượng vật tư lỗi hỏng». */
function isExcludedFromDamagedOtherPrintRow(row: Pick<MaterialPrintRow, 'code' | 'name' | 'unit'>) {
  if (isWarehouseBagExportItem(row.code, row.name)) return true;
  if (isWarehouseCoreExportItem(row.code, row.name)) return true;
  if (isWarehouseTapeExportItem(row.code, row.name)) return true;
  const text = `${row.code} ${row.name}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  return text.includes('tem ') || text.startsWith('tem') || text.includes(' tem');
}

function isFilmMaterialPrintRow(row: Pick<MaterialPrintRow, 'code' | 'name' | 'unit'>) {
  if (isWarehouseFilmItem(row.code, row.name, row.unit)) return true;
  const text = `${row.code} ${row.name}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  return text.includes('mang') || text.includes('film');
}

function lookupCatalogMaterialUnit(
  catalog: WarehouseWeightCatalogItem[],
  code: string,
  name: string
) {
  const codeKey = normalizeWarehouseCodeKey(code);
  if (codeKey) {
    const byCode = catalog.find(item => normalizeWarehouseCodeKey(item.code) === codeKey);
    const unit = String(byCode?.unit || '').trim();
    if (unit && unit !== '-') return unit;
  }
  const nameKey = normalizeWarehouseCodeKey(name);
  if (!nameKey) return '';
  const byName = catalog.find(item => normalizeWarehouseCodeKey(item.name || '') === nameKey);
  return String(byName?.unit || '').trim();
}

function resolvePrintMaterialUnit(
  code: string,
  name: string,
  current: string,
  catalog: WarehouseWeightCatalogItem[]
) {
  const catalogUnit = lookupCatalogMaterialUnit(catalog, code, name);
  const currentUnit = String(current || '').trim();
  const preferNonKg = (unit: string) => unit && unit !== '-' && !isWarehouseKgUnit(unit);

  if (isWarehouseTapeExportItem(code, name)) {
    if (preferNonKg(catalogUnit)) return catalogUnit;
    if (preferNonKg(currentUnit)) return currentUnit;
    return 'Cuộn';
  }
  if (preferNonKg(catalogUnit) && (!currentUnit || currentUnit === '-' || isWarehouseKgUnit(currentUnit))) {
    return catalogUnit;
  }
  return currentUnit || catalogUnit || 'kg';
}

function sumMaterialPrintTotals(
  rows: Array<{
    openingKg: number;
    exportKg: number;
    finishedKg: number;
    damagedKg: number;
    closingKg: number;
  }>
): MaterialPrintTotals {
  const totals: MaterialPrintTotals = {
    openingKg: 0,
    exportKg: 0,
    finishedKg: 0,
    damagedKg: 0,
    closingKg: 0,
    actualUsedKg: 0,
    finishedAndDamagedKg: 0,
    varianceKg: 0
  };
  for (const row of rows) {
    const actualUsedKg = computeMaterialUsageKg(row.exportKg, row.openingKg, row.closingKg);
    const finishedAndDamagedKg = row.finishedKg + row.damagedKg;
    totals.openingKg += row.openingKg;
    totals.exportKg += row.exportKg;
    totals.finishedKg += row.finishedKg;
    totals.damagedKg += row.damagedKg;
    totals.closingKg += row.closingKg;
    totals.actualUsedKg += actualUsedKg;
    totals.finishedAndDamagedKg += finishedAndDamagedKg;
    totals.varianceKg += computeChenhLechXuatNhapKg(
      row.exportKg,
      row.openingKg,
      row.closingKg,
      row.finishedKg,
      row.damagedKg
    );
  }
  return totals;
}

/**
 * Ô gõ trên phiếu in: giữ state local để không re-render cả batch mỗi phím.
 * Đồng bộ lên parent khi blur; mọi ký tự ghi vào draftRef để Lưu/In đọc ngay.
 */
function DeferredPrintTextField({
  fieldKey,
  draftStore,
  value,
  onCommit,
  className,
  rows = 2,
  placeholder,
  'aria-label': ariaLabel
}: {
  fieldKey: string;
  draftStore: { current: Record<string, string> };
  value: string;
  onCommit: (next: string) => void;
  className?: string;
  rows?: number;
  placeholder?: string;
  'aria-label'?: string;
}) {
  const [local, setLocal] = useState(() => draftStore.current[fieldKey] ?? value);
  const committedRef = useRef(value);
  const localRef = useRef(local);
  localRef.current = local;

  useEffect(() => {
    if (value === committedRef.current) return;
    committedRef.current = value;
    draftStore.current[fieldKey] = value;
    setLocal(value);
  }, [draftStore, fieldKey, value]);

  const commit = () => {
    const next = localRef.current;
    draftStore.current[fieldKey] = next;
    if (next === committedRef.current) return;
    committedRef.current = next;
    flushSync(() => {
      onCommit(next);
    });
  };

  return (
    <textarea
      className={className}
      value={local}
      rows={rows}
      placeholder={placeholder}
      aria-label={ariaLabel}
      onChange={event => {
        const next = event.target.value;
        localRef.current = next;
        draftStore.current[fieldKey] = next;
        setLocal(next);
      }}
      onBlur={commit}
    />
  );
}

function renderMaterialPrintTotalRow(
  label: string,
  totals: MaterialPrintTotals,
  options?: { includeMixingRatioCols?: boolean; includeQtyCol?: boolean }
) {
  const includeMixingRatioCols = options?.includeMixingRatioCols !== false;
  const includeQtyCol = options?.includeQtyCol === true;
  return (
    <tr className="shift-summary-print-total-row">
      <td className="shift-summary-print-center bb-machine-report-print-stt">&nbsp;</td>
      <td colSpan={3} className="shift-summary-print-total-label">
        {label}
      </td>
      {includeQtyCol ? <td className="shift-summary-print-num">—</td> : null}
      {includeMixingRatioCols ? (
        <>
          <td className="shift-summary-print-num">&nbsp;</td>
          <td className="shift-summary-print-num">&nbsp;</td>
        </>
      ) : null}
      <td className="shift-summary-print-num">{printNumber(totals.openingKg, 2)}</td>
      <td className="shift-summary-print-num">{printNumber(totals.exportKg, 2)}</td>
      <td className="shift-summary-print-num">{printNumber(totals.finishedKg, 2)}</td>
      <td className="shift-summary-print-num">{printNumber(totals.damagedKg, 2)}</td>
      <td className="shift-summary-print-num">{printNumber(totals.closingKg, 2)}</td>
      <td className="shift-summary-print-num">{printNumber(totals.actualUsedKg, 2)}</td>
      <td className="shift-summary-print-num">{printNumber(totals.finishedAndDamagedKg, 2)}</td>
      <td className="shift-summary-print-num">{printNumber(totals.varianceKg, 2)}</td>
    </tr>
  );
}

function formatDate(value: string) {
  const iso = parseProductionOrderFilterDate(value) || value;
  const [year, month, day] = iso.split('-');
  return year && month && day ? `${day}/${month}/${year}` : value || '-';
}

function printNumber(value: number | null | undefined, digits = 2) {
  if (value === null || value === undefined || !Number.isFinite(value)) return '-';
  return formatNumber(value, digits);
}

function printPercent(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isFinite(value)) return '-';
  return `${formatNumber(value, 2)}%`;
}

/** Chia lỗi: chỉ % KL thực tế bảng trộn ngày·ca — không fallback ĐM/BOM. */
function resolveLoiHongMixingTiLePercent(line: {
  tiLeTronPercent: number | null;
  tiLeDinhMucPercent: number | null;
}) {
  if (line.tiLeTronPercent != null && line.tiLeTronPercent > 0) return line.tiLeTronPercent;
  return null;
}

/** Thực tế sử dụng = Tồn đầu ca + Xuất kho − Tồn cuối ca. */
function computeVatTuXuatThucDungKg(exportKg: number, openingKg: number, closingKg: number) {
  return computeMaterialUsageKg(exportKg, openingKg, closingKg);
}

/**
 * Chênh lệch (Xuất − Nhập) =
 * tồn đầu ca + xuất kho − tồn cuối ca − nhập thành phẩm − lỗi hỏng.
 */
function computeChenhLechXuatNhapKg(
  exportKg: number,
  openingKg: number,
  closingKg: number,
  finishedKg: number,
  damagedKg: number
) {
  const usageKg = computeMaterialUsageKg(exportKg, openingKg, closingKg);
  const damaged = damagedKg > 0 ? damagedKg : 0;
  return usageKg - finishedKg - damaged;
}

function groupMatchesOrder(groupOrderCode: string, orderCode: string) {
  const target = orderCode.trim().toUpperCase();
  return groupOrderCode
    .split(',')
    .map(code => code.trim().toUpperCase())
    .some(code => code === target);
}

function findOrderGroup<T extends { orderCode: string; groupKey?: string; ngay?: string; shift?: string; machine?: string }>(
  groups: T[],
  order: { orderCode: string; groupKey?: string; ngay?: string; shift?: string; machine?: string } | string
) {
  if (typeof order === 'string') {
    return groups.find(group => groupMatchesOrder(group.orderCode, order));
  }
  if (order.groupKey) {
    const byKey = groups.find(group => group.groupKey === order.groupKey);
    if (byKey) return byKey;
  }
  const orderMatches = (g: T) => {
    if (!groupMatchesOrder(g.orderCode, order.orderCode)) return false;
    if (order.ngay && g.ngay && order.ngay !== g.ngay) return false;
    if (order.shift && g.shift && !shiftNamesMatch(order.shift, g.shift)) return false;
    if (order.machine && g.machine && !machinesMatchForConversion(order.machine, g.machine)) return false;
    return true;
  };
  const byExact = groups.find(orderMatches);
  if (byExact) return byExact;
  return groups.find(group => groupMatchesOrder(group.orderCode, order.orderCode));
}

/** Gom mọi group khớp lệnh (ưu tiên cùng groupKey) — dùng cho tồn đầu/cuối ca. */
function findOrderGroups<T extends { orderCode: string; groupKey?: string; ngay?: string; shift?: string; machine?: string }>(
  groups: T[],
  order: { orderCode: string; groupKey?: string; ngay?: string; shift?: string; machine?: string }
) {
  if (order.groupKey) {
    const byKey = groups.filter(group => group.groupKey === order.groupKey);
    if (byKey.length > 0) return byKey;
  }
  const byOrder = groups.filter(group => groupMatchesOrder(group.orderCode, order.orderCode));
  if (byOrder.length > 0) return byOrder;

  // Fallback: cùng ngày + ca (+ máy nếu có) khi báo cáo tồn chưa gắn đúng mã lệnh
  if (order.ngay && order.shift) {
    return groups.filter(group => {
      if (group.ngay && group.ngay !== order.ngay) return false;
      if (group.shift && !shiftNamesMatch(group.shift, order.shift)) return false;
      if (order.machine && group.machine) {
        const orderMachine = normalizeProductCodeKey(order.machine);
        const groupMachine = normalizeProductCodeKey(group.machine);
        if (
          orderMachine &&
          groupMachine &&
          orderMachine !== groupMachine &&
          !orderMachine.includes(groupMachine) &&
          !groupMachine.includes(orderMachine)
        ) {
          return false;
        }
      }
      return true;
    });
  }
  return [];
}

function findProduct(products: ProductRow[], code: string) {
  const key = normalizeProductCodeKey(code);
  return products.find(product => normalizeProductCodeKey(product.code) === key) ?? null;
}

function acceptanceReportMatchesProduct(
  order: BbProductionOrderGroup,
  productCode: string,
  productName: string,
  report: AcceptanceReport
) {
  const reportDate = parseProductionOrderFilterDate(report.ngay) || report.ngay;
  if (reportDate !== order.ngay || !shiftNamesMatch(report.ca, order.shift)) return false;
  // Khớp máy BB với lệnh — tránh cộng nhầm sản lượng máy khác cùng ngày/ca.
  if (
    !machineValueMatchesFilter(order.machine, null, report.ma_may, report.ten_may) &&
    !(isBbMachineText(order.machine) && isBbMachineText(report.ma_may, report.ten_may))
  ) {
    return false;
  }
  const codeKey = normalizeProductCodeKey(productCode);
  const nameKey = normalizeProductCodeKey(productName);
  const itemKey = normalizeProductCodeKey(report.mat_hang);
  return (
    (Boolean(codeKey) && (itemKey === codeKey || itemKey.includes(codeKey) || codeKey.includes(itemKey))) ||
    (Boolean(nameKey) && (itemKey === nameKey || itemKey.includes(nameKey) || nameKey.includes(itemKey)))
  );
}

function acceptanceQuantityForProduct(
  order: BbProductionOrderGroup,
  productCode: string,
  productName: string,
  reports: AcceptanceReport[]
) {
  return reports.reduce((sum, report) => {
    if (!acceptanceReportMatchesProduct(order, productCode, productName, report)) return sum;
    return sum + (Number.isFinite(report.so_luong) ? Number(report.so_luong) : 0);
  }, 0);
}

function canTuDongActualForProduct(
  order: BbProductionOrderGroup,
  productCode: string,
  productName: string,
  records: CanTuDongRecord[],
  products: ProductRow[]
) {
  return sumCanTuDongSanLuongTotals(
    scopedCanTuDongForProduct(order, productCode, productName, records, products)
  );
}

function canTuDongActualForOrder(order: BbProductionOrderGroup, records: CanTuDongRecord[]) {
  const withMachine = filterCanTuDongRecordsForBoard(records, {
    orderShiftBuckets: [{ ngay: order.ngay, shift: order.shift, machine: order.machine }]
  });
  if (withMachine.length > 0) return sumCanTuDongSanLuongTotals(withMachine);
  const scoped = filterCanTuDongRecordsForBoard(records, {
    orderShiftBuckets: [{ ngay: order.ngay, shift: order.shift }]
  });
  return sumCanTuDongSanLuongTotals(scoped);
}

function scopedCanTuDongForProduct(
  order: BbProductionOrderGroup,
  productCode: string,
  productName: string,
  records: CanTuDongRecord[],
  products: ProductRow[]
) {
  const productKeys = collectCanTuDongProductMatchKeys([{ productCode, productName }], products);
  const withMachine = filterCanTuDongRecordsForBoard(records, {
    orderShiftBuckets: [{ ngay: order.ngay, shift: order.shift, machine: order.machine }],
    productCodeKeys: productKeys
  });
  if (withMachine.length > 0) return withMachine;
  // Máy trên phiếu cân lệch tên so với lệnh SX → nới còn ngày·ca·mã SP.
  return filterCanTuDongRecordsForBoard(records, {
    orderShiftBuckets: [{ ngay: order.ngay, shift: order.shift }],
    productCodeKeys: productKeys
  });
}

function findCatalogProduct(products: ProductRow[], productCode: string, productName: string) {
  const codeKey = normalizeProductCodeKey(productCode);
  const nameKey = normalizeProductCodeKey(productName);
  return (
    products.find(product => {
      const aliases = [product.code, product.newCode, product.amisCode, product.name].map(value =>
        normalizeProductCodeKey(String(value || ''))
      );
      if (codeKey && aliases.includes(codeKey)) return true;
      if (nameKey && aliases.includes(nameKey)) return true;
      return false;
    }) ?? null
  );
}

function parsePositiveKg(value: string | null | undefined) {
  const number = Number(String(value || '').trim().replace(',', '.'));
  return Number.isFinite(number) && number > 0 ? number : null;
}

function sanLuongProductMatchesLine(
  productGroup: BbSanLuongProductGroup,
  productCode: string,
  productName: string
) {
  const codeKey = normalizeProductCodeKey(productCode);
  const nameKey = normalizeProductCodeKey(productName);
  const groupCode = normalizeProductCodeKey(productGroup.productCode);
  const groupName = normalizeProductCodeKey(productGroup.productName);
  // Different product codes must never match through similar product names.
  if (codeKey && groupCode) return codeKey === groupCode;
  return Boolean(nameKey && groupName && nameKey === groupName);
}

function findSanLuongProductGroup(
  order: BbProductionOrderGroup,
  productCode: string,
  productName: string,
  sanLuongGroups: BbSanLuongGroup[]
) {
  const groups = findOrderGroups(sanLuongGroups, order);
  for (const group of groups) {
    const productGroup = group.productGroups.find(pg =>
      sanLuongProductMatchesLine(pg, productCode, productName)
    );
    if (productGroup) return productGroup;
  }
  // Không khớp lệnh: tìm SP trong mọi nhóm cùng ngày·ca (máy nới).
  for (const group of sanLuongGroups) {
    if (order.ngay && group.ngay && group.ngay !== order.ngay) continue;
    if (order.shift && group.shift && !shiftNamesMatch(group.shift, order.shift)) continue;
    const productGroup = group.productGroups.find(pg =>
      sanLuongProductMatchesLine(pg, productCode, productName)
    );
    if (productGroup) return productGroup;
  }
  return undefined;
}

/** Mã SP có trên Báo cáo sản lượng / Cân AI cùng ngày·ca·máy nhưng chưa có trên lệnh SX. */
function collectExtraSanLuongProductLines(
  order: BbProductionOrderGroup,
  props: PrintProps
): Array<{
  key: string;
  productCode: string;
  productName: string;
  unit: string;
  quantity: number;
  totalNormKg: number | null;
  actualQuantity: number;
  actualWeightKg: number | null;
  actualPlasticWeightKg: number | null;
  actualFilmWeightKg: number | null;
}> {
  const covered = new Set<string>();
  for (const line of order.lines) {
    const codeKey = normalizeProductCodeKey(line.productCode);
    const nameKey = normalizeProductCodeKey(line.productName);
    if (codeKey) covered.add(codeKey);
    if (nameKey) covered.add(nameKey);
  }

  const extras = new Map<
    string,
    {
      key: string;
      productCode: string;
      productName: string;
      unit: string;
      quantity: number;
      totalNormKg: number | null;
      actualQuantity: number;
      actualWeightKg: number | null;
      actualPlasticWeightKg: number | null;
      actualFilmWeightKg: number | null;
    }
  >();

  const ensureExtra = (productCode: string, productName: string, unit: string) => {
    const code = String(productCode || '').trim();
    const name = String(productName || '').trim();
    const codeKey = normalizeProductCodeKey(code);
    const nameKey = normalizeProductCodeKey(name);
    if ((codeKey && covered.has(codeKey)) || (nameKey && covered.has(nameKey))) return null;
    const mapKey = codeKey || nameKey;
    if (!mapKey) return null;
    let row = extras.get(mapKey);
    if (!row) {
      const catalog =
        findCatalogProduct(props.products, code, name) || findProduct(props.products, code);
      row = {
        key: `${order.groupKey}|extra|${mapKey}`,
        productCode: code || catalog?.code || '',
        productName: name || catalog?.name || code,
        unit: unit || catalog?.unit || 'Cuộn',
        quantity: 0,
        totalNormKg: null,
        actualQuantity: 0,
        actualWeightKg: null,
        actualPlasticWeightKg: null,
        actualFilmWeightKg: null
      };
      extras.set(mapKey, row);
      if (codeKey) covered.add(codeKey);
      if (nameKey) covered.add(nameKey);
    }
    return row;
  };

  const sanLuongGroups = props.sanLuongGroups || [];
  const groups = findOrderGroups(sanLuongGroups, order);
  const scanned = groups.length > 0 ? groups : sanLuongGroups.filter(group => {
    if (order.ngay && group.ngay && group.ngay !== order.ngay) return false;
    if (order.shift && group.shift && !shiftNamesMatch(group.shift, order.shift)) return false;
    return true;
  });
  for (const group of scanned) {
    for (const pg of group.productGroups || []) {
      if (!(pg.quantity > 0)) continue;
      const row = ensureExtra(pg.productCode, pg.productName, pg.unit);
      if (!row) continue;
      row.actualQuantity += pg.quantity;
      if (pg.weightKg > 0) {
        row.actualWeightKg = (row.actualWeightKg || 0) + pg.weightKg;
      }
      const catalog =
        findCatalogProduct(props.products, row.productCode, row.productName) ||
        findProduct(props.products, row.productCode);
      if (catalog) {
        const plasticPer = resolveProductMaterialBaseKg(catalog);
        if (plasticPer > 0 && row.actualQuantity > 0) {
          row.actualPlasticWeightKg = Math.round(plasticPer * row.actualQuantity * 10000) / 10000;
        }
        if (isInsulationMachineReport(props, order)) {
          const filmPer = resolveInsulationFilmKgPerRoll(catalog);
          if (filmPer != null && filmPer > 0 && row.actualQuantity > 0) {
            row.actualFilmWeightKg = Math.round(filmPer * row.actualQuantity * 10000) / 10000;
          }
        }
      }
    }
  }

  if (props.sanLuongSource === 'can-tu-dong' && (props.canTuDongRecords || []).length > 0) {
    let scoped = filterCanTuDongRecordsForBoard(props.canTuDongRecords || [], {
      orderShiftBuckets: [{ ngay: order.ngay, shift: order.shift, machine: order.machine }]
    });
    if (scoped.length === 0) {
      scoped = filterCanTuDongRecordsForBoard(props.canTuDongRecords || [], {
        orderShiftBuckets: [{ ngay: order.ngay, shift: order.shift }]
      });
    }
    const byProduct = new Map<string, { code: string; count: number }>();
    for (const record of scoped) {
      const code = parseCanTuDongQrProductCode(record.qr_code);
      const key = normalizeProductCodeKey(code);
      if (!key) continue;
      const existing = byProduct.get(key);
      if (existing) existing.count += 1;
      else byProduct.set(key, { code, count: 1 });
    }
    for (const [key, info] of byProduct.entries()) {
      if (covered.has(key) || extras.has(key)) continue;
      if (!(info.count > 0)) continue;
      const row = ensureExtra(info.code, '', 'Cuộn');
      if (!row) continue;
      row.actualQuantity = info.count;
      const scopedProduct = scopedCanTuDongForProduct(
        order,
        row.productCode,
        row.productName,
        props.canTuDongRecords || [],
        props.products
      );
      const rollTotals = sumCanTuDongThucTeTotals(scopedProduct);
      const nhuaTotals = sumCanTuDongSanLuongTotals(scopedProduct);
      if (rollTotals.weightKg > 0) row.actualWeightKg = rollTotals.weightKg;
      if (nhuaTotals.weightKg > 0) row.actualPlasticWeightKg = nhuaTotals.weightKg;
      const catalog =
        findCatalogProduct(props.products, row.productCode, row.productName) ||
        findProduct(props.products, row.productCode);
      if (catalog) {
        if (!(row.actualPlasticWeightKg != null && row.actualPlasticWeightKg > 0)) {
          const plasticPer = resolveProductMaterialBaseKg(catalog);
          if (plasticPer > 0) {
            row.actualPlasticWeightKg = Math.round(plasticPer * info.count * 10000) / 10000;
          }
        }
        if (!(row.actualWeightKg != null && row.actualWeightKg > 0)) {
          const perRoll = parsePositiveKg(catalog.totalWeight);
          if (perRoll != null) {
            row.actualWeightKg = Math.round(perRoll * info.count * 10000) / 10000;
          }
        }
        if (isInsulationMachineReport(props, order)) {
          const filmPer = resolveInsulationFilmKgPerRoll(catalog);
          if (filmPer != null && filmPer > 0) {
            row.actualFilmWeightKg = Math.round(filmPer * info.count * 10000) / 10000;
          }
        }
      }
    }
  }

  return [...extras.values()].filter(row => row.actualQuantity > 0);
}

/** TL nhựa thành phẩm theo SP — Cân AI: Σ Nhựa TT; fallback `trong_luong_nhua` × SL. */
function resolveProductSanLuongPlasticKg(
  order: BbProductionOrderGroup,
  productCode: string,
  productName: string,
  props: PrintProps
): number | null {
  if (props.sanLuongSource === 'can-tu-dong') {
    const fromCan = canTuDongActualForProduct(
      order,
      productCode,
      productName,
      props.canTuDongRecords || [],
      props.products
    );
    if (fromCan.weightKg > 0) return Math.round(fromCan.weightKg * 10000) / 10000;
  }
  const sl = resolveProductSanLuongQuantity(order, productCode, productName, props);
  const catalog =
    findCatalogProduct(props.products, productCode, productName) ||
    findProduct(props.products, productCode);
  if (catalog && sl > 0) {
    const perUnit = resolveProductMaterialBaseKg(catalog);
    if (perUnit > 0) return Math.round(perUnit * sl * 10000) / 10000;
  }
  return null;
}

function resolveActualQuantityForProduct(
  order: BbProductionOrderGroup,
  productCode: string,
  productName: string,
  props: PrintProps
) {
  if (props.sanLuongSource === 'can-tu-dong') {
    const fromCan = canTuDongActualForProduct(
      order,
      productCode,
      productName,
      props.canTuDongRecords || [],
      props.products
    ).quantity;
    if (fromCan > 0) return fromCan;
  }
  return acceptanceQuantityForProduct(order, productCode, productName, props.acceptanceReports);
}

/** SL theo mã SP — ưu tiên tab Báo cáo sản lượng, rồi Cân AI / nghiệm thu. */
function resolveProductSanLuongQuantity(
  order: BbProductionOrderGroup,
  productCode: string,
  productName: string,
  props: PrintProps
) {
  const productGroup = findSanLuongProductGroup(
    order,
    productCode,
    productName,
    props.sanLuongGroups || []
  );
  if (productGroup && productGroup.quantity > 0) return productGroup.quantity;
  return resolveActualQuantityForProduct(order, productCode, productName, props);
}

function isInsulationMachineReport(props: PrintProps, order?: BbProductionOrderGroup) {
  return isInsulationMachineText(props.machineReportLabel, order?.machine);
}

/** Tổng trọng lượng cuộn (Cân SP) theo mã SP — cột «Trọng lượng thực tế» máy cách nhiệt. */
function resolveProductSanLuongRollKg(
  order: BbProductionOrderGroup,
  productCode: string,
  productName: string,
  props: PrintProps
): number | null {
  if (props.sanLuongSource === 'can-tu-dong') {
    const scoped = scopedCanTuDongForProduct(
      order,
      productCode,
      productName,
      props.canTuDongRecords || [],
      props.products
    );
    const totals = sumCanTuDongThucTeTotals(scoped);
    if (totals.weightKg > 0) return totals.weightKg;
    const saved = findSanLuongProductGroup(order, productCode, productName, props.sanLuongGroups || []);
    return saved?.grossWeightKg != null && saved.grossWeightKg > 0 ? saved.grossWeightKg : null;
  }
  const product = findCatalogProduct(props.products, productCode, productName);
  const perRollKg = parsePositiveKg(product?.totalWeight);
  const qty = resolveActualQuantityForProduct(order, productCode, productName, props);
  if (perRollKg != null && qty > 0) return perRollKg * qty;
  return null;
}

/** TL màng thực tế theo mã SP (máy cách nhiệt). */
function resolveProductSanLuongFilmKg(
  order: BbProductionOrderGroup,
  productCode: string,
  productName: string,
  props: PrintProps
): number {
  if (!isInsulationMachineReport(props, order)) return 0;
  if (props.sanLuongSource === 'can-tu-dong') {
    const scoped = scopedCanTuDongForProduct(
      order,
      productCode,
      productName,
      props.canTuDongRecords || [],
      props.products
    );
    const filmKg = computeInsulationFilmWeightKg(props.products, scoped);
    return filmKg > 0 ? filmKg : 0;
  }
  const product = findCatalogProduct(props.products, productCode, productName);
  const filmPerRoll = product ? resolveInsulationFilmKgPerRoll(product) : null;
  const qty = resolveActualQuantityForProduct(order, productCode, productName, props);
  if (filmPerRoll != null && qty > 0) return filmPerRoll * qty;
  return 0;
}

/** Tổng TL cuộn theo lệnh (Σ Cân SP). */
function resolveOrderSanLuongRollKg(order: BbProductionOrderGroup, props: PrintProps): number {
  if (props.sanLuongSource !== 'can-tu-dong') return 0;
  let scoped = filterCanTuDongRecordsForBoard(props.canTuDongRecords || [], {
    orderShiftBuckets: [{ ngay: order.ngay, shift: order.shift, machine: order.machine }]
  });
  if (scoped.length === 0) {
    scoped = filterCanTuDongRecordsForBoard(props.canTuDongRecords || [], {
      orderShiftBuckets: [{ ngay: order.ngay, shift: order.shift }]
    });
  }
  const totals = sumCanTuDongThucTeTotals(scoped);
  return totals.weightKg > 0 ? totals.weightKg : 0;
}

/** Tổng nhựa thành phẩm theo lệnh = Σ (trong_luong_nhua × SL) từng SP. */
function resolveOrderSanLuongPlasticKg(order: BbProductionOrderGroup, props: PrintProps): number {
  let total = 0;
  for (const line of order.lines) {
    const kg = resolveProductSanLuongPlasticKg(
      order,
      line.productCode,
      line.productName,
      props
    );
    if (kg != null && kg > 0) total += kg;
  }
  return total > 0 ? Math.round(total * 10000) / 10000 : 0;
}

/** TL màng thành phẩm theo lệnh (máy cách nhiệt + cân tự động). */
function resolveOrderSanLuongFilmKg(order: BbProductionOrderGroup, props: PrintProps): number {
  if (props.sanLuongSource !== 'can-tu-dong' || !isInsulationMachineReport(props, order)) return 0;
  let scoped = filterCanTuDongRecordsForBoard(props.canTuDongRecords || [], {
    orderShiftBuckets: [{ ngay: order.ngay, shift: order.shift, machine: order.machine }]
  });
  if (scoped.length === 0) {
    scoped = filterCanTuDongRecordsForBoard(props.canTuDongRecords || [], {
      orderShiftBuckets: [{ ngay: order.ngay, shift: order.shift }]
    });
  }
  const filmKg = computeInsulationFilmWeightKg(props.products, scoped);
  return filmKg > 0 ? filmKg : 0;
}

function buildMaterialRows(order: BbProductionOrderGroup, props: PrintProps) {
  const rows = new Map<string, MaterialPrintRow>();
  const orderBomKeys = buildOrderBomMaterialMatchKeys(order, props.products);
  const round4 = (value: number) => Math.round(value * 10000) / 10000;
  const isInOrderBom = (code: string, name: string) =>
    isMaterialInProductBom(code, name, orderBomKeys);
  const ensure = (code: string, name: string, unit = 'kg') => {
    const key = normalizeProductCodeKey(code || name) || `${rows.size}`;
    let row = rows.get(key);
    if (!row) {
      row = {
        key,
        code,
        name: name || code,
        unit: unit || 'kg',
        normPercents: [],
        actualPercent: null,
        actualMixedKg: 0,
        openingKg: 0,
        exportKg: 0,
        exportQty: 0,
        actualQty: 0,
        finishedKg: 0,
        damagedKg: 0,
        closingKg: 0
      };
      rows.set(key, row);
    }
    return row;
  };

  // Seed danh sách NVL / % định mức từ BOM — finishedKg lấy sau từ tab Báo cáo sản lượng.
  // Số lượng thành phẩm (3.2) = Σ (SL sản lượng từng mã SP × định mức thành phần NVL của SP đó).
  for (const productLine of order.lines) {
    const product = findProduct(props.products, productLine.productCode);
    const actualProductQuantity = resolveProductSanLuongQuantity(
      order,
      productLine.productCode,
      productLine.productName,
      props
    );
    for (const item of product?.nplItems || []) {
      const row = ensure(item.code, item.name, item.amountType === 'percent' ? 'kg' : item.unit);
      if (item.amountType === 'percent' && item.percent !== null) row.normPercents.push(item.percent);
      if (item.amountType === 'quantity') {
        const unit = String(item.unit || '').trim();
        const qtyPerSp =
          item.quantity != null && Number.isFinite(item.quantity) && item.quantity > 0
            ? item.quantity
            : null;
        if (
          qtyPerSp != null &&
          actualProductQuantity > 0 &&
          unit &&
          unit !== '-' &&
          !isWarehouseKgUnit(unit)
        ) {
          row.actualQty += qtyPerSp * actualProductQuantity;
        }
      }
    }
  }

  const exportMaterialTotals = buildBbWarehouseExportMaterialTotalsForOrderFromExportTab(
    props.exportGroups || [],
    {
      orderCode: order.orderCode,
      groupKey: order.groupKey,
      ngay: parseProductionOrderFilterDate(order.ngay) || order.ngay,
      shift: order.shift,
      machine: order.machine
    },
    props.exportRows || [],
    props.materials
  );
  for (const entry of exportMaterialTotals) {
    const row = ensure(entry.itemCode, entry.itemName, entry.unit);
    if (entry.quantity > 0) row.exportQty = round4(row.exportQty + entry.quantity);
    if (entry.weightKg > 0) row.exportKg = round4(row.exportKg + entry.weightKg);
  }
  const openingGroups = findOrderGroups(props.dauCaGroups, order);
  const openingLines = openingGroups.flatMap(group => group.lines);
  const tonDauMaps = buildBbMaterialKgMapsFromTabLines(openingLines);
  const nnsTronTonDauKg = lookupNnsTronTonDauKg(tonDauMaps);
  for (const line of openingLines) {
    ensure(line.itemCode, line.itemName, line.unit).openingKg += line.weightKg > 0 ? line.weightKg : 0;
  }
  const closingGroups = findOrderGroups(props.cuoiCaGroups, order);
  const closingLines = closingGroups.flatMap(group => group.lines);
  const closingMaterialLines = closingGroups.flatMap(group => group.materialLines || []);
  const tonCuoiMaps = buildBbMaterialKgMapsFromTabLines(closingLines);
  const nnsTronTonCuoiKg = lookupNnsTronTonDauKg(tonCuoiMaps);
  const damagedGroup = findOrderGroup(props.damagedGroups, order);
  const damagedLines = damagedGroup?.lines || [];
  const groupIsInsulation = isInsulationMachineText(order.machine, props.machineReportLabel);
  const damagedPlasticKg = resolveBbDamagedPlasticLoiHongKg(damagedLines, {
    isInsulationMachine: groupIsInsulation
  });
  const damagedOtherKg = resolveBbDamagedOtherLoiHongKg(damagedLines, {
    isInsulationMachine: groupIsInsulation
  });
  const mixingGroup = findOrderGroup(props.mixingGroups, order);
  for (const line of mixingGroup?.lines || []) {
    const row = ensure(line.materialCode, line.materialName, 'kg');
    if (line.tiLeDinhMucPercent !== null) row.normPercents.push(line.tiLeDinhMucPercent);
    row.actualPercent = line.tiLeThucTeTbPercent;
    row.actualMixedKg += line.totalKlThucTe;
  }
  // Lỗi hỏng nhựa: chỉ SP lỗi, phân bổ theo tab «Báo cáo lỗi hỏng» (mixingLines snapshot).
  if (damagedPlasticKg > 0) {
    for (const line of damagedGroup?.mixingLines || []) {
      if (isExcludedFromDamagedOtherPrintRow({
        code: line.materialCode,
        name: line.materialName,
        unit: line.unit || 'kg'
      })) {
        continue;
      }
      const tiLe = resolveLoiHongMixingTiLePercent(line);
      if (tiLe == null || !Number.isFinite(tiLe) || !(tiLe > 0)) continue;
      ensure(line.materialCode, line.materialName, line.unit || 'kg').damagedKg += round4(
        (damagedPlasticKg * tiLe) / 100
      );
    }
  }

  // NNS-TRON tồn đầu: phân bổ theo tỉ lệ + cộng tồn trực tiếp theo mã (chưa trộn…).
  if (nnsTronTonDauKg > 0) {
    for (const row of rows.values()) {
      if (isNnsTronMaterial(row.code, row.name)) {
        row.openingKg = 0;
        continue;
      }
      const directKg = lookupBbMaterialKgByCodeOrName(tonDauMaps, row.code, row.name);
      const tiLeThucTe = row.actualPercent;
      if (tiLeThucTe !== null && Number.isFinite(tiLeThucTe) && tiLeThucTe > 0) {
        row.openingKg = round4(directKg + nnsTronTonDauKg * (tiLeThucTe / 100));
      } else {
        row.openingKg = round4(directKg);
      }
    }
  }

  // TL cuối ca ← tab «Dữ liệu trong báo cáo kiểm tồn cuối ca» / Báo cáo cuối ca.
  // Ưu tiên materialLines (đã phân bổ NNS-TRON × tỉ lệ ĐM giống UI tab).
  if (closingMaterialLines.length > 0) {
    for (const row of rows.values()) {
      row.closingKg = 0;
    }
    for (const line of closingMaterialLines) {
      const kg = line.tonDauWeightKg;
      if (!(kg > 0)) continue;
      ensure(line.itemCode, line.itemName, line.unit || 'kg').closingKg += kg;
    }
  } else {
    for (const row of rows.values()) {
      row.closingKg = lookupBbMaterialKgByCodeOrName(tonCuoiMaps, row.code, row.name);
    }
    for (const line of closingLines) {
      const row = ensure(line.itemCode, line.itemName, line.unit);
      row.closingKg = lookupBbMaterialKgByCodeOrName(tonCuoiMaps, line.itemCode, line.itemName);
    }
    // Báo cáo cuối ca: NNS-TRON × tỉ lệ + tồn trực tiếp theo mã.
    if (nnsTronTonCuoiKg > 0) {
      for (const row of rows.values()) {
        if (isNnsTronMaterial(row.code, row.name)) {
          row.closingKg = 0;
          continue;
        }
        const directKg = lookupBbMaterialKgByCodeOrName(tonCuoiMaps, row.code, row.name);
        const fromActual =
          row.actualPercent !== null && Number.isFinite(row.actualPercent) && row.actualPercent > 0
            ? row.actualPercent
            : null;
        const fromNorm =
          row.normPercents.length > 0
            ? row.normPercents.reduce((sum, value) => sum + value, 0) / row.normPercents.length
            : null;
        const tiLe = fromActual ?? fromNorm;
        if (tiLe !== null && Number.isFinite(tiLe) && tiLe > 0) {
          row.closingKg = round4(directKg + nnsTronTonCuoiKg * (tiLe / 100));
        } else {
          row.closingKg = round4(directKg);
        }
      }
    }
  }

  // Cột «Trọng lượng vật tư nhập thành phẩm»:
  // Chỉ lấy actualWeightKg từ Báo cáo sản lượng theo mã NVL — không nhân ĐM / catalog.
  for (const row of rows.values()) {
    row.finishedKg = 0;
  }

  const sanLuongGroupForOrder =
    (props.sanLuongGroups || []).find(
      g =>
        g.orderCode === order.orderCode &&
        g.ngay === order.ngay &&
        (g.shift === order.shift || g.shiftLabel === order.shiftLabel) &&
        (!order.machine || !g.machine || machinesMatchForConversion(order.machine, g.machine))
    ) ||
    (props.sanLuongGroups || []).find(
      g =>
        g.orderCode === order.orderCode &&
        (!order.machine || !g.machine || machinesMatchForConversion(order.machine, g.machine))
    );

  if (sanLuongGroupForOrder) {
    const totals = Array.isArray(sanLuongGroupForOrder.nvlTotals)
      ? sanLuongGroupForOrder.nvlTotals
      : [];
    if (totals.length > 0) {
      for (const total of totals) {
        if (total.amountType === 'percent') continue;
        const weight = total.actualWeightKg > 0 ? total.actualWeightKg : 0;
        if (!(weight > 0)) continue;
        const unit = String(total.unit || '').trim() || 'Cái';
        const row = ensure(total.itemCode, total.itemName, unit);
        if (isPlasticMaterialPrintRow(row)) continue;
        row.finishedKg = round4(row.finishedKg + weight);
      }
    } else {
      const seenSanLuongProductKeys = new Set<string>();
      for (const productGroup of sanLuongGroupForOrder.productGroups || []) {
        const spKey =
          normalizeProductCodeKey(productGroup.productCode) ||
          normalizeProductCodeKey(productGroup.productName) ||
          productGroup.key;
        if (spKey && seenSanLuongProductKeys.has(spKey)) continue;
        if (spKey) seenSanLuongProductKeys.add(spKey);
        for (const line of productGroup.lines || []) {
          if (line.amountType === 'percent') continue;
          const weight = line.actualWeightKg > 0 ? line.actualWeightKg : 0;
          if (!(weight > 0)) continue;
          const unit = String(line.unit || '').trim() || 'Cái';
          const row = ensure(line.itemCode, line.itemName, unit);
          if (isPlasticMaterialPrintRow(row)) continue;
          row.finishedKg = round4(row.finishedKg + weight);
        }
      }
    }
  }

  // Số lượng thành phẩm 3.2 (SL SP × ĐM) — không đụng finishedKg.
  for (const row of rows.values()) {
    if (!isPlasticMaterialPrintRow(row)) row.actualQty = 0;
  }
  for (const productLine of order.lines) {
    const product = findProduct(props.products, productLine.productCode);
    const sl = resolveProductSanLuongQuantity(
      order,
      productLine.productCode,
      productLine.productName,
      props
    );
    if (!(sl > 0)) continue;
    for (const item of product?.nplItems || []) {
      if (item.amountType !== 'quantity') continue;
      const qtyPerSp =
        item.quantity != null && Number.isFinite(item.quantity) && item.quantity > 0
          ? item.quantity
          : null;
      if (qtyPerSp == null) continue;
      const unit = String(item.unit || '').trim();
      const row = ensure(item.code, item.name, unit || 'Cái');
      if (isPlasticMaterialPrintRow(row)) continue;
      if (unit && unit !== '-' && !isWarehouseKgUnit(unit)) {
        row.actualQty = round4(row.actualQty + qtyPerSp * sl);
      }
    }
  }

  // Lỗi hỏng NVL khác: máy cách nhiệt = rác màng; máy khác = SP rác trừ rác màng.
  // Không phân bổ vào túi / lõi / tem.
  if (damagedOtherKg > 0) {
    const candidates = [...rows.values()].filter(row => {
      if (isPlasticMaterialPrintRow(row)) return false;
      if (isExcludedFromDamagedOtherPrintRow(row)) return false;
      return true;
    });
    const filmOnly = groupIsInsulation
      ? candidates.filter(row => isFilmMaterialPrintRow(row))
      : [];
    const otherRows = filmOnly.length > 0 ? filmOnly : candidates;
    const shareWeights = otherRows.map(row => Math.max(row.finishedKg, row.exportKg, 0));
    const allocated = allocateBbKgByWeightShare(
      damagedOtherKg,
      shareWeights.map(weightKg => ({ weightKg }))
    );
    otherRows.forEach((row, index) => {
      const kg = allocated[index];
      if (kg != null && kg > 0) row.damagedKg += round4(kg);
    });
  }

  const materialsCatalogForUnit = props.materials.map(mapMaterialToWeightCatalogItem);
  const result = [...rows.values()]
    .filter(row => {
      if (
        isNnsTronMaterial(row.code, row.name) &&
        (nnsTronTonDauKg > 0 || nnsTronTonCuoiKg > 0 || closingMaterialLines.length > 0)
      ) {
        return false;
      }
      if (isInOrderBom(row.code, row.name)) return true;
      // Giữ tồn đầu/cuối ca thực tế (quét máy) và NVL đã xuất kho thực tế, bỏ mã đã gỡ khỏi BOM.
      return row.openingKg > 0 || row.closingKg > 0 || row.exportKg > 0 || row.finishedKg > 0;
    })
    .map(row => ({
      ...row,
      unit: resolvePrintMaterialUnit(row.code, row.name, row.unit, materialsCatalogForUnit)
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'vi'));

  return result;
}

function BbMachineOrderPrintSheet({
  order,
  props
}: {
  order: BbProductionOrderGroup;
  props: PrintProps;
}) {
  const inbound = findOrderGroup(props.inboundRows, order);
  const evaluation = findOrderGroup(props.danhGiaGroups, order);
  const damaged = findOrderGroup(props.damagedGroups, order);
  const hangLoiKg = resolveBbDamagedPlasticLoiHongKg(damaged?.lines || [], {
    isInsulationMachine: isInsulationMachineText(order.machine, props.machineReportLabel)
  });
  const hangLoiOtherKg = resolveBbDamagedOtherLoiHongKg(damaged?.lines || [], {
    isInsulationMachine: isInsulationMachineText(order.machine, props.machineReportLabel)
  });
  const ghiChu = (props.noteByOrder?.[order.groupKey] || '').trim();
  /** Mục 3: chỉ lấy từ tab tiêu hao (`thucDungGroups`) — không gọi buildMaterialRows. */
  const thucDungGroup =
    findOrderGroup(props.thucDungGroups || [], order) ||
    (props.thucDungGroups || []).find(g => g.orderCode === order.orderCode);
  const materialRowsFromTab = (thucDungGroup?.lines || []).map(line => ({
    key: line.key,
    code: line.materialCode,
    name: line.materialName,
    unit: line.unit || 'kg',
    normPercents:
      line.tiLeDinhMucPercent != null && Number.isFinite(line.tiLeDinhMucPercent)
        ? [line.tiLeDinhMucPercent]
        : [],
    actualPercent: line.tiLeThucTeTbPercent,
    actualMixedKg: line.mixingShiftMaterialKg ?? 0,
    openingKg: line.tonDauKg,
    exportKg: line.xuatTrongCaKg,
    exportQty: line.exportQty ?? 0,
    actualQty: line.finishedQty ?? 0,
    finishedKg: line.klThucTeKg,
    damagedKg: line.loiHongKg,
    openingQty: line.tonDauQty ?? 0,
    closingQty: line.tonCuoiQty ?? 0,
    cutLoiKg: line.cutLoiKg ?? 0,
    cutLoiQty: line.cutLoiQty ?? 0,
    cutLoiDetails: line.cutLoiDetails ?? [],
    cutLoiUnallocated: line.cutLoiUnallocated ?? null,
    damagedQty: line.loiHongQty ?? 0,
    usageQty: resolveBbThucDungUsageQty(line),
    varianceQty: resolveBbThucDungChenhLechQty(line),
    closingKg: line.tonCuoiKg,
    actualUsedKg: line.weightKg,
    finishedAndDamagedKg: line.klThucTePlusLoiKg,
    /** Luôn = xuất thực dùng − nhập TP − lỗi (khớp 2 cột bên trái). */
    varianceKg: resolveBbTieuHaoChenhLechKg(line),
    isPlastic: isBbTieuHaoPlasticRow(line)
  }));
  const sortByUnitThenName = (
    a: (typeof materialRowsFromTab)[number],
    b: (typeof materialRowsFromTab)[number]
  ) => {
    const unitA = String(a.unit || 'kg').trim();
    const unitB = String(b.unit || 'kg').trim();
    const unitCmp = unitA.localeCompare(unitB, 'vi', { sensitivity: 'base' });
    if (unitCmp !== 0) return unitCmp;
    const nameCmp = String(a.name || '').localeCompare(String(b.name || ''), 'vi');
    if (nameCmp !== 0) return nameCmp;
    return String(a.code || '').localeCompare(String(b.code || ''), 'vi');
  };
  const plasticMaterialRows = materialRowsFromTab.filter(row => row.isPlastic).sort(sortByUnitThenName);
  const otherMaterialRows = materialRowsFromTab.filter(row => !row.isPlastic).sort(sortByUnitThenName);
  const sumFromTab = (rows: typeof materialRowsFromTab) => {
    const totals = {
      openingKg: 0,
      exportKg: 0,
      finishedKg: 0,
      damagedKg: 0,
      closingKg: 0,
      actualUsedKg: 0,
      finishedAndDamagedKg: 0,
      varianceKg: 0
    };
    for (const row of rows) {
      totals.openingKg += row.openingKg;
      totals.exportKg += row.exportKg;
      totals.finishedKg += row.finishedKg;
      totals.damagedKg += row.damagedKg;
      totals.closingKg += row.closingKg;
      totals.actualUsedKg += row.actualUsedKg;
      totals.finishedAndDamagedKg += row.finishedAndDamagedKg;
      totals.varianceKg += row.varianceKg;
    }
    return totals;
  };
  /** Mục 3.1/3.2: Tổng Nhập TP / lỗi = Σ dòng tab tiêu hao (Báo cáo sản lượng). */
  const plasticMaterialTotals = sumFromTab(plasticMaterialRows);
  const otherMaterialTotals = sumFromTab(otherMaterialRows);
  const tongNhuaThanhPhamTuTieuHaoKg = plasticMaterialTotals.finishedKg;
  const useCanTuDong = props.sanLuongSource === 'can-tu-dong';
  const qtyDigits = useCanTuDong ? 0 : 2;
  const editableLyDo = Boolean(props.editableLyDo && props.onLyDoChange);
  const editableNote = Boolean(props.editableNote && props.onNoteChange);
  const showInsulationWeightCols = isInsulationMachineReport(props, order);
  const mapLineToProductRow = (line: {
    key: string;
    productCode: string;
    productName: string;
    unit: string;
    quantity: number;
    normKgPerUnit?: number | null;
    totalNormKg?: number | null;
    actualQuantity: number;
    actualWeightKg?: number | null;
    actualPlasticWeightKg?: number | null;
    actualFilmWeightKg?: number | null;
  }) => {
    // Mục 2: ưu tiên Báo cáo sản lượng → dòng lệnh đã enrich → Cân AI / nghiệm thu.
    const sanLuongPg = findSanLuongProductGroup(
      order,
      line.productCode,
      line.productName,
      props.sanLuongGroups || []
    );
    const fromSanLuongQty = sanLuongPg && sanLuongPg.quantity > 0 ? sanLuongPg.quantity : 0;
    const fromLineQty = line.actualQuantity > 0 ? line.actualQuantity : 0;
    const resolvedQty = resolveProductSanLuongQuantity(
      order,
      line.productCode,
      line.productName,
      props
    );
    const actualQuantity = fromSanLuongQty || fromLineQty || (resolvedQty > 0 ? resolvedQty : 0);

    const fromSanLuongWeight =
      sanLuongPg && sanLuongPg.weightKg > 0 ? sanLuongPg.weightKg : null;
    const fromLineWeight =
      line.actualWeightKg != null && line.actualWeightKg > 0 ? line.actualWeightKg : null;

    const actualPlasticWeight =
      line.actualPlasticWeightKg != null && line.actualPlasticWeightKg > 0
        ? line.actualPlasticWeightKg
        : resolveProductSanLuongPlasticKg(order, line.productCode, line.productName, props);
    const actualFilmWeight = showInsulationWeightCols
      ? line.actualFilmWeightKg != null && line.actualFilmWeightKg > 0
        ? line.actualFilmWeightKg
        : resolveProductSanLuongFilmKg(order, line.productCode, line.productName, props)
      : 0;
    // «Trọng lượng thực tế» = trọng lượng SP (Σ Cân sản phẩm), không lấy Nhựa TT.
    const rollWeight = resolveProductSanLuongRollKg(
      order,
      line.productCode,
      line.productName,
      props
    );
    const actualWeight =
      rollWeight ??
      (fromLineWeight != null && fromLineWeight > 0 && props.sanLuongSource !== 'can-tu-dong'
        ? fromLineWeight
        : null) ??
      (fromSanLuongWeight != null &&
      fromSanLuongWeight > 0 &&
      props.sanLuongSource !== 'can-tu-dong'
        ? fromSanLuongWeight
        : null);

    // Trọng lượng theo ĐM = ĐM (kg/ĐVT) × số lượng đạt.
    const catalog =
      findCatalogProduct(props.products, line.productCode, line.productName) ||
      findProduct(props.products, line.productCode);
    const normPerUnit =
      line.normKgPerUnit != null && line.normKgPerUnit > 0
        ? line.normKgPerUnit
        : line.quantity > 0 && line.totalNormKg != null && line.totalNormKg > 0
          ? line.totalNormKg / line.quantity
          : sanLuongPg?.normKgPerUnit != null && sanLuongPg.normKgPerUnit > 0
            ? sanLuongPg.normKgPerUnit
            : parsePositiveKg(catalog?.totalWeight);
    const dmWeight =
      normPerUnit != null && normPerUnit > 0 && actualQuantity > 0
        ? Math.round(normPerUnit * actualQuantity * 10000) / 10000
        : null;

    return {
      ...line,
      actualQuantity,
      actualWeight,
      actualPlasticWeight,
      actualFilmWeight,
      dmWeight
    };
  };

  const productRows = [
    ...order.lines.map(mapLineToProductRow),
    // SP có trên Báo cáo sản lượng / Cân AI (vd. MN-BB309) nhưng không có trên lệnh SX.
    ...collectExtraSanLuongProductLines(order, props).map(mapLineToProductRow)
  ];
  // SL NVL = số thành phẩm thực tế × định lượng NVL cho một thành phẩm.
  const finishedProductQuantityDetailForMaterial = (code: string, name: string) => {
    const materialKey = normalizeWarehouseCodeKey(code || name);
    const parts: string[] = [];
    let total = 0;
    for (const productRow of productRows) {
      const product = findProduct(props.products, productRow.productCode);
      const productionGroup = findSanLuongProductGroup(
        order, productRow.productCode, productRow.productName, props.sanLuongGroups || []
      );
      const catalogRate = (product?.nplItems || []).reduce((subTotal, item) => {
        if (item.amountType !== 'quantity' ||
            normalizeWarehouseCodeKey(item.code || item.name) !== materialKey) return subTotal;
        const rate = item.quantity != null && Number.isFinite(item.quantity) && item.quantity > 0
          ? item.quantity : 0;
        return subTotal + rate;
      }, 0);
      const snapshotRate = (productionGroup?.lines || []).reduce((subTotal, item) => {
        if (item.amountType !== 'quantity' ||
            normalizeWarehouseCodeKey(item.itemCode || item.itemName) !== materialKey) return subTotal;
        const rate = item.dinhMucRate != null && item.dinhMucRate > 0
          ? item.dinhMucRate
          : productionGroup && productionGroup.quantity > 0 && item.quantity != null && item.quantity > 0
            ? item.quantity / productionGroup.quantity : 0;
        return subTotal + rate;
      }, 0);
      const rate = catalogRate > 0 ? catalogRate : snapshotRate;
      const actual = Math.max(0, productRow.actualQuantity);
      if (rate > 0 && actual > 0) {
        const itemVal = actual * rate;
        total += itemVal;
        parts.push(`${productRow.productCode || 'SP'}: ${actual} × ${rate} = ${printNumber(itemVal, 2)}`);
      }
    }
    return {
      quantity: total,
      formula: parts.length > 0 ? parts.join(' + ') : 'SL SP × ĐM = 0'
    };
  };
  const finishedProductQuantityForMaterial = (code: string, name: string) => {
    return finishedProductQuantityDetailForMaterial(code, name).quantity;
  };
  const requiredQtyTotal = productRows.reduce((sum, row) => sum + row.quantity, 0);
  const dmWeightTotal = productRows.reduce((sum, row) => sum + (row.dmWeight || 0), 0);
  const lineActualQtyTotal = productRows.reduce((sum, row) => sum + row.actualQuantity, 0);
  const lineActualWeightTotal = productRows.reduce((sum, row) => sum + (row.actualWeight || 0), 0);
  // Cân tự động: tổng = mọi lần cân ngày/ca/máy lệnh (cùng thẻ SỐ SP / TL nhựa khi 1 lệnh khớp bộ lọc).
  // Chỉ dùng tổng cân khi > 0 — nếu = 0 (không có phiếu cân / không khớp) thì lấy Σ dòng «Số lượng đạt».
  const orderCanTuDongTotals = useCanTuDong
    ? canTuDongActualForOrder(order, props.canTuDongRecords || [])
    : null;
  const canTuDongQty =
    orderCanTuDongTotals != null &&
    Number.isFinite(orderCanTuDongTotals.quantity) &&
    orderCanTuDongTotals.quantity > 0
      ? orderCanTuDongTotals.quantity
      : null;
  // Tổng SL đạt: ưu tiên Σ dòng (đã lấy từ Báo cáo sản lượng / Cân AI theo từng SP).
  const actualQtyTotal =
    lineActualQtyTotal > 0
      ? lineActualQtyTotal
      : useCanTuDong
        ? canTuDongQty ?? 0
        : canTuDongQty ?? (inbound?.acceptedRolls || 0);
  const tongNhuaThanhPhamCatalogKg = resolveOrderSanLuongPlasticKg(order, props);
  const tongMangThanhPhamKg = resolveOrderSanLuongFilmKg(order, props);
  const tongCuonThanhPhamKg = resolveOrderSanLuongRollKg(order, props);
  const lineActualPlasticTotal = productRows.reduce(
    (sum, row) => sum + (row.actualPlasticWeight || 0),
    0
  );
  const lineActualFilmTotal = productRows.reduce((sum, row) => sum + (row.actualFilmWeight || 0), 0);
  /** Phần nhựa: cùng nguồn mục 3.1 (Σ Nhập TP tiêu hao) → catalog × SL → Σ dòng SP. */
  const tongNhuaThanhPhamKg =
    tongNhuaThanhPhamTuTieuHaoKg > 0
      ? tongNhuaThanhPhamTuTieuHaoKg
      : tongNhuaThanhPhamCatalogKg > 0
        ? tongNhuaThanhPhamCatalogKg
        : lineActualPlasticTotal;
  /** Mục 4 vẫn dùng nhựa thành phẩm; mục 2 «Trọng lượng thực tế» = TL SP (Cân SP). */
  const actualWeightTotal = tongNhuaThanhPhamKg;
  const productActualWeightTotal =
    lineActualWeightTotal > 0
      ? lineActualWeightTotal
      : tongCuonThanhPhamKg > 0
        ? tongCuonThanhPhamKg
        : 0;
  /** Tỉ lệ TL cân TT / ĐM — tổng mục 2 (không dùng SL đạt/KH). */
  const weightTtPerDmRatioPercent =
    dmWeightTotal > 0 && productActualWeightTotal > 0
      ? (productActualWeightTotal / dmWeightTotal) * 100
      : null;
  const productPlasticWeightTotal = tongNhuaThanhPhamKg;
  const productFilmWeightTotal = tongMangThanhPhamKg > 0 ? tongMangThanhPhamKg : lineActualFilmTotal;
  /** 4.1 dòng 1–2: Hàng lỗi / Thành phẩm = tổng 2 dòng hao hụt nhựa + màng. */
  const hangLoiTongKg = (hangLoiKg > 0 ? hangLoiKg : 0) + (hangLoiOtherKg > 0 ? hangLoiOtherKg : 0);
  const thanhPhamTongKg =
    (actualWeightTotal > 0 ? actualWeightTotal : 0) + (tongMangThanhPhamKg > 0 ? tongMangThanhPhamKg : 0);
  const tiLeLoiHongTrenThanhPhamVaLoi = computePercentRatio(
    hangLoiTongKg,
    thanhPhamTongKg + hangLoiTongKg
  );
  const tiLeLoiHongTrenThanhPham = computePercentRatio(hangLoiTongKg, thanhPhamTongKg);
  /** 4.1 dòng 3–4: tỉ lệ hao hụt thực tế = Hàng lỗi ÷ Thành phẩm (cùng cột trên dòng đó). */
  const tiLeHaoHutNhuaThucTe = computePercentRatio(
    hangLoiKg > 0 ? hangLoiKg : 0,
    actualWeightTotal > 0 ? actualWeightTotal : 0
  );
  const tiLeHaoHutMangThucTe = computePercentRatio(
    hangLoiOtherKg > 0 ? hangLoiOtherKg : 0,
    tongMangThanhPhamKg > 0 ? tongMangThanhPhamKg : 0
  );
  /**
   * 4.1 «Dữ liệu định mức» · Hao hụt nhựa = «Tổng nhựa thành phẩm»
   * (không lấy Trọng lượng nhựa + phụ gia × SL).
   */
  const duLieuDinhMucLenhTongKg = order.lines.reduce((sum, line) => {
    const kg = line.totalNormKg;
    return sum + (kg != null && Number.isFinite(kg) && kg > 0 ? kg : 0);
  }, 0);
  const duLieuDinhMucTongKg =
    order.totalNormKg > 0 ? order.totalNormKg : duLieuDinhMucLenhTongKg;

  const duLieuDinhMucNhuaKg = tongNhuaThanhPhamKg;

  const chenhLechXuatNhapNhuaKg = plasticMaterialTotals.varianceKg;
  const tiLeChenhLechNhua = computePercentRatio(chenhLechXuatNhapNhuaKg, duLieuDinhMucNhuaKg);
  const filmMaterialTotals = sumFromTab(materialRowsFromTab.filter(isFilmMaterialPrintRow));
  const duLieuDinhMucMangKg = filmMaterialTotals.finishedKg;
  const chenhLechXuatNhapMangKg = filmMaterialTotals.varianceKg;
  const tiLeChenhLechMang = computePercentRatio(chenhLechXuatNhapMangKg, duLieuDinhMucMangKg);
  const chenhLechXuatNhapTongKg = chenhLechXuatNhapNhuaKg;
  const tiLeChenhLechTong = computePercentRatio(chenhLechXuatNhapTongKg, duLieuDinhMucTongKg);

  return (
    <div className="production-order-print-sheet shift-summary-print-sheet bb-machine-report-print-sheet">
      <div className="production-order-print-doc shift-summary-print-doc bb-machine-report-print-doc">
        <header className="production-order-print-letterhead">
          <img src={vietNhatLogoUrl} alt={PRINT_COMPANY_NAME} className="production-order-print-logo" />
          <div className="production-order-print-company">
            <p className="production-order-print-company-name">{PRINT_COMPANY_NAME}</p>
          </div>
          <span className="bb-machine-report-print-header-spacer" aria-hidden="true" />
        </header>

        <h1 className="production-order-print-title">BÁO CÁO KẾT QUẢ THEO TỪNG LỆNH SẢN XUẤT</h1>
        <p className="bb-machine-report-print-subtitle">(Báo cáo tổng hợp {props.machineReportLabel || 'máy BB'})</p>

        <section className="shift-summary-print-section">
          <h2 className="production-order-print-section-title">1. THÔNG TIN CHUNG</h2>
          <p className="bb-machine-report-print-info-note">
            ( Mỗi lệnh sản xuất tương ứng với 1 ca làm việc và 1 máy sản xuất )
          </p>
          <table className="shift-summary-print-table bb-machine-report-print-info">
            <tbody>
              <tr>
                <th>Số Lệnh</th>
                <td>{order.orderCode || '-'}</td>
                <th>CN Chính máy</th>
                <td>{order.staffMain || '-'}</td>
                <td className="bb-machine-report-print-info-shift">{order.shift || order.shiftLabel || '-'}</td>
              </tr>
              <tr>
                <th>Ngày làm việc</th>
                <td>{formatDate(order.ngay)}</td>
                <th>CN Phụ máy</th>
                <td>{order.staffAssistant || '-'}</td>
                <td className="bb-machine-report-print-info-shift">{order.shift || order.shiftLabel || '-'}</td>
              </tr>
              <tr>
                <th>Máy sản xuất</th>
                <td>{order.machine || '-'}</td>
                <th>CN Hỗ trợ/ học việc</th>
                <td>{order.staffSupport || '-'}</td>
                <td className="bb-machine-report-print-info-shift">{order.shift || order.shiftLabel || '-'}</td>
              </tr>
            </tbody>
          </table>
        </section>

        <section className="shift-summary-print-section">
          <h2 className="production-order-print-section-title">2. BÁO CÁO THÀNH PHẨM ĐẠT NHẬP KHO</h2>
          <table className={`shift-summary-print-table shift-summary-print-table-wide bb-machine-report-print-product-table bb-finished-goods-print-table${showInsulationWeightCols ? ' bb-finished-goods-print-table-insulation' : ''}`}>
            <colgroup>
              <col className="bb-fg-col-stt" />
              <col className="bb-fg-col-code" />
              <col className="bb-fg-col-name" />
              <col className="bb-fg-col-unit" />
              <col className="bb-fg-col-qty-req" />
              <col className="bb-fg-col-qty-ok" />
              <col className="bb-fg-col-w-req" />
              <col className="bb-fg-col-w-actual" />
              {showInsulationWeightCols ? (
                <>
                  <col className="bb-fg-col-w-plastic" />
                  <col className="bb-fg-col-w-film" />
                </>
              ) : null}
              <col className="bb-fg-col-ratio" />
              <col className="bb-fg-col-lydo" />
            </colgroup>
            <thead>
              <tr>
                <th className="bb-machine-report-print-stt">STT</th>
                <th>Mã sản phẩm</th>
                <th>Tên sản phẩm</th>
                <th>ĐVT</th>
                <th>Số lượng yêu cầu</th>
                <th>Số lượng đạt</th>
                <th title="Trọng lượng định mức (kg/ĐVT) × số lượng đạt">
                  Trọng<br />lượng đạt<br />theo ĐM
                </th>
                <th title="Trọng lượng SP = Σ Cân sản phẩm (không lấy Nhựa TT)">
                  Trọng lượng<br />thực tế
                </th>
                {showInsulationWeightCols ? (
                  <>
                    <th title="Trọng lượng nhựa = Cân SP − lõi − bì − màng">
                      Trọng lượng nhựa<br />thực tế
                    </th>
                    <th
                      className="bb-fg-film"
                      title="Trọng lượng màng = trọng lượng màng trong BOM × 2 × số lượng"
                    >
                      TL màng
                    </th>
                  </>
                ) : null}
                <th
                  className="bb-fg-ratio"
                  title="Tỉ lệ trọng lượng cân thực tế (AI) / trọng lượng đạt theo ĐM"
                >
                  {showInsulationWeightCols ? (
                    'Tỉ lệ'
                  ) : (
                    <>
                      Tỉ lệ TL cân
                      <br />
                      TT / ĐM
                    </>
                  )}
                </th>
                <th>Lý do sản phát sinh thêm hoặc không đạt kế hoạch</th>
              </tr>
            </thead>
            <tbody>
              {productRows.map((row, index) => {
                const ratio =
                  row.dmWeight != null &&
                  row.dmWeight > 0 &&
                  row.actualWeight != null &&
                  row.actualWeight > 0
                    ? (row.actualWeight / row.dmWeight) * 100
                    : null;
                const lineLyDoKey = printLyDoLineKey(order.groupKey, row.key);
                const lineLyDo = props.lyDoByLine?.[lineLyDoKey] ?? '';
                return (
                  <tr key={row.key}>
                    <td className="shift-summary-print-center bb-machine-report-print-stt">{index + 1}</td>
                    <td className="bb-machine-report-print-product-code">{row.productCode || ''}</td>
                    <td>{row.productName || ''}</td>
                    <td className="shift-summary-print-center">{row.unit || ''}</td>
                    <td className="shift-summary-print-num">{printNumber(row.quantity, 2)}</td>
                    <td className="shift-summary-print-num">{printNumber(row.actualQuantity, qtyDigits)}</td>
                    <td className="shift-summary-print-num">{printNumber(row.dmWeight, 2)}</td>
                    <td className="shift-summary-print-num">{printNumber(row.actualWeight, 2)}</td>
                    {showInsulationWeightCols ? (
                      <>
                        <td className="shift-summary-print-num">
                          {printNumber(row.actualPlasticWeight, 2)}
                        </td>
                        <td className="shift-summary-print-num bb-fg-film">
                          {printNumber(row.actualFilmWeight > 0 ? row.actualFilmWeight : null, 2)}
                        </td>
                      </>
                    ) : null}
                    <td className="shift-summary-print-center bb-fg-ratio">
                      {ratio === null || !Number.isFinite(ratio)
                        ? ''
                        : `${formatNumber(ratio, 2)}%`}
                    </td>
                    <td className="bb-machine-report-print-ly-do">
                      {editableLyDo ? (
                        <DeferredPrintTextField
                          fieldKey={lineLyDoKey}
                          draftStore={bbPrintLyDoDraftRef}
                          className="bb-print-ly-do-input"
                          value={lineLyDo}
                          rows={2}
                          placeholder="Gõ lý do dòng này..."
                          aria-label={`Lý do giải trình ${row.productCode || row.productName || ''}`}
                          onCommit={next => props.onLyDoChange?.(lineLyDoKey, next)}
                        />
                      ) : (
                        lineLyDo || ''
                      )}
                    </td>
                  </tr>
                );
              })}
              <tr className="shift-summary-print-total-row">
                <td
                  colSpan={4}
                  className="shift-summary-print-center shift-summary-print-total-label bb-finished-goods-print-total-label"
                >
                  Tổng
                </td>
                <td className="shift-summary-print-num">{printNumber(requiredQtyTotal, 2)}</td>
                <td className="shift-summary-print-num">{printNumber(actualQtyTotal, qtyDigits)}</td>
                <td className="shift-summary-print-num">{printNumber(dmWeightTotal, 2)}</td>
                <td className="shift-summary-print-num">
                  {printNumber(productActualWeightTotal, 2)}
                </td>
                {showInsulationWeightCols ? (
                  <>
                    <td className="shift-summary-print-num">
                      {printNumber(productPlasticWeightTotal, 2)}
                    </td>
                    <td className="shift-summary-print-num bb-fg-film">
                      {printNumber(productFilmWeightTotal > 0 ? productFilmWeightTotal : null, 2)}
                    </td>
                  </>
                ) : null}
                <td className="shift-summary-print-center bb-fg-ratio">
                  {weightTtPerDmRatioPercent === null || !Number.isFinite(weightTtPerDmRatioPercent)
                    ? ''
                    : `${formatNumber(weightTtPerDmRatioPercent, 2)}%`}
                </td>
                <td className="bb-machine-report-print-ly-do">&nbsp;</td>
              </tr>
            </tbody>
          </table>
        </section>

        <section className="shift-summary-print-section">
          <h2 className="production-order-print-section-title">3. BÁO CÁO TIÊU HAO NGUYÊN VẬT LIỆU</h2>
          <h3 className="production-order-print-section-subtitle">3.1. NVL nhựa và phụ gia trộn</h3>
          <table className="shift-summary-print-table shift-summary-print-table-wide bb-machine-report-print-material-table">
            <thead>
              <tr>
                <th className="bb-machine-report-print-stt">STT</th>
                <th>Mã NVL</th>
                <th>Tên NVL</th>
                <th>ĐVT</th>
                <th>
                  Tỉ lệ trộn
                  <br />
                  Định mức
                </th>
                <th>
                  Tỉ lệ trộn
                  <br />
                  Thực tế
                </th>
                <th>
                  Trọng lượng
                  <br />
                  tồn đầu ca
                </th>
                <th title="Tab «Dữ liệu xuất kho» · cột Tổng (kg) / trọng lượng xuất — lấy thẳng, không tính lại">
                  Trọng lượng
                  <br />
                  vật tư xuất kho
                </th>
                <th title="Cùng «Trọng lượng thực tế» tab Thành phẩm đạt nhập kho × Tỉ lệ TB thực tế — không fallback">
                  Trọng lượng
                  <br />
                  vật tư nhập
                  <br />
                  thành phẩm
                </th>
                <th title="Tab «Dữ liệu trong báo cáo hàng lỗi hỏng» · Trọng lượng lỗi — lấy thẳng">
                  Trọng lượng
                  <br />
                  vật tư lỗi hỏng
                </th>
                <th title="Tab «Dữ liệu trong báo cáo kiểm tồn cuối ca» — lấy thẳng">
                  Trọng lượng
                  <br />
                  vật tư tồn
                  <br />
                  cuối ca
                </th>
                <th title="Thực tế sử dụng = (Tồn đầu NHUA-TRON + Lấy kho NHUA-TRON + Thực trộn − Tồn cuối NHUA-TRON) × % thực tế">
                  Trọng lượng
                  <br />
                  Thực tế
                  <br />
                  sử dụng
                </th>
                <th>
                  Trọng lượng
                  <br />
                  thành phẩm +
                  <br />
                  Lỗi Hỏng
                  <br />
                  thực tế
                </th>
                <th title="Chênh lệch = Tồn đầu + Xuất kho − Tồn cuối − Nhập thành phẩm − Lỗi hỏng">
                  Chênh lệch
                  <br />
                  (Xuất − Nhập)
                  <br />
                  (Kg)
                </th>
              </tr>
            </thead>
            <tbody>
              {plasticMaterialRows.length === 0 ? (
                <tr>
                  <td colSpan={14} className="shift-summary-print-center">
                    Không có dữ liệu NVL.
                  </td>
                </tr>
              ) : (
                plasticMaterialRows.map((row, index) => {
                  const norm =
                    row.normPercents.length > 0
                      ? row.normPercents.reduce((sum, value) => sum + value, 0) /
                        row.normPercents.length
                      : null;
                  return (
                    <tr key={row.key}>
                      <td className="shift-summary-print-center bb-machine-report-print-stt">
                        {index + 1}
                      </td>
                      <td>{row.code || '-'}</td>
                      <td className="bb-machine-report-print-material-name">{row.name || '-'}</td>
                      <td className="shift-summary-print-center">{row.unit || 'kg'}</td>
                      <td className="shift-summary-print-num">{printPercent(norm)}</td>
                      <td className="shift-summary-print-num">{printPercent(row.actualPercent)}</td>
                      <td className="shift-summary-print-num">{printNumber(row.openingKg, 2)}</td>
                      <td className="shift-summary-print-num">{printNumber(row.exportKg, 2)}</td>
                      <td className="shift-summary-print-num">{printNumber(row.finishedKg, 2)}</td>
                      <td className="shift-summary-print-num">{printNumber(row.damagedKg, 2)}</td>
                      <td className="shift-summary-print-num">{printNumber(row.closingKg, 2)}</td>
                      <td className="shift-summary-print-num">{printNumber(row.actualUsedKg, 2)}</td>
                      <td className="shift-summary-print-num">
                        {printNumber(row.finishedAndDamagedKg, 2)}
                      </td>
                      <td className="shift-summary-print-num">{printNumber(row.varianceKg, 2)}</td>
                    </tr>
                  );
                })
              )}
              {renderMaterialPrintTotalRow('Tổng nhựa', plasticMaterialTotals)}
            </tbody>
          </table>

          <h3 className="production-order-print-section-subtitle">3.2. NVL khác</h3>
          <table className="shift-summary-print-table shift-summary-print-table-wide bb-machine-report-print-material-table bb-machine-report-print-material-table-other">
            <thead>
              <tr>
                <th className="bb-machine-report-print-stt">STT</th>
                <th>Mã NVL</th>
                <th>Tên NVL</th>
                <th>ĐVT</th>
                <th title="SL vật tư trong TP = Σ (SL sản lượng SP × Định mức NVL/SP)">
                  SL vật tư
                  <br />
                  trong TP
                  <br />
                  <span style={{ fontSize: '9px', fontWeight: 'normal' }}>(SL SP × ĐM)</span>
                </th>
                <th>
                  Trọng lượng
                  <br />
                  tồn đầu ca
                </th>
                <th title="Tab «Dữ liệu xuất kho» · cột Tổng (kg) / trọng lượng xuất — lấy thẳng, không tính lại">
                  Trọng lượng
                  <br />
                  vật tư xuất kho
                </th>
                <th title="Báo cáo sản lượng · chỉ actualWeightKg — không fallback">
                  Trọng lượng
                  <br />
                  vật tư nhập
                  <br />
                  thành phẩm
                </th>
                <th title="Phiếu cắt lõi · Nguồn tới «Dùng trong ca»: mã nguồn = −khối lượng gốc; mã đích = +khối lượng quy đổi">
                  Trọng lượng
                  <br />
                  cắt lõi
                  <br />
                  dùng trong ca
                </th>
                <th title="Tab «Dữ liệu trong báo cáo kiểm tồn cuối ca» — lấy thẳng">
                  Trọng lượng
                  <br />
                  vật tư tồn
                  <br />
                  cuối ca
                </th>
                <th title="Thực tế sử dụng = Tồn đầu ca + Xuất kho − Tồn cuối ca + Trọng lượng cắt lõi dùng trong ca">
                  Trọng lượng
                  <br />
                  Thực tế
                  <br />
                  sử dụng
                </th>
                <th title="Tab «Dữ liệu trong báo cáo hàng lỗi hỏng» · Trọng lượng lỗi — lấy thẳng">
                  Trọng lượng
                  <br />
                  vật tư lỗi hỏng
                </th>
                <th title="Chênh lệch = Thực tế sử dụng − Nhập thành phẩm − Lỗi hỏng">
                  Chênh lệch
                  <br />
                  (Xuất − Nhập)
                  <br />
                  (Kg)
                </th>
              </tr>
            </thead>
            <tbody>
              {otherMaterialRows.length === 0 ? (
                <tr>
                  <td colSpan={13} className="shift-summary-print-center">
                    Không có dữ liệu NVL.
                  </td>
                </tr>
              ) : (
                otherMaterialRows.map((row, index) => {
                  const soLuongDetail = finishedProductQuantityDetailForMaterial(row.code, row.name);
                  const soLuong = soLuongDetail.quantity;
                  return (
                    <tr key={row.key}>
                      <td className="shift-summary-print-center bb-machine-report-print-stt">
                        {index + 1}
                      </td>
                      <td>{row.code || '-'}</td>
                      <td className="bb-machine-report-print-material-name">{row.name || '-'}</td>
                      <td className="shift-summary-print-center">{row.unit || '-'}</td>
                      <td
                        className="shift-summary-print-num"
                        title={`SL vật tư trong TP = ${soLuongDetail.formula} = ${printNumber(soLuong, 2)}`}
                      >
                        {printNumber(soLuong, 2)}
                      </td>
                      <td className="shift-summary-print-num">
                        {printNumber(row.openingKg, 2)}
                        {row.openingQty ? (
                          <>
                            <br />
                            ( {printNumber(row.openingQty, 2)} )
                          </>
                        ) : null}
                      </td>
                      <td className="shift-summary-print-num">
                        {printNumber(row.exportKg, 2)}
                        {row.exportQty ? (
                          <>
                            <br />
                            ( {printNumber(row.exportQty, 2)} )
                          </>
                        ) : null}
                      </td>
                      <td className="shift-summary-print-num">
                        {printNumber(row.finishedKg, 2)}
                        {row.actualQty ? (
                          <>
                            <br />
                            ( {printNumber(row.actualQty, 2)} )
                          </>
                        ) : null}
                      </td>
                      <td className="shift-summary-print-num">
                        {printNumber(row.cutLoiKg, 2)}
                        {row.cutLoiQty ? (
                          <>
                            <br />
                            ( {printNumber(row.cutLoiQty, 2)} )
                          </>
                        ) : null}
                        {row.cutLoiDetails.length > 0 ? (
                          <span style={{ display: 'block', fontSize: '0.8em', fontWeight: 'normal' }}>
                            {row.cutLoiDetails
                              .map(d => `${d.code} ${d.kg > 0 ? '+' : ''}${printNumber(d.kg, 2)}kg`)
                              .join('; ')}
                          </span>
                        ) : null}
                        {row.cutLoiUnallocated ? (
                          <span style={{ display: 'block', fontSize: '0.8em', fontWeight: 'normal' }}>
                            * chưa phân bổ: {printNumber(row.cutLoiUnallocated.kg, 2)}kg
                            {row.cutLoiUnallocated.qty ? ` (${printNumber(row.cutLoiUnallocated.qty, 2)})` : ''}
                          </span>
                        ) : null}
                      </td>
                      <td className="shift-summary-print-num">
                        {printNumber(row.closingKg, 2)}
                        {row.closingQty ? (
                          <>
                            <br />
                            ( {printNumber(row.closingQty, 2)} )
                          </>
                        ) : null}
                      </td>
                      <td className="shift-summary-print-num">
                        {printNumber(row.actualUsedKg, 2)}
                        {row.usageQty != null &&
                        Number.isFinite(row.usageQty) &&
                        row.usageQty !== 0 ? (
                          <>
                            <br />
                            ( {printNumber(row.usageQty, 2)} )
                          </>
                        ) : null}
                      </td>
                      <td className="shift-summary-print-num">
                        {printNumber(row.damagedKg, 2)}
                        {row.damagedQty != null &&
                        Number.isFinite(row.damagedQty) &&
                        row.damagedQty !== 0 ? (
                          <>
                            <br />
                            ( {printNumber(row.damagedQty, 2)} )
                          </>
                        ) : null}
                      </td>
                      <td className="shift-summary-print-num">
                        {printNumber(row.varianceKg, 2)}
                        {row.varianceQty != null &&
                        Number.isFinite(row.varianceQty) &&
                        row.varianceQty !== 0 ? (
                          <>
                            <br />
                            ( {printNumber(row.varianceQty, 2)} )
                          </>
                        ) : null}
                      </td>
                    </tr>
                  );
                })
              )}
              {renderMaterialPrintTotalRow(
                'Tổng vật tư khác',
                {
                  ...otherMaterialTotals,
                  // Cột «cắt lõi dùng trong ca» nằm chỗ damagedKg trên footer tổng (cùng thứ tự cột).
                  damagedKg: otherMaterialRows.reduce((sum, row) => sum + (row.cutLoiKg || 0), 0),
                  // Cột «lỗi hỏng» nằm chỗ finishedAndDamagedKg trên footer tổng.
                  finishedAndDamagedKg: otherMaterialRows.reduce(
                    (sum, row) => sum + (row.damagedKg || 0),
                    0
                  )
                },
                {
                  includeMixingRatioCols: false,
                  includeQtyCol: true
                }
              )}
            </tbody>
          </table>
        </section>

        <section className="shift-summary-print-section">
          <h2 className="production-order-print-section-title">4. ĐÁNH GIÁ HIỆU QUẢ CA SẢN XUẤT</h2>

          <h3 className="production-order-print-section-subtitle">Báo cáo tổng hợp</h3>
          {(() => {
            const { mixingRows, otherRows } = splitBbDanhGiaSummaryRowsBySection(
              evaluation?.summaryRows
            );
            const { ratioRows, detailRows: mixingDetailRows } =
              splitBbDanhGiaSummaryRowsRatioVsDetail(mixingRows);
            const fmtQty = (value: number | null | undefined) =>
              value != null && Number.isFinite(value) ? printNumber(value, 1) : '—';
            const fmtThucXuatKg = (value: number | null | undefined) =>
              value != null && Number.isFinite(value) ? printNumber(value, 2) : '—';
            const fmtMoneyCell = (value: number | null | undefined) =>
              value != null && Number.isFinite(value) && value !== 0
                ? formatMoney(value, 0)
                : '—';
            const fmtDonGia = (value: number | null | undefined) =>
              value != null && Number.isFinite(value) && value > 0 ? formatMoney(value, 0) : '—';
            const renderRatioSection = (sectionRows: typeof ratioRows) => {
              if (sectionRows.length === 0) return null;
              return (
                <React.Fragment key="ti-le-loi-hong">
                  <h4 className="production-order-print-section-subtitle">Tỉ lệ hàng lỗi hỏng</h4>
                  <table className="shift-summary-print-table bb-machine-report-print-evaluation-ratio-table">
                    <thead>
                      <tr>
                        <th>Chỉ số</th>
                        <th
                          className="shift-summary-print-num"
                          title="Tử số tỉ lệ: trọng lượng hàng lỗi (hoặc màng lỗi)"
                        >
                          Trọng lượng lỗi
                        </th>
                        <th
                          className="shift-summary-print-num"
                          title="Mẫu số thành phẩm: nhựa TP + màng TP (dòng màng: chỉ màng)"
                        >
                          Trọng lượng thành phẩm
                        </th>
                        <th className="shift-summary-print-num">Tỉ lệ hao hụt Định mức</th>
                        <th className="shift-summary-print-num">Tỉ lệ hao hụt thực tế</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sectionRows.map((row, index) => (
                        <tr key={`ratio|${row.id}|${index}`}>
                          <td>{row.label}</td>
                          <td className="shift-summary-print-num">
                            {printNumber(row.trongLuongLoiKg, 2)}
                          </td>
                          <td className="shift-summary-print-num">
                            {printNumber(row.trongLuongThanhPhamKg, 2)}
                          </td>
                          <td className="shift-summary-print-num">
                            {printPercent(row.tiLeHaoHutDinhMucPercent)}
                          </td>
                          <td className="shift-summary-print-num">
                            {printPercent(row.tiLeHaoHutThucTe)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </React.Fragment>
              );
            };
            const renderSummarySection = (
              title: string,
              sectionRows: typeof mixingRows
            ) => (
              <React.Fragment key={title}>
                <h4 className="production-order-print-section-subtitle">{title}</h4>
                <table className="shift-summary-print-table bb-machine-report-print-evaluation-table bb-machine-report-print-evaluation-summary-table">
                  <colgroup>
                    <col className="bb-eval-sum-col-stt" />
                    <col className="bb-eval-sum-col-label" />
                    <col className="bb-eval-sum-col-num" />
                    <col className="bb-eval-sum-col-num" />
                    <col className="bb-eval-sum-col-num" />
                    <col className="bb-eval-sum-col-num" />
                    <col className="bb-eval-sum-col-money" />
                    <col className="bb-eval-sum-col-money" />
                    <col className="bb-eval-sum-col-note" />
                  </colgroup>
                  <thead>
                    <tr>
                      <th>STT</th>
                      <th>Giá trị phân tích dữ liệu</th>
                      <th
                        className="shift-summary-print-num"
                        title="Vật tư trộn: Tổng nhựa định mức (banner) × tỉ lệ % — chỉ nhựa ĐM"
                      >
                        ĐM vật tư
                        <br />
                        nhập TP (kg)
                      </th>
                      <th className="shift-summary-print-num">
                        Thực xuất
                        <br />
                        dùng (kg)
                      </th>
                      <th
                        className="shift-summary-print-num"
                        title="Chênh lệch = Thực xuất dùng − Định mức nhập TP"
                      >
                        Chênh lệch
                        <br />
                        (TX − ĐM)
                      </th>
                      <th
                        className="shift-summary-print-num"
                        title="KL lỗi hỏng phân bổ theo tỉ lệ % (vật tư trộn) hoặc theo dòng"
                      >
                        Lỗi hỏng
                        <br />
                        (kg)
                      </th>
                      <th className="shift-summary-print-num">Đơn giá</th>
                      <th
                        className="shift-summary-print-num"
                        title="Tiền lỗ do hàng lỗi = Lỗi hỏng (kg) × Đơn giá"
                      >
                        Tiền lỗ
                        <br />
                        do hàng lỗi
                      </th>
                      <th>Đánh giá</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sectionRows.length > 0 ? (
                      sectionRows.map((row, index) => {
                        const isTong = row.id === 'tong';
                        return (
                          <tr
                            key={`${row.section || 'tron'}|${row.id}|${row.sttCode || row.materialCode || ''}|${index}`}
                            className={isTong ? 'bb-machine-report-print-eval-total-line' : undefined}
                          >
                            <td className="shift-summary-print-center">
                              {row.sttCode || (isTong ? '' : '—')}
                            </td>
                            <td>{row.label}</td>
                            <td className="shift-summary-print-num">
                              {fmtQty(row.dinhMucVatTuKg)}
                              {row.dinhMucVatTuQty ? (
                                <>
                                  <br />
                                  ( {printNumber(row.dinhMucVatTuQty, 2)} )
                                </>
                              ) : null}
                            </td>
                            <td className="shift-summary-print-num">
                              {fmtThucXuatKg(row.thucXuatKg)}
                              {row.thucXuatQty ? (
                                <>
                                  <br />
                                  ( {printNumber(row.thucXuatQty, 2)} )
                                </>
                              ) : null}
                            </td>
                            <td className="shift-summary-print-num">{fmtQty(row.chenhLechKg)}</td>
                            <td className="shift-summary-print-num">{fmtThucXuatKg(row.loiKg)}</td>
                            <td className="shift-summary-print-num">{fmtDonGia(row.donGia)}</td>
                            <td className="shift-summary-print-num">{fmtMoneyCell(row.tienLoDoHangLoi)}</td>
                            <td>{row.danhGia || ''}</td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={9} className="shift-summary-print-center">
                          Chưa có dòng {title.toLowerCase()}.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </React.Fragment>
            );
            if ((evaluation?.summaryRows || []).length === 0) {
              return (
                <table className="shift-summary-print-table bb-machine-report-print-evaluation-table bb-machine-report-print-evaluation-summary-table">
                  <tbody>
                    <tr>
                      <td colSpan={9} className="shift-summary-print-center">
                        Chưa có bảng báo cáo tổng hợp — bấm Tính toán trên báo cáo.
                      </td>
                    </tr>
                  </tbody>
                </table>
              );
            }
            const sumThanhTien = (sectionRows: typeof mixingRows) => {
              const tongRow = sectionRows.find(r => r.id === 'tong');
              if (tongRow?.thanhTien != null && Number.isFinite(tongRow.thanhTien)) {
                return tongRow.thanhTien;
              }
              return sectionRows
                .filter(r => r.id === 'nvl')
                .reduce(
                  (acc, r) =>
                    acc + (r.thanhTien != null && Number.isFinite(r.thanhTien) ? r.thanhTien : 0),
                  0
                );
            };
            const tienTron = sumThanhTien(mixingDetailRows);
            const tienConLai = sumThanhTien(otherRows);
            const tienTong = tienTron + tienConLai;
            return (
              <>
                {renderRatioSection(ratioRows)}
                {renderSummarySection('Vật tư trộn', mixingDetailRows)}
                {renderSummarySection('Các vật tư còn lại', otherRows)}
                <h4 className="production-order-print-section-subtitle">Tổng tiền</h4>
                <table className="shift-summary-print-table bb-machine-report-print-evaluation-table bb-machine-report-print-evaluation-summary-table">
                  <thead>
                    <tr>
                      <th>Khoản mục</th>
                      <th className="shift-summary-print-num">Thành tiền</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Vật tư trộn</td>
                      <td className="shift-summary-print-num">{fmtMoneyCell(tienTron)}</td>
                    </tr>
                    <tr>
                      <td>Các vật tư còn lại</td>
                      <td className="shift-summary-print-num">{fmtMoneyCell(tienConLai)}</td>
                    </tr>
                    <tr className="bb-machine-report-print-eval-total-line">
                      <td>Tổng cộng</td>
                      <td className="shift-summary-print-num">{fmtMoneyCell(tienTong)}</td>
                    </tr>
                  </tbody>
                </table>
              </>
            );
          })()}
        </section>

        <section className="shift-summary-print-section">
          <h2 className="production-order-print-section-title">5. GHI CHÚ</h2>
          {editableNote ? (
            <DeferredPrintTextField
              fieldKey={order.groupKey}
              draftStore={bbPrintNoteDraftRef}
              className="bb-machine-report-print-note bb-print-ly-do-input"
              value={ghiChu}
              rows={4}
              placeholder="Nhập ghi chú hiển thị trên phiếu in..."
              aria-label="Ghi chú"
              onCommit={next => props.onNoteChange?.(order.groupKey, next)}
            />
          ) : (
            <div className="bb-machine-report-print-note">{ghiChu || '—'}</div>
          )}
        </section>

        <div className="bb-machine-report-print-signatures">
          <div><p>Quản đốc sản xuất</p><span>(Ký và ghi rõ họ tên)</span></div>
          <div><p>Sản xuất phụ máy</p><span>(Ký và ghi rõ họ tên)</span></div>
          <div><p>Sản xuất chính máy</p><span>(Ký và ghi rõ họ tên)</span></div>
        </div>
      </div>
    </div>
  );
}

export default function ControlBoardBbMachineReportPrintBatch(props: PrintProps) {
  return (
    <div className="production-order-print-batch shift-summary-print-batch bb-machine-report-print-batch">
      {props.orderGroups.map(order => (
        <div key={order.groupKey} className="bb-machine-report-print-page">
          <BbMachineOrderPrintSheet order={order} props={props} />
        </div>
      ))}
    </div>
  );
}
