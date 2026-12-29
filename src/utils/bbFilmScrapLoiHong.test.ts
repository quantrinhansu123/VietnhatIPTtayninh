import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AcceptanceReport } from '../components/AcceptanceReportForm';
import type { MaterialRow } from '../features/kho-nvl';
import type { ProductRow } from '../features/san-pham/types';
import {
  isLoiHongFilmScrapAliasCode,
  isLoiHongHangRacCode,
  resolveBbLoiHongCardWeightByKind,
  resolveBbLoiHongNhuakmNcTotalKg,
  splitAcceptanceLoiHongWeightKg,
  sumAcceptanceFilmScrapRacMangKg,
  sumBbDamagedFilmScrapKg,
  sumBbDamagedGoodsWeightKgByKind,
  type BbDamagedGoodsGroup,
  type BbDamagedGoodsLineRow,
  type BbProductionOrderGroup
} from './controlBoardBbMachineReport';
import { buildBbTieuHaoNvlThucDungRows } from './bbTieuHaoNvlPrintRows';

function makeAcceptance(partial: Partial<AcceptanceReport>): AcceptanceReport {
  return {
    id: 'acc-1',
    ngay: '2026-12-24',
    ca: '12C1',
    lan: '1',
    gio: '18:07:00',
    ma_may: 'MCN_11',
    ten_may: 'MÁY CÁCH NHIỆT 11',
    loai_vat_tu: 'SP lỗi',
    mat_hang: 'RAC',
    don_vi: 'kg',
    so_luong: 36,
    trong_luong: 36,
    don_vi_trong_luong: 'Kg',
    ...partial
  } as AcceptanceReport;
}

function makeDamagedLine(partial: Partial<BbDamagedGoodsLineRow>): BbDamagedGoodsLineRow {
  const code = partial.productCode || 'RAC';
  return {
    key: `doc|sp_loi|${code}|2026-12-24|12C1`,
    ngay: '2026-12-24',
    shift: '12C1',
    shiftLabel: '12C1 (06:00 - 18:00)',
    orderCode: 'LSX309',
    machine: 'MÁY CÁCH NHIỆT 11',
    documentNo: 'doc',
    productCode: code,
    productName: code,
    materialCode: code,
    materialName: `Hàng hỏng · ${code}`,
    unit: 'kg',
    weightKg: 36,
    matchedByOrder: true,
    ...partial
  };
}

test('RAC / HANG RAC là hàng rác (nhựa); R-MX / RAC MANG mới là rác màng', () => {
  assert.equal(isLoiHongFilmScrapAliasCode('RAC', 'Hàng rác'), false);
  assert.equal(isLoiHongFilmScrapAliasCode('HANG RAC', 'Hàng rác'), false);
  assert.equal(isLoiHongHangRacCode('RAC'), true);
  assert.equal(isLoiHongHangRacCode('HANG RAC'), true);
  assert.equal(isLoiHongHangRacCode('RAC MANG'), false);
  assert.equal(isLoiHongHangRacCode('R-MX'), false);
  assert.equal(isLoiHongHangRacCode('MT-HANG RAC'), false);
  assert.equal(isLoiHongFilmScrapAliasCode('R-MX', 'Rác - Màng xi'), true);
  assert.equal(isLoiHongFilmScrapAliasCode('RAC MANG'), true);
  assert.equal(isLoiHongFilmScrapAliasCode('MT-HANG RAC'), true);
  assert.equal(isLoiHongFilmScrapAliasCode('NHUAKM'), false);
  assert.equal(isLoiHongFilmScrapAliasCode('NC'), false);
  assert.equal(isLoiHongFilmScrapAliasCode('RMN'), false);
  assert.equal(isLoiHongFilmScrapAliasCode('MN-CN020'), false);
  assert.equal(isLoiHongFilmScrapAliasCode('TRACH'), false);
});

