import assert from 'node:assert/strict';
import { test } from 'node:test';
import { syncBbThucDungRowsCutLoiFromMaterialConversions } from './bbConversionCutLoi';
import { mapApiRowsToBbMaterialConversions, type BbMaterialConversionRecord } from './bbMaterialConversion';
import type { BbThucDungLineRow } from './controlBoardBbMachineReport';
import type { ProductRow } from '../features/san-pham/types';
import type { ProductionOrderRow } from '../features/ke-hoach-san-xuat';

const NGAY = '2026-11-10';
const CA = '12C1';
const MAY = 'MÁY BAO BÌ 16';

function row(orderCode: string, materialCode: string): BbThucDungLineRow {
  return {
    key: `${orderCode}|${materialCode}`, ngay: NGAY, shift: CA, shiftLabel: CA, orderCode, machine: MAY,
    materialCode, materialName: materialCode, unit: 'Cái',
    xuatTrongCaKg: 10, tonDauKg: 0, tonCuoiKg: 0, weightKg: 10, klThucTeKg: 0, loiHongKg: 0,
    klThucTePlusLoiKg: 0, chenhLechKg: 10, inMixingRatioTable: false, isPlasticNvl: false
  } as unknown as BbThucDungLineRow;
}

function order(id: string, code: string, productCode: string): ProductionOrderRow {
  return { id, code, productCode, products: [] } as unknown as ProductionOrderRow;
}

function product(code: string, comp: string, subs: Array<[string, number, number]>): ProductRow {
  return {
    id: code, code, newCode: '', nplItems: [{
      code: comp, name: comp, amountType: 'quantity', percent: null, quantity: 1, unit: 'Cái',
      substitutes: subs.map(([c, quantity, componentQuantity]) => ({ code: c, name: c, unit: 'Cái', quantity, componentQuantity }))
    }]
  } as unknown as ProductRow;
}

function conv(extra: Partial<BbMaterialConversionRecord>): BbMaterialConversionRecord {
  return {
    ngay: NGAY, ca: CA, ma_may: MAY, vat_tu_goc: 'ONG-1.38M', vat_tu_quy_doi: 'ONG-30CM',
    so_luong_goc: 10, khoi_luong_goc: 5, so_luong_quy_doi: 20, khoi_luong_quy_doi: 4.8,
    nguon_toi: 'Dùng trong ca', nhom_id: 'g1', lenh_sx_id: 'o1', ...extra
  };
}

const products = [product('SP1', 'ONG-60CM', [['ONG-30CM', 2, 1]])];
const orders = [order('o1', 'LSX1', 'SP1'), order('o2', 'LSX2', 'SP1')];

test('gộp tương đương: kg giữ nguyên, SL theo tỷ lệ 2 ONG-30CM = 1 ONG-60CM, kèm chi tiết', () => {
  const out = syncBbThucDungRowsCutLoiFromMaterialConversions({
    rows: [row('LSX1', 'ONG-60CM'), row('LSX1', 'ONG-1.38M'), row('LSX2', 'ONG-60CM')],
    conversions: [conv({})], productionOrders: orders, products
  });
  const comp = out.find(r => r.orderCode === 'LSX1' && r.materialCode === 'ONG-60CM')!;
  assert.equal(comp.cutLoiKg, 4.8);
  assert.equal(comp.cutLoiQty, 10);
  assert.equal(comp.cutLoiDetails?.[0].code, 'ONG-30CM');
  assert.equal(comp.weightKg, 14.8);
  // nguồn ONG-1.38M không thuộc thành phần → tính như cũ, trừ đúng 1 lần
  assert.equal(out.find(r => r.materialCode === 'ONG-1.38M')!.cutLoiKg, -5);
  // lệnh khác cùng ca máy cùng mã không bị tính trùng
  assert.equal(out.find(r => r.orderCode === 'LSX2')!.cutLoiKg, 0);
});

test('nhiều đích cùng nhóm: nguồn chỉ trừ một lần', () => {
  const out = syncBbThucDungRowsCutLoiFromMaterialConversions({
    rows: [row('LSX1', 'ONG-1.38M'), row('LSX1', 'ONG-60CM')],
    conversions: [conv({}), conv({ vat_tu_quy_doi: 'ONG-60CM', so_luong_quy_doi: 5, khoi_luong_quy_doi: 2 })],
    productionOrders: orders, products
  });
  assert.equal(out.find(r => r.materialCode === 'ONG-1.38M')!.cutLoiKg, -5);
  assert.equal(out.find(r => r.materialCode === 'ONG-60CM')!.cutLoiKg, 6.8);
  assert.equal(out.find(r => r.materialCode === 'ONG-60CM')!.cutLoiQty, 15);
});

test('mã thay thế nhiều SP tỷ lệ khác → mơ hồ, không gộp (giữ riêng theo mã)', () => {
  const two = [product('SP1', 'ONG-60CM', [['ONG-30CM', 2, 1]]), product('SP2', 'ONG-90CM', [['ONG-30CM', 3, 1]])];
  const multi = order('o1', 'LSX1', 'SP1');
  (multi as unknown as { products: unknown[] }).products = [{ productCode: 'SP1' }, { productCode: 'SP2' }];
  const out = syncBbThucDungRowsCutLoiFromMaterialConversions({
    rows: [row('LSX1', 'ONG-60CM'), row('LSX1', 'ONG-30CM')],
    conversions: [conv({})], productionOrders: [multi], products: two
  });
  assert.equal(out.find(r => r.materialCode === 'ONG-60CM')!.cutLoiKg, 0);
  assert.equal(out.find(r => r.materialCode === 'ONG-30CM')!.cutLoiKg, 4.8);
});

