import type { AcceptanceReport } from '../components/AcceptanceReportForm';
import type { MixingReport } from '../components/MixingReportForm';
import type { CanTuDongRecord } from '../features/can-tu-dong';
import type { MachineRow } from '../features/danh-sach-may';
import type { MaterialRow } from '../features/kho-nvl';
import type { ProductionOrderLookupSetting, ProductionOrderRow } from '../features/ke-hoach-san-xuat';
import type { ProductRow } from '../features/san-pham/types';
import type { BbAcceptanceNvlDinhMucItem } from './controlBoardBbMachineReport';
import { syncBbThucDungRowsCutLoiFromMaterialConversions } from './bbConversionCutLoi';
import { syncBbThucDungRowsKhongTronFromAcceptanceReports } from './bbKhongTronFromAcceptance';
import {
  filterCanTuDongRecordsForBoard,
  sumCanTuDongSanLuongTotals,
  computeInsulationFilmWeightKg,
  computeInsulationPlasticNorm
} from './canTuDongWeights';
import {
  computeCanTuDongTongHopBannerTotals,
  explainCanTuDongTongHopRowFormulas,
  sumCanTuDongTongHopDetailRows
} from './canTuDongTongHop';
import {
  buildBbCuoiCaLineRows,
  buildBbDamagedGoodsLineRows,
  buildBbDanhGiaHaoHutGroups,
  buildBbDauCaLineRows,
  buildBbInboundMaterialNormGroups,
  buildBbInboundReportRows,
  buildBbLoiHongMaterialLinesForShift,
  ensureBbDamagedGroupsForOrderHeaders,
  filterBbDamagedLinesForShiftBucket,
  resolveBbLoiHongFilmScrapMaterialForShift,
  resolveBbLoiHongNhuakmNcTotalKg,
  isInsulationMachineText,
  buildBbMixingRatioGroups,
  buildBbProductionOrderLineRows,
  buildBbSanLuongGroups,
  overlayProductNplOnBbSanLuongGroups,
  buildBbTongGroups,
  buildBbTongHopVatTuThucXuatDungGroups,
  buildBbWarehouseExportLineRows,
  enrichBbDanhGiaGroupsWithPrintSummary,
  enrichBbProductionOrderRowsFromSanLuong,
  groupBbCuoiCaLines,
  groupBbDamagedGoodsLines,
  groupBbDauCaLines,
  groupBbProductionOrderLines,
  groupBbThucDungLines,
  groupBbWarehouseExportLines,
  sumBbCuoiCaWeightKg,
  sumBbCuoiCaWeightKgByKind,
  resolveBbLoiHongCardWeightByKind,
  sumBbDanhGiaMoney,
  sumBbDauCaWeightKg,
  sumBbDauCaWeightKgByKind,
  sumBbInboundReportTotals,
  sumBbProductionOrderPlasticRequiredKg,
  sumBbProductionOrderTotals,
  sumBbSanLuongTotals,
  sumBbThucDungWeightKg,
  sumBbTongChenhLech,
  sumBbTongTrongLuongNhapKho,
  sumBbWarehouseExportWeightKgByKind,
  type BbCuoiCaGroup,
  type BbCuoiCaLineRow,
  type BbDamagedGoodsGroup,
  type BbDamagedGoodsLineRow,
  type BbDanhGiaHaoHutGroup,
  type BbDauCaGroup,
  type BbDauCaLineRow,
  type BbInboundReportRow,
  type BbMixingRatioGroup,
  type BbProductionOrderGroup,
  type BbProductionOrderLineRow,
  type BbSanLuongGroup,
  type BbThucDungGroup,
  type BbThucDungLineRow,
  type BbTongGroup,
  type BbTongHopThucXuatGroup,
  type BbWarehouseExportGroup,
  type BbWarehouseExportLineRow
} from './controlBoardBbMachineReport';
import { buildBbTieuHaoNvlThucDungRows } from './bbTieuHaoNvlPrintRows';
import type { ShiftSummaryWarehouseMovement } from './controlBoardShiftSummary';
import type { MachineNvlSavedReport } from './machineNvlReports';
import { type ShiftSetting } from './shiftSettings';
import type { WeighingRecord } from './weighingRecords';
import { normalizeBbLyDoToken } from './bbBaoCaoLyDo';