test('RAC vào nhựa lỗi hỏng (3.1), R-MX vào rác màng (3.2)', () => {
  const acceptanceReports: AcceptanceReport[] = [
    makeAcceptance({ id: '1', mat_hang: 'NHUAKM', so_luong: 70, trong_luong: 70 }),
    makeAcceptance({ id: '2', mat_hang: 'RAC', so_luong: 36, trong_luong: 36 }),
    makeAcceptance({ id: '3', mat_hang: 'R-MX', so_luong: 0.08, trong_luong: 0.08 }),
    // Thành phẩm không được tính vào rác màng.
    makeAcceptance({ id: '4', loai_vat_tu: 'Thành phẩm', mat_hang: 'RAC', so_luong: 99, trong_luong: 99 })
  ];
  const damagedLines: BbDamagedGoodsLineRow[] = [
    makeDamagedLine({ key: '1|sp_loi|NHUAKM|2026-12-24|12C1', productCode: 'NHUAKM', materialCode: 'NHUAKM', weightKg: 70 }),
    makeDamagedLine({ key: '2|sp_loi|RAC|2026-12-24|12C1', productCode: 'RAC', materialCode: 'RAC', weightKg: 36 }),
    makeDamagedLine({ key: '3|sp_loi|R-MX|2026-12-24|12C1', productCode: 'R-MX', materialCode: 'R-MX', weightKg: 0.08 })
  ];

  assert.equal(
    sumAcceptanceFilmScrapRacMangKg({
      acceptanceReports,
      ngay: '2026-12-24',
      shift: '12C1',
      machine: 'MÁY CÁCH NHIỆT 11'
    }),
    0.08
  );
  assert.equal(sumBbDamagedFilmScrapKg(damagedLines), 0.08);
  assert.equal(
    resolveBbLoiHongNhuakmNcTotalKg({
      damagedLines,
      ngay: '2026-12-24',
      shift: '12C1',
      machine: 'MÁY CÁCH NHIỆT 11'
    }),
    106
  );

  // Ca chỉ có RAC (không có NHUAKM): nhựa lỗi = 24, rác màng = 0.
  const racOnlyLines = [
    makeDamagedLine({ key: '9|sp_loi|RAC|2026-12-24|12C2', shift: '12C2', productCode: 'RAC', materialCode: 'RAC', weightKg: 24 })
  ];
  assert.equal(
    resolveBbLoiHongNhuakmNcTotalKg({
      damagedLines: racOnlyLines,
      ngay: '2026-12-24',
      shift: '12C2',
      machine: 'MÁY CÁCH NHIỆT 11'
    }),
    24
  );
  assert.equal(sumBbDamagedFilmScrapKg(racOnlyLines), 0);

  // HANG RAC nhập ở tab SP rác (máy cách nhiệt) cũng vào nhựa lỗi hỏng.
  const hangRacSpRac = [
    makeDamagedLine({ key: '8|sp_rac|HANG RAC|2026-12-24|12C1', productCode: 'HANG RAC', materialCode: 'HANG RAC', materialName: 'Hàng rác · Hàng rác', weightKg: 13 })
  ];
  assert.equal(
    resolveBbLoiHongNhuakmNcTotalKg({ damagedLines: hangRacSpRac, ngay: '2026-12-24', shift: '12C1', machine: 'MÁY CÁCH NHIỆT 11' }),
    13
  );
  assert.deepEqual(sumBbDamagedGoodsWeightKgByKind(hangRacSpRac, { isInsulationMachine: true }), { plasticKg: 13, otherKg: 0 });

  // Card KPI: cả nhánh đọc trực tiếp acceptanceReports lẫn nhánh fallback damagedRows đều khớp 106 / 0.08.
  const cardFromAcceptance = resolveBbLoiHongCardWeightByKind({
    damagedGroups: [],
    acceptanceReports,
    isInsulationMachine: true,
    dateFrom: '2026-12-24',
    dateTo: '2026-12-24',
    shiftFilter: '12C1',
    machineFilter: 'MCN_11',
    includeAllMachines: true
  });
  assert.deepEqual(cardFromAcceptance, { plasticKg: 106, otherKg: 0.08, totalKg: 106.08 });

  const cardFromSnapshot = resolveBbLoiHongCardWeightByKind({
    damagedGroups: [],
    damagedRows: damagedLines,
    isInsulationMachine: true
  });
  assert.deepEqual(cardFromSnapshot, { plasticKg: 106, otherKg: 0.08, totalKg: 106.08 });

  assert.deepEqual(sumBbDamagedGoodsWeightKgByKind(damagedLines, { isInsulationMachine: true }), {
    plasticKg: 106,
    otherKg: 0.08
  });

  assert.deepEqual(splitAcceptanceLoiHongWeightKg(acceptanceReports[0], []), {
    nhuaKg: 70,
    mangKg: 0,
    tongKg: 70
  });
  assert.deepEqual(splitAcceptanceLoiHongWeightKg(acceptanceReports[1], []), {
    nhuaKg: 36,
    mangKg: 0,
    tongKg: 36
  });
  assert.deepEqual(splitAcceptanceLoiHongWeightKg(acceptanceReports[2], []), {
    nhuaKg: 0,
    mangKg: 0.08,
    tongKg: 0.08
  });
});

