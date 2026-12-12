import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDailyShippingReport,
  formatReportDateShort,
  formatReportQty,
  resolveSaleShortName
} from './dailyReport';
import type { ShippingOrder } from './index';

function makeOrder(partial: Partial<ShippingOrder> & Pick<ShippingOrder, 'ma_lenh' | 'ngay_xuat' | 'chi_tiet'>): ShippingOrder {
  return {
    id: partial.id || partial.ma_lenh,
    ma_lenh: partial.ma_lenh,
    ngay_xuat: partial.ngay_xuat,
    ma_khach_hang: partial.ma_khach_hang || '',
    ten_khach_hang: partial.ten_khach_hang || 'Khách',
    dia_chi_giao: partial.dia_chi_giao || '',
    so_dien_thoai: partial.so_dien_thoai || '',
    bsx: partial.bsx || '',
    so_km: partial.so_km ?? null,
    thanh_toan: partial.thanh_toan || '',
    nhan_vien: partial.nhan_vien || '',
    trang_thai: partial.trang_thai || 'Chờ xuất',
    ghi_chu: partial.ghi_chu || '',
    chi_tiet: partial.chi_tiet
  };
}

test('định dạng ngày DD-MM-YY và tên gọi ngắn của Sale', () => {
  assert.equal(formatReportDateShort('2026-12-07'), '07-12-26');
  assert.equal(formatReportDateShort(''), '—');
  assert.equal(resolveSaleShortName('Nguyễn Thị Đào'), 'Đào');
  assert.equal(resolveSaleShortName('Quân'), 'Quân');
  assert.equal(resolveSaleShortName('   '), 'Chưa gán');
});

test('gộp theo Ngày × Sale × Mã cuộn giống bảng báo cáo', () => {
  const orders: ShippingOrder[] = [
    makeOrder({
      ma_lenh: 'LXH1001',
      ngay_xuat: '2026-12-07',
      nhan_vien: 'Nguyễn Thị Đào',
      chi_tiet: [
        {
          id: '1',
          ma_sp: 'MC-NGUYEN',
          ten_sp: 'Cuộn nguyên',
          don_vi: 'Cuộn',
          so_luong: 20,
          don_gia: 0,
          tong_tien: 0,
          thanh_toan: '',
          nhan_vien: 'Nguyễn Thị Đào'
        },
        {
          id: '2',
          ma_sp: 'MC-30X5',
          ten_sp: 'Cắt 30*5',
          don_vi: 'Cuộn',
          so_luong: 13,
          don_gia: 0,
          tong_tien: 0,
          thanh_toan: '',
          nhan_vien: 'Đào'
        }
      ]
    }),
    makeOrder({
      ma_lenh: 'LXH1002',
      ngay_xuat: '2026-12-07',
      nhan_vien: 'Trần Minh Quân',
      chi_tiet: [
        {
          id: '3',
          ma_sp: ' mc-nguyen ',
          ten_sp: 'Cuộn nguyên',
          don_vi: 'Cuộn',
          so_luong: 7,
          don_gia: 0,
          tong_tien: 0,
          thanh_toan: '',
          nhan_vien: 'Đào'
        },
        {
          id: '4',
          ma_sp: 'MC-NGUYEN',
          ten_sp: 'Cuộn nguyên',
          don_vi: 'Cuộn',
          so_luong: 65,
          don_gia: 0,
          tong_tien: 0,
          thanh_toan: '',
          nhan_vien: 'Trần Minh Quân'
        },
        {
          id: '5',
          ma_sp: 'MC-NGUYEN',
          ten_sp: 'Cuộn nguyên',
          don_vi: 'Cuộn',
          so_luong: 1,
          don_gia: 0,
          tong_tien: 0,
          thanh_toan: '',
          nhan_vien: 'Lê Huyền'
        }
      ]
    })
  ];

  const report = buildDailyShippingReport(orders);
  assert.equal(report.orderCount, 2);
  assert.equal(report.groups.length, 1);
  assert.equal(report.groups[0].dateLabel, '07-12-26');
  assert.deepEqual(
    report.columns.map(c => c.code),
    ['MC-30X5', 'MC-NGUYEN']
  );
  assert.deepEqual(
    report.groups[0].rows.map(r => r.sale),
    ['Đào', 'Huyền', 'Quân']
  );

  const daoRow = report.groups[0].rows[0];
  assert.equal(daoRow.quantities['MC-NGUYEN'], 27);
  assert.equal(daoRow.quantities['MC-30X5'], 13);
  assert.equal(daoRow.total, 40);

  const huyenRow = report.groups[0].rows[1];
  assert.equal(huyenRow.quantities['MC-NGUYEN'], 1);
  assert.equal(huyenRow.quantities['MC-30X5'] ?? 0, 0);

  const quanRow = report.groups[0].rows[2];
  assert.equal(quanRow.quantities['MC-NGUYEN'], 65);

  assert.equal(report.columns[0].total, 13);
  assert.equal(report.columns[1].total, 93);
  assert.equal(report.grandTotal, 106);
});

test('cộng phân số chính xác và sắp xếp nhiều ngày theo thứ tự thời gian', () => {
  const orders: ShippingOrder[] = [
    makeOrder({
      ma_lenh: 'LXH1010',
      ngay_xuat: '2026-12-11',
      chi_tiet: [
        {
          id: 'a',
          ma_sp: 'CUON-A',
          ten_sp: '',
          don_vi: 'Cuộn',
          so_luong: 1 + 1 / 3,
          don_gia: 0,
          tong_tien: 0,
          thanh_toan: '',
          nhan_vien: 'Quân'
        },
        {
          id: 'b',
          ma_sp: 'CUON-A',
          ten_sp: '',
          don_vi: 'Cuộn',
          so_luong: 2 / 3,
          don_gia: 0,
          tong_tien: 0,
          thanh_toan: '',
          nhan_vien: 'Quân'
        }
      ]
    }),
    makeOrder({
      ma_lenh: 'LXH1009',
      ngay_xuat: '2026-12-09',
      chi_tiet: [
        {
          id: 'c',
          ma_sp: 'CUON-A',
          ten_sp: '',
          don_vi: 'Cuộn',
          so_luong: 1 / 3,
          don_gia: 0,
          tong_tien: 0,
          thanh_toan: '',
          nhan_vien: ''
        }
      ]
    })
  ];

  const report = buildDailyShippingReport(orders);
  assert.deepEqual(
    report.groups.map(g => g.dateLabel),
    ['09-12-26', '11-12-26']
  );
  assert.equal(formatReportQty(report.groups[0].rows[0].quantities['CUON-A']), '1/3');
  assert.equal(formatReportQty(report.groups[1].rows[0].quantities['CUON-A']), '2');
  assert.equal(formatReportQty(report.grandTotal), '2+1/3');
  assert.equal(formatReportQty(0), '');
});
