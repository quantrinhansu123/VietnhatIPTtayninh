import type { AppTab } from '../routes';
import { STAFF_MENU_VIEW_TREE } from '../features/nhan-su/menuViews';

/**
 * Form/create tabs map → list tab trong ma trận Phân quyền.
 * Tránh lọt quyền vì tab form không có trong STAFF_MENU_VIEW_TREE.
 */
export const TAB_ACCESS_ALIASES: Record<string, string> = {
  'business-order-summary': 'business',
  'damaged-goods-report': 'damaged-goods-report-list',
  'mixing-report': 'mixing-report-list',
  'machine-nvl-report': 'machine-nvl-report-list',
  /** Yêu cầu xuất vật tư / danh sách phiếu nhận NVL dùng chung quyền Báo cáo tồn. */
  'material-request': 'machine-nvl-report-list',
  'material-request-list': 'machine-nvl-report-list',
  'machine-downtime-report': 'machine-downtime-list',
  'shift-handover-report': 'shift-handover-list',
  'acceptance-report': 'acceptance-report-list',
  'machine-run-log': 'machine-run-log-list',
  'damaged-goods-warehouse': 'warehouse-history',
  /** Trang chi tiết phiếu (mở tab mới) dùng chung quyền với lịch sử xuất nhập kho. */
  'warehouse-history-detail': 'warehouse-history',
  /** Cùng quyền «Báo cáo mới» /phan-tich-tu-dong (alias cũ dashboard). */
  'dashboard-auto': 'dashboard',
  /** Trang chi tiết lệnh SX (mở tab mới) dùng chung quyền với danh sách lệnh SX. */
  'production-order-detail': 'production-orders',
  /** Tab Nhật ký công việc trong hub Xem báo cáo. */
  'work-diary': 'report-lists',
  /** Trang chi tiết đơn hàng (mở tab mới) dùng chung quyền với danh sách đơn hàng. */
  'orders-detail': 'orders',
  /** Quyền cũ chỉ có Phiếu XNK - Vật tư vẫn mở được Trả kho NVL. */
  'tra-kho-nvl': 'warehouse-slip-vat-tu'
};

/** Toàn bộ menu con Quản Đốc — ai có hub hoặc bất kỳ mục Quản Đốc đều được full. */
function factoryQuanDocChildTabs(): string[] {
  const group = STAFF_MENU_VIEW_TREE.find(item => item.menu === 'factory-quan-doc');
  return (group?.children ?? []).map(child => String(child.tab)).filter(Boolean);
}

/**
 * Hub trong cây Phân quyền (Công nhân / Quản Đốc) ≠ từng card bên trong.
 * Có quyền hub → được xem các tab card thuộc hub đó.
 */
export const HUB_IMPLIED_TABS: Record<string, readonly string[]> = {
  'factory-quan-doc': factoryQuanDocChildTabs(),
  'report-forms': [
    'machine-nvl-report',
    'material-request',
    'tra-kho-nvl',
    'mixing-report',
    'can-tu-dong',
    'machine-downtime-report',
    'shift-handover-report',
    'machine-run-log',
    'damaged-goods-report',
    'acceptance-report',
    'kiem-kho',
    'doi-soat',
    // form ↔ list (nút Danh sách / Sửa)
    'machine-nvl-report-list',
    'mixing-report-list',
    'weighing-summary-list',
    'machine-downtime-list',
    'shift-handover-list',
    'machine-run-log-list',
    'damaged-goods-report-list',
    'acceptance-report-list'
  ],
  'report-lists': [
    'production-orders',
    'work-diary',
    'machine-nvl-report-list',
    'material-request-list',
    'mixing-report-list',
    'can-tu-dong',
    'kiem-kho',
    'damaged-goods-report-list',
    'acceptance-report-list',
    'warehouse-history',
    'machine-downtime-list',
    'shift-handover-list',
    'machine-run-log-list'
  ],
  'production-reports': ['report-forms', 'report-lists'],
  /** Ai đã có menu Kinh doanh thì thấy Phiếu bán hàng, kể cả quyền lưu trước khi có tab này. */
  business: ['sales-invoices'],
  /** Hub Kế toán mở các màn con. */
  accounting: ['nvl-price-list']
};