test('không lenh_sx_id + ≥2 lệnh cùng mã → không phân bổ, không cộng lặp, hiện chưa phân bổ', () => {
  const out = syncBbThucDungRowsCutLoiFromMaterialConversions({
    rows: [row('LSX1', 'ONG-30CM'), row('LSX2', 'ONG-30CM')],
    conversions: [conv({ lenh_sx_id: null })], productionOrders: orders, products
  });
  assert.ok(out.every(r => r.cutLoiKg === 0 && r.cutLoiQty === 0 && r.weightKg === 10));
  assert.ok(out.every(r => r.cutLoiUnallocated?.kg === 4.8 && r.cutLoiUnallocated?.qty === 20));
});

test('không lenh_sx_id + chỉ 1 lệnh có mã → vẫn tính theo mã như cũ', () => {
  const out = syncBbThucDungRowsCutLoiFromMaterialConversions({
    rows: [row('LSX1', 'ONG-30CM'), row('LSX2', 'ONG-60CM')],
    conversions: [conv({ lenh_sx_id: null })], productionOrders: orders, products
  });
  assert.equal(out[0].cutLoiKg, 4.8);
  assert.equal(out[0].cutLoiUnallocated, undefined);
});

test('đích không phải «Dùng trong ca» bị loại ở cả đường cũ (không lệnh)', () => {
  const out = syncBbThucDungRowsCutLoiFromMaterialConversions({
    rows: [row('LSX1', 'ONG-30CM')],
    conversions: [conv({ lenh_sx_id: null, nguon_toi: 'Tồn ngoài' })], productionOrders: orders, products
  });
  assert.equal(out[0].cutLoiKg, 0);
});

test('hai phiếu độc lập trùng thông số, có id → không dedup; cùng nhom_id → nguồn trừ 1 lần', () => {
  const base = { lenh_sx_id: null, nhom_id: null, vat_tu_quy_doi: 'ONG-30CM' };
  const two = syncBbThucDungRowsCutLoiFromMaterialConversions({
    rows: [row('LSX1', 'ONG-1.38M'), row('LSX1', 'ONG-30CM')],
    conversions: [conv({ ...base, id: 'a' }), conv({ ...base, id: 'b' })], productionOrders: orders, products
  });
  assert.equal(two[0].cutLoiKg, -10);
  assert.equal(two[1].cutLoiKg, 9.6);
  const grouped = syncBbThucDungRowsCutLoiFromMaterialConversions({
    rows: [row('LSX1', 'ONG-1.38M'), row('LSX1', 'ONG-30CM')],
    conversions: [conv({ ...base, nhom_id: 'g', id: 'a' }), conv({ ...base, nhom_id: 'g', id: 'b' })],
    productionOrders: orders, products
  });
  assert.equal(grouped[0].cutLoiKg, -5);
  assert.equal(grouped[1].cutLoiKg, 9.6);
  // thiếu id và nhom_id: giữ khóa tham số cũ (không đủ danh tính)
  const noId = syncBbThucDungRowsCutLoiFromMaterialConversions({
    rows: [row('LSX1', 'ONG-1.38M')],
    conversions: [conv({ ...base }), conv({ ...base })], productionOrders: orders, products
  });
  assert.equal(noId[0].cutLoiKg, -5);
});

test('mapApiRowsToBbMaterialConversions giữ id', () => {
  const [r] = mapApiRowsToBbMaterialConversions([{ id: 'x1', ngay: NGAY, ca: CA, ma_may: MAY, vat_tu_goc: 'A', vat_tu_quy_doi: 'B' }]);
  assert.equal(r.id, 'x1');
});

test('SL độc lập kg (kg = 0) vẫn ghi nhận; đích Tồn ngoài không tính dùng trong ca', () => {
  const out = syncBbThucDungRowsCutLoiFromMaterialConversions({
    rows: [row('LSX1', 'ONG-60CM')],
    conversions: [conv({ khoi_luong_quy_doi: 0, so_luong_quy_doi: 4, vat_tu_goc: 'X', so_luong_goc: null, khoi_luong_goc: null })],
    productionOrders: orders, products
  });
  assert.equal(out[0].cutLoiKg, 0);
  assert.equal(out[0].cutLoiQty, 2);
  const outside = syncBbThucDungRowsCutLoiFromMaterialConversions({
    rows: [row('LSX1', 'ONG-60CM')],
    conversions: [conv({ nguon_toi: 'Tồn ngoài' })], productionOrders: orders, products
  });
  assert.equal(outside[0].cutLoiKg, 0);
});

test('idempotent: chạy lại trên kết quả cho cùng số', () => {
  const args = { conversions: [conv({})], productionOrders: orders, products };
  const once = syncBbThucDungRowsCutLoiFromMaterialConversions({ rows: [row('LSX1', 'ONG-60CM')], ...args });
  const twice = syncBbThucDungRowsCutLoiFromMaterialConversions({ rows: once, ...args });
  assert.deepEqual(twice, once);
});