export type BbBaoCaoTinhToanPayload = {
  version: 1;
  orderRows: BbProductionOrderLineRow[];
  orderGroups: BbProductionOrderGroup[];
  exportRows: BbWarehouseExportLineRow[];
  exportGroups: BbWarehouseExportGroup[];
  dauCaRows: BbDauCaLineRow[];
  dauCaGroups: BbDauCaGroup[];
  cuoiCaRows: BbCuoiCaLineRow[];
  cuoiCaGroups: BbCuoiCaGroup[];
  damagedRows: BbDamagedGoodsLineRow[];
  damagedGroups: BbDamagedGoodsGroup[];
  sanLuongGroups: BbSanLuongGroup[];
  inboundRows: BbInboundReportRow[];
  thucDungRows: BbThucDungLineRow[];
  thucDungGroups: BbThucDungGroup[];
  tongHopThucXuatGroups: BbTongHopThucXuatGroup[];
  inboundNormGroups: BbWarehouseExportGroup[];
  tongGroups: BbTongGroup[];
  mixingGroups: BbMixingRatioGroup[];
  danhGiaGroups: BbDanhGiaHaoHutGroup[];
  summary: {
    orderTotals: ReturnType<typeof sumBbProductionOrderTotals>;
    plasticRequiredWeightKg: number;
    exportTotalKg: number;
    exportWeightByKind: ReturnType<typeof sumBbWarehouseExportWeightKgByKind>;
    dauCaTotalKg: number;
    dauCaWeightByKind: ReturnType<typeof sumBbDauCaWeightKgByKind>;
    cuoiCaTotalKg: number;
    cuoiCaWeightByKind: ReturnType<typeof sumBbCuoiCaWeightKgByKind>;
    damagedTotalKg: number;
    damagedWeightByKind?: { plasticKg: number; otherKg: number };
    sanLuongTotals: ReturnType<typeof sumBbSanLuongTotals>;
    canTuDongSanLuongTotals: ReturnType<typeof sumCanTuDongSanLuongTotals>;
    displaySanLuongTotals: ReturnType<typeof sumBbSanLuongTotals>;
    insulationFilmWeightKg?: number;
    insulationPlasticNorm?: { weightKg: number; counted: number };
    /** Tổng banner «Tổng hợp nhựa» — lưu khi Tính toán để xem snapshot không cần tải lại can_tu_dong. */
    canTuDongTongHopTotals?: ReturnType<typeof sumCanTuDongTongHopDetailRows>;
    canTuDongTongHopFormulas?: ReturnType<typeof explainCanTuDongTongHopRowFormulas>;
    inboundTotals: ReturnType<typeof sumBbInboundReportTotals>;
    thucDungTotalKg: number;
    tongNhapKhoTotalKg: number;
    tongChenhLechTotalKg: number;
    tongGiaTriHaoHutLoiHong: number;
  };
};

export type BbBaoCaoTinhToanRow = {
  id?: string;
  khoa_on_dinh: string;
  ngay_tu: string;
  ngay_den: string;
  ca: string;
  may: string;
  nguon_san_luong: string;
  include_all_machines: boolean;
  ma_lenh_filter?: string[];
  payload: BbBaoCaoTinhToanPayload;
  calculated_at?: string;
  calculated_by?: string | null;
};

export function buildBbBaoCaoTinhToanStableKey(input: {
  dateFrom?: string | null;
  dateTo?: string | null;
  shiftFilter?: string | null;
  machineFilter?: string | null;
  sanLuongSource?: string | null;
  includeAllMachines?: boolean;
  orderCodes?: string[] | null;
}) {
  const orders = [...new Set((input.orderCodes || []).map(code => normalizeBbLyDoToken(code)).filter(Boolean))]
    .sort()
    .join(',');
  return [
    String(input.dateFrom || '').trim(),
    String(input.dateTo || '').trim(),
    normalizeBbLyDoToken(input.shiftFilter || 'all') || 'ALL',
    normalizeBbLyDoToken(input.machineFilter || 'all') || 'ALL',
    String(input.sanLuongSource || 'acceptance').trim().toLowerCase(),
    input.includeAllMachines ? '1' : '0',
    orders || '*'
  ].join('|');
}

