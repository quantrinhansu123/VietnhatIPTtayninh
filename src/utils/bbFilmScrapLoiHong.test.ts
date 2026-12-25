import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AcceptanceReport } from '../components/AcceptanceReportForm';
import type { MaterialRow } from '../features/kho-nvl';
import type { ProductRow } from '../features/san-pham/types';
import {
  isLoiHongFilmScrapAliasCode,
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

test('isLoiHongFilmScrapAliasCode matches RAC and R-MX without matching plastic or normal codes', () => {
  assert.equal(isLoiHongFilmScrapAliasCode('RAC'), true);
  assert.equal(isLoiHongFilmScrapAliasCode('R-MX', 'Rác - Màng xi'), true);
  assert.equal(isLoiHongFilmScrapAliasCode('RAC MANG'), true);
  assert.equal(isLoiHongFilmScrapAliasCode('MT-HANG RAC'), true);
  assert.equal(isLoiHongFilmScrapAliasCode('NHUAKM'), false);
  assert.equal(isLoiHongFilmScrapAliasCode('NC'), false);
  assert.equal(isLoiHongFilmScrapAliasCode('RMN'), false);
  assert.equal(isLoiHongFilmScrapAliasCode('MN-CN020'), false);
  assert.equal(isLoiHongFilmScrapAliasCode('TRACH'), false);
});

test('RAC and R-MX saved as SP loi are counted into film scrap (3.2) and excluded from plastic (3.1)', () => {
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
    36.08
  );
  assert.equal(sumBbDamagedFilmScrapKg(damagedLines), 36.08);
  assert.equal(
    resolveBbLoiHongNhuakmNcTotalKg({
      damagedLines,
      ngay: '2026-12-24',
      shift: '12C1',
      machine: 'MÁY CÁCH NHIỆT 11'
    }),
    70
  );

  // Ca chỉ có RAC (không có NHUAKM): nhựa lỗi = 0, rác màng = 24.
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
    0
  );
  assert.equal(sumBbDamagedFilmScrapKg(racOnlyLines), 24);

  // Card KPI: cả nhánh đọc trực tiếp acceptanceReports lẫn nhánh fallback damagedRows đều khớp 70 / 36.08.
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
  assert.deepEqual(cardFromAcceptance, { plasticKg: 70, otherKg: 36.08, totalKg: 106.08 });

  const cardFromSnapshot = resolveBbLoiHongCardWeightByKind({
    damagedGroups: [],
    damagedRows: damagedLines,
    isInsulationMachine: true
  });
  assert.deepEqual(cardFromSnapshot, { plasticKg: 70, otherKg: 36.08, totalKg: 106.08 });

  assert.deepEqual(sumBbDamagedGoodsWeightKgByKind(damagedLines, { isInsulationMachine: true }), {
    plasticKg: 70,
    otherKg: 36.08
  });

  assert.deepEqual(splitAcceptanceLoiHongWeightKg(acceptanceReports[0], []), {
    nhuaKg: 70,
    mangKg: 0,
    tongKg: 70
  });
  assert.deepEqual(splitAcceptanceLoiHongWeightKg(acceptanceReports[1], []), {
    nhuaKg: 0,
    mangKg: 36,
    tongKg: 36
  });
  assert.deepEqual(splitAcceptanceLoiHongWeightKg(acceptanceReports[2], []), {
    nhuaKg: 0,
    mangKg: 0.08,
    tongKg: 0.08
  });
});

test('buildBbTieuHaoNvlThucDungRows allocates RAC + R-MX into 3.2 film material loiHongKg', () => {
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
  assert.equal(filmRow.loiHongKg, 36.08);
});
