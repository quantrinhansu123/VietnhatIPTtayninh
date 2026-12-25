/**
 * Số lượng xuất kho theo phân số cuộn cho MỘT mã QR (vd 1/4, 1/5, 2/3, 0,25).
 * Một QR = tối đa 1 cuộn; chỉ QR lẻ mới < 1. Không hỗ trợ hỗn số (>1) vì vượt 1 cuộn.
 * Dùng chung cho UI (hiển thị/kiểm tra) và server (kiểm tra lại). Không phụ thuộc DB.
 */
export const ROLL_QTY_DECIMALS = 4;
/** Sai số khi cộng nhiều phân số đã làm tròn 4 chữ số (3 × 0.3333 = 0.9999). */
export const ROLL_QTY_EPSILON = 0.0005;
/** SL nhỏ nhất cho 1 QR lẻ (~1/99). Chặn 0,001… để dung sai không che việc xuất vượt thật. */
export const ROLL_QTY_MIN = 0.01;
const MAX_DISPLAY_DENOMINATOR = 20;
const MAX_DENOMINATOR = 99;

/** Trả số trong (0, max] hoặc NaN nếu không hợp lệ. Phân số cần tử/mẫu nguyên dương. */
export function parseRollQty(text: unknown, max = 1): number {
  const cleaned = String(text ?? '').trim().replace(/\s+/g, '');
  if (!cleaned) return NaN;
  let value = NaN;
  const fraction = cleaned.match(/^(\d{1,4})\/(\d{1,4})$/);
  if (fraction) {
    const den = Number(fraction[2]);
    value = den > 0 ? Number(fraction[1]) / den : NaN;
  } else if (/^\d+(?:[.,]\d+)?$/.test(cleaned)) {
    // UI gửi 2/3 dạng số 0.6666666666666666 → nhận mọi độ dài thập phân, làm tròn 4 chữ số.
    value = roundRollQty(Number(cleaned.replace(',', '.')));
  }
  if (!Number.isFinite(value) || value < ROLL_QTY_MIN - 1e-12 || value > max + 1e-9) return NaN;
  return value;
}

export function roundRollQty(value: number): number {
  const f = 10 ** ROLL_QTY_DECIMALS;
  return Math.round(value * f) / f;
}

/** 0.25 → "1/4", 0.3333 → "1/3", 0.6667 → "2/3", 1 → "1", 0.37 → "0,37". Dùng cho hiển thị/in. */
export function formatRollQty(value: number | string | null | undefined): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return '';
  if (Math.abs(n - Math.round(n)) < 1e-9) return String(Math.round(n));
  const whole = Math.floor(n + 1e-9);
  const frac = n - whole;
  for (let den = 2; den <= MAX_DISPLAY_DENOMINATOR; den += 1) {
    const num = Math.round(frac * den);
    if (num > 0 && num < den && Math.abs(frac - num / den) < 0.00006) {
      return whole > 0 ? `${whole}+${num}/${den}` : `${num}/${den}`;
    }
  }
  return String(roundRollQty(n)).replace('.', ',');
}

/** So sánh có dung sai: a ≥ b */
export const rollQtyAtLeast = (a: number, b: number) => a + ROLL_QTY_EPSILON >= b;
/** a > b (vượt thật sự, bỏ qua sai số làm tròn) */
export const rollQtyExceeds = (a: number, b: number) => a - ROLL_QTY_EPSILON > b;

/**
 * Kiểm tra SL xuất TP của 1 dòng (server): rỗng → mặc định 1; có giá trị thì phải hợp lệ;
 * mã tem QR (có hậu tố _ hoặc +) tối đa 1 cuộn. Mã thêm tay không hậu tố không giới hạn trên.
 */
export function validateExportItemQty(raw: unknown, fullCode: string): { ok: true; value: number } | { ok: false } {
  const text = String(raw ?? '').trim();
  if (!text) return { ok: true, value: 1 };
  const serial = /[_+]/.test(String(fullCode).slice(1));
  const value = parseRollQty(text, serial ? 1 : Number.MAX_SAFE_INTEGER);
  return Number.isFinite(value) ? { ok: true, value } : { ok: false };
}

/** Chuỗi phân số khi n không nguyên và biểu diễn được gọn (mẫu ≤ 20); ngược lại null để chỗ gọi giữ định dạng số cũ. */
export function formatFractionalQty(value: number | string | null | undefined): string | null {
  const n = Number(value);
  if (!Number.isFinite(n) || Math.abs(n - Math.round(n)) < 1e-9) return null;
  const text = formatRollQty(n);
  return text.includes('/') ? text : null;
}
