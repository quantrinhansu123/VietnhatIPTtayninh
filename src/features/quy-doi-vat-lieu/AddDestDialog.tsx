import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, Plus, Save, Trash2, X } from 'lucide-react';
import { parsePercentInput } from '../../utils';
import { productFieldClass } from '../san-pham/productFieldClass';
import {
  findMaterialOptionByCode,
  normalizeProductCodeKey,
  parseProductNplItems,
  productNplItemsToJson,
  type MaterialOption,
  type ProductNplItem
} from '../san-pham/types';
import {
  calcConversionWeight,
  formatDraftNumber,
  inferUnitLengthCm,
  materialSpecs,
  resolveDestUnitWeight,
  type ConversionMaterialOption
} from './materials';

type ProductOption = {
  id: string;
  code: string;
  name: string;
  items: ProductNplItem[];
};

type ComponentRole = 'primary' | 'substitute';

type ExtraCutRow = {
  key: string;
  code: string;
  name: string;
  lengthCm: string;
  dinhMuc: string;
  unitWeight: string;
};

export type AddDestResult = {
  code: string;
  dinhMuc: string;
  /** Chiều dài đích (cm) — gợi ý, user có thể sửa. */
  chieuDai: string;
  productCode: string;
  productName: string;
  /** Đã POST tạo mới vào Kho NVL trong lần này. */
  createdInKho: boolean;
  /** Các ống thêm sau cắt (phần còn / ống phụ). */
  extraDestinations?: Array<{ code: string; dinhMuc: string; chieuDai: string }>;
};

