/**
 * Cột 3.2 «Trọng lượng cắt lõi dùng trong ca» theo phiếu cắt lõi khớp ngày·ca·máy:
 * - Mã nguồn (vat_tu_goc): −khoi_luong_goc (số âm), kèm −so_luong_goc
 * - Mã đích (vat_tu_quy_doi): +khoi_luong_quy_doi (số dương), kèm +so_luong_quy_doi
 * Phiếu quy đổi không đổ vào Tồn đầu / Xuất kho.
 *
 * «Thực tế sử dụng» (3.2) = Tồn đầu + Xuất kho − Tồn cuối + cắt lõi dùng trong ca.
 * Chênh lệch = Thực tế sử dụng − Nhập TP − Lỗi hỏng. Giữ cột lỗi hỏng riêng. Không đụng NVL nhựa 3.1.
 */
import type { ProductionOrderRow } from '../features/ke-hoach-san-xuat';
import { normalizeProductCodeKey, type ProductRow } from '../features/san-pham/types';
import { matchesNgayCaMay, type BbMaterialConversionRecord } from './bbMaterialConversion';
import type { BbThucDungLineRow } from './controlBoardBbMachineReport';
import { computeMaterialUsageKg } from './controlBoardShiftSummary';
import { normalizeWarehouseCodeKey } from './warehouseWeight';

function round4(value: number) {
  return Math.round(value * 10000) / 10000;
}

function materialKey(code: string, name = '') {
  return (
    normalizeWarehouseCodeKey(code) ||
    normalizeProductCodeKey(name) ||
    String(code || name || '')
      .trim()
      .toUpperCase()
  );
}

export type BbCutLoiAgg = { kg: number; qty: number };

/** Chi tiết nguồn của một phần cắt lõi đã gộp vào thành phần SP (giữ để đối chiếu / in). */
export type BbCutLoiDetail = {
  /** Mã vật tư thực tế trên phiếu cắt. */
  code: string;
  role: 'nguon' | 'dich';
  /** kg thực có dấu (nguồn âm, đích dương) — không đổi khi gộp. */
  kg: number;
  /** Số lượng gốc trên phiếu (có dấu), theo ĐVT của mã đó. */
  qty: number;
  /** Số lượng quy về đơn vị thành phần (có dấu) = qty × tỷ lệ. */
  qtyEquivalent: number;
  /** 1 cái mã này = ratio đơn vị thành phần. */
  ratio: number;
  nhomId?: string | null;
};

type EquivalentTarget = { componentKey: string; componentCode: string; ratio: number };

/**
 * Xác định DUY NHẤT thành phần + tỷ lệ của một mã vật tư theo SP của lệnh.
 * null khi mã không thuộc thành phần/thay thế nào, hoặc khớp nhiều thành phần / nhiều tỷ lệ (mơ hồ).
 */
export function resolveEquivalentTarget(
  code: string,
  order: Pick<ProductionOrderRow, 'products' | 'productCode'>,
  products: ProductRow[]
): EquivalentTarget | null {
  const key = materialKey(code);
  if (!key) return null;
  const productKeys = new Set<string>();
  for (const line of order.products || []) {
    const k = normalizeProductCodeKey(line.productCode || '');
    if (k) productKeys.add(k);
  }
  const mainKey = normalizeProductCodeKey(order.productCode || '');
  if (mainKey) productKeys.add(mainKey);
  if (productKeys.size === 0) return null;
  const found = new Map<string, EquivalentTarget>();
  for (const product of products || []) {
    const pKeys = [normalizeProductCodeKey(product.code), normalizeProductCodeKey(product.newCode)];
    if (!pKeys.some(k => k && productKeys.has(k))) continue;
    for (const item of product.nplItems || []) {
      const compKey = materialKey(item.code, item.name);
      if (compKey === key) {
        found.set(`${compKey}|1`, { componentKey: compKey, componentCode: item.code, ratio: 1 });
      }
      for (const sub of item.substitutes || []) {
        if (materialKey(sub.code, sub.name) !== key) continue;
        if (!(sub.quantity > 0) || !(sub.componentQuantity > 0)) continue;
        const ratio = sub.componentQuantity / sub.quantity;
        found.set(`${compKey}|${Math.round(ratio * 1e9) / 1e9}`, {
          componentKey: compKey,
          componentCode: item.code,
          ratio
        });
      }
    }
  }
  return found.size === 1 ? [...found.values()][0] : null;
}