export function buildBbMachineReportSnapshot(input: {
  productionOrders: ProductionOrderRow[];
  products: ProductRow[];
  materials: MaterialRow[];
  machines: MachineRow[];
  warehouseMovements: ShiftSummaryWarehouseMovement[];
  /** Phiếu xuất NVL cùng ngày lệnh (mọi ca) — cột «Xuất trong ngày». */
  warehouseMovementsByDate?: ShiftSummaryWarehouseMovement[];
  damagedRecords: WeighingRecord[];
  machineNvlReports: MachineNvlSavedReport[];
  mixingReports: MixingReport[];
  acceptanceReports: AcceptanceReport[];
  /** Snapshot NVL định mức theo id phiếu báo cáo sản lượng. */
  acceptanceNvlDinhMucByReportId?: Map<string, BbAcceptanceNvlDinhMucItem[]>;
  /** Phiếu quy đổi / cắt ống — đổ khối lượng đích vào Nhập TP 3.2. */
  materialConversions?: import('./bbMaterialConversion').BbMaterialConversionRecord[];
  canTuDongRecords: CanTuDongRecord[];
  shiftSettings: Array<ShiftSetting | ProductionOrderLookupSetting>;
  dateFrom: string;
  dateTo: string;
  shiftFilter?: string;
  machineFilter?: string;
  selectedMachine?: { code?: string; name?: string } | null;
  includeAllMachines?: boolean;
  sanLuongSource?: 'acceptance' | 'can-tu-dong';
}): BbBaoCaoTinhToanPayload {
  const filter = {
    dateFrom: input.dateFrom,
    dateTo: input.dateTo,
    shiftFilter: input.shiftFilter,
    machineFilter: input.machineFilter,
    selectedMachine: input.selectedMachine,
    includeAllMachines: input.includeAllMachines
  };
  const sanLuongSource = input.sanLuongSource || 'acceptance';

  const orderRowsBase = buildBbProductionOrderLineRows({
    productionOrders: input.productionOrders,
    products: input.products,
    machines: input.machines,
    shiftSettings: input.shiftSettings,
    ...filter
  });

  const exportRows = buildBbWarehouseExportLineRows({
    productionOrders: input.productionOrders,
    warehouseMovements: input.warehouseMovements,
    materials: input.materials,
    machines: input.machines,
    shiftSettings: input.shiftSettings,
    exportMatchScope: 'shift',
    ...filter
  });
  const exportGroups = groupBbWarehouseExportLines(
    exportRows,
    input.productionOrders,
    input.products,
    input.materials,
    input.shiftSettings,
    { machines: input.machines, mixingReports: input.mixingReports }
  );

  const dauCaRows = buildBbDauCaLineRows({
    productionOrders: input.productionOrders,
    machineNvlReports: input.machineNvlReports,
    machines: input.machines,
    materials: input.materials,
    shiftSettings: input.shiftSettings,
    ...filter
  });
  const dauCaGroups = groupBbDauCaLines(dauCaRows, input.productionOrders, input.products, input.materials, {
    machines: input.machines,
    mixingReports: input.mixingReports,
    shiftSettings: input.shiftSettings
  });

  const cuoiCaRows = buildBbCuoiCaLineRows({
    productionOrders: input.productionOrders,
    machineNvlReports: input.machineNvlReports,
    machines: input.machines,
    materials: input.materials,
    shiftSettings: input.shiftSettings,
    ...filter
  });
  const cuoiCaGroups = groupBbCuoiCaLines(
    cuoiCaRows,
    input.productionOrders,
    input.products,
    input.materials,
    {
      machines: input.machines,
      mixingReports: input.mixingReports,
      shiftSettings: input.shiftSettings
    }
  );

  const damagedRows = buildBbDamagedGoodsLineRows({
    productionOrders: input.productionOrders,
    acceptanceReports: input.acceptanceReports,
    materials: input.materials,
    machines: input.machines,
    shiftSettings: input.shiftSettings,
    ...filter
  });
  /** Bao bì giống Cách nhiệt: luôn có nhóm theo lệnh SX để gắn NHUAKM/NC + rác màng. */
  const damagedGroups = ensureBbDamagedGroupsForOrderHeaders({
    damagedGroups: groupBbDamagedGoodsLines(damagedRows),
    orderGroups: groupBbProductionOrderLines(orderRowsBase)
  }).map(group => {
    // Cùng ngày·ca·máy với tab lỗi hỏng — không phụ thuộc gắn mã lệnh trên phiếu SP lỗi.
    const linesForBucket = filterBbDamagedLinesForShiftBucket(
      damagedRows,
      { ngay: group.ngay, shift: group.shift, machine: group.machine },
      input.shiftSettings
    );
    const plasticLoiHongKg = resolveBbLoiHongNhuakmNcTotalKg({
      damagedRecords: input.damagedRecords,
      damagedLines: linesForBucket,
      ngay: group.ngay,
      shift: group.shift,
      machine: group.machine,
      shiftSettings: input.shiftSettings
    });
    const mixingLines = buildBbLoiHongMaterialLinesForShift({
      productionOrders: input.productionOrders,
      products: input.products,
      materials: input.materials,
      mixingReports: input.mixingReports,
      damagedRecords: input.damagedRecords,
      damagedLines: linesForBucket,
      plasticLoiHongKg,
      ngay: group.ngay,
      shift: group.shift,
      orderCode: group.orderCode,
      machine: group.machine,
      shiftSettings: input.shiftSettings
    });
    const filmScrapMaterial = resolveBbLoiHongFilmScrapMaterialForShift({
      productionOrders: input.productionOrders,
      products: input.products,
      materials: input.materials,
      warehouseMovements: input.warehouseMovements,
      shiftSettings: input.shiftSettings,
      ngay: group.ngay,
      shift: group.shift,
      orderCode: group.orderCode,
      damagedLines: linesForBucket
    });
    return {
      ...group,
      lines: linesForBucket.length > 0 ? linesForBucket : group.lines,
      lineCount: linesForBucket.length > 0 ? linesForBucket.length : group.lineCount,
      totalWeightKg:
        linesForBucket.length > 0
          ? linesForBucket.reduce((sum, row) => sum + (row.weightKg > 0 ? row.weightKg : 0), 0)
          : group.totalWeightKg,
      mixingLines,
      mixingLineCount: mixingLines.length,
      filmScrapMaterial: filmScrapMaterial ?? undefined
    };
  });

  const sanLuongGroupsRaw = buildBbSanLuongGroups({
    productionOrders: input.productionOrders,
    acceptanceReports: input.acceptanceReports,
    acceptanceNvlDinhMucByReportId: input.acceptanceNvlDinhMucByReportId,
    products: input.products,
    materials: input.materials,
    machines: input.machines,
    machineNvlReports: input.machineNvlReports,
    warehouseMovements: input.warehouseMovements,
    damagedRecords: input.damagedRecords,
    mixingReports: input.mixingReports,
    canTuDongRecords: input.canTuDongRecords,
    shiftSettings: input.shiftSettings,
    ...filter
  });
  // Phủ Thành phần SP mới nhất (túi/lõi/băng) trước khi ghi tiêu hao — tránh snapshot cũ thiếu BOM.
  const sanLuongGroups = overlayProductNplOnBbSanLuongGroups(
    sanLuongGroupsRaw,
    input.products,
    input.materials,
    { mixingReports: input.mixingReports, shiftSettings: input.shiftSettings,
      canTuDongRecords: sanLuongSource === 'can-tu-dong' ? input.canTuDongRecords : undefined }
  );

  // Thành phẩm đạt nhập kho / lệnh SX: SL/TL lấy thẳng từ Báo cáo sản lượng.
  const orderRows = enrichBbProductionOrderRowsFromSanLuong(
    orderRowsBase,
    sanLuongGroups,
    input.products
  );
  const orderGroups = groupBbProductionOrderLines(orderRows);

  const inboundRows = buildBbInboundReportRows({
    productionOrders: input.productionOrders,
    warehouseMovements: input.warehouseMovements,
    machineNvlReports: input.machineNvlReports,
    damagedRecords: input.damagedRecords,
    acceptanceReports: input.acceptanceReports,
    mixingReports: input.mixingReports,
    materials: input.materials,
    machines: input.machines,
    shiftSettings: input.shiftSettings,
    ...filter
  });

  const mixingGroups = buildBbMixingRatioGroups({
    productionOrders: input.productionOrders,
    mixingReports: input.mixingReports,
    machines: input.machines,
    shiftSettings: input.shiftSettings,
    ...filter
  });

  /** Tiêu hao NVL = công thức phiếu in (nhập TP + lỗi + chênh lệch) — tab + in cùng số. */
  const thucDungRowsBuilt = buildBbTieuHaoNvlThucDungRows({
    machineNvlReports: input.machineNvlReports,
    orderGroups,
    products: input.products,
    materials: input.materials,
    exportGroups,
    exportRows,
    dauCaGroups,
    cuoiCaGroups,
    damagedGroups,
    mixingGroups,
    mixingReports: input.mixingReports,
    sanLuongGroups,
    materialConversions: input.materialConversions,
    shiftSettings: input.shiftSettings,
    selectedMachine: input.selectedMachine
  });
  // 3.2 Nhập TP NVL khác = y hệt TL VT không trộn trên Báo cáo sản lượng.
  const thucDungRowsKhongTron = syncBbThucDungRowsKhongTronFromAcceptanceReports({
    rows: thucDungRowsBuilt,
    acceptanceReports: input.acceptanceReports,
    products: input.products,
    materials: input.materials
  });
  // 3.2 «Trọng lượng cắt lõi dùng trong ca» = phiếu quy đổi khớp ngày·ca·máy.
  const thucDungRows = syncBbThucDungRowsCutLoiFromMaterialConversions({
    rows: thucDungRowsKhongTron,
    conversions: input.materialConversions || [],
    productionOrders: input.productionOrders,
    products: input.products
  });
  const thucDungGroups = groupBbThucDungLines(thucDungRows);

  const tongHopThucXuatGroups = buildBbTongHopVatTuThucXuatDungGroups({
    productionOrders: input.productionOrders,
    mixingReports: input.mixingReports,
    warehouseMovements: input.warehouseMovements,
    warehouseMovementsByDate: input.warehouseMovementsByDate,
    machineNvlReports: input.machineNvlReports,
    materials: input.materials,
    machines: input.machines,
    shiftSettings: input.shiftSettings,
    ...filter
  });

  const inboundNormGroups = buildBbInboundMaterialNormGroups({
    productionOrders: input.productionOrders,
    acceptanceReports: input.acceptanceReports,
    products: input.products,
    materials: input.materials,
    machines: input.machines,
    machineNvlReports: input.machineNvlReports,
    warehouseMovements: input.warehouseMovements,
    damagedRecords: input.damagedRecords,
    mixingReports: input.mixingReports,
    shiftSettings: input.shiftSettings,
    ...filter
  });

  const tongGroups = buildBbTongGroups({
    productionOrders: input.productionOrders,
    warehouseMovements: input.warehouseMovements,
    machineNvlReports: input.machineNvlReports,
    acceptanceReports: input.acceptanceReports,
    materials: input.materials,
    machines: input.machines,
    shiftSettings: input.shiftSettings,
    ...filter
  });

  const scopedCanTuDong =
    sanLuongSource === 'can-tu-dong'
      ? filterCanTuDongRecordsForBoard(input.canTuDongRecords, {
          shiftFilter: input.shiftFilter,
          dateFrom: input.dateFrom,
          dateTo: input.dateTo,
          machineFilter: input.machineFilter,
          selectedMachine: input.selectedMachine
        })
      : [];
  const sanLuongTotals = sumBbSanLuongTotals(sanLuongGroups);
  const canTuDongSanLuongTotals = sumCanTuDongSanLuongTotals(scopedCanTuDong);
  const displaySanLuongTotals = sanLuongSource === 'can-tu-dong' ? canTuDongSanLuongTotals : sanLuongTotals;
  const isInsulationMachine = isInsulationMachineText(input.selectedMachine?.name, input.selectedMachine?.code);
  let insulationFilmWeightKg =
    isInsulationMachine && sanLuongSource === 'can-tu-dong'
      ? computeInsulationFilmWeightKg(input.products, scopedCanTuDong)
      : 0;
  let insulationPlasticNorm =
    isInsulationMachine && sanLuongSource === 'can-tu-dong'
      ? computeInsulationPlasticNorm(input.products, scopedCanTuDong)
      : { weightKg: 0, counted: 0 };
  let canTuDongTongHopTotals: ReturnType<typeof sumCanTuDongTongHopDetailRows> | undefined;
  let canTuDongTongHopFormulas: ReturnType<typeof explainCanTuDongTongHopRowFormulas> | undefined;
  if (sanLuongSource === 'can-tu-dong' && scopedCanTuDong.length > 0 && input.products.length > 0) {
    const banner = computeCanTuDongTongHopBannerTotals(scopedCanTuDong, input.products);
    canTuDongTongHopTotals = banner.totals;
    canTuDongTongHopFormulas = banner.formulas;
    if (isInsulationMachine) {
      insulationFilmWeightKg = banner.totals.khoi_luong_mang_kg;
      insulationPlasticNorm = {
        weightKg: banner.totals.nhua_dm_kg,
        counted: banner.totals.so_cuon
      };
    }
  }

  const danhGiaGroups = enrichBbDanhGiaGroupsWithPrintSummary({
    danhGiaGroups: buildBbDanhGiaHaoHutGroups({
      productionOrders: input.productionOrders,
      products: input.products,
      warehouseMovements: input.warehouseMovements,
      machineNvlReports: input.machineNvlReports,
      acceptanceReports: input.acceptanceReports,
      materials: input.materials,
      machines: input.machines,
      shiftSettings: input.shiftSettings,
      ...filter
    }),
    thucDungGroups,
    damagedGroups,
    orderGroups,
    sanLuongGroups,
    products: input.products,
    materials: input.materials,
    warehouseMovements: input.warehouseMovements,
    shiftSettings: input.shiftSettings,
    selectedMachine: input.selectedMachine,
    // Banner «Tổng nhựa định mức» (chỉ nhựa ĐM, vd. 10,86×32 + 8,86×50).
    tongNhuaDinhMucKg:
      insulationPlasticNorm.weightKg > 0
        ? insulationPlasticNorm.weightKg
        : canTuDongTongHopTotals && canTuDongTongHopTotals.nhua_dm_kg > 0
          ? canTuDongTongHopTotals.nhua_dm_kg
          : undefined,
    // Banner «Tổng nhựa thành phẩm» (nhua_tt) + màng TP (khoi_luong_mang) — tỉ lệ lỗi.
    // Không dùng TL nhựa TP nhập kho (công thức tồn) vì có thể âm khi tồn/xuất lệch.
    tongNhuaThanhPhamKg: (() => {
      if (canTuDongTongHopTotals && Number.isFinite(canTuDongTongHopTotals.nhua_tt_kg)) {
        const kg = Math.max(0, canTuDongTongHopTotals.nhua_tt_kg);
        if (kg > 0) return kg;
      }
      if (displaySanLuongTotals.weightKg > 0) {
        return isInsulationMachine
          ? Math.max(0, displaySanLuongTotals.weightKg - insulationFilmWeightKg)
          : displaySanLuongTotals.weightKg;
      }
      return undefined;
    })(),
    tongMangThanhPhamKg: (() => {
      if (canTuDongTongHopTotals && Number.isFinite(canTuDongTongHopTotals.khoi_luong_mang_kg)) {
        const kg = Math.max(0, canTuDongTongHopTotals.khoi_luong_mang_kg);
        if (kg > 0) return kg;
      }
      return insulationFilmWeightKg > 0 ? insulationFilmWeightKg : undefined;
    })()
  });

  const damagedWeightByKind = resolveBbLoiHongCardWeightByKind({
    damagedGroups,
    damagedRows,
    acceptanceReports: input.acceptanceReports,
    materials: input.materials,
    shiftSettings: input.shiftSettings,
    isInsulationMachine,
    dateFrom: input.dateFrom,
    dateTo: input.dateTo,
    shiftFilter: input.shiftFilter,
    machineFilter: input.machineFilter,
    selectedMachine: input.selectedMachine,
    includeAllMachines: input.includeAllMachines
  });
  const exportWeightByKind = sumBbWarehouseExportWeightKgByKind(exportRows);

  return {
    version: 1,
    orderRows,
    orderGroups,
    exportRows,
    exportGroups,
    dauCaRows,
    dauCaGroups,
    cuoiCaRows,
    cuoiCaGroups,
    damagedRows,
    damagedGroups,
    sanLuongGroups,
    inboundRows,
    thucDungRows,
    thucDungGroups,
    tongHopThucXuatGroups,
    inboundNormGroups,
    tongGroups,
    mixingGroups,
    danhGiaGroups,
    summary: {
      orderTotals: sumBbProductionOrderTotals(orderRows),
      plasticRequiredWeightKg: sumBbProductionOrderPlasticRequiredKg(orderRows),
      exportTotalKg: exportWeightByKind.totalKg,
      exportWeightByKind,
      dauCaTotalKg: sumBbDauCaWeightKg(dauCaRows),
      dauCaWeightByKind: sumBbDauCaWeightKgByKind(dauCaRows),
      cuoiCaTotalKg: sumBbCuoiCaWeightKg(cuoiCaRows),
      cuoiCaWeightByKind: sumBbCuoiCaWeightKgByKind(cuoiCaRows),
      damagedTotalKg: damagedWeightByKind.totalKg,
      damagedWeightByKind: {
        plasticKg: damagedWeightByKind.plasticKg,
        otherKg: damagedWeightByKind.otherKg
      },
      sanLuongTotals,
      canTuDongSanLuongTotals,
      displaySanLuongTotals,
      insulationFilmWeightKg,
      insulationPlasticNorm,
      canTuDongTongHopTotals,
      canTuDongTongHopFormulas,
      inboundTotals: sumBbInboundReportTotals(inboundRows),
      thucDungTotalKg: sumBbThucDungWeightKg(thucDungRows),
      tongNhapKhoTotalKg: sumBbTongTrongLuongNhapKho(tongGroups),
      tongChenhLechTotalKg: sumBbTongChenhLech(tongGroups),
      tongGiaTriHaoHutLoiHong: sumBbDanhGiaMoney(danhGiaGroups, 'tongGiaTriHaoHutLoiHong')
    }
  };
}

