/** Nhóm hàng thành phẩm dùng cho bộ lọc "Nhóm hàng" (đơn hàng, lệnh xuất hàng). Phân nhóm theo tiền tố mã vì cột nhom_vthh trong danh mục chưa đồng nhất. */
export const PRODUCT_GROUP_OPTIONS = [
  'Bao bì',
  'Cách nhiệt',
  'Túi niêm phong',
  'Túi',
  'Túi cao cấp',
  'Màng nhựa / MCC',
  'Khác'
] as const;

export function productGroupOf(code: unknown): string {
  const key = String(code ?? '').trim().toUpperCase().replace(/^MN-/, '');
  if (key.startsWith('BB')) return 'Bao bì';
  if (key.startsWith('CN')) return 'Cách nhiệt';
  if (key.startsWith('TNP')) return 'Túi niêm phong';
  if (key.startsWith('TCC')) return 'Túi cao cấp';
  if (key.startsWith('TUI') || key.startsWith('TAM')) return 'Túi';
  if (key.startsWith('MNP') || key.startsWith('MCC')) return 'Màng nhựa / MCC';
  return 'Khác';
}