/**
 * Khóa trừ nguồn một lần: cùng nhom_id → 1 nguồn (KL gốc lặp trên mỗi dòng đích).
 * Không có nhom_id: có id → mỗi phiếu là một nguồn riêng, không dedup theo thông số;
 * thiếu cả id (dữ liệu không đủ danh tính) → khóa theo tham số như trước.
 */
function sourceDedupKey(row: BbMaterialConversionRecord) {
  const code = materialKey(row.vat_tu_goc);
  if (row.nhom_id) return `nhom:${row.nhom_id}|${code}`;
  if (row.id) return `id:${row.id}`;
  return `legacy:${row.lenh_sx_id ?? ''}|${row.ngay}|${row.ca}|${row.ma_may}|${code}|${row.so_luong_goc ?? ''}|${row.khoi_luong_goc ?? ''}`;
}

/** Nguồn tới: trống (phiếu cũ) hoặc «Dùng trong ca» mới tính vào cắt lõi dùng trong ca (đường gộp theo lệnh). */
function isUsedInShift(nguonToi: string | null | undefined) {
  const v = String(nguonToi || '').trim().toLowerCase();
  return !v || v === 'dùng trong ca';
}

type MergedAgg = BbCutLoiAgg & { details: BbCutLoiDetail[] };

/**
 * Gộp phiếu có `lenh_sx_id` vào dòng thành phần SP của đúng lệnh đó (theo ngày·ca·máy của phiếu).
 * - kg thực giữ nguyên; SL = SL phiếu × tỷ lệ thay thế; nguồn âm, đích dương.
 * - Chỉ gộp phía (nguồn/đích) xác định duy nhất thành phần+tỷ lệ và có dòng thành phần trong lệnh;
 *   phần còn lại trả về `legacy` (cách tính cũ theo mã). Phần đã gộp bị bỏ khỏi `legacy` → không tính trùng.
 * - Không có `lenh_sx_id`, hoặc lệnh không tìm thấy → toàn bộ `legacy`, không đoán.
 */
export function mergeEquivalentCutByOrder(input: {
  conversions: BbMaterialConversionRecord[];
  rows: BbThucDungLineRow[];
  productionOrders: ProductionOrderRow[];
  products: ProductRow[];
}): { merged: Map<string, MergedAgg>; legacy: BbMaterialConversionRecord[]; unresolved: BbMaterialConversionRecord[] } {
  const merged = new Map<string, MergedAgg>();
  const legacy: BbMaterialConversionRecord[] = [];
  const unresolved: BbMaterialConversionRecord[] = [];
  const orderById = new Map<string, ProductionOrderRow>();
  for (const order of input.productionOrders || []) {
    if (order.id) orderById.set(String(order.id).trim(), order);
  }
  const rowsByKey = new Map<string, BbThucDungLineRow[]>();
  for (const r of input.rows) {
    const k = `${r.orderCode.trim()}|${materialKey(r.materialCode, r.materialName)}`;
    const list = rowsByKey.get(k) || [];
    list.push(r);
    rowsByKey.set(k, list);
  }
  const positive = (v: number | null | undefined) => (v != null && Number.isFinite(v) && v > 0 ? v : 0);
  const seenSource = new Set<string>();

  for (const row of input.conversions || []) {
    const orderId = String(row.lenh_sx_id || '').trim();
    if (!orderId) {
      legacy.push(row);
      continue;
    }
    const order = orderById.get(orderId);
    if (!order) {
      unresolved.push(row);
      legacy.push(row);
      continue;
    }
    const place = (code: string, role: 'nguon' | 'dich', kg: number, qtyRaw: number): boolean => {
      const target = resolveEquivalentTarget(code, order, input.products);
      if (!target) return false;
      const mapKey = `${order.code.trim()}|${target.componentKey}`;
      const targetRows = rowsByKey.get(mapKey) || [];
      if (!targetRows.some(r => matchesNgayCaMay(row, r.ngay, r.shift, r.machine))) return false;
      const sign = role === 'nguon' ? -1 : 1;
      const agg = merged.get(mapKey) || { kg: 0, qty: 0, details: [] };
      const qtyEq = round4(sign * qtyRaw * target.ratio);
      agg.kg = round4(agg.kg + sign * kg);
      agg.qty = round4(agg.qty + qtyEq);
      agg.details.push({
        code,
        role,
        kg: round4(sign * kg),
        qty: round4(sign * qtyRaw),
        qtyEquivalent: qtyEq,
        ratio: target.ratio,
        nhomId: row.nhom_id ?? null
      });
      merged.set(mapKey, agg);
      return true;
    };
    let keepGoc = false;
    let keepDich = false;
    // SL độc lập với kg: chỉ có SL (kg = 0) vẫn được ghi nhận.
    const goc = positive(row.khoi_luong_goc);
    const gocQty = positive(row.so_luong_goc);
    if (goc > 0 || gocQty > 0) {
      // 1 nguồn → nhiều đích: KL gốc lặp trên mỗi dòng → chỉ trừ nguồn 1 lần / nhóm.
      const sourceKey = sourceDedupKey(row);
      if (!seenSource.has(sourceKey)) {
        if (place(row.vat_tu_goc, 'nguon', goc, gocQty)) seenSource.add(sourceKey);
        else keepGoc = true;
      }
    }
    const dich = positive(row.khoi_luong_quy_doi);
    const dichQty = positive(row.so_luong_quy_doi);
    // Đích «Tồn ngoài» / «Lấy từ kho» không phải dùng trong ca → không cộng, cũng không rơi về legacy.
    if ((dich > 0 || dichQty > 0) && isUsedInShift(row.nguon_toi) && !place(row.vat_tu_quy_doi, 'dich', dich, dichQty)) {
      keepDich = true;
    }
    if (keepGoc || keepDich) {
      unresolved.push(row);
      legacy.push({
        ...row,
        khoi_luong_goc: keepGoc ? row.khoi_luong_goc : null,
        so_luong_goc: keepGoc ? row.so_luong_goc : null,
        khoi_luong_quy_doi: keepDich ? row.khoi_luong_quy_doi : null,
        so_luong_quy_doi: keepDich ? row.so_luong_quy_doi : null
      });
    }
  }
  return { merged, legacy, unresolved };
}