test('buildBbTieuHaoNvlThucDungRows: chỉ R-MX vào màng xi (3.2)', () => {
  const orderGroups: BbProductionOrderGroup[] = [
    {
      groupKey: 'LSX309|2026-12-24|12C1',
      orderCode: 'LSX309',
      ngay: '2026-12-24',
      shift: '12C1',
      shiftLabel: '12C1 (06:00 - 18:00)',
      machine: 'MÁY CÁCH NHIỆT 11',
      lineCount: 1,
      totalRequiredQty: 110,
      totalActualQty: 48,
      totalNormKg: 624,
      totalActualKg: 621.72,
      lines: [
        {
          key: 'LSX309|MN-CN020',
          ngay: '2026-12-24',
          shift: '12C1',
          shiftLabel: '12C1 (06:00 - 18:00)',
          orderCode: 'LSX309',
          machine: 'MÁY CÁCH NHIỆT 11',
          productCode: 'MN-CN020',
          productName: 'Cách nhiệt RANKO 2 mặt khổ 1.55m -13KG',
          unit: 'Cuộn',
          requiredQty: 110,
          actualQty: 48,
          normKg: 624,
          actualKg: 621.72
        }
      ]
    } as unknown as BbProductionOrderGroup
  ];

  const damagedGroups: BbDamagedGoodsGroup[] = [
    {
      groupKey: 'LSX309|2026-12-24|12C1',
      orderCode: 'LSX309',
      ngay: '2026-12-24',
      shift: '12C1',
      shiftLabel: '12C1 (06:00 - 18:00)',
      machine: 'MÁY CÁCH NHIỆT 11',
      lineCount: 3,
      totalWeightKg: 106.08,
      lines: [
        makeDamagedLine({ key: '1|sp_loi|NHUAKM|2026-12-24|12C1', productCode: 'NHUAKM', materialCode: 'NHUAKM', weightKg: 70 }),
        makeDamagedLine({ key: '2|sp_loi|RAC|2026-12-24|12C1', productCode: 'RAC', materialCode: 'RAC', weightKg: 36 }),
        makeDamagedLine({ key: '3|sp_loi|R-MX|2026-12-24|12C1', productCode: 'R-MX', materialCode: 'R-MX', weightKg: 0.08 })
      ],
      filmScrapMaterial: {
        materialCode: 'MANG19mic-1.54m',
        materialName: 'Màng xi 19 mic khổ 1540x3000m',
        unit: 'm2'
      }
    }
  ];

  const rows = buildBbTieuHaoNvlThucDungRows({
    orderGroups,
    products: [] as ProductRow[],
    materials: [] as MaterialRow[],
    exportGroups: [],
    exportRows: [],
    dauCaGroups: [],
    cuoiCaGroups: [],
    damagedGroups,
    mixingGroups: [],
    sanLuongGroups: [],
    selectedMachine: { code: 'MCN_11', name: 'MÁY CÁCH NHIỆT 11' }
  });

  const filmRow = rows.find(row => row.materialCode === 'MANG19mic-1.54m');
  assert.ok(filmRow, 'MANG19mic-1.54m row should be present in 3.2');
  assert.equal(filmRow.isPlasticNvl, false);
  assert.equal(filmRow.loiHongKg, 0.08);
});