/** Kiểm tra payload snapshot tối thiểu hợp lệ. */
export function isBbBaoCaoTinhToanPayload(value: unknown): value is BbBaoCaoTinhToanPayload {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return row.version === 1 && Array.isArray(row.orderGroups) && row.summary != null && typeof row.summary === 'object';
}

export function emptyBbBaoCaoTinhToanPayload(): BbBaoCaoTinhToanPayload {
  return {
    version: 1,
    orderRows: [],
    orderGroups: [],
    exportRows: [],
    exportGroups: [],
    dauCaRows: [],
    dauCaGroups: [],
    cuoiCaRows: [],
    cuoiCaGroups: [],
    damagedRows: [],
    damagedGroups: [],
    sanLuongGroups: [],
    inboundRows: [],
    thucDungRows: [],
    thucDungGroups: [],
    tongHopThucXuatGroups: [],
    inboundNormGroups: [],
    tongGroups: [],
    mixingGroups: [],
    danhGiaGroups: [],
    summary: {
      orderTotals: { quantity: 0, totalNormKg: 0, totalPlasticNormKg: 0 },
      plasticRequiredWeightKg: 0,
      exportTotalKg: 0,
      exportWeightByKind: { plasticKg: 0, otherKg: 0, totalKg: 0 },
      dauCaTotalKg: 0,
      dauCaWeightByKind: { plasticKg: 0, otherKg: 0, totalKg: 0 },
      cuoiCaTotalKg: 0,
      cuoiCaWeightByKind: { plasticKg: 0, otherKg: 0, totalKg: 0 },
      damagedTotalKg: 0,
      damagedWeightByKind: { plasticKg: 0, otherKg: 0 },
      sanLuongTotals: { quantity: 0, weightKg: 0 },
      canTuDongSanLuongTotals: { quantity: 0, weightKg: 0 },
      displaySanLuongTotals: { quantity: 0, weightKg: 0 },
      insulationFilmWeightKg: 0,
      insulationPlasticNorm: { weightKg: 0, counted: 0 },
      inboundTotals: { acceptedRolls: 0, mixedPlasticKg: 0, finishedGoodsInboundKg: 0 },
      thucDungTotalKg: 0,
      tongNhapKhoTotalKg: 0,
      tongChenhLechTotalKg: 0,
      tongGiaTriHaoHutLoiHong: 0
    }
  };
}
