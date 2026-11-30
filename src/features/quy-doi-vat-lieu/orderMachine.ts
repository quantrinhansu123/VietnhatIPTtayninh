/** Same machine matching rules used by the conversion report. */
export function orderMachineMatches(left: string, right: string) {
  left = String(left || '').trim();
  right = String(right || '').trim();
  if (!left || !right) return false;
  const isBb = (s: string) => /bb/i.test(s) || s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '').includes('baobi');
  const number = (s: string) => {
    const match = s.match(/(?:mbb|bb|bao\s*b[iì])[_\s-]*0*(\d+)/i);
    return match ? String(Number(match[1])) : null;
  };
  if (isBb(left) && isBb(right)) {
    const a = number(left), b = number(right);
    if (a && b) return a === b;
  }
  const a = left.replace(/\s+/g, '').toUpperCase();
  const b = right.replace(/\s+/g, '').toUpperCase();
  return a.includes(b) || b.includes(a);
}
