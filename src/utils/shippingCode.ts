/**
 * Mã lệnh xuất hàng: đến hết 2026 là LXH1306 (+ chữ tùy chọn, vd LXH441A);
 * từ ngày xuất 2027 là LXH27_1, LXH27_2… đánh lại từ 1 mỗi năm.
 */
const PATTERN = /^LXH(?:(?:20)?(\d\d)_)?(\d+)[A-Z]*$/;

export function parseShippingCode(code: unknown): { year: number; stt: number } | null {
  const match = String(code ?? '').trim().toUpperCase().match(PATTERN);
  return match ? { year: match[1] ? 2000 + Number(match[1]) : 0, stt: Number(match[2]) } : null;
}

/** Năm của dãy mã theo ngày xuất; 0 = dãy cũ không theo năm. */
function shippingSeries(ngayXuat?: string | null) {
  const year = Number(String(ngayXuat || '').slice(0, 4)) || new Date().getFullYear();
  return year >= 2027 ? year : 0;
}

export function nextShippingCode(existingCodes: Iterable<string>, ngayXuat?: string | null) {
  const year = shippingSeries(ngayXuat);
  let max = 0;
  for (const raw of existingCodes) {
    const parsed = parseShippingCode(raw);
    if (parsed && parsed.year === year && parsed.stt > max) max = parsed.stt;
  }
  return year ? `LXH${year % 100}_${max + 1}` : `LXH${String(max + 1).padStart(3, '0')}`;
}

/** Cũ trước, mới sau: LXH1306 < LXH27_1 < LXH27_2 < LXH28_1. */
export function compareShippingCodes(a: string, b: string) {
  const year = (code: string) => parseShippingCode(code)?.year || 0;
  return year(a) - year(b) || String(a || '').localeCompare(String(b || ''), 'vi', { numeric: true });
}