export function resolveAccessTab(tab: AppTab | string): string {
  const raw = String(tab || '').trim();
  return TAB_ACCESS_ALIASES[raw] || raw;
}

/** Bổ sung tab card ẩn sau hub (report-forms / report-lists / …). */
export function expandImpliedHubTabs(tabs: Set<string>): Set<string> {
  const out = new Set(tabs);

  // Quản Đốc: có hub hoặc bất kỳ menu con → mở full nhóm Quản Đốc.
  const quanDocChildren = factoryQuanDocChildTabs();
  const hasQuanDoc =
    out.has('factory-quan-doc') || quanDocChildren.some(tab => out.has(tab));
  if (hasQuanDoc) {
    out.add('factory-quan-doc');
    for (const tab of quanDocChildren) out.add(tab);
  }

  let changed = true;
  while (changed) {
    changed = false;
    for (const tab of [...out]) {
      const implied = HUB_IMPLIED_TABS[tab];
      if (!implied) continue;
      for (const next of implied) {
        if (!out.has(next)) {
          out.add(next);
          changed = true;
        }
      }
    }
  }
  return out;
}

/** Tập tab cha + con trong cây phân quyền + alias form. */
export function buildKnownPermissionTabSet(): Set<string> {
  const tabs = new Set<string>();
  for (const group of STAFF_MENU_VIEW_TREE) {
    if (group.menu) tabs.add(String(group.menu));
    for (const child of group.children) {
      if (child.tab) tabs.add(String(child.tab));
    }
  }
  for (const [from, to] of Object.entries(TAB_ACCESS_ALIASES)) {
    tabs.add(from);
    tabs.add(to);
  }
  for (const [hub, implied] of Object.entries(HUB_IMPLIED_TABS)) {
    tabs.add(hub);
    for (const tab of implied) tabs.add(tab);
  }
  // Hub phụ dùng trong App nhưng không nằm trong matrix
  tabs.add('factory');
  tabs.add('menu');
  tabs.add('form');
  tabs.add('inventory-catalog');
  return tabs;
}

/** Hub menu cha: được vào nếu có quyền cha hoặc bất kỳ menu con. */
export function hubHasAllowedChild(hubTab: string, allowed: Set<string>): boolean {
  if (allowed.has(hubTab)) return true;
  if (hubTab === 'inventory-catalog') {
    return ['inventory-catalog', 'materials', 'products'].some(tab => allowed.has(tab));
  }
  // Hai route kho dùng chung giao diện, nhưng quyền nghiệp vụ phải giữ riêng theo loại kho.
  // Chỉ dùng phép suy ngược này để mở route; không đưa vào expandImpliedHubTabs vì quyền
  // warehouse-slip cũ tuyệt đối không được tự biến thành quyền sửa/xóa cả hai kho mới.
  if (hubTab === 'warehouse-slip' || hubTab === 'warehouse-history') {
    return (
      allowed.has(hubTab) ||
      ['warehouse-slip-vat-tu', 'warehouse-slip-thanh-pham'].some(tab => allowed.has(tab))
    );
  }
  if (hubTab === 'tra-kho-nvl') {
    return allowed.has('tra-kho-nvl') || allowed.has('warehouse-slip-vat-tu');
  }
  if (hubTab === 'damaged-goods-warehouse') {
    return allowed.has('damaged-goods-warehouse') || allowed.has('warehouse-history');
  }
  const group = STAFF_MENU_VIEW_TREE.find(item => item.menu === hubTab);
  if (group) {
    return group.children.some(child => allowed.has(child.tab));
  }
  if (hubTab === 'factory') {
    return [
      'factory-quan-doc',
      'factory-qc',
      'factory-cong-nhan',
      'factory-kho',
      'facility-management',
      'production-reports',
      'production-orders',
      'production-plan-history',
      'control-board'
    ].some(tab => allowed.has(tab) || hubHasAllowedChild(tab, allowed));
  }
  if (HUB_IMPLIED_TABS[hubTab]) {
    return HUB_IMPLIED_TABS[hubTab].some(tab => allowed.has(tab));
  }
  return false;
}