/** Tổng có dấu theo mã NVL: nguồn âm, đích dương (kg và số lượng). */
export function aggregateMaterialConversionCutByNgayCaMay(input: {
  conversions: BbMaterialConversionRecord[];
  ngay: string;
  shift: string;
  machine: string;
}): Map<string, BbCutLoiAgg> {
  const map = new Map<string, BbCutLoiAgg>();
  const add = (code: string, kg: number, qty: number) => {
    const key = materialKey(code);
    if (!key || (kg === 0 && qty === 0)) return;
    const existing = map.get(key) || { kg: 0, qty: 0 };
    existing.kg = round4(existing.kg + kg);
    existing.qty = round4(existing.qty + qty);
    map.set(key, existing);
  };
  const positive = (value: number | null | undefined) =>
    value != null && Number.isFinite(value) && value > 0 ? value : 0;
  // 1 nguồn → nhiều đích: khối lượng gốc lặp trên mỗi dòng → chỉ trừ nguồn 1 lần / nhóm.
  // Cùng nhom_id = 1 nguồn. Không nhom_id: có id → mỗi phiếu độc lập (không dedup); thiếu id → khóa tham số cũ.
  const seenSource = new Set<string>();
  for (const row of input.conversions || []) {
    if (!matchesNgayCaMay(row, input.ngay, input.shift, input.machine)) continue;
    const goc = positive(row.khoi_luong_goc);
    const gocQty = positive(row.so_luong_goc);
    if (goc > 0 || gocQty > 0) {
      const sourceKey = sourceDedupKey(row);
      if (!seenSource.has(sourceKey)) {
        seenSource.add(sourceKey);
        add(row.vat_tu_goc, -goc, -gocQty);
      }
    }
    const dich = positive(row.khoi_luong_quy_doi);
    const dichQty = positive(row.so_luong_quy_doi);
    if ((dich > 0 || dichQty > 0) && isUsedInShift(row.nguon_toi)) add(row.vat_tu_quy_doi, dich, dichQty);
  }
  return map;
}

