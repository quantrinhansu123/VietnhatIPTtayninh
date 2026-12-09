import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  Clock3,
  Cpu,
  ImagePlus,
  List,
  Loader2,
  Save,
  ScanBarcode,
  Scale,
  X
} from 'lucide-react';
import ProductQrScanner from './ProductQrScanner';
import SearchableSelect from './SearchableSelect';
import { SearchableSelect as ComboSelect } from './shared/SearchableSelect';
import { RepeatableLineRow, RepeatableLinesBlock } from './RepeatableLinesBlock';
import WeighingImagePreviewModal, {
  WeighingImageThumbnail,
  type WeighingPreviewImage
} from './WeighingImagePreviewModal';
import { CAMERA_IMAGE_INPUT_PROPS, compressImageDataUrl } from '../utils/cameraCapture';
import { readApiErrorMessage, showAppToast, showSaveFailure } from '../lib/appToast';
import { getProductionShiftOptions, normalizeShiftSettings, shiftNamesMatch, type ShiftSetting } from '../utils/shiftSettings';
import { parseCanTuDongQrProductCode, resolveCanSpKg } from '../utils/canTuDongWeights';
import { isHangHongRacProductCode } from '../utils/weighingRecords';
import { useReportFormsSharedOptional } from '../features/report-forms/ReportFormsSharedContext';

/** Lưới dòng Thành phẩm — có cột Số AI + ghi chú đối chiếu. */
const productLineGridClassAi =
  'min-w-[68rem] grid-cols-[2.25rem_minmax(8rem,1fr)_minmax(9rem,1.1fr)_3.5rem_5rem_5.5rem_minmax(8rem,1fr)_6rem_3.5rem_2.5rem]';

/** Lưới dòng Gia công / SP lỗi / SP rác — không đối chiếu AI. */
const productLineGridClassSimple =
  'min-w-[52rem] grid-cols-[2.25rem_minmax(8rem,1fr)_minmax(9rem,1.1fr)_3.5rem_5.5rem_minmax(8rem,1fr)_6rem_3.5rem_2.5rem]';

const mobileProductColumnLabelClass =
  'block text-[9px] font-black uppercase tracking-wider text-zinc-500';

/** Chỉ phiếu Thành phẩm (báo cáo sản lượng từ trạm cân AI) mới đối chiếu Số AI / bắt buộc ghi chú. */
function acceptanceUsesAiCompare(type: string) {
  return type === 'Thành phẩm';
}

export type AcceptanceReport = {
  id: string;
  ngay: string;
  ca: string;
  lan: string;
  gio: string;
  ma_may: string;
  ten_may: string;
  loai_vat_tu: string;
  mat_hang: string;
  /** Tên SP — điền thêm khi in / hiển thị nếu khác mat_hang */
  ten_sp?: string;
  don_vi: string;
  /** Số công nhân điền (SL chốt). */
  so_luong: number | null;
  /** Số AI điền từ trạm cân; null = không thừa kế AI. */
  so_luong_ai: number | null;
  trong_luong: number | null;
  trong_luong_loi?: number | null;
  trong_luong_bi?: number | null;
  trong_luong_mang?: number | null;
  trong_luong_nhua?: number | null;
  so_lan_can?: number | null;
  trong_luong_dong_bo_luc?: string | null;
  don_vi_trong_luong: string;
  ghi_chu: string;
  hinh_anh: string;
  hinh_anh_public_id?: string;
  created_at?: string;
  da_in?: boolean;
};

interface MachineOption {
  id: string;
  code: string;
  name: string;
  type: string;
}

interface ProductionOrderOption {
  shift: string;
  machine: string;
  productCode: string;
  productName: string;
  unit: string;
  startDate: string;
}

interface ProductSelectOption {
  code: string;
  name: string;
  unit: string;
  totalWeightKg: number | null;
}

interface AiWeighingRecord {
  may?: string | null;
  machine?: string | null;
  ma_may?: string | null;
  ten_may?: string | null;
  qr_code?: string | null;
  ca?: string | null;
  unit?: string | null;
  tare_weight?: number | string | null;
  weight?: number | string | null;
  can_loi?: number | string | null;
  can_san_pham?: number | string | null;
}

const inputClass =
  'h-8 w-full min-w-0 rounded-md border border-zinc-200 bg-white px-2 text-xs font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d] focus:ring-1 focus:ring-red-500/10';

/** Danh sách loại vật tư — mỗi loại hiển thị thành 1 phiếu báo cáo độc lập trên màn hình. */
const MATERIAL_TYPES = ['Thành phẩm', 'Gia công', 'SP lỗi', 'SP rác'] as const;
type MaterialType = (typeof MATERIAL_TYPES)[number];

const MATERIAL_TYPE_LABELS: Record<MaterialType, string> = {
  'Thành phẩm': 'Thành phẩm',
  'Gia công': 'Gia công',
  'SP lỗi': 'SP lỗi (Hàng hỏng)',
  'SP rác': 'SP rác (Kho rác)'
};

const MATERIAL_TYPE_TITLE_LABELS: Record<MaterialType, string> = {
  'Thành phẩm': 'thành phẩm',
  'Gia công': 'gia công',
  'SP lỗi': 'SP lỗi (Hàng hỏng)',
  'SP rác': 'SP rác (Kho rác)'
};

function isMaterialType(value: string): value is MaterialType {
  return (MATERIAL_TYPES as readonly string[]).includes(value);
}

/**
 * Một dòng danh mục có thể gộp nhiều mã (VD "MT- MN001, MT- MN008") kèm chuỗi tên tương ứng.
 * Tách ra thành từng cặp mã — tên để menu chọn dễ đọc thay vì một khối chữ dài.
 */
function renderProductOption(product: ProductSelectOption) {
  const codes = product.code.split(/,\s+/).map(part => part.trim()).filter(Boolean);
  const names = (product.name || '').split(/,\s+/).map(part => part.trim()).filter(Boolean);

  if (codes.length > 1 && codes.length === names.length) {
    return (
      <span className="block space-y-1">
        {codes.map((code, index) => (
          <span key={`${code}-${index}`} className="block">
            <span className="block font-black">{code}</span>
            <span className="block text-[12px] font-semibold text-zinc-500">{names[index]}</span>
          </span>
        ))}
      </span>
    );
  }

  return (
    <span className="block">
      <span className="block font-black">{product.code}</span>
      {product.name ? (
        <span className="block text-[12px] font-semibold text-zinc-500">{product.name}</span>
      ) : null}
    </span>
  );
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function nowTimeValue() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function extractIsoDate(value: string) {
  const trimmed = String(value ?? '').trim();
  if (!trimmed || trimmed === '-') return '';
  const match = trimmed.match(/\d{4}-\d{2}-\d{2}/);
  return match ? match[0] : '';
}

function normalizeKey(value: string) {
  return String(value ?? '').trim().toLowerCase().replace(/\s+/g, '');
}

function isKgUnit(value: string) {
  return ['kg', 'kilogram', 'kilograms'].includes(String(value ?? '').trim().toLowerCase());
}

function formatAutoWeight(value: number) {
  return String(Math.round(value * 1000) / 1000);
}

function calculateProductWeight(product: ProductSelectOption | null, quantityValue: string) {
  if (!product) return '';
  const quantity = Number(String(quantityValue).replace(',', '.'));
  if (!Number.isFinite(quantity)) return '';
  if (isKgUnit(product.unit)) return formatAutoWeight(quantity);
  if (product.totalWeightKg !== null && product.totalWeightKg >= 0) {
    return formatAutoWeight(quantity * product.totalWeightKg);
  }
  return '';
}

function shiftMatches(orderShift: string, selectedShift: string) {
  return shiftNamesMatch(orderShift, selectedShift);
}

function machineMatches(orderMachine: string, machineCode: string, machineName: string, machineRef: string) {
  const ref = orderMachine.trim();
  if (!ref || ref === '-') return false;

  const candidates = new Set<string>();
  if (machineCode) candidates.add(normalizeKey(machineCode));
  if (machineName) candidates.add(normalizeKey(machineName));
  if (machineRef) candidates.add(normalizeKey(machineRef));
  if (machineCode && machineName) candidates.add(normalizeKey(`${machineCode} · ${machineName}`));

  const refKey = normalizeKey(ref);
  return [...candidates].some(key => key && (key === refKey || key.includes(refKey) || refKey.includes(key)));
}

function parseQrProductCode(raw: string) {
  // Cùng quy tắc /can-tu-dong: tiền tố trước `_` / trước `+` / serial ddmmyy.
  return parseCanTuDongQrProductCode(raw);
}

// Gom mã theo tiền tố: bỏ phần serial ngẫu nhiên sau dấu «_» (vd MT-MN010_4UOOH7T98S1 → MT-MN010).
function autoReportGroupCode(code: string) {
  const trimmed = String(code ?? '').trim();
  if (!trimmed) return '';
  const fromQr = parseCanTuDongQrProductCode(trimmed);
  if (fromQr) return fromQr;
  const underscoreIdx = trimmed.indexOf('_');
  const base = underscoreIdx > 0 ? trimmed.slice(0, underscoreIdx) : trimmed;
  return base.trim();
}

function productCodeFromOrder(order: ProductionOrderOption) {
  return order.productCode.trim() || order.productName.trim();
}

function lineHasProductCode(line: ProductLine, code: string) {
  const target = normalizeKey(autoReportGroupCode(code));
  if (!target) return false;
  return normalizeKey(autoReportGroupCode(line.mat_hang)) === target;
}

function findProductOption(code: string, options: ProductSelectOption[]) {
  const key = normalizeKey(autoReportGroupCode(code));
  if (!key) return null;
  return (
    options.find(option => normalizeKey(option.code) === key) ??
    options.find(option => normalizeKey(autoReportGroupCode(option.code)) === key) ??
    null
  );
}

/** Mã chỉ dùng Hàng hỏng / SP rác — không cho chọn trên tab Sản lượng (Thành phẩm · Gia công). */
function isForbiddenSanLuongProductCode(code: string, name = '') {
  const productCode = String(autoReportGroupCode(code) || code).trim().toUpperCase();
  if (productCode.startsWith('MT')) return true;
  const compact = String(autoReportGroupCode(code) || code)
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z0-9]+/g, '');
  if (compact === 'NHUAKM') return true;
  return isHangHongRacProductCode(code, name) || isHangHongRacProductCode(autoReportGroupCode(code), name);
}

