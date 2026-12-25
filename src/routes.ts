export type AppTab = 'order-summary' | 'business-order-summary' | 'menu' | 'quan-tri' | 'production-reports' | 'report-forms' | 'report-lists' | 'facility-management' | 'hcns' | 'business' | 'accounting' | 'nvl-price-list' | 'factory' | 'factory-quan-doc' | 'factory-qc' | 'factory-cong-nhan' | 'factory-kho' | 'control-board' | 'form' | 'weighing-summary-list' | 'can-tu-dong' | 'can-tu-dong-pilot' | 'can-kiem-kho' | 'kiem-kho' | 'kiem-kho-chenh-lech' | 'doi-soat' | 'quan-ly-kho' | 'damaged-goods-report' | 'damaged-goods-report-list' | 'mixing-report' | 'mixing-report-list' | 'machine-nvl-report' | 'material-request' | 'material-request-list' | 'machine-nvl-report-list' | 'machine-downtime-report' | 'machine-downtime-list' | 'shift-handover-report' | 'shift-handover-list' | 'machine-run-log' | 'machine-run-log-list' | 'acceptance-report' | 'acceptance-report-list' | 'hr' | 'vehicles' | 'inventory-catalog' | 'products' | 'machines' | 'materials' | 'warehouse-slip' | 'warehouse-history' | 'warehouse-history-detail' | 'damaged-goods-warehouse' | 'ton-kho' | 'kiem-soat-ton' | 'tra-kho-nvl' | 'tim-ma-loi' | 'kiem-dinh-tem' | 'orders' | 'orders-detail' | 'customers' | 'shipping-orders' | 'sales-invoices' | 'production-orders' | 'production-order-detail' | 'production-plan-history' | 'work-diary' | 'settings' | 'db-admin' | 'dashboard' | 'dashboard-auto' | 'bieu-do-th' | 'bao-cao-ngay';

export const TAB_ROUTES: Record<AppTab, string> = {
  menu: '/',
  'order-summary': '/nha-may/quan-doc/tong-hop-don-hang',
  'quan-tri': '/quan-tri',
  'production-reports': '/bao-cao-san-xuat',
  'report-forms': '/phieu-bao-cao',
  'report-lists': '/danh-sach-bao-cao',
  'facility-management': '/quan-ly-csvc',
  hcns: '/hcns',
  business: '/kinh-doanh',
  'business-order-summary': '/kinh-doanh/tong-hop-don-hang',
  accounting: '/ke-toan',
  'nvl-price-list': '/bang-gia-nvl',
  factory: '/nha-may',
  'factory-quan-doc': '/nha-may/quan-doc',
  'factory-qc': '/nha-may/qc',
  'factory-cong-nhan': '/nha-may/cong-nhan',
  'factory-kho': '/nha-may/kho',
  'control-board': '/bang-dieu-khien',
  form: '/nhap-bao-cao',
  'weighing-summary-list': '/danh-sach-phieu-can-ca',
  'can-tu-dong': '/can-tu-dong',
  'can-tu-dong-pilot': '/tram-can-qr',
  'can-kiem-kho': '/can-kiem-kho',
  'kiem-kho': '/kiem-kho',
  'kiem-kho-chenh-lech': '/xu-ly-chenh-lech',
  'doi-soat': '/doi-soat',
  'quan-ly-kho': '/quan-ly-kho',
  'damaged-goods-report': '/bao-cao-hang-hong',
  'damaged-goods-report-list': '/danh-sach-bao-cao-hang-hong',
  'mixing-report': '/bao-cao-phoi-tron',
  'mixing-report-list': '/danh-sach-bao-cao-phoi-tron',
  'machine-nvl-report': '/bao-cao-may-nvl-ton',
  'material-request': '/yeu-cau-xuat-vat-tu',
  'material-request-list': '/danh-sach-phieu-nhan-nvl',
  'machine-nvl-report-list': '/danh-sach-bao-cao-may-nvl-ton',
  'machine-downtime-report': '/phieu-bao-dung-may',
  'machine-downtime-list': '/danh-sach-bao-cao-dung-may',
  'shift-handover-report': '/phieu-giao-ca',
  'shift-handover-list': '/danh-sach-phieu-giao-ca',
  'machine-run-log': '/nhat-ky-chay-may',
  'machine-run-log-list': '/danh-sach-nhat-ky-chay-may',
  'acceptance-report': '/bao-cao-san-luong',
  'acceptance-report-list': '/danh-sach-bao-cao-san-luong',
  hr: '/nhan-su',
  vehicles: '/danh-sach-xe',
  'inventory-catalog': '/kho-hang',
  products: '/san-pham',
  machines: '/danh-sach-may',
  materials: '/kho-nvl',
  'warehouse-slip': '/phieu-xuat-nhap-kho',
  'warehouse-history': '/lich-su-xuat-nhap-kho',
  'warehouse-history-detail': '/lich-su-xuat-nhap-kho/phieu',
  'damaged-goods-warehouse': '/kho-hang-hong',
  'ton-kho': '/ton-kho',
  'kiem-soat-ton': '/kiem-soat-ton',
  'tra-kho-nvl': '/tra-kho-nvl',
  'tim-ma-loi': '/tim-ma-loi',
  'kiem-dinh-tem': '/kiem-dinh-tem',
  orders: '/don-hang',
  'orders-detail': '/don-hang/chi-tiet',
  customers: '/khach-hang',
  'shipping-orders': '/lenh-xuat-hang',
  'sales-invoices': '/phieu-ban-hang',
  'production-orders': '/lenh-san-xuat',
  'production-order-detail': '/lenh-san-xuat/chi-tiet',
  'production-plan-history': '/ke-hoach-san-xuat',
  'work-diary': '/nhat-ky-cong-viec',
  settings: '/cai-dat',
  'db-admin': '/quan-tri-db',
  dashboard: '/phan-tich-tu-dong',
  'dashboard-auto': '/phan-tich-tu-dong',
  'bao-cao-ngay': '/bao-cao-ngay',
  'bieu-do-th': '/bieu-do-th'
};

const PATH_TO_TAB = new Map<string, AppTab>(
  Object.entries(TAB_ROUTES).map(([tab, path]) => [path, tab as AppTab])
);

PATH_TO_TAB.set('/bao-cao-nghiem-thu', 'acceptance-report');
PATH_TO_TAB.set('/menu', 'menu');
PATH_TO_TAB.set('/quy-che-lai-xe', 'menu');
PATH_TO_TAB.set('/nguyen-phu-lieu', 'materials');
PATH_TO_TAB.set('/danh-sach-phieu-can-ca', 'weighing-summary-list');

export function tabFromPath(pathname: string): AppTab {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  // /phan-tich đã bỏ — chuyển sang /phan-tich-tu-dong
  if (normalized === '/phan-tich') return 'dashboard-auto';
  return PATH_TO_TAB.get(normalized) ?? 'menu';
}

export function pathFromTab(tab: AppTab): string {
  return TAB_ROUTES[tab];
}

export function normalizeAppPath(pathname: string): string {
  return pathname.replace(/\/+$/, '') || '/';
}

export function isWeighingListPath(pathname: string): boolean {
  return normalizeAppPath(pathname) === '/danh-sach-phieu-can-ca';
}
