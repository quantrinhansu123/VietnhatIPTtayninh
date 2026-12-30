/**
 * Công thức tính thưởng lái xe theo workbook `CHẤM CÔNG LX HCM -2026`:
 * - Thưởng doanh số (sheet `51D_*`, cột I/P):
 *   - Đi 1 lái xe: 0,2% × Tổng doanh số
 *   - Đi 2 lái xe: 0,1% × Tổng doanh số (mỗi người)
 * - Thưởng luật / KM: 250 đ × Số KM thực đi
 * - Tiền ăn ca chuyến: 50.000 đ / ngày
 */
export const DRIVER_REVENUE_RATE_SOLO = 0.002;
export const DRIVER_REVENUE_RATE_SHARED = 0.001;
export const DRIVER_KM_ALLOWANCE_RATE = 250;
export const DRIVER_DAILY_MEAL_ALLOWANCE = 50000;

export function calcDriverRevenueBonus(totalRevenue: number, hasSecondDriver = false): number {
  const safeRevenue = Math.max(0, Number(totalRevenue) || 0);
  if (safeRevenue <= 0) return 0;
  const rate = hasSecondDriver ? DRIVER_REVENUE_RATE_SHARED : DRIVER_REVENUE_RATE_SOLO;
  return Math.round(safeRevenue * rate);
}

export function calcDriverKmBonus(actualKm: number): number {
  const safeKm = Math.max(0, Number(actualKm) || 0);
  if (safeKm <= 0) return 0;
  return Math.round(safeKm * DRIVER_KM_ALLOWANCE_RATE);
}