function normalizeCatalogProducts(data: unknown): ProductSelectOption[] {
  const rows = Array.isArray(data)
    ? data
    : data && typeof data === 'object' && Array.isArray((data as { products?: unknown }).products)
      ? (data as { products: unknown[] }).products
      : [];

  return rows
    .map((item): ProductSelectOption | null => {
      if (!item || typeof item !== 'object') return null;
      const record = item as Record<string, unknown>;
      const code = String(
        record.ma_sp ?? record.ma_san_pham ?? record.productCode ?? record.code ?? ''
      ).trim();
      const name = String(
        record.ten_sp ?? record.ten_san_pham ?? record.productName ?? record.name ?? ''
      ).trim();
      const unit = String(record.don_vi ?? record.unit ?? '').trim();
      const totalWeightRaw = record.tong_trong_luong ?? record.totalWeight;
      const totalWeightText = String(totalWeightRaw ?? '').trim();
      const totalWeightNumber = Number(totalWeightText.replace(',', '.'));
      const totalWeightKg = totalWeightText && Number.isFinite(totalWeightNumber) ? totalWeightNumber : null;
      if (!code) return null;
      return { code, name, unit, totalWeightKg };
    })
    .filter((item): item is ProductSelectOption => Boolean(item));
}

function normalizeWarehouseKey(name: string) {
  return String(name ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/đ/g, 'd');
}

function isHangHongWarehouse(name: string) {
  const key = normalizeWarehouseKey(name);
  return key.includes('hang hong') || key.includes('hang_hong') || key.includes('hang-hong');
}

function isRacWarehouse(name: string) {
  const key = normalizeWarehouseKey(name);
  return key.includes('kho rac') || key.includes('hang rac') || (key.includes('rac') && !key.includes('trac'));
}

/** Mã trong `kho_nvl` theo tên kho — dùng khi loại vật tư là SP lỗi / SP rác. */
function normalizeMaterialCatalogOptions(
  data: unknown,
  warehouseMatch: (warehouse: string) => boolean
): ProductSelectOption[] {
  const rows = Array.isArray(data)
    ? data
    : data && typeof data === 'object' && Array.isArray((data as { materials?: unknown }).materials)
      ? (data as { materials: unknown[] }).materials
      : [];

  const byCode = new Map<string, ProductSelectOption>();
  for (const item of rows) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const warehouse = String(record.ten_kho ?? record.warehouse ?? '').trim();
    if (!warehouseMatch(warehouse)) continue;
    const code = String(record.ma_npl ?? record.ma_sp ?? record.code ?? '').trim();
    if (!code) continue;
    const key = normalizeKey(code);
    if (!key || byCode.has(key)) continue;
    const name = String(record.ten_npl ?? record.ten_sp ?? record.name ?? '').trim();
    const unit = String(record.don_vi ?? record.unit ?? '').trim();
    const totalWeightRaw = record.tong_trong_luong ?? record.totalWeight;
    const totalWeightText = String(totalWeightRaw ?? '').trim();
    const totalWeightNumber = Number(totalWeightText.replace(',', '.'));
    const totalWeightKg = totalWeightText && Number.isFinite(totalWeightNumber) ? totalWeightNumber : null;
    byCode.set(key, { code, name, unit, totalWeightKg });
  }
  return [...byCode.values()];
}

function isBlankProductLine(line: ProductLine) {
  return !line.mat_hang.trim() && !line.so_luong.trim();
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

async function uploadImage(imageDataUrl: string) {
  const res = await fetch('/api/cloudinary/upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageDataUrl, folder: 'bao_cao_nghiem_thu' })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Không thể upload ảnh lên Cloudinary.');
  return { imageUrl: data.url as string, imagePublicId: data.publicId as string };
}

function normalizeProductionOrders(data: unknown): ProductionOrderOption[] {
  if (!data || typeof data !== 'object') return [];
  const rows = (data as { productionOrders?: unknown }).productionOrders;
  if (!Array.isArray(rows)) return [];

  return rows
    .flatMap((item): ProductionOrderOption[] => {
      if (!item || typeof item !== 'object') return [];
      const record = item as Record<string, unknown>;
      const shift = String(record.ca ?? record.shift ?? '').trim();
      const machine = String(record.may ?? record.ma_may ?? record.ten_may ?? '').trim();
      const startDate = extractIsoDate(
        String(record.ngay || record.ngay_bat_dau || record.ngay_gio_bat_dau || record.start_date || '')
      );
      const lines = Array.isArray(record.lenh_sx_dong) && record.lenh_sx_dong.length
        ? record.lenh_sx_dong
        : Array.isArray(record.san_pham) && record.san_pham.length
          ? record.san_pham
          : [record];
      return lines.flatMap(line => {
        if (!line || typeof line !== 'object') return [];
        const product = line as Record<string, unknown>;
        const productCode = String(product.ma_sp ?? product.ma_hang ?? '').trim();
        const productName = String(product.ten_sp ?? product.ten_hang ?? '').trim();
        const unit = String(product.don_vi ?? product.unit ?? '').trim();
        return [{ shift, machine, productCode, productName, unit, startDate }];
      });
    });
}

function normalizeMachines(data: unknown): MachineOption[] {
  if (!data || typeof data !== 'object') return [];
  const rows = (data as { machines?: unknown }).machines;
  if (!Array.isArray(rows)) return [];

  return rows
    .map((item): MachineOption | null => {
      if (!item || typeof item !== 'object') return null;
      const record = item as Record<string, unknown>;
      const code = String(record.ma_may ?? record.code ?? '').trim();
      const name = String(record.ten_may ?? record.name ?? '').trim();
      const type = String(record.loai_may ?? record.type ?? '').trim();
      if (!code && !name) return null;
      return {
        id: String(record.id ?? code ?? name),
        code,
        name,
        type
      };
    })
    .filter((row): row is MachineOption => Boolean(row));
}

export function normalizeReportFromApi(record: Record<string, unknown>): AcceptanceReport {
  return {
    id: String(record.id ?? ''),
    ngay: String(record.ngay ?? '').slice(0, 10),
    ca: String(record.ca ?? ''),
    lan: String(record.lan ?? ''),
    gio: String(record.gio ?? '').slice(0, 5),
    ma_may: String(record.ma_may ?? ''),
    ten_may: String(record.ten_may ?? ''),
    loai_vat_tu: String(record.loai_vat_tu ?? 'Thành phẩm'),
    mat_hang: String(record.mat_hang ?? ''),
    ten_sp: String(record.ten_sp ?? record.ten_san_pham ?? '').trim() || undefined,
    don_vi: String(record.don_vi ?? ''),
    so_luong:
      record.so_luong === null || record.so_luong === undefined ? null : Number(record.so_luong),
    so_luong_ai:
      record.so_luong_ai === null || record.so_luong_ai === undefined
        ? null
        : Number(record.so_luong_ai),
    trong_luong:
      record.trong_luong === null || record.trong_luong === undefined ? null : Number(record.trong_luong),
    don_vi_trong_luong: String(record.don_vi_trong_luong ?? 'Kg'),
    trong_luong_loi: record.trong_luong_loi == null ? null : Number(record.trong_luong_loi),
    trong_luong_bi: record.trong_luong_bi == null ? null : Number(record.trong_luong_bi),
    trong_luong_mang: record.trong_luong_mang == null ? null : Number(record.trong_luong_mang),
    trong_luong_nhua: record.trong_luong_nhua == null ? null : Number(record.trong_luong_nhua),
    so_lan_can: record.so_lan_can == null ? null : Number(record.so_lan_can),
    trong_luong_dong_bo_luc: record.trong_luong_dong_bo_luc == null ? null : String(record.trong_luong_dong_bo_luc),
    ghi_chu: String(record.ghi_chu ?? record.note ?? ''),
    hinh_anh: String(record.hinh_anh ?? ''),
    hinh_anh_public_id: String(record.hinh_anh_public_id ?? ''),
    created_at: String(record.created_at ?? ''),
    da_in: Boolean(record.da_in)
  };
}

/**
 * Không thừa kế AI hoặc SL CN lệch AI → bắt buộc ghi chú.
 * Chỉ dùng cho dòng Thành phẩm (báo cáo sản lượng).
 */
export function acceptanceLineNeedsNote(soLuongAi: string, soLuongCongNhan: string) {
  const aiRaw = String(soLuongAi ?? '').trim();
  const workerRaw = String(soLuongCongNhan ?? '').trim();
  if (!aiRaw) return true;
  const ai = Number(aiRaw.replace(',', '.'));
  const worker = Number(workerRaw.replace(',', '.'));
  if (!Number.isFinite(ai)) return true;
  if (!Number.isFinite(worker)) return true;
  return Math.abs(ai - worker) > 1e-9;
}

interface ProductLine {
  id: string;
  mat_hang: string;
  don_vi: string;
  /** Số công nhân điền (SL chốt). */
  so_luong: string;
  /** Số AI điền — chỉ set khi Tự động BC từ trạm cân. */
  so_luong_ai: string;
  trong_luong: string;
  don_vi_trong_luong: string;
  ghi_chu: string;
}

function newProductLine(): ProductLine {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    mat_hang: '',
    don_vi: '',
    so_luong: '',
    so_luong_ai: '',
    trong_luong: '',
    don_vi_trong_luong: 'Kg',
    ghi_chu: ''
  };
}

function productLineFromReport(report: AcceptanceReport): ProductLine {
  return {
    id: report.id,
    mat_hang: report.mat_hang,
    don_vi: report.don_vi,
    so_luong: report.so_luong === null ? '' : String(report.so_luong),
    so_luong_ai: report.so_luong_ai === null || report.so_luong_ai === undefined ? '' : String(report.so_luong_ai),
    trong_luong: report.trong_luong === null ? '' : String(report.trong_luong),
    don_vi_trong_luong: report.don_vi_trong_luong || 'Kg',
    ghi_chu: report.ghi_chu || ''
  };
}

interface HeaderState {
  ngay: string;
  ca: string;
  lan: string;
  gio: string;
  ma_may: string;
  ten_may: string;
  machineRef: string;
  teamId: string;
}

function newHeaderState(overrides?: Partial<HeaderState>): HeaderState {
  return {
    ngay: overrides?.ngay || todayIso(),
    ca: overrides?.ca || '',
    lan: overrides?.lan || '1',
    gio: overrides?.gio || nowTimeValue(),
    ma_may: overrides?.ma_may || '',
    ten_may: overrides?.ten_may || '',
    machineRef: overrides?.machineRef || '',
    teamId: overrides?.teamId || ''
  };
}

interface SectionState {
  lines: ProductLine[];
  hinh_anh: string;
  hinh_anh_public_id: string;
  imagePreview: string;
}

function newSectionState(): SectionState {
  return { lines: [newProductLine()], hinh_anh: '', hinh_anh_public_id: '', imagePreview: '' };
}

function newSectionsState(): Record<MaterialType, SectionState> {
  return {
    'Thành phẩm': newSectionState(),
    'Gia công': newSectionState(),
    'SP lỗi': newSectionState(),
    'SP rác': newSectionState()
  };
}