export function syncBbThucDungRowsCutLoiFromMaterialConversions(input: {
  rows: BbThucDungLineRow[];
  conversions: BbMaterialConversionRecord[];
  /** Có cả hai thì bật gộp vật tư tương đương cho phiếu có lenh_sx_id. */
  productionOrders?: ProductionOrderRow[];
  products?: ProductRow[];
}): BbThucDungLineRow[] {
  if (input.rows.length === 0) return input.rows;
  // Chưa tải phiếu quy đổi: giữ cutLoi đã có trên snapshot, không đè về 0.
  if (!input.conversions?.length) {
    return input.rows.map(row => {
      if (row.inMixingRatioTable || row.isPlasticNvl) return row;
      const cutLoiKg = Number.isFinite(row.cutLoiKg) ? Number(row.cutLoiKg) : 0;
      if (cutLoiKg === 0) return row;
      const finishedKg = Number.isFinite(row.klThucTeKg) ? row.klThucTeKg : 0;
      const damagedKg = Number.isFinite(row.loiHongKg) ? row.loiHongKg : 0;
      const baseUsageKg = computeMaterialUsageKg(
        Number.isFinite(row.xuatTrongCaKg) ? row.xuatTrongCaKg : 0,
        Number.isFinite(row.tonDauKg) ? row.tonDauKg : 0,
        Number.isFinite(row.tonCuoiKg) ? row.tonCuoiKg : 0
      );
      const weightKg = round4(baseUsageKg + cutLoiKg);
      return {
        ...row,
        weightKg,
        klThucTePlusLoiKg: round4(finishedKg + damagedKg),
        chenhLechKg: round4(weightKg - finishedKg - damagedKg)
      };
    });
  }
  const mergeResult =
    input.productionOrders && input.products
      ? mergeEquivalentCutByOrder({
          conversions: input.conversions,
          rows: input.rows,
          productionOrders: input.productionOrders,
          products: input.products
        })
      : null;
  const legacyConversions = mergeResult ? mergeResult.legacy : input.conversions;
  // Phiếu cũ (không lệnh / mơ hồ) tính theo mã: nếu ≥2 lệnh cùng mã trong ngày·ca·máy thì KHÔNG phân bổ,
  // không cộng vào dòng nào; số liệu giữ ở cutLoiUnallocated trên các dòng đó để hiển thị «chưa phân bổ».
  const codeOrderCount = new Map<string, Set<string>>();
  for (const r of input.rows) {
    const k = `${r.ngay}|${r.shift}|${r.machine}|${materialKey(r.materialCode, r.materialName)}`;
    const set = codeOrderCount.get(k) || new Set<string>();
    set.add(r.orderCode.trim());
    codeOrderCount.set(k, set);
  }
  const cache = new Map<string, Map<string, BbCutLoiAgg>>();
  return input.rows.map(row => {
    if (row.inMixingRatioTable || row.isPlasticNvl) return row;
    const hk = `${row.ngay}|${row.shift}|${row.machine}`;
    let byCode = cache.get(hk);
    if (!byCode) {
      byCode = aggregateMaterialConversionCutByNgayCaMay({
        conversions: legacyConversions,
        ngay: row.ngay,
        shift: row.shift,
        machine: row.machine
      });
      cache.set(hk, byCode);
    }
    const key = materialKey(row.materialCode, row.materialName);
    const agg = byCode.get(key);
    const mergedAgg = mergeResult?.merged.get(`${row.orderCode.trim()}|${key}`);
    const unallocated = Boolean(agg) && (codeOrderCount.get(`${hk}|${key}`)?.size ?? 0) > 1;
    const legacyUsed = agg && !unallocated ? agg : null;
    const cutLoiKg = round4((legacyUsed ? legacyUsed.kg : 0) + (mergedAgg ? mergedAgg.kg : 0));
    const cutLoiQty = round4((legacyUsed ? legacyUsed.qty : 0) + (mergedAgg ? mergedAgg.qty : 0));
    const finishedKg = Number.isFinite(row.klThucTeKg) ? row.klThucTeKg : 0;
    const damagedKg = Number.isFinite(row.loiHongKg) ? row.loiHongKg : 0;
    // Thực tế sử dụng = Tồn đầu + Xuất − Tồn cuối + cắt lõi (tính lại từ 3 cột gốc → idempotent).
    const baseUsageKg = computeMaterialUsageKg(
      Number.isFinite(row.xuatTrongCaKg) ? row.xuatTrongCaKg : 0,
      Number.isFinite(row.tonDauKg) ? row.tonDauKg : 0,
      Number.isFinite(row.tonCuoiKg) ? row.tonCuoiKg : 0
    );
    const weightKg = round4(baseUsageKg + cutLoiKg);
    const { cutLoiDetails: _stale, cutLoiUnallocated: _staleFlag, ...rest } = row;
    void _stale;
    void _staleFlag;
    return {
      ...rest,
      ...(mergedAgg ? { cutLoiDetails: mergedAgg.details } : {}),
      ...(unallocated && agg ? { cutLoiUnallocated: { kg: agg.kg, qty: agg.qty } } : {}),
      cutLoiKg,
      cutLoiQty,
      weightKg,
      klThucTePlusLoiKg: round4(finishedKg + damagedKg),
      chenhLechKg: round4(weightKg - finishedKg - damagedKg)
    };
  });
}
