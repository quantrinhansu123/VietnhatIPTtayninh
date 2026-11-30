/** Đưa ký tự nhập từ bàn phím/IME khác (／ ∕ ⁄ ÷, ＋, số full-width, NBSP) về ASCII để gõ phân số không bị kẹt. */
export function normalizeShippingQuantityText(raw: string): string {
  return String(raw ?? '')
    .replace(/[０-９]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFF10 + 48))
    .replace(/[／∕⁄÷⧸]/g, '/')
    .replace(/[＋➕]/g, '+')
    .replace(/[，]/g, ',')
    .replace(/[   ]/g, ' ');
}

export function parseShippingQuantity(raw: string): number | null {
  const text = normalizeShippingQuantityText(raw).trim().replace(',', '.');
  const match = text.match(/^(?:(\d+)\s*\+\s*)?(\d+)\s*\/\s*(\d+)$/);
  if (match) {
    const denominator = Number(match[3]);
    const value = Number(match[1] || 0) + Number(match[2]) / denominator;
    return denominator > 0 && Number.isFinite(value) ? value : null;
  }
  if (!/^\d+(?:\.\d+)?$/.test(text)) return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

export function formatShippingQuantity(value: number, expression?: string | null): string {
  const parsed = expression ? parseShippingQuantity(expression) : null;
  if (parsed != null && Math.abs(parsed - value) < 1e-9) return expression!.trim();
  if (!Number.isFinite(value)) return '—';
  const whole = Math.floor(value);
  for (let denominator = 2; denominator <= 100; denominator++) {
    const numerator = Math.round((value - whole) * denominator);
    if (numerator > 0 && numerator < denominator && Math.abs(value - whole - numerator / denominator) < 1e-9)
      return `${whole ? `${whole}+` : ''}${numerator}/${denominator}`;
  }
  return String(value).replace('.', ',');
}

/**
 * Số lượng một dòng lệnh xuất khi lưu: giữ nguyên độ chính xác (73+2/3 = 73.666…), không làm tròn 2 chữ số
 * (làm tròn sẽ lệch so_luong_text và số liệu đối chiếu kho). Chuỗi hỗn số/phân số được đọc đúng.
 */
export function normalizeShippingLineQuantity(value: unknown, fallback: (raw: unknown) => number): number {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? value : 0;
  if (typeof value === 'string') {
    const parsed = parseShippingQuantity(value);
    if (parsed != null) return parsed > 0 ? parsed : 0;
  }
  return Math.max(0, fallback(value));
}
