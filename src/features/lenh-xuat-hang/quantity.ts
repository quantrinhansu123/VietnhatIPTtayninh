export function parseShippingQuantity(raw: string): number | null {
  const text = raw.trim().replace(',', '.');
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