function newExtraCut(partial?: Partial<ExtraCutRow>): ExtraCutRow {
  return {
    key: `cut-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    code: '',
    name: '',
    lengthCm: '',
    dinhMuc: '1',
    unitWeight: '',
    ...partial
  };
}

/**
 * Modal «Thêm đích»:
 * - Chọn ống đã có trong Kho NVL, hoặc **tạo mã ống mới** (chưa có Kho NVL)
 * - Gắn thành phần vào SP (chưa có trong BOM)
 * - Đổ mã/ĐM vào phiếu cắt lõi
 */
export function AddDestDialog({
  materials,
  materialsLoading: _materialsLoading,
  sourceCode,
  sourceLengthCm,
  sourceWeightKg,
  suggestedDinhMucFor,
  onClose,
  onAdded
}: {
  materials: ConversionMaterialOption[];
  materialsLoading: boolean;
  sourceCode?: string;
  sourceLengthCm?: number | null;
  sourceWeightKg?: number | null;
  suggestedDinhMucFor?: (code: string) => number | null;
  onClose: () => void;
  onAdded: (result: AddDestResult) => void;
}) {
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [warehouses, setWarehouses] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<'product' | 'warehouse' | 'cutting'>('warehouse');
  const [productSearch, setProductSearch] = useState('');
  const [productId, setProductId] = useState('');
  const [pickingProduct, setPickingProduct] = useState(true);
  const [componentRole, setComponentRole] = useState<ComponentRole>('primary');
  const [replaceComponentKey, setReplaceComponentKey] = useState('');
  const [substituteNewQty, setSubstituteNewQty] = useState('3');
  const [substituteOldQty, setSubstituteOldQty] = useState('4');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [amountValue, setAmountValue] = useState('1');
  const [unit, setUnit] = useState('Cái');
  const [unitLength, setUnitLength] = useState('');
  const [totalWeight, setTotalWeight] = useState('');
  const [warehouse, setWarehouse] = useState('');
  const [dinhMuc, setDinhMuc] = useState('');
  const [dinhMucTouched, setDinhMucTouched] = useState(false);
  const [extraCuts, setExtraCuts] = useState<ExtraCutRow[]>([]);

  const materialOptions: MaterialOption[] = useMemo(
    () =>
      materials
        .filter(item => /^ong[-_\s.]/i.test(item.code.trim()))
        .map(item => ({
          code: item.code,
          name: item.name,
          unit: item.unit,
          totalWeight: item.unitWeight != null ? String(item.unitWeight) : undefined
        })),
    [materials]
  );
  const materialByCode = useMemo(() => new Map(materials.map(item => [item.code, item])), [materials]);
  const codeInCatalog = Boolean(
    code.trim() &&
      (materialByCode.has(code.trim()) || findMaterialOptionByCode(materialOptions, code.trim()))
  );

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const [spRes, khoRes] = await Promise.all([
          fetch('/api/san-pham?format=table', { signal: controller.signal }),
          fetch('/api/quan-ly-kho', { signal: controller.signal })
        ]);
        const [spData, khoData] = await Promise.all([
          spRes.json().catch(() => ({})),
          khoRes.json().catch(() => ({}))
        ]);
        if (controller.signal.aborted) return;
        if (!spRes.ok || spData.error) throw new Error(spData.error || 'Không tải được danh sách sản phẩm.');
        const list: ProductOption[] = (Array.isArray(spData.products) ? spData.products : [])
          .filter((row: { id?: unknown }) => row && !String(row.id ?? '').startsWith('nvl-'))
          .map((row: { id?: unknown; ma_sp?: unknown; ten_sp?: unknown; npl_phan_tram?: unknown }) => ({
            id: String(row.id ?? ''),
            code: String(row.ma_sp ?? '').trim(),
            name: String(row.ten_sp ?? '').trim(),
            items: parseProductNplItems(row.npl_phan_tram)
          }))
          .filter((row: ProductOption) => row.code);
        setProducts(list);

        const records: Array<{ ten_kho?: string }> = Array.isArray(khoData?.records) ? khoData.records : [];
        const khoNames = Array.from(
          new Set(records.map(r => String(r.ten_kho ?? '').trim()).filter(Boolean))
        ).sort((a, b) => a.localeCompare(b, 'vi'));
        setWarehouses(khoNames);
      } catch (e: unknown) {
        if (!controller.signal.aborted) {
          setError(e instanceof Error ? e.message : 'Không tải được danh sách sản phẩm.');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();
    return () => controller.abort();
  }, []);

  const filtered = useMemo(() => {
    const q = productSearch.replace(/\s*·\s*/g, ' ').trim().toLowerCase();
    const list = q
      ? products.filter(p => `${p.code} ${p.name}`.toLowerCase().includes(q))
      : products;
    return list.slice(0, 100);
  }, [products, productSearch]);

  const product = products.find(p => p.id === productId);
  const destMaterial = materialByCode.get(code.trim()) || materialByCode.get(
    findMaterialOptionByCode(materialOptions, code.trim())?.code || ''
  );
  const destSpecs = materialSpecs(destMaterial);
  const alreadyComponent = product?.items.some(
    item => normalizeProductCodeKey(item.code) === normalizeProductCodeKey(code)
  );
  /** Chỉ mã ONG trong thành phần SP đã chọn (để gắn NVL thay thế). */
  const primaryComponents = useMemo(() => {
    const seen = new Set<string>();
    const rows: Array<{ item: ProductNplItem; key: string }> = [];
    (product?.items ?? []).forEach((item, index) => {
      const ma = item.code.trim();
      if (!/^ong[-_\s.]/i.test(ma)) return;
      const keyNorm = normalizeProductCodeKey(ma);
      if (!keyNorm || keyNorm === normalizeProductCodeKey(code)) return;
      if (seen.has(keyNorm)) return;
      seen.add(keyNorm);
      rows.push({ item, key: `${index}|${item.code}` });
    });
    return rows.sort((a, b) => a.item.code.localeCompare(b.item.code, 'vi'));
  }, [product, code]);
  const replaceComponent = primaryComponents.find(row => row.key === replaceComponentKey)?.item;
  /** TL/cái: ô Kho NVL, hoặc trọng lượng đã có trong danh mục. */
  const unitWeightKg = parsePercentInput(totalWeight) ?? destSpecs.unitWeight;
  const componentQty = parsePercentInput(amountValue);
  /** Khối lượng thành phần = TL ống × số ống / 1 SP. */
  const componentWeightKg = calcConversionWeight(unitWeightKg, componentQty);
  const substituteNew = parsePercentInput(substituteNewQty);
  const substituteOld = parsePercentInput(substituteOldQty);

  const destLengthCm = parsePercentInput(unitLength) ?? destSpecs.unitLength;
  const autoDinhMuc =
    sourceLengthCm != null && sourceLengthCm > 0 && destLengthCm != null && destLengthCm > 0
      ? Math.floor(sourceLengthCm / destLengthCm + 1e-9)
      : null;
  const cutDinhMuc = parsePercentInput(dinhMuc) ?? (autoDinhMuc != null && autoDinhMuc >= 1 ? autoDinhMuc : null);
  const usedLengthCm =
    destLengthCm != null && cutDinhMuc != null && cutDinhMuc > 0 ? destLengthCm * cutDinhMuc : null;
  const remainLengthCm =
    sourceLengthCm != null && usedLengthCm != null ? Math.max(0, sourceLengthCm - usedLengthCm) : null;
  const destUnitWeightKg =
    parsePercentInput(totalWeight) ??
    destSpecs.unitWeight ??
    resolveDestUnitWeight({
      catalogWeight: destSpecs.unitWeight,
      sourceWeight: sourceWeightKg,
      sourceLength: sourceLengthCm,
      destLength: destLengthCm
    });
  const destTotalWeightFromOne =
    destUnitWeightKg != null && cutDinhMuc != null ? calcConversionWeight(destUnitWeightKg, cutDinhMuc) : null;
  const remainWeightKg =
    sourceWeightKg != null && destTotalWeightFromOne != null
      ? Math.max(0, Math.round((sourceWeightKg - destTotalWeightFromOne) * 1e6) / 1e6)
      : remainLengthCm != null &&
          sourceLengthCm != null &&
          sourceLengthCm > 0 &&
          sourceWeightKg != null
        ? Math.round(((remainLengthCm / sourceLengthCm) * sourceWeightKg) * 1e6) / 1e6
        : null;

  const applySuggestedDinhMuc = (nextCode: string, lengthCm: number | null, force = false) => {
    if (dinhMucTouched && !force) return;
    const suggested = suggestedDinhMucFor?.(nextCode);
    if (suggested != null && suggested > 0) {
      setDinhMuc(formatDraftNumber(suggested));
      return;
    }
    if (sourceLengthCm != null && sourceLengthCm > 0 && lengthCm != null && lengthCm > 0) {
      const dm = Math.floor(sourceLengthCm / lengthCm + 1e-9);
      if (dm >= 1) setDinhMuc(formatDraftNumber(dm));
      else setDinhMuc('');
    }
  };

  useEffect(() => {
    if (dinhMucTouched) return;
    if (!code.trim() && destLengthCm == null) return;
    applySuggestedDinhMuc(code, destLengthCm ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ đồng bộ ĐM khi dài nguồn/đích đổi
  }, [code, destLengthCm, sourceLengthCm, dinhMucTouched]);

  const onCreateCodeChange = (raw: string) => {
    setCode(prevCode => {
      setName(prevName => {
        const trimmedPrev = prevCode.trim();
        // Chỉ gợi ý tên theo mã khi tên còn trống hoặc vẫn đang trùng mã cũ.
        if (!prevName.trim() || prevName.trim() === trimmedPrev) return raw.trim();
        return prevName;
      });
      return raw;
    });
    const inferred = inferUnitLengthCm(raw);
    if (inferred != null && !unitLength.trim()) {
      setUnitLength(formatDraftNumber(inferred));
    }
    applySuggestedDinhMuc(raw, inferred ?? parsePercentInput(unitLength));
  };

  const save = async () => {
    setActiveTab('product');
    if (!product) {
      setError('Chọn sản phẩm (SP) mà ống đích thuộc về.');
      return;
    }
    const trimmedCode = code.trim();
    if (!trimmedCode) {
      setActiveTab('warehouse');
      setError('Nhập mã ống đích mới.');
      return;
    }
    if (!/^ong/i.test(trimmedCode)) {
      setActiveTab('warehouse');
      setError('Mã ống đích phải bắt đầu bằng ONG…');
      return;
    }
    const trimmedName = name.trim() || trimmedCode;
    const qty = parsePercentInput(amountValue);
    if (componentRole === 'primary' && (!Number.isFinite(qty) || qty < 0)) {
      setError('Số lượng thành phần phải ≥ 0.');
      return;
    }
    if (componentRole === 'substitute') {
      if (!replaceComponent) {
        setError('Chọn NVL chính bị thay thế.');
        return;
      }
      if (!(substituteNew != null && substituteNew > 0) || !(substituteOld != null && substituteOld > 0)) {
        setError('Tỷ lệ thay thế phải > 0 (vd 3 ống mới thay 4 ống cũ).');
        return;
      }
      if (normalizeProductCodeKey(replaceComponent.code) === normalizeProductCodeKey(trimmedCode)) {
        setError('NVL thay thế không được trùng NVL chính.');
        return;
      }
    }
    const dm = Number(String(dinhMuc).trim().replace(',', '.'));
    if (!(dm > 0) || !Number.isFinite(dm)) {
      setActiveTab('cutting');
      setError('ĐM cắt (SL đích / 1 cái gốc) phải > 0.');
      return;
    }
    const extraDestinations: Array<{ code: string; dinhMuc: string; chieuDai: string }> = [];
    for (const row of extraCuts) {
      const extraCode = row.code.trim();
      if (!extraCode && !row.lengthCm.trim() && !row.dinhMuc.trim()) continue;
      if (!extraCode) {
        setActiveTab('cutting');
        setError('Ống sau cắt: nhập mã ống.');
        return;
      }
      if (!/^ong/i.test(extraCode)) {
        setActiveTab('cutting');
        setError(`Ống sau cắt ${extraCode}: mã phải bắt đầu bằng ONG…`);
        return;
      }
      const extraDm = parsePercentInput(row.dinhMuc);
      if (!(extraDm != null && extraDm > 0)) {
        setActiveTab('cutting');
        setError(`Ống sau cắt ${extraCode}: ĐM phải > 0.`);
        return;
      }
      extraDestinations.push({
        code: extraCode,
        dinhMuc: formatDraftNumber(extraDm),
        chieuDai: row.lengthCm.trim()
      });
    }
    const needCreateKho = !codeInCatalog;
    let lengthForCreate = parsePercentInput(unitLength);
    if (lengthForCreate == null || !(lengthForCreate > 0)) {
      lengthForCreate = inferUnitLengthCm(trimmedCode, trimmedName);
    }
    if (needCreateKho) {
      if (lengthForCreate == null || !(lengthForCreate > 0)) {
        setActiveTab('warehouse');
        setError('Nhập chiều dài (cm) cho ống mới.');
        return;
      }
      const weight = parsePercentInput(totalWeight);
      if (weight == null || !(weight >= 0)) {
        setActiveTab('warehouse');
        setError('Nhập TL / cái (kg) cho ống mới.');
        return;
      }
      if (!warehouse.trim()) {
        setActiveTab('warehouse');
        setError('Chọn kho lưu trữ cho ống mới.');
        return;
      }
    }

    if (componentRole === 'primary' && alreadyComponent && !needCreateKho) {
      setError(
        `SP ${product.code} đã có thành phần ${trimmedCode}. Có thể đóng và chọn mã này trên bảng, hoặc chọn mã khác.`
      );
      return;
    }

    const resolvedUnit = unit.trim() || 'Cái';
    let createdInKho = false;
    let savedCode = trimmedCode;

    setSaving(true);
    setError('');
    try {
      if (needCreateKho) {
        const khoRes = await fetch('/api/kho-nvl', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code: trimmedCode,
            name: trimmedName,
            unit: resolvedUnit,
            warehouse: warehouse.trim(),
            totalWeight: String(parsePercentInput(totalWeight) ?? ''),
            unitLength: String(lengthForCreate)
          })
        });
        const khoData = await khoRes.json().catch(() => ({}));
        if (!khoRes.ok || khoData.error) {
          const msg = String(khoData.error || 'Không tạo được mã trong Kho NVL.');
          // Trùng mã → coi như đã có, tiếp tục gắn SP.
          if (!/duplicate|unique|đã tồn tại|trùng/i.test(msg)) {
            throw new Error(msg);
          }
        } else {
          createdInKho = true;
          const createdMa = String(khoData.material?.ma_npl ?? '').trim();
          if (createdMa) savedCode = createdMa;
        }
      }

      let nextItems: ProductNplItem[] | null = null;
      if (componentRole === 'substitute' && replaceComponent) {
        nextItems = product.items.map(item => {
          if (item !== replaceComponent) return item;
          const others = (item.substitutes ?? []).filter(
            sub => normalizeProductCodeKey(sub.code) !== normalizeProductCodeKey(savedCode)
          );
          return {
            ...item,
            substitutes: [
              ...others,
              {
                code: savedCode,
                name: trimmedName,
                unit: resolvedUnit,
                quantity: substituteNew as number,
                componentQuantity: substituteOld as number
              }
            ]
          };
        });
      } else if (!alreadyComponent) {
        const weightKg =
          calcConversionWeight(parsePercentInput(totalWeight) ?? destSpecs.unitWeight, qty) ?? null;
        nextItems = [
          ...product.items,
          {
            code: savedCode,
            name: trimmedName,
            amountType: 'quantity',
            percent: null,
            quantity: qty,
            unit: resolvedUnit,
            weightKg,
            substitutes: []
          }
        ];
      }

      if (nextItems) {
        const res = await fetch(`/api/san-pham/${encodeURIComponent(product.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ npl_phan_tram: productNplItemsToJson(nextItems) })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.error) throw new Error(data.error || 'Không lưu được thành phần SP.');
      }

      onAdded({
        code: savedCode,
        dinhMuc: formatDraftNumber(dm),
        chieuDai: unitLength.trim() || formatDraftNumber(destSpecs.unitLength) || '',
        productCode: product.code,
        productName: product.name,
        createdInKho,
        extraDestinations
      });
      onClose();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Không lưu được ống đích.');
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/40 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="flex max-h-[96vh] w-full max-w-5xl flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-2xl sm:rounded-2xl">
        <div className="shrink-0 flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <div>
            <h3 className="text-sm font-black uppercase tracking-wider text-slate-950">Thêm ống đích · SP</h3>
            <p className="mt-0.5 text-[11px] text-slate-600">
              Tạo hoặc chọn ống, gắn vào SP và đổ vào phiếu.
              {sourceCode ? ` Gốc: ${sourceCode}.` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
            aria-label="Đóng"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error ? (
          <div className="mx-4 mt-3 shrink-0 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-700">
            {error}
          </div>
        ) : null}

        <div className="flex shrink-0 flex-wrap gap-2 border-b border-slate-200 px-4 pt-3" role="tablist" aria-label="Thông tin ống đích">
          {(
            [
              ['warehouse', 'Thông số tạo Kho NVL'],
              ['product', 'Thông số thành phẩm'],
              ['cutting', 'Thông số cắt']
            ] as const
          ).map(([value, label]) => (
            <button key={value} type="button" role="tab" aria-selected={activeTab === value}
              onClick={() => setActiveTab(value)}
              className={`border-b-2 px-4 py-3 text-sm font-bold ${activeTab === value ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>
              {label}
            </button>
          ))}
        </div>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
          <div hidden={activeTab !== 'product'} className="space-y-3">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Sản phẩm (SP) *</span>
              {product && !pickingProduct ? (
                <button
                  type="button"
                  onClick={() => {
                    setPickingProduct(true);
                    setProductSearch('');
                  }}
                  className="text-[11px] font-bold text-emerald-700 hover:underline"
                >
                  Đổi SP
                </button>
              ) : null}
            </div>
            {product && !pickingProduct ? (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm font-semibold text-emerald-900">
                <b>{product.code}</b>
                {product.name ? ` · ${product.name}` : ''}
                <span className="ml-2 text-[11px] font-medium text-emerald-700">
                  · {product.items.length} thành phần
                </span>
              </div>
            ) : (
              <>
                <input
                  value={productSearch}
                  onChange={e => {
                    setProductSearch(e.target.value);
                    setPickingProduct(true);
                  }}
                  placeholder={loading ? 'Đang tải…' : 'Gõ mã hoặc tên sản phẩm…'}
                  className={productFieldClass}
                  autoFocus={pickingProduct}
                />
                <div className="max-h-48 overflow-y-auto rounded-lg border border-slate-200 bg-white">
                  {filtered.length === 0 ? (
                    <p className="px-3 py-4 text-center text-xs font-semibold text-slate-400">
                      {loading ? 'Đang tải…' : 'Không có SP khớp.'}
                    </p>
                  ) : (
                    filtered.map(p => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setProductId(p.id);
                          setProductSearch(`${p.code} · ${p.name}`);
                          setPickingProduct(false);
                          setReplaceComponentKey('');
                          setError('');
                        }}
                        className={`block w-full border-b border-slate-100 px-3 py-2 text-left text-sm last:border-b-0 hover:bg-emerald-50 ${
                          productId === p.id ? 'bg-emerald-50 font-semibold text-emerald-900' : 'text-slate-800'
                        }`}
                      >
                        {p.code} · {p.name}
                      </button>
                    ))
                  )}
                </div>
              </>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ['primary', 'NVL chính'],
                ['substitute', 'NVL thay thế']
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => {
                  setComponentRole(value);
                  setError('');
                }}
                className={`h-10 rounded-lg border px-2 text-[11px] font-extrabold transition ${
                  componentRole === value
                    ? 'border-sky-600 bg-sky-50 text-sky-800'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Mã ống đích *</span>
              <input
                value={code}
                readOnly
                className={`${productFieldClass} bg-slate-50`}
                placeholder="Gõ ở tab Thông số tạo Kho NVL"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Tên ống</span>
              <input
                value={name}
                readOnly
                className={`${productFieldClass} bg-slate-50`}
                placeholder="Gõ ở tab Thông số tạo Kho NVL"
              />
            </label>
          </div>

          {componentRole === 'substitute' ? (
            <div className="space-y-3 rounded-lg border border-sky-200 bg-sky-50/70 p-3">
              <p className="text-[11px] font-bold uppercase tracking-wide text-sky-900">
                Thay thế NVL chính
              </p>
              <div className="space-y-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">NVL chính bị thay * (mã ONG trên SP)</span>
                {!product ? (
                  <p className="rounded-lg border border-dashed border-slate-200 bg-white px-3 py-3 text-[11px] text-slate-500">
                    Chọn SP trước để hiện các mã ONG trong thành phần.
                  </p>
                ) : primaryComponents.length === 0 ? (
                  <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-3 text-[11px] font-semibold text-amber-800">
                    SP <b>{product.code}</b> chưa có mã ONG trong thành phần.
                  </p>
                ) : (
                  <div className="max-h-40 overflow-y-auto rounded-lg border border-slate-200 bg-white">
                    {primaryComponents.map(({ item, key }) => {
                      const active = replaceComponentKey === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setReplaceComponentKey(key)}
                          className={`block w-full border-b border-slate-100 px-3 py-2 text-left text-sm last:border-b-0 ${
                            active
                              ? 'bg-sky-100 font-semibold text-sky-900'
                              : 'text-slate-800 hover:bg-sky-50'
                          }`}
                        >
                          <span className="font-mono font-bold">{item.code}</span>
                          {item.name ? <span className="text-slate-600"> · {item.name}</span> : null}
                          {item.quantity != null ? (
                            <span className="ml-1 text-[11px] text-slate-500">
                              · {item.quantity} {item.unit || 'Cái'}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                )}
                {replaceComponent ? (
                  <p className="text-[11px] font-semibold text-sky-800">
                    Đã chọn thay: <b>{replaceComponent.code}</b>
                    {replaceComponent.name ? ` · ${replaceComponent.name}` : ''}
                  </p>
                ) : null}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Số ống NVL mới *</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={substituteNewQty}
                    onChange={e => setSubstituteNewQty(e.target.value)}
                    className={productFieldClass}
                    placeholder="VD: 3"
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Số ống NVL cũ *</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={substituteOldQty}
                    onChange={e => setSubstituteOldQty(e.target.value)}
                    className={productFieldClass}
                    placeholder="VD: 4"
                  />
                </label>
              </div>
              <p className="rounded-md bg-white/80 px-2.5 py-2 text-xs font-semibold text-sky-900">
                {substituteNew != null && substituteOld != null && replaceComponent
                  ? `${formatDraftNumber(substituteNew)} ống ${code.trim() || 'mới'} thay thế ${formatDraftNumber(substituteOld)} ống ${replaceComponent.code}`
                  : 'Ví dụ: 3 ống NVL mới thay thế 4 ống NVL cũ.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Số ống thành phẩm / 1 SP *</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={amountValue}
                  onChange={e => setAmountValue(e.target.value)}
                  className={productFieldClass}
                  placeholder="VD: 1"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Đơn vị</span>
                <input
                  value={unit}
                  onChange={e => setUnit(e.target.value)}
                  className={productFieldClass}
                  placeholder="Cái"
                />
              </label>
              <label className="block space-y-1.5 col-span-2 sm:col-span-1">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Khối lượng (kg)</span>
                <input
                  type="text"
                  readOnly
                  value={componentWeightKg != null ? formatDraftNumber(componentWeightKg) : ''}
                  className={`${productFieldClass} bg-slate-50 text-slate-800`}
                  placeholder={unitWeightKg == null ? 'Cần TL/cái' : '—'}
                  title="TL/cái × số ống thành phẩm"
                />
                <p className="text-[11px] text-slate-500">
                  {unitWeightKg != null
                    ? `Tự nhân: ${formatDraftNumber(unitWeightKg)} kg/cái × ${formatDraftNumber(componentQty ?? 0)} ống`
                    : 'Điền TL/cái ở tab «Thông số tạo Kho NVL».'}
                </p>
              </label>
            </div>
          )}

          </div>
          <div hidden={activeTab !== 'warehouse'}>
          {!codeInCatalog ? (
            <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50/70 p-3">
              <p className="text-[11px] font-bold uppercase tracking-wide text-amber-900">
                Thông số tạo Kho NVL
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block space-y-1.5">
                  <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Mã ống *</span>
                  <input
                    value={code}
                    onChange={e => onCreateCodeChange(e.target.value)}
                    className={productFieldClass}
                    placeholder="VD: ONG-35CM"
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Tên ống *</span>
                  <input
                    value={name}
                    onChange={e => setName(e.target.value)}
                    className={productFieldClass}
                    placeholder="VD: Ống 35cm"
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="text-xs font-black uppercase tracking-wider text-zinc-500">TL / cái (kg) *</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={totalWeight}
                    onChange={e => setTotalWeight(e.target.value)}
                    className={productFieldClass}
                    placeholder="VD: 0,096"
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Chiều dài (cm) *</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={unitLength}
                    onChange={e => {
                      setUnitLength(e.target.value);
                      applySuggestedDinhMuc(code, parsePercentInput(e.target.value));
                    }}
                    className={productFieldClass}
                    placeholder="VD: 35"
                  />
                </label>
              </div>
              <label className="block space-y-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Kho lưu trữ *</span>
                {warehouses.length > 0 ? (
                  <select
                    value={warehouse}
                    onChange={e => setWarehouse(e.target.value)}
                    className={productFieldClass}
                  >
                    <option value="">— chọn kho —</option>
                    {warehouses.map(item => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    value={warehouse}
                    onChange={e => setWarehouse(e.target.value)}
                    className={productFieldClass}
                    placeholder="VD: Kho NVL"
                  />
                )}
              </label>
            </div>
          ) : <p className="text-sm text-slate-600">Ống đã có trong Kho NVL, không cần nhập thông số tạo mới.</p>}
          </div>

          <div hidden={activeTab !== 'cutting'} className="space-y-3">
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-900">
              Tự sinh từ 1 ống gốc
              {sourceCode ? ` · ${sourceCode}` : ''}
            </p>
            <div className="grid grid-cols-2 gap-2 text-xs font-semibold text-emerald-950 sm:grid-cols-4">
              <div className="rounded-md bg-white/80 px-2.5 py-2">
                <div className="text-[10px] uppercase tracking-wide text-emerald-700">Ống đích / 1 gốc</div>
                <div className="mt-0.5 text-base font-black tabular-nums">
                  {cutDinhMuc != null ? formatDraftNumber(cutDinhMuc) : '—'}
                </div>
              </div>
              <div className="rounded-md bg-white/80 px-2.5 py-2">
                <div className="text-[10px] uppercase tracking-wide text-emerald-700">Dài đích</div>
                <div className="mt-0.5 text-base font-black tabular-nums">
                  {destLengthCm != null ? `${formatDraftNumber(destLengthCm)} cm` : '—'}
                </div>
              </div>
              <div className="rounded-md bg-white/80 px-2.5 py-2">
                <div className="text-[10px] uppercase tracking-wide text-emerald-700">Nặng / cái đích</div>
                <div className="mt-0.5 text-base font-black tabular-nums">
                  {destUnitWeightKg != null ? `${formatDraftNumber(destUnitWeightKg)} kg` : '—'}
                </div>
              </div>
              <div className="rounded-md bg-white/80 px-2.5 py-2">
                <div className="text-[10px] uppercase tracking-wide text-emerald-700">Còn lại</div>
                <div className="mt-0.5 text-base font-black tabular-nums">
                  {remainLengthCm != null ? `${formatDraftNumber(remainLengthCm)} cm` : '—'}
                  {remainWeightKg != null ? (
                    <span className="ml-1 text-xs font-bold text-emerald-700">
                      · {formatDraftNumber(remainWeightKg)} kg
                    </span>
                  ) : null}
                </div>
              </div>
            </div>
            <p className="text-[11px] text-emerald-900">
              {sourceLengthCm != null && destLengthCm != null && cutDinhMuc != null ? (
                <>
                  1 ống gốc <b>{formatDraftNumber(sourceLengthCm)} cm</b>
                  {sourceWeightKg != null ? <> · <b>{formatDraftNumber(sourceWeightKg)} kg</b></> : null}
                  {' → '}
                  <b>{formatDraftNumber(cutDinhMuc)}</b> ống {code.trim() || 'đích'}
                  {' × '}
                  <b>{formatDraftNumber(destLengthCm)} cm</b>
                  {destTotalWeightFromOne != null ? (
                    <> (tổng ≈ <b>{formatDraftNumber(destTotalWeightFromOne)} kg</b>)</>
                  ) : null}
                  {remainLengthCm != null && remainLengthCm > 0 ? (
                    <>
                      ; còn <b>{formatDraftNumber(remainLengthCm)} cm</b>
                      {remainWeightKg != null ? <> ≈ <b>{formatDraftNumber(remainWeightKg)} kg</b></> : null}
                    </>
                  ) : (
                    '; hết ống gốc.'
                  )}
                </>
              ) : (
                'Điền chiều dài ống đích (tab Kho NVL) và có chiều dài ống gốc trên phiếu để tự tính.'
              )}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-black uppercase tracking-wider text-zinc-500" title="SL đích cắt từ 1 cái gốc">
                ĐM cắt * (sửa được)
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={dinhMuc}
                onChange={e => {
                  setDinhMucTouched(true);
                  setDinhMuc(e.target.value);
                }}
                className={productFieldClass}
                placeholder="VD: 4"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Chiều dài đích (cm)</span>
              <input
                type="text"
                inputMode="decimal"
                value={unitLength}
                onChange={e => {
                  setUnitLength(e.target.value);
                  applySuggestedDinhMuc(code, parsePercentInput(e.target.value), true);
                  setDinhMucTouched(false);
                }}
                className={productFieldClass}
                placeholder="VD: 30"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-black uppercase tracking-wider text-zinc-500">TL / cái đích (kg)</span>
              <input
                type="text"
                inputMode="decimal"
                value={totalWeight}
                onChange={e => setTotalWeight(e.target.value)}
                className={productFieldClass}
                placeholder="VD: 0,096"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Tổng TL từ 1 gốc</span>
              <input
                type="text"
                readOnly
                value={destTotalWeightFromOne != null ? formatDraftNumber(destTotalWeightFromOne) : ''}
                className={`${productFieldClass} bg-slate-50`}
                placeholder="—"
              />
            </label>
          </div>

          {remainLengthCm != null && remainLengthCm > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5">
              <p className="text-xs font-semibold text-amber-900">
                Còn lại <b>{formatDraftNumber(remainLengthCm)} cm</b>
                {remainWeightKg != null ? <> ≈ <b>{formatDraftNumber(remainWeightKg)} kg</b></> : null}
                — có thể thêm thành ống sau cắt.
              </p>
              <button
                type="button"
                onClick={() => {
                  const remainCode = code.trim()
                    ? `${code.trim()}-CON`
                    : sourceCode
                      ? `${sourceCode}-CON`
                      : 'ONG-CON';
                  setExtraCuts(prev => [
                    ...prev,
                    newExtraCut({
                      code: remainCode,
                      name: `Ống còn lại ${formatDraftNumber(remainLengthCm)}cm`,
                      lengthCm: formatDraftNumber(remainLengthCm),
                      dinhMuc: '1',
                      unitWeight: remainWeightKg != null ? formatDraftNumber(remainWeightKg) : ''
                    })
                  ]);
                }}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 text-[11px] font-extrabold text-amber-900 hover:bg-amber-100"
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm ống phần còn lại
              </button>
            </div>
          ) : null}

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-black uppercase tracking-wider text-zinc-500">Ống thêm sau cắt</p>
              <button
                type="button"
                onClick={() => setExtraCuts(prev => [...prev, newExtraCut()])}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-extrabold text-slate-700 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm ống
              </button>
            </div>
            {extraCuts.length === 0 ? (
              <p className="text-[11px] text-slate-500">Chưa có ống phụ. Có thể thêm phần còn lại hoặc ống đích khác.</p>
            ) : (
              extraCuts.map(row => (
                <div key={row.key} className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/80 p-3">
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                    <label className="block space-y-1 sm:col-span-1">
                      <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Mã ống</span>
                      <input
                        value={row.code}
                        onChange={e =>
                          setExtraCuts(prev =>
                            prev.map(item => (item.key === row.key ? { ...item, code: e.target.value } : item))
                          )
                        }
                        className={productFieldClass}
                        placeholder="ONG-…"
                      />
                    </label>
                    <label className="block space-y-1 sm:col-span-1">
                      <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Tên</span>
                      <input
                        value={row.name}
                        onChange={e =>
                          setExtraCuts(prev =>
                            prev.map(item => (item.key === row.key ? { ...item, name: e.target.value } : item))
                          )
                        }
                        className={productFieldClass}
                        placeholder="Tên ống"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Dài (cm)</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={row.lengthCm}
                        onChange={e =>
                          setExtraCuts(prev =>
                            prev.map(item => (item.key === row.key ? { ...item, lengthCm: e.target.value } : item))
                          )
                        }
                        className={productFieldClass}
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">ĐM / 1 gốc</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={row.dinhMuc}
                        onChange={e =>
                          setExtraCuts(prev =>
                            prev.map(item => (item.key === row.key ? { ...item, dinhMuc: e.target.value } : item))
                          )
                        }
                        className={productFieldClass}
                      />
                    </label>
                    <div className="flex items-end gap-2">
                      <label className="block min-w-0 flex-1 space-y-1">
                        <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">TL/cái</span>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={row.unitWeight}
                          onChange={e =>
                            setExtraCuts(prev =>
                              prev.map(item =>
                                item.key === row.key ? { ...item, unitWeight: e.target.value } : item
                              )
                            )
                          }
                          className={productFieldClass}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => setExtraCuts(prev => prev.filter(item => item.key !== row.key))}
                        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                        aria-label="Xóa ống"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
          </div>
        </div>

        <div className="shrink-0 flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-lg border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={saving || loading}
            onClick={() => void save()}
            className="inline-flex h-10 min-w-[12rem] items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-extrabold text-white shadow-sm disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {saving ? 'Đang lưu…' : loading ? 'Đang tải…' : 'Tạo NVL + gắn SP + phiếu'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