export type AcceptanceReportCreatePrefill = {
  ngay: string;
  ca: string;
  ma_may?: string;
  ten_may?: string;
};

export default function AcceptanceReportForm({
  onBack,
  onOpenList,
  editReport,
  editReportGroup,
  onEditConsumed,
  onEditGroupConsumed,
  createPrefill,
  onCreatePrefillConsumed
}: {
  onBack: () => void;
  onOpenList?: () => void;
  editReport?: AcceptanceReport | null;
  editReportGroup?: AcceptanceReport[] | null;
  onEditConsumed?: () => void;
  onEditGroupConsumed?: () => void;
  createPrefill?: AcceptanceReportCreatePrefill | null;
  onCreatePrefillConsumed?: () => void;
}) {
  const hubShared = useReportFormsSharedOptional();
  const hideLocalHeader = Boolean(hubShared);
  const [machines, setMachines] = useState<MachineOption[]>([]);
  const [productionOrders, setProductionOrders] = useState<ProductionOrderOption[]>([]);
  const [catalogProducts, setCatalogProducts] = useState<ProductSelectOption[]>([]);
  const [hangHongMaterialOptions, setHangHongMaterialOptions] = useState<ProductSelectOption[]>([]);
  const [racMaterialOptions, setRacMaterialOptions] = useState<ProductSelectOption[]>([]);
  const [shiftSettings, setShiftSettings] = useState<ShiftSetting[]>([]);
  const [isLoadingProducts, setIsLoadingProducts] = useState(true);
  const [header, setHeader] = useState<HeaderState>(newHeaderState());
  const [sections, setSections] = useState<Record<MaterialType, SectionState>>(newSectionsState());
  const sectionsRef = useRef(sections);
  sectionsRef.current = sections;
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingType, setEditingType] = useState<MaterialType | null>(null);
  const [editingGroupIds, setEditingGroupIds] = useState<string[] | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [uploadingType, setUploadingType] = useState<MaterialType | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [isQrScannerOpen, setIsQrScannerOpen] = useState(false);
  const [scannerMode, setScannerMode] = useState<'hardware' | 'camera'>('hardware');
  const [isAutoReportOpen, setIsAutoReportOpen] = useState(false);
  const [isLoadingAutoReport, setIsLoadingAutoReport] = useState(false);
  const [autoReportFilter, setAutoReportFilter] = useState({ ngay: todayIso(), ca: '', machineId: '' });
  const [highlightLine, setHighlightLine] = useState<{ type: MaterialType; lineId: string } | null>(null);
  const [activeMaterialTab, setActiveMaterialTab] = useState<MaterialType>('Thành phẩm');
  const [viewingImage, setViewingImage] = useState<WeighingPreviewImage | null>(null);
  const cameraInputRefs = useRef<Record<MaterialType, HTMLInputElement | null>>({
    'Thành phẩm': null,
    'Gia công': null,
    'SP lỗi': null,
    'SP rác': null
  });

  useEffect(() => {
    let cancelled = false;

    (async () => {
      setError('');
      try {
        const load = async (url: string, apply: (data: unknown) => void, label: string) => {
          try {
            const response = await fetch(url);
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Không thể tải ' + label + '.');
            if (!cancelled) apply(data);
          } catch (err) {
            if (!cancelled) {
              const message = err instanceof Error ? err.message : 'Không thể tải ' + label + '.';
              setError(previous => previous ? previous + ' ' + message : message);
            }
          }
        };
        await Promise.all([
          load('/api/danh-sach-may', data => setMachines(normalizeMachines(data)), 'danh sách máy'),
          load('/api/lenh-sx', data => setProductionOrders(normalizeProductionOrders(data)), 'lệnh sản xuất'),
          load('/api/cai-dat', data => setShiftSettings(normalizeShiftSettings(data)), 'ca trong Cài đặt'),
          load('/api/san-pham?format=table', data => setCatalogProducts(normalizeCatalogProducts(data)), 'danh mục sản phẩm')
            .finally(() => { if (!cancelled) setIsLoadingProducts(false); }),
          load('/api/kho-nvl?light=1', data => {
            setHangHongMaterialOptions(normalizeMaterialCatalogOptions(data, isHangHongWarehouse));
            setRacMaterialOptions(normalizeMaterialCatalogOptions(data, isRacWarehouse));
          }, 'danh mục nguyên vật liệu')
        ]);
      } catch (err: any) {
        if (!cancelled) setError(err.message || 'Không thể tải dữ liệu.');
      } finally {
        if (!cancelled) setIsLoadingProducts(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!editReport || machines.length === 0) return;
    startEdit(editReport);
    onEditConsumed?.();
  }, [editReport, machines, onEditConsumed]);

  useEffect(() => {
    if (!editReportGroup?.length || machines.length === 0) return;
    startEditGroup(editReportGroup);
    onEditGroupConsumed?.();
  }, [editReportGroup, machines, onEditGroupConsumed]);

  useEffect(() => {
    if (!createPrefill) return;
    const wantsMachine = Boolean(
      String(createPrefill.ma_may || '').trim() || String(createPrefill.ten_may || '').trim()
    );
    // Chờ danh sách máy nếu prefill có máy, để gắn đúng teamId / machineRef.
    if (wantsMachine && machines.length === 0) return;

    const prefillMay = String(createPrefill.ma_may || createPrefill.ten_may || '').trim();
    const machine =
      machines.find(item => item.code === createPrefill.ma_may) ||
      machines.find(item => item.name === createPrefill.ten_may) ||
      machines.find(item => item.code === createPrefill.ten_may || item.name === createPrefill.ma_may) ||
      machines.find(
        item =>
          prefillMay &&
          (item.code === prefillMay ||
            item.name === prefillMay ||
            item.code.includes(prefillMay) ||
            item.name.includes(prefillMay) ||
            prefillMay.includes(item.code) ||
            prefillMay.includes(item.name))
      ) ||
      null;

    setHeader(
      newHeaderState({
        ngay: createPrefill.ngay,
        ca: createPrefill.ca,
        ma_may: machine?.code || String(createPrefill.ma_may || '').trim(),
        ten_may: machine?.name || String(createPrefill.ten_may || createPrefill.ma_may || '').trim(),
        machineRef: machine?.name || machine?.code || String(createPrefill.ten_may || createPrefill.ma_may || '').trim(),
        teamId: machine?.id || ''
      })
    );
    setSections(newSectionsState());
    setEditingId(null);
    setEditingType(null);
    setEditingGroupIds(null);
    setError('');
    setMessage('');
    onCreatePrefillConsumed?.();
  }, [createPrefill, machines, onCreatePrefillConsumed]);

  useEffect(() => {
    if (!highlightLine) return;
    const timer = window.setTimeout(() => setHighlightLine(null), 2600);
    return () => window.clearTimeout(timer);
  }, [highlightLine]);

  useEffect(() => {
    if (!hubShared) return;
    const machine =
      (hubShared.selectedMachine
        ? machines.find(
            item =>
              item.id === hubShared.selectedMachine!.id ||
              item.code === hubShared.selectedMachine!.code ||
              item.name === hubShared.selectedMachine!.name
          )
        : null) ??
      machines.find(
        item =>
          item.id === hubShared.machineRef ||
          item.code === hubShared.machineRef ||
          item.name === hubShared.machineRef ||
          `${item.code} · ${item.name}` === hubShared.machineRef
      );
    setHeader(prev => ({
      ...prev,
      ngay: hubShared.ngay,
      gio: hubShared.gio,
      ca: hubShared.ca,
      teamId: machine?.id || '',
      machineRef: machine?.name || machine?.code || hubShared.machineRef,
      ma_may: machine?.code || hubShared.machine?.code || '',
      ten_may: machine?.name || hubShared.machine?.name || ''
    }));
  }, [
    hubShared,
    hubShared?.ngay,
    hubShared?.gio,
    hubShared?.ca,
    hubShared?.machineRef,
    hubShared?.selectedMachine,
    hubShared?.machine,
    machines
  ]);

  // Tự tăng "Lần" theo cùng ngày + cùng ca khi tạo phiếu mới
  useEffect(() => {
    if (editingId) return;
    const ngay = header.ngay.trim();
    const ca = header.ca.trim();
    if (!ngay || !ca) return;

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/bao-cao-nghiem-thu?ngay=${encodeURIComponent(ngay)}`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok || cancelled) return;
        const rows = Array.isArray((data as { reports?: unknown }).reports)
          ? ((data as { reports: Record<string, unknown>[] }).reports)
          : [];
        let maxLan = 0;
        rows.forEach(row => {
          if (!row || typeof row !== 'object') return;
          const report = normalizeReportFromApi(row);
          if (report.ca.trim() !== ca) return;
          const parsed = parseInt(report.lan.replace(/[^\d]/g, ''), 10);
          if (Number.isFinite(parsed) && parsed > maxLan) maxLan = parsed;
        });
        if (cancelled) return;
        setHeader(prev => {
          if (prev.ngay.trim() !== ngay || prev.ca.trim() !== ca) return prev;
          return { ...prev, lan: String(maxLan + 1) };
        });
      } catch {
        // Bỏ qua lỗi tải, giữ nguyên giá trị lần hiện tại
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [header.ngay, header.ca, editingId]);

  useEffect(() => {
    if (!highlightLine) return;
    setActiveMaterialTab(highlightLine.type);
  }, [highlightLine]);

  const ordersForSelectedDay = useMemo(
    () => productionOrders.filter(order => order.startDate === header.ngay),
    [productionOrders, header.ngay]
  );

  /** Nguồn Ca duy nhất: trang Cài đặt (`/api/cai-dat`) — dùng native select để HC1/HC2 không bị lọc nhầm. */
  const shiftSelectOptions = useMemo(() => {
    const options = getProductionShiftOptions(shiftSettings);
    const current = header.ca.trim();
    if (
      current &&
      !options.some(
        option =>
          option.value === current ||
          shiftNamesMatch(option.value, current) ||
          shiftNamesMatch(option.label, current)
      )
    ) {
      return [{ value: current, label: current }, ...options];
    }
    return options;
  }, [shiftSettings, header.ca]);

  const autoReportShiftOptions = useMemo(() => {
    const options = getProductionShiftOptions(shiftSettings);
    const current = autoReportFilter.ca.trim();
    if (
      current &&
      !options.some(
        option =>
          option.value === current ||
          shiftNamesMatch(option.value, current) ||
          shiftNamesMatch(option.label, current)
      )
    ) {
      return [{ value: current, label: current }, ...options];
    }
    return options;
  }, [shiftSettings, autoReportFilter.ca]);

  const teamOptions = useMemo(
    () =>
      [...machines]
        .filter(machine => machine.code || machine.name)
        .sort((a, b) => (a.name || a.code).localeCompare(b.name || b.code, 'vi')),
    [machines]
  );

  const orderProductOptions = useMemo(() => {
    if (!header.ca || (!header.ma_may.trim() && !header.ten_may.trim())) return [] as ProductSelectOption[];

    return ordersForSelectedDay
      .filter(
        order =>
          shiftMatches(order.shift, header.ca) &&
          machineMatches(order.machine, header.ma_may, header.ten_may, header.machineRef || header.ten_may || header.ma_may)
      )
      .map(order => ({
        code: productCodeFromOrder(order),
        name: order.productName,
        unit: order.unit && order.unit !== '-' ? order.unit : '',
        totalWeightKg: null
      }))
      .filter(item => item.code && item.code !== '-');
  }, [ordersForSelectedDay, header.ca, header.ma_may, header.ten_may, header.machineRef]);

  const productOptionsByType = useMemo(() => {
    const build = (materialType: MaterialType) => {
      const byCode = new Map<string, ProductSelectOption>();

      const mergeOptions = (products: ProductSelectOption[]) => {
        products.forEach(product => {
          const key = normalizeKey(product.code);
          if (!key) return;
          const existing = byCode.get(key);
          byCode.set(key, {
            code: existing?.code || product.code,
            name: existing?.name || product.name || '',
            // Ưu tiên ĐVT đã có từ Kho hàng (`san_pham.don_vi`), không để lệnh SX / nguồn sau ghi đè.
            unit: existing?.unit || product.unit || '',
            totalWeightKg: existing?.totalWeightKg ?? product.totalWeightKg
          });
        });
      };

      // SP lỗi chỉ chọn mã thuộc Kho hàng hỏng; các tab khác giữ nguồn danh mục hiện tại.
      if (materialType === 'SP lỗi') {
        mergeOptions(hangHongMaterialOptions);
      } else {
        mergeOptions(catalogProducts);
        if (materialType === 'SP rác') mergeOptions(racMaterialOptions);
        mergeOptions(orderProductOptions);
      }

      let options = [...byCode.values()];
      // Tab Sản lượng (Thành phẩm / Gia công): cấm RAC · NHUAKM (đưa sang SP lỗi / SP rác).
      if (materialType === 'Thành phẩm' || materialType === 'Gia công') {
        options = options.filter(option => !isForbiddenSanLuongProductCode(option.code, option.name));
      }
      return options.sort((a, b) => a.code.localeCompare(b.code, 'vi'));
    };

    return {
      'Thành phẩm': build('Thành phẩm'),
      'Gia công': build('Gia công'),
      'SP lỗi': build('SP lỗi'),
      'SP rác': build('SP rác')
    } as Record<MaterialType, ProductSelectOption[]>;
  }, [catalogProducts, hangHongMaterialOptions, racMaterialOptions, orderProductOptions]);

  const updateSection = (type: MaterialType, updater: (section: SectionState) => SectionState) => {
    setSections(prev => ({ ...prev, [type]: updater(prev[type]) }));
  };

  const handleDateChange = (ngay: string) => {
    setHeader(prev => ({ ...prev, ngay, ca: '', ma_may: '', ten_may: '', machineRef: '', teamId: '' }));
    if (!editingId) setSections(newSectionsState());
  };

  const handleShiftChange = (ca: string) => {
    setHeader(prev => ({ ...prev, ca }));
    if (!editingId) setSections(newSectionsState());
  };

  const handleTeamChange = (teamId: string) => {
    const team = machines.find(machine => machine.id === teamId);
    if (!team) {
      setHeader(prev => ({ ...prev, teamId: '', machineRef: '', ma_may: '', ten_may: '' }));
      if (!editingId) setSections(newSectionsState());
      return;
    }

    const machineRef = team.name || team.code;
    setHeader(prev => ({ ...prev, teamId: team.id, machineRef, ma_may: team.code, ten_may: team.name }));
    if (!editingId) setSections(newSectionsState());
  };

  const handleLineProductChange = (type: MaterialType, lineId: string, mat_hang: string) => {
    const currentLines = sectionsRef.current[type].lines;
    if (mat_hang && currentLines.some(line => line.id !== lineId && lineHasProductCode(line, mat_hang))) {
      setError(`Mã SP "${parseQrProductCode(mat_hang)}" đã có trong phiếu ${MATERIAL_TYPE_LABELS[type]}.`);
      return;
    }
    if (
      mat_hang &&
      (type === 'Thành phẩm' || type === 'Gia công') &&
      isForbiddenSanLuongProductCode(mat_hang)
    ) {
      setError(
        `Mã "${parseQrProductCode(mat_hang) || mat_hang}" không dùng trên tab Sản lượng — chọn ở SP lỗi / SP rác (Hàng hỏng).`
      );
      return;
    }

    const match = findProductOption(mat_hang, productOptionsByType[type]);
    updateSection(type, section => ({
      ...section,
      lines: section.lines.map(line =>
        line.id === lineId
          ? {
              ...line,
              mat_hang,
              don_vi: match?.unit || '',
              trong_luong: calculateProductWeight(match, line.so_luong)
            }
          : line
      )
    }));
    setError('');
  };

  const handleLineQuantityChange = (type: MaterialType, lineId: string, so_luong: string) => {
    updateSection(type, section => ({
      ...section,
      lines: section.lines.map(line => {
        if (line.id !== lineId) return line;
        const product = findProductOption(line.mat_hang, productOptionsByType[type]);
        return { ...line, so_luong, trong_luong: calculateProductWeight(product, so_luong) };
      })
    }));
  };

  const handleLineNoteChange = (type: MaterialType, lineId: string, ghi_chu: string) => {
    updateSection(type, section => ({
      ...section,
      lines: section.lines.map(line => (line.id === lineId ? { ...line, ghi_chu } : line))
    }));
  };

  const handleLineWeightChange = (type: MaterialType, lineId: string, trong_luong: string) => {
    updateSection(type, section => ({
      ...section,
      lines: section.lines.map(line => (line.id === lineId ? { ...line, trong_luong } : line))
    }));
  };

  const addProductLine = (type: MaterialType) => {
    updateSection(type, section => ({ ...section, lines: [...section.lines, newProductLine()] }));
  };

  const removeProductLine = (type: MaterialType, lineId: string) => {
    updateSection(type, section => {
      if (section.lines.length <= 1) return section;
      return { ...section, lines: section.lines.filter(line => line.id !== lineId) };
    });
  };

  const handleQrScan = useCallback(
    (raw: string): boolean | 'duplicate' => {
      setMessage('');
      const type: MaterialType = 'Thành phẩm';

      const code = parseQrProductCode(raw);
      if (!code) {
        setError('Mã QR không hợp lệ.');
        return false;
      }

      if (isLoadingProducts) {
        setError('Danh mục sản phẩm đang tải. Vui lòng quét lại sau ít giây.');
        return false;
      }

      const options = productOptionsByType[type];
      const matchedProduct = findProductOption(code, options);
      if (!matchedProduct) {
        setError(`Không tìm thấy mã SP "${code}" trong danh mục.`);
        return false;
      }

      // Dùng mã chuẩn trong danh mục sau khi đã tách phần ngày + serial của tem QR.
      const productCode = matchedProduct.code;
      const unit = matchedProduct.unit;
      const currentLines = sectionsRef.current[type].lines;
      const existingIndex = currentLines.findIndex(line => lineHasProductCode(line, productCode));

      if (existingIndex >= 0) {
        const targetLine = currentLines[existingIndex];
        setHighlightLine({ type, lineId: targetLine.id });
        setError(`Mã SP "${productCode}" đã có trên phiếu, không tăng số lượng.`);
        return 'duplicate';
      }

      const emptyLineIndex = currentLines.findIndex(line => isBlankProductLine(line));
      if (emptyLineIndex >= 0) {
        const targetLine = currentLines[emptyLineIndex];
        const nextLines = currentLines.map((line, index) =>
          index === emptyLineIndex
            ? {
                ...line,
                mat_hang: productCode,
                don_vi: unit || line.don_vi,
                so_luong: '1',
                trong_luong: calculateProductWeight(matchedProduct, '1')
              }
            : line
        );
        updateSection(type, section => ({ ...section, lines: nextLines }));
        setError('');
        setHighlightLine({ type, lineId: targetLine.id });
        setMessage(`Đã thêm mã SP: ${productCode}`);
        return true;
      }

      const nextLine = {
        ...newProductLine(),
        mat_hang: productCode,
        don_vi: unit,
        so_luong: '1',
        trong_luong: calculateProductWeight(matchedProduct, '1')
      };
      updateSection(type, section => ({ ...section, lines: [...currentLines, nextLine] }));
      setError('');
      setHighlightLine({ type, lineId: nextLine.id });
      setMessage(`Đã thêm mã SP: ${productCode}`);
      return true;
    },
    [isLoadingProducts, productOptionsByType]
  );

  const getQrConfirmMessage = useCallback((code: string) => {
    const currentLines = sectionsRef.current['Thành phẩm'].lines;
    const exists = currentLines.some(line => lineHasProductCode(line, code));
    if (exists) {
      return `Mã SP ${code} đã có trên phiếu — hệ thống sẽ không thêm và không tăng SL.`;
    }
    const hasBlankLine = currentLines.some(line => isBlankProductLine(line));
    if (hasBlankLine) {
      return `Đã quét mã ${code}. Bấm Xác nhận để điền vào dòng trống.`;
    }
    return `Đã quét mã ${code}. Bấm Xác nhận để thêm dòng mới.`;
  }, []);

  const scannedQrCount = useMemo(
    () => sections['Thành phẩm'].lines.filter(line => !isBlankProductLine(line)).length,
    [sections]
  );

  const handleImagePick = async (type: MaterialType, file: File | null) => {
    if (!file) return;
    setError('');
    setMessage('');
    setUploadingType(type);
    try {
      const rawDataUrl = await fileToDataUrl(file);
      let dataUrl = rawDataUrl;
      try {
        dataUrl = await compressImageDataUrl(rawDataUrl);
      } catch {
        dataUrl = rawDataUrl;
      }
      updateSection(type, section => ({ ...section, imagePreview: dataUrl, hinh_anh: dataUrl, hinh_anh_public_id: '' }));
      try {
        const uploaded = await uploadImage(dataUrl);
        updateSection(type, section => ({
          ...section,
          hinh_anh: uploaded.imageUrl,
          hinh_anh_public_id: uploaded.imagePublicId,
          imagePreview: uploaded.imageUrl
        }));
        setMessage('Đã chụp ảnh.');
      } catch {
        setMessage('Đã chụp ảnh (sẽ upload khi lưu báo cáo).');
      }
    } catch (err: any) {
      updateSection(type, section => ({ ...section, imagePreview: '', hinh_anh: '', hinh_anh_public_id: '' }));
      setError(err.message || 'Không thể đọc file ảnh.');
    } finally {
      setUploadingType(null);
    }
  };

  const pickImage = (type: MaterialType) => {
    if (uploadingType) return;
    cameraInputRefs.current[type]?.click();
  };

  const resolveImageForSave = async (section: SectionState) => {
    const source = section.hinh_anh.trim() || section.imagePreview.trim();
    if (!source) return null;
    if (!source.startsWith('data:')) {
      return { hinh_anh: source, hinh_anh_public_id: section.hinh_anh_public_id || '' };
    }
    let dataUrl = source;
    try {
      dataUrl = await compressImageDataUrl(source);
    } catch {
      dataUrl = source;
    }
    const uploaded = await uploadImage(dataUrl);
    return { hinh_anh: uploaded.imageUrl, hinh_anh_public_id: uploaded.imagePublicId };
  };

  const resetAll = () => {
    setEditingId(null);
    setEditingType(null);
    setEditingGroupIds(null);
    setHeader(newHeaderState());
    setSections(newSectionsState());
    setActiveMaterialTab('Thành phẩm');
    setMessage('');
    setError('');
  };

  const startEdit = (report: AcceptanceReport) => {
    const linked =
      machines.find(machine => machine.code === report.ma_may) ??
      machines.find(machine => machine.name === report.ten_may) ??
      machines.find(machine => machine.code === report.ten_may || machine.name === report.ma_may) ??
      null;
    const machineRef = report.ten_may || report.ma_may;
    const type: MaterialType = isMaterialType(report.loai_vat_tu) ? report.loai_vat_tu : 'Thành phẩm';

    setEditingId(report.id);
    setEditingType(type);
    setActiveMaterialTab(type);
    setEditingGroupIds(null);
    setHeader({
      ngay: report.ngay || todayIso(),
      ca: report.ca,
      lan: report.lan || '1',
      gio: report.gio || nowTimeValue(),
      ma_may: report.ma_may,
      ten_may: report.ten_may,
      machineRef,
      teamId: linked?.id ?? ''
    });
    setSections(prev => ({
      ...newSectionsState(),
      [type]: {
        lines: [productLineFromReport(report)],
        hinh_anh: report.hinh_anh,
        hinh_anh_public_id: report.hinh_anh_public_id || '',
        imagePreview: report.hinh_anh
      }
    }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const startEditGroup = (reports: AcceptanceReport[]) => {
    const first = reports[0];
    if (!first) return;
    const linked =
      machines.find(machine => machine.code === first.ma_may) ??
      machines.find(machine => machine.name === first.ten_may) ??
      machines.find(machine => machine.code === first.ten_may || machine.name === first.ma_may) ??
      null;
    const nextSections = newSectionsState();
    for (const type of MATERIAL_TYPES) {
      const typeReports = reports.filter(report =>
        (isMaterialType(report.loai_vat_tu) ? report.loai_vat_tu : 'Thành phẩm') === type
      );
      if (typeReports.length === 0) continue;
      const imageReport = typeReports.find(report => report.hinh_anh) ?? typeReports[0];
      nextSections[type] = {
        lines: typeReports.map(report => productLineFromReport(report)),
        hinh_anh: imageReport.hinh_anh,
        hinh_anh_public_id: imageReport.hinh_anh_public_id || '',
        imagePreview: imageReport.hinh_anh
      };
    }

    setEditingId(first.id);
    setEditingType(null);
    setEditingGroupIds(reports.map(report => report.id));
    const firstFilledType =
      MATERIAL_TYPES.find(type => nextSections[type].lines.some(line => !isBlankProductLine(line))) ||
      'Thành phẩm';
    setActiveMaterialTab(firstFilledType);
    setHeader({
      ngay: first.ngay || todayIso(),
      ca: first.ca,
      lan: first.lan || '1',
      gio: first.gio || nowTimeValue(),
      ma_may: first.ma_may,
      ten_may: first.ten_may,
      machineRef: first.ten_may || first.ma_may,
      teamId: linked?.id ?? ''
    });
    setSections(nextSections);
    setError('');
    setMessage('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const parseLineQuantity = (value: string) => Number(String(value).replace(',', '.'));

  const validateHeader = () => {
    if (!header.ngay.trim()) return 'Vui lòng chọn ngày.';
    if (!header.ca.trim()) return 'Vui lòng chọn ca.';
    if (!header.ma_may.trim() && !header.ten_may.trim()) return 'Vui lòng chọn máy.';
    if (!header.lan.trim()) return 'Vui lòng nhập lần ghi nhận.';
    return null;
  };

  type PreparedLine = ProductLine & {
    soLuong: number;
    soLuongAi: number | null;
    trongLuong: number | null;
  };

  const validateSectionLines = (type: MaterialType, section: SectionState): PreparedLine[] | string => {
    const validLines = section.lines
      .map(line => {
        const soLuong = parseLineQuantity(line.so_luong);
        const soLuongAiRaw = line.so_luong_ai.trim();
        const soLuongAi = soLuongAiRaw ? parseLineQuantity(soLuongAiRaw) : null;
        const trongLuong = line.trong_luong.trim() ? parseLineQuantity(line.trong_luong) : null;
        return { ...line, soLuong, soLuongAi, trongLuong };
      })
      .filter(line => line.mat_hang.trim() || line.so_luong.trim());

    if (validLines.length === 0) {
      return `Phiếu ${MATERIAL_TYPE_LABELS[type]}: vui lòng thêm ít nhất một dòng mã SP và số lượng.`;
    }

    for (const line of validLines) {
      if (!line.mat_hang.trim()) {
        return `Phiếu ${MATERIAL_TYPE_LABELS[type]}: vui lòng chọn mã SP cho từng dòng.`;
      }
      if (!Number.isFinite(line.soLuong) || line.soLuong <= 0) {
        return `Phiếu ${MATERIAL_TYPE_LABELS[type]}: ${
          acceptanceUsesAiCompare(type) ? 'số công nhân điền' : 'số lượng'
        } phải lớn hơn 0 (${line.mat_hang}).`;
      }
      if (line.trongLuong !== null && (!Number.isFinite(line.trongLuong) || line.trongLuong < 0)) {
        return `Phiếu ${MATERIAL_TYPE_LABELS[type]}: trọng lượng không hợp lệ (${line.mat_hang}).`;
      }
      if (
        acceptanceUsesAiCompare(type) &&
        acceptanceLineNeedsNote(line.so_luong_ai, line.so_luong) &&
        !line.ghi_chu.trim()
      ) {
        return `Phiếu ${MATERIAL_TYPE_LABELS[type]}: ${line.mat_hang} — sửa tay / không thừa kế từ trạm cân AI thì phải nhập ghi chú.`;
      }
    }

    return validLines;
  };

  const buildLineSavePayload = (type: MaterialType, line: PreparedLine) => ({
    mat_hang: line.mat_hang,
    don_vi: line.don_vi,
    so_luong: line.soLuong,
    so_luong_ai: acceptanceUsesAiCompare(type) ? line.soLuongAi : null,
    trong_luong: line.trongLuong,
    don_vi_trong_luong: line.don_vi_trong_luong || 'Kg',
    ghi_chu: line.ghi_chu.trim() || null
  });

  const handleUpdateSingle = async () => {
    if (!editingId || !editingType) return;
    const headerError = validateHeader();
    if (headerError) {
      setError(showSaveFailure(headerError));
      return;
    }
    const section = sections[editingType];
    const prepared = validateSectionLines(editingType, section);
    if (typeof prepared === 'string') {
      setError(showSaveFailure(prepared));
      return;
    }

    setIsSaving(true);
    setError('');
    setMessage('');
    try {
      const resolvedImage = (await resolveImageForSave(section)) ?? {
        hinh_anh: '',
        hinh_anh_public_id: ''
      };
      const line = prepared[0];
      const res = await fetch(`/api/bao-cao-nghiem-thu/${editingId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ngay: header.ngay,
          ca: header.ca,
          lan: header.lan,
          gio: header.gio,
          ma_may: header.ma_may,
          ten_may: header.ten_may,
          loai_vat_tu: editingType,
          hinh_anh: resolvedImage.hinh_anh || null,
          hinh_anh_public_id: resolvedImage.hinh_anh_public_id || null,
          ...buildLineSavePayload(editingType, line)
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(readApiErrorMessage(res, data, 'Không thể lưu báo cáo sản lượng.'));
      const okMsg = 'Đã cập nhật báo cáo sản lượng.';
      setMessage(okMsg);
      showAppToast(okMsg);
      resetAll();
    } catch (err: any) {
      setError(showSaveFailure(err, 'Không thể lưu báo cáo sản lượng.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdateGroup = async () => {
    const groupIds = editingGroupIds;
    if (!groupIds) return;
    const headerError = validateHeader();
    if (headerError) {
      setError(showSaveFailure(headerError));
      return;
    }

    const filledTypes = MATERIAL_TYPES.filter(type => sections[type].lines.some(line => !isBlankProductLine(line)));
    if (filledTypes.length === 0) {
      setError(showSaveFailure('Vui lòng giữ lại ít nhất một dòng trong báo cáo.'));
      return;
    }

    const preparedByType = new Map<MaterialType, PreparedLine[]>();
    for (const type of filledTypes) {
      const prepared = validateSectionLines(type, sections[type]);
      if (typeof prepared === 'string') {
        setError(showSaveFailure(prepared));
        return;
      }
      preparedByType.set(type, prepared);
    }

    setIsSaving(true);
    setError('');
    setMessage('');
    const createdIds: string[] = [];
    const retainedIds = new Set<string>();
    let writesComplete = false;
    try {
      const resolvedImages = new Map<MaterialType, { hinh_anh: string; hinh_anh_public_id: string }>();
      for (const type of filledTypes) {
        const resolved = await resolveImageForSave(sections[type]);
        if (resolved) resolvedImages.set(type, resolved);
      }

      // ponytail: use existing per-row endpoints; a DB transaction is the upgrade if atomic group edits become necessary.
      for (const type of filledTypes) {
        const image = resolvedImages.get(type) ?? { hinh_anh: '', hinh_anh_public_id: '' };
        for (const line of preparedByType.get(type) ?? []) {
          const existing = groupIds.includes(line.id);
          const res = await fetch(
            existing
              ? `/api/bao-cao-nghiem-thu/${encodeURIComponent(line.id)}`
              : '/api/bao-cao-nghiem-thu',
            {
              method: existing ? 'PATCH' : 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                ngay: header.ngay,
                ca: header.ca,
                lan: header.lan,
                gio: header.gio,
                ma_may: header.ma_may,
                ten_may: header.ten_may,
                allowPrinted: true,
                loai_vat_tu: type,
                hinh_anh: image.hinh_anh || null,
                hinh_anh_public_id: image.hinh_anh_public_id || null,
                ...buildLineSavePayload(type, line)
              })
            }
          );
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(readApiErrorMessage(res, data, 'Không thể cập nhật báo cáo sản lượng.'));
          if (existing) retainedIds.add(line.id);
          else if (data.report?.id) createdIds.push(String(data.report.id));
        }
      }

      writesComplete = true;
      for (const id of createdIds) retainedIds.add(id);
      for (const id of groupIds.filter(id => !retainedIds.has(id))) {
        const res = await fetch(`/api/bao-cao-nghiem-thu/${encodeURIComponent(id)}`, { method: 'DELETE' });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Không thể xóa dòng đã bỏ khỏi báo cáo.');
      }

      const okMsg = `Đã cập nhật toàn bộ báo cáo (${retainedIds.size} dòng).`;
      setMessage(okMsg);
      showAppToast(okMsg);
      resetAll();
    } catch (err: any) {
      if (!writesComplete) {
        await Promise.all(
          createdIds.map(id => fetch(`/api/bao-cao-nghiem-thu/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => undefined))
        );
      }
      setError(showSaveFailure(err, 'Không thể cập nhật toàn bộ báo cáo sản lượng.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveAll = async () => {
    const headerError = validateHeader();
    if (headerError) {
      setError(showSaveFailure(headerError));
      return;
    }

    const filledTypes = MATERIAL_TYPES.filter(type => sections[type].lines.some(line => !isBlankProductLine(line)));
    if (filledTypes.length === 0) {
      setError(showSaveFailure('Vui lòng nhập ít nhất một phiếu (Thành phẩm / Gia công / SP lỗi / SP rác).'));
      return;
    }

    const preparedByType = new Map<MaterialType, PreparedLine[]>();
    for (const type of filledTypes) {
      const prepared = validateSectionLines(type, sections[type]);
      if (typeof prepared === 'string') {
        setError(showSaveFailure(prepared));
        return;
      }
      preparedByType.set(type, prepared);
    }

    setIsSaving(true);
    setError('');
    setMessage('');
    try {
      const summary: string[] = [];
      let totalSaved = 0;
      for (const type of filledTypes) {
        const section = sections[type];
        const resolvedImage = (await resolveImageForSave(section)) ?? {
          hinh_anh: '',
          hinh_anh_public_id: ''
        };
        const validLines = preparedByType.get(type) ?? [];
        let savedForType = 0;
        for (const line of validLines) {
          const res = await fetch('/api/bao-cao-nghiem-thu', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ngay: header.ngay,
              ca: header.ca,
              lan: header.lan,
              gio: header.gio,
              ma_may: header.ma_may,
              ten_may: header.ten_may,
              loai_vat_tu: type,
              hinh_anh: resolvedImage.hinh_anh || null,
              hinh_anh_public_id: resolvedImage.hinh_anh_public_id || null,
              ...buildLineSavePayload(type, line)
            })
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(readApiErrorMessage(res, data, 'Không thể lưu báo cáo sản lượng.'));
          savedForType += 1;
          totalSaved += 1;
        }
        summary.push(`${MATERIAL_TYPE_LABELS[type]}: ${savedForType} dòng`);
      }

      const okMsg = `Đã lưu ${totalSaved} dòng báo cáo độc lập (${summary.join(', ')}).`;
      setMessage(okMsg);
      showAppToast(okMsg);
      resetAll();
    } catch (err: any) {
      setError(showSaveFailure(err, 'Không thể lưu báo cáo sản lượng.'));
    } finally {
      setIsSaving(false);
    }
  };

  const teamSelectValue =
    header.teamId ||
    machines.find(machine => machine.id === header.machineRef)?.id ||
    machines.find(machine => machine.code === header.ma_may || machine.name === header.ten_may)?.id ||
    '';

  const openAutoReport = () => {
    setAutoReportFilter({ ngay: header.ngay || todayIso(), ca: header.ca, machineId: teamSelectValue });
    setError('');
    setIsAutoReportOpen(true);
  };

  const handleAutoReport = async () => {
    const { ngay, ca, machineId } = autoReportFilter;
    const machine = machines.find(item => item.id === machineId);
    if (!ngay || !ca || !machine) {
      setError('Vui lòng chọn đủ ngày, ca và máy.');
      return;
    }

    setIsLoadingAutoReport(true);
    setError('');
    setMessage('');
    try {
      const params = new URLSearchParams({ from: ngay, to: ngay, all: '1', images: '0', dateBy: 'ngay' });
      const response = await fetch(`/api/can-tu-dong?${params.toString()}`);
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(readApiErrorMessage(response, data, 'Không thể tải phiếu cân AI.'));
      }

      const records = Array.isArray(data.records) ? (data.records as AiWeighingRecord[]) : [];
      const machineKeys = [machine.code, machine.name, `${machine.code} · ${machine.name}`]
        .map(normalizeKey).filter(Boolean);
      const matched = records.filter(record =>
        shiftMatches(String(record.ca ?? ''), ca) &&
        [record.may, record.machine, record.ma_may, record.ten_may]
          .some(value => Boolean(value) && machineKeys.includes(normalizeKey(String(value))))
      );
      if (matched.length === 0) {
        throw new Error('Không có phiếu cân AI phù hợp với ngày, ca và máy đã chọn.');
      }

      const quantities = new Map<
        string,
        { code: string; unit: string; quantity: number; rollWeightKg: number }
      >();
      let skipped = 0;
      matched.forEach(record => {
        const qrProductCode = parseQrProductCode(String(record.qr_code ?? ''));
        if (!qrProductCode) {
          skipped += 1;
          return;
        }
        // ĐVT lấy từ Kho hàng (`/kho-hang` · san_pham.don_vi), khớp tiền tố Mã SP — không dùng unit phiếu cân AI.
        const catalog = findProductOption(qrProductCode, catalogProducts);
        const product = findProductOption(qrProductCode, productOptionsByType['Thành phẩm']);
        const code = autoReportGroupCode(catalog?.code || product?.code || qrProductCode);
        if (isForbiddenSanLuongProductCode(code, catalog?.name || product?.name || '')) {
          skipped += 1;
          return;
        }
        const key = normalizeKey(code);
        const current = quantities.get(key);
        const rollKg = resolveCanSpKg(record);
        const unitFromKhoHang = String(catalog?.unit || product?.unit || current?.unit || '').trim();
        quantities.set(key, {
          code,
          unit: unitFromKhoHang,
          quantity: (current?.quantity ?? 0) + 1,
          rollWeightKg: (current?.rollWeightKg ?? 0) + (rollKg ?? 0)
        });
      });
      if (quantities.size === 0) {
        throw new Error('Phiếu cân AI không có mã QR sản phẩm hợp lệ.');
      }

      const missingUnit = [...quantities.values()].filter(item => !item.unit).length;
      const lines = [...quantities.values()].map(({ code, unit, quantity, rollWeightKg }) => ({
        ...newProductLine(),
        mat_hang: code,
        don_vi: unit,
        so_luong: String(quantity),
        so_luong_ai: String(quantity),
        ghi_chu: '',
        // Trọng lượng cuộn = tổng cột «Cân sản phẩm» (cả lõi, chưa trừ bì)
        trong_luong: rollWeightKg > 0 ? formatAutoWeight(rollWeightKg) : ''
      }));
      setHeader(prev => ({ ...prev, ngay, ca, teamId: machine.id, ma_may: machine.code,
        ten_may: machine.name, machineRef: machine.name || machine.code }));
      updateSection('Thành phẩm', section => ({ ...section, lines }));
      setIsAutoReportOpen(false);
      setMessage(
        `Đã tự động điền ${lines.length} mã SP (gom theo tiền tố) từ ${matched.length} phiếu cân AI (SL = tổng số lần cân, TL = tổng Cân sản phẩm / trọng lượng cuộn, ĐVT từ Kho hàng)${
          skipped ? `; bỏ qua ${skipped} bản ghi không có QR hợp lệ` : ''
        }${missingUnit ? `; ${missingUnit} mã chưa có ĐVT trên /kho-hang` : ''}.`
      );
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không thể tạo báo cáo tự động.');
    } finally {
      setIsLoadingAutoReport(false);
    }
  };

  const isIndividualEdit = Boolean(editingId && editingType && !editingGroupIds);
  const visibleTypes = isIndividualEdit && editingType ? ([editingType] as MaterialType[]) : [...MATERIAL_TYPES];
  const activeType = visibleTypes.includes(activeMaterialTab) ? activeMaterialTab : visibleTypes[0];

  return (
    <div className="space-y-2 pb-1">
      <section className="overflow-hidden rounded-md border border-zinc-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 px-2.5 py-1.5">
          <h2 className="min-w-0 flex-1 text-sm font-black text-zinc-950">
            {editingGroupIds
              ? 'Sửa toàn bộ báo cáo sản lượng'
              : editingId
                ? `Sửa phiếu ${MATERIAL_TYPE_TITLE_LABELS[editingType || 'Thành phẩm']}`
                : 'Báo cáo sản lượng'}
          </h2>
          <div className="flex shrink-0 items-center gap-1.5">
            {!editingId && (
              <button
                type="button"
                onClick={resetAll}
                disabled={isSaving || Boolean(uploadingType)}
                className="inline-flex h-7 shrink-0 items-center rounded-md border border-zinc-200 bg-white px-2 text-[10px] font-bold text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-60"
              >
                Làm mới
              </button>
            )}
            {!editingId && (
              <button
                type="button"
                onClick={handleSaveAll}
                disabled={isSaving || Boolean(uploadingType)}
                className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md bg-[#ef1b2d] px-2.5 text-[10px] font-extrabold text-white transition hover:bg-[#b30d1c] disabled:opacity-60"
              >
                {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                Lưu báo cáo
              </button>
            )}
            {editingGroupIds ? (
              <>
                <button
                  type="button"
                  onClick={resetAll}
                  disabled={isSaving || Boolean(uploadingType)}
                  className="inline-flex h-7 shrink-0 items-center rounded-md border border-zinc-200 bg-white px-2 text-[10px] font-bold text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-60"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={() => void handleUpdateGroup()}
                  disabled={isSaving || Boolean(uploadingType)}
                  className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md bg-[#ef1b2d] px-2.5 text-[10px] font-extrabold text-white transition hover:bg-[#b30d1c] disabled:opacity-60"
                >
                  {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  Lưu cả báo cáo
                </button>
              </>
            ) : null}
            {onOpenList && (
              <button
                type="button"
                onClick={onOpenList}
                className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-zinc-200 px-2 text-[10px] font-bold text-zinc-700 transition hover:bg-zinc-50"
              >
                <List className="h-3.5 w-3.5" />
                <span className="hidden min-[380px]:inline">Danh sách</span>
              </button>
            )}
            <button
              type="button"
              onClick={onBack}
              className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-zinc-200 px-2 text-[10px] font-bold text-zinc-700 transition hover:bg-zinc-50"
              aria-label="Quay lại"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span className="hidden min-[380px]:inline">Quay lại</span>
            </button>
          </div>
        </div>

        <div className="space-y-2 bg-zinc-50 p-2 sm:p-2.5">
          {hideLocalHeader ? (
            <div className="grid max-w-[8rem] grid-cols-1 gap-1.5">
              <label className="field-cell">
                <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Lần</span>
                <input
                  value={header.lan}
                  onChange={e => setHeader(prev => ({ ...prev, lan: e.target.value }))}
                  className={`${inputClass} h-9`}
                  placeholder="VD: 1"
                />
              </label>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              <label className="field-cell">
                <span className="flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-zinc-500">
                  <CalendarDays className="h-3.5 w-3.5 text-[#ef1b2d]" /> Ngày
                </span>
                <input type="date" value={header.ngay} onChange={e => handleDateChange(e.target.value)} className={inputClass} />
              </label>
              <label className="field-cell">
                <span className="flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-zinc-500">
                  <Cpu className="h-3.5 w-3.5 text-[#ef1b2d]" /> Máy
                </span>
                <ComboSelect
                  value={teamSelectValue}
                  onChange={handleTeamChange}
                  options={teamOptions}
                  placeholder="Chọn máy..."
                  inputClassName={inputClass}
                  comboboxMode
                  comboboxSearchable={false}
                  matchDropdownWidth
                  getValue={item => (item as MachineOption).id}
                  getLabel={item => {
                    const team = item as MachineOption;
                    return team.code && team.name && team.code !== team.name
                      ? `${team.code} · ${team.name}`
                      : team.name || team.code;
                  }}
                />
              </label>
              <label className="field-cell">
                <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">
                  Ca
                </span>
                <select
                  value={header.ca}
                  onChange={event => handleShiftChange(event.target.value)}
                  disabled={shiftSelectOptions.length === 0}
                  className={`${inputClass} disabled:cursor-not-allowed disabled:opacity-60`}
                >
                  <option value="">
                    {shiftSelectOptions.length > 0 ? 'Chọn ca...' : 'Chưa có ca trong Cài đặt'}
                  </option>
                  {shiftSelectOptions.map(option => (
                    <option key={option.value} value={option.value}>
                      {option.label || option.value}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex gap-3">
                <label className="field-cell flex-1">
                  <span className="flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-zinc-500">
                    <Clock3 className="h-3.5 w-3.5 text-[#ef1b2d]" /> Giờ
                  </span>
                  <input
                    type="time"
                    value={header.gio}
                    onChange={e => setHeader(prev => ({ ...prev, gio: e.target.value }))}
                    className={`${inputClass} h-9`}
                  />
                </label>
                <label className="field-cell flex-1">
                  <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Lần</span>
                  <input
                    value={header.lan}
                    onChange={e => setHeader(prev => ({ ...prev, lan: e.target.value }))}
                    className={`${inputClass} h-9`}
                    placeholder="VD: 1"
                  />
                </label>
              </div>
            </div>
          )}
        </div>
      </section>

      {(() => {
        const type = activeType;
        const section = sections[type];
        const productSelectOptions = productOptionsByType[type];
        const isUploading = uploadingType === type;
        const usesAiCompare = acceptanceUsesAiCompare(type);
        const productLineGridClass = usesAiCompare ? productLineGridClassAi : productLineGridClassSimple;
        return (
          <section className="overflow-hidden rounded-md border border-zinc-200 bg-white shadow-sm">
            {visibleTypes.length > 1 ? (
              <div
                role="tablist"
                aria-label="Loại phiếu báo cáo sản lượng"
                className="flex items-end gap-1 overflow-x-auto border-b border-zinc-200 bg-zinc-50 px-1.5 pt-1.5 scrollbar-thin"
              >
                {visibleTypes.map((tabType, index) => {
                  const active = tabType === type;
                  const filledCount = sections[tabType].lines.filter(line => !isBlankProductLine(line)).length;
                  const hasImage = Boolean(sections[tabType].imagePreview || sections[tabType].hinh_anh);
                  return (
                    <button
                      key={tabType}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveMaterialTab(tabType)}
                      className={`relative shrink-0 rounded-t-lg px-2.5 pt-2 text-left transition sm:px-3 ${
                        active
                          ? 'z-10 -mb-px border border-b-white border-zinc-200 bg-white pb-2.5 text-zinc-900'
                          : 'z-0 mb-px border border-transparent bg-zinc-100/90 pb-2 text-zinc-600 hover:bg-zinc-200/80 hover:text-zinc-800'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 whitespace-nowrap">
                        <span
                          className={`inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded px-1 text-[10px] font-black tabular-nums leading-none ${
                            active ? 'bg-[#ef1b2d] text-white' : 'bg-zinc-200/90 text-zinc-600'
                          }`}
                        >
                          {index + 1}
                        </span>
                        <span className="text-[12px] font-bold leading-tight">
                          {MATERIAL_TYPE_LABELS[tabType]}
                        </span>
                        {filledCount > 0 ? (
                          <span
                            className={`inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full px-1.5 text-[10px] font-black tabular-nums ${
                              active ? 'bg-emerald-100 text-emerald-800' : 'bg-zinc-200 text-zinc-600'
                            }`}
                            title={`${filledCount} dòng · ${hasImage ? 'đã có ảnh' : 'chưa có ảnh'}`}
                          >
                            {filledCount}
                          </span>
                        ) : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 px-3 py-2.5 sm:px-4 sm:py-3">
                <h3 className="min-w-0 flex-1 text-sm font-black text-zinc-950">
                  Phiếu {MATERIAL_TYPE_TITLE_LABELS[type]}
                </h3>
              </div>
            )}

            <div role="tabpanel" className="bg-white p-3 sm:p-4">
              {usesAiCompare ? (
                <p className="mb-2 text-[11px] font-semibold leading-4 text-zinc-500">
                  Số AI = trạm cân AI (Tự động BC). Số CN = công nhân điền. Lệch AI hoặc không thừa kế từ trạm cân → phải có ghi chú mới lưu.
                </p>
              ) : (
                <p className="mb-2 text-[11px] font-semibold leading-4 text-zinc-500">
                  Phiếu này không đối chiếu trạm cân AI — chỉ nhập số lượng (và ghi chú nếu cần).
                </p>
              )}
              <RepeatableLinesBlock
                title="Mã SP & số lượng"
                required
                showColumnHeaders
                gridTemplateClass={productLineGridClass}
                noWrapHeader
                horizontalScroll
                onAdd={() => addProductLine(type)}
                addLabel="Thêm dòng"
                hideAddButton={isIndividualEdit}
                addButtonClassName="flex h-8 items-center gap-1 rounded-lg border border-[#ef1b2d] bg-[#ef1b2d] px-2.5 text-[11px] font-extrabold text-white transition hover:bg-[#b30d1c]"
                mobileHeader={
                  <div className={`grid ${productLineGridClass} items-end gap-2 border-b border-zinc-200/80 pb-1.5`}>
                    <span className={`${mobileProductColumnLabelClass} justify-self-center text-center`}>STT</span>
                    <span className={mobileProductColumnLabelClass}>Mã SP *</span>
                    <span className={mobileProductColumnLabelClass}>Tên SP</span>
                    <span className={`${mobileProductColumnLabelClass} text-center`}>ĐVT</span>
                    {usesAiCompare ? (
                      <span className={`${mobileProductColumnLabelClass} text-center`}>Số AI</span>
                    ) : null}
                    <span className={`${mobileProductColumnLabelClass} text-center`}>
                      {usesAiCompare ? 'Số CN *' : 'SL *'}
                    </span>
                    <span className={mobileProductColumnLabelClass}>Ghi chú</span>
                    <span className={`${mobileProductColumnLabelClass} text-center`}>Trọng lượng</span>
                    <span className={`${mobileProductColumnLabelClass} text-center`}>Đơn vị</span>
                    <span />
                  </div>
                }
                extraHeaderButtons={
                  !editingId ? (
                    <div className="flex items-center gap-1.5">
                      {type === 'Thành phẩm' ? (
                        <button
                          type="button"
                          onClick={openAutoReport}
                          className="flex h-8 items-center gap-1 rounded-lg border border-[#ef1b2d] bg-[#ef1b2d] px-2.5 text-[11px] font-extrabold text-white transition hover:bg-[#b30d1c]"
                          aria-label="Tạo báo cáo tự động từ phiếu cân AI"
                          title="Chọn ngày, ca và máy để lấy dữ liệu phiếu cân AI"
                        >
                          <Scale className="h-3.5 w-3.5 shrink-0" />
                          <span>Tự động BC</span>
                        </button>
                      ) : null}
                      {type === 'Thành phẩm' ? (
                        <button
                          type="button"
                          onClick={() => {
                            setScannerMode('camera');
                            setIsQrScannerOpen(true);
                          }}
                          className="hidden"
                          aria-label="Quét QR mã SP bằng camera"
                          title="Quét QR mã SP bằng camera"
                        >
                          <ScanBarcode className="h-3.5 w-3.5 shrink-0" />
                          <span className="hidden min-[380px]:inline">Quét ĐT</span>
                        </button>
                      ) : null}
                    </div>
                  ) : undefined
                }
                columns={[
                  { key: 'stt', label: 'STT', className: 'justify-self-center text-center' },
                  { key: 'mat_hang', label: 'Mã SP', required: true },
                  { key: 'ten_sp', label: 'Tên SP' },
                  { key: 'don_vi', label: 'ĐVT' },
                  ...(usesAiCompare
                    ? [{ key: 'so_luong_ai', label: 'Số AI' } as const]
                    : []),
                  {
                    key: 'so_luong',
                    label: usesAiCompare ? 'Số CN' : 'SL',
                    required: true
                  },
                  {
                    key: 'ghi_chu',
                    label: 'Ghi chú',
                    required:
                      usesAiCompare &&
                      section.lines.some(line =>
                        acceptanceLineNeedsNote(line.so_luong_ai, line.so_luong)
                      )
                  },
                  { key: 'trong_luong', label: 'Trọng lượng' },
                  { key: 'don_vi_trong_luong', label: 'Đơn vị' },
                  { key: 'actions', label: '' }
                ]}
              >
                {section.lines.map((line, index) => {
                  const matchedProduct = findProductOption(line.mat_hang, productSelectOptions);
                  const productName = matchedProduct?.name || '';
                  const needsNote =
                    usesAiCompare && acceptanceLineNeedsNote(line.so_luong_ai, line.so_luong);
                  return (
                    <RepeatableLineRow
                      key={line.id}
                      gridTemplateClass={productLineGridClass}
                      className={
                        highlightLine && highlightLine.type === type && highlightLine.lineId === line.id
                          ? 'line-added-flash rounded-lg'
                          : ''
                      }
                    >
                      <div className="flex min-w-0 items-center justify-center justify-self-center">
                        <span className="flex h-10 w-7 items-center justify-center rounded-md bg-[#ef1b2d] text-[11px] font-black text-white">
                          {index + 1}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <SearchableSelect
                          value={line.mat_hang}
                          onChange={code => handleLineProductChange(type, line.id, code)}
                          options={productSelectOptions}
                          placeholder="Mã SP"
                          isLoading={isLoadingProducts}
                          inputClassName={inputClass}
                          getValue={item => (item as ProductSelectOption).code}
                          getLabel={item => {
                            const product = item as ProductSelectOption;
                            return product.name ? `${product.code} · ${product.name}` : product.code;
                          }}
                          getDisplayLabel={item => (item as ProductSelectOption).code}
                          getSearchText={item => {
                            const product = item as ProductSelectOption;
                            return `${product.code} ${product.name}`.trim();
                          }}
                          renderOption={item => renderProductOption(item as ProductSelectOption)}
                        />
                      </div>
                      <div className="min-w-0">
                        <div
                          className={`${inputClass} flex h-auto min-h-10 items-center whitespace-normal break-words bg-zinc-50 py-2 leading-snug text-zinc-700`}
                          title={productName || undefined}
                          aria-label="Tên SP"
                        >
                          {productName || (
                            <span className="font-semibold text-zinc-400">Tự động theo mã SP</span>
                          )}
                        </div>
                      </div>
                      <div className="min-w-0">
                        <input
                          value={line.don_vi}
                          readOnly
                          className={`${inputClass} bg-zinc-50 px-1.5 text-center text-zinc-600 sm:px-3 sm:text-left`}
                          placeholder="-"
                          aria-label="ĐVT"
                        />
                      </div>
                      {usesAiCompare ? (
                        <div className="min-w-0">
                          <input
                            value={line.so_luong_ai}
                            readOnly
                            className={`${inputClass} bg-zinc-50 px-1.5 text-center text-zinc-600 sm:px-3 sm:text-left`}
                            placeholder="—"
                            aria-label="Số AI điền"
                            title="Số AI điền từ trạm cân"
                          />
                        </div>
                      ) : null}
                      <div className="min-w-0">
                        <input
                          value={line.so_luong}
                          onChange={e => handleLineQuantityChange(type, line.id, e.target.value)}
                          className={`${inputClass} px-1.5 text-center sm:px-3 sm:text-left ${
                            needsNote ? 'border-amber-300' : ''
                          }`}
                          inputMode="decimal"
                          placeholder="0"
                          aria-label={usesAiCompare ? 'Số công nhân điền' : 'Số lượng'}
                          title={usesAiCompare ? 'Số công nhân điền' : 'Số lượng'}
                        />
                      </div>
                      <div className="min-w-0">
                        <input
                          value={line.ghi_chu}
                          onChange={e => handleLineNoteChange(type, line.id, e.target.value)}
                          className={`${inputClass} px-1.5 sm:px-2 ${
                            needsNote && !line.ghi_chu.trim() ? 'border-rose-300 bg-rose-50' : ''
                          }`}
                          placeholder={needsNote ? 'Bắt buộc ghi chú' : 'Ghi chú'}
                          aria-label="Ghi chú"
                          required={needsNote}
                        />
                      </div>
                      <div className="min-w-0">
                        <input
                          value={line.trong_luong}
                          onChange={e => handleLineWeightChange(type, line.id, e.target.value)}
                          className={`${inputClass} px-1.5 text-center sm:px-3 sm:text-left`}
                          inputMode="decimal"
                          placeholder="0"
                          aria-label="Trọng lượng"
                        />
                      </div>
                      <div className="min-w-0">
                        <input
                          value="Kg"
                          readOnly
                          className={`${inputClass} bg-zinc-50 px-1.5 text-center text-zinc-600 sm:px-3 sm:text-left`}
                          aria-label="Đơn vị trọng lượng"
                        />
                      </div>
                      <div className="flex min-w-0 items-center justify-center">
                        {!isIndividualEdit && section.lines.length > 1 ? (
                          <button
                            type="button"
                            onClick={() => removeProductLine(type, line.id)}
                            className="inline-flex h-10 w-9 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 sm:w-10"
                            aria-label={`Xóa dòng ${index + 1}`}
                          >
                            <X className="h-4 w-4" />
                          </button>
                        ) : null}
                      </div>
                    </RepeatableLineRow>
                  );
                })}
              </RepeatableLinesBlock>

              <div className="mt-4 space-y-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Ảnh *</span>
                <div className="flex items-center gap-2">
                  <input
                    ref={el => {
                      cameraInputRefs.current[type] = el;
                    }}
                    {...CAMERA_IMAGE_INPUT_PROPS}
                    className="hidden"
                    onChange={e => {
                      const file = e.target.files?.[0] || null;
                      e.target.value = '';
                      void handleImagePick(type, file);
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => pickImage(type)}
                    disabled={isUploading}
                    className={`inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-bold transition disabled:opacity-60 ${
                      section.imagePreview
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                        : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                    }`}
                  >
                    {isUploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
                    {isUploading ? 'Đang xử lý ảnh...' : section.imagePreview ? 'Chụp lại ảnh' : 'Chụp ảnh'}
                  </button>
                  {section.imagePreview ? (
                    <WeighingImageThumbnail
                      url={section.imagePreview}
                      alt={`Ảnh phiếu ${MATERIAL_TYPE_LABELS[type]}`}
                      title="Ảnh đã chụp — bấm để xem"
                      onView={() =>
                        setViewingImage({
                          url: section.imagePreview,
                          title: `Ảnh phiếu ${MATERIAL_TYPE_LABELS[type]}`
                        })
                      }
                      className="block h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-emerald-200 ring-2 ring-emerald-100"
                    />
                  ) : null}
                </div>
              </div>
            </div>

            {isIndividualEdit ? (
              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-zinc-100 bg-white px-3 py-3 sm:px-4">
                <button type="button" onClick={resetAll} className="h-10 rounded-lg border border-zinc-200 bg-white px-4 text-xs font-bold text-zinc-700">
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={handleUpdateSingle}
                  disabled={isSaving || Boolean(uploadingType)}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#ef1b2d] px-4 text-xs font-extrabold text-white transition hover:bg-[#b30d1c] disabled:opacity-60"
                >
                  {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  Cập nhật
                </button>
              </div>
            ) : null}
          </section>
        );
      })()}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">
          {message}
        </div>
      )}

      {isAutoReportOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/55 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3">
              <div>
                <h3 className="text-base font-black text-zinc-950">Tự động báo cáo sản lượng</h3>
                <p className="mt-0.5 text-xs font-semibold text-zinc-500">Lấy mã SP và cộng số lượng từ phiếu cân AI.</p>
              </div>
              <button
                type="button"
                onClick={() => setIsAutoReportOpen(false)}
                disabled={isLoadingAutoReport}
                className="grid h-9 w-9 place-items-center rounded-lg text-zinc-500 hover:bg-zinc-100"
                aria-label="Đóng"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4 p-4">
              <label className="field-cell">
                <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Ngày</span>
                <input
                  type="date"
                  value={autoReportFilter.ngay}
                  onChange={event => setAutoReportFilter(prev => ({ ...prev, ngay: event.target.value, ca: '' }))}
                  className={inputClass}
                />
              </label>
              <label className="field-cell">
                <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Ca</span>
                <select
                  value={autoReportFilter.ca}
                  onChange={event => setAutoReportFilter(prev => ({ ...prev, ca: event.target.value }))}
                  disabled={autoReportShiftOptions.length === 0}
                  className={`${inputClass} disabled:cursor-not-allowed disabled:opacity-60`}
                >
                  <option value="">
                    {autoReportShiftOptions.length > 0 ? 'Chọn ca...' : 'Chưa có ca trong Cài đặt'}
                  </option>
                  {autoReportShiftOptions.map(option => (
                    <option key={option.value} value={option.value}>
                      {option.label || option.value}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field-cell">
                <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Máy</span>
                <select
                  value={autoReportFilter.machineId}
                  onChange={event => setAutoReportFilter(prev => ({ ...prev, machineId: event.target.value }))}
                  disabled={isLoadingAutoReport || teamOptions.length === 0}
                  className={inputClass}
                >
                  <option value="">Chọn máy...</option>
                  {teamOptions.map(machine => (
                    <option key={machine.id} value={machine.id}>
                      {machine.code && machine.name ? `${machine.code} · ${machine.name}` : machine.name || machine.code}
                    </option>
                  ))}
                </select>
              </label>
              {error && <p role="alert" className="text-sm font-semibold text-red-600">{error}</p>}
              <p className="rounded-xl bg-blue-50 px-3 py-2.5 text-xs font-semibold leading-5 text-blue-800">
                Mỗi QR cân AI được tính là 1 sản phẩm. Các QR cùng mã SP sẽ được cộng thành một dòng số lượng. Dữ liệu sẽ điền vào phiếu Thành phẩm.
              </p>
            </div>
            <div className="flex justify-end gap-2 border-t border-zinc-100 px-4 py-3">
              <button
                type="button"
                onClick={() => setIsAutoReportOpen(false)}
                disabled={isLoadingAutoReport}
                className="h-10 rounded-lg border border-zinc-200 px-4 text-xs font-bold text-zinc-700"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => void handleAutoReport()}
                disabled={isLoadingAutoReport || !autoReportFilter.ngay || !autoReportFilter.ca || !autoReportFilter.machineId}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#ef1b2d] px-4 text-xs font-extrabold text-white disabled:opacity-50"
              >
                {isLoadingAutoReport ? <Loader2 className="h-4 w-4 animate-spin" /> : <Scale className="h-4 w-4" />}
                {isLoadingAutoReport ? 'Đang lấy dữ liệu...' : 'Tự động điền'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ProductQrScanner
        open={isQrScannerOpen}
        onClose={() => setIsQrScannerOpen(false)}
        onScan={handleQrScan}
        hardwareOnly={scannerMode === 'hardware'}
        getConfirmMessage={getQrConfirmMessage}
        requireConfirm={false}
        scannedCount={scannedQrCount}
      />
      <WeighingImagePreviewModal image={viewingImage} onClose={() => setViewingImage(null)} />
    </div>
  );
}

export function normalizeAcceptanceReports(data: unknown): AcceptanceReport[] {
  if (!data || typeof data !== 'object') return [];
  const rows = (data as { reports?: unknown }).reports;
  if (!Array.isArray(rows)) return [];
  return rows.map((item: Record<string, unknown>) => normalizeReportFromApi(item));
}
