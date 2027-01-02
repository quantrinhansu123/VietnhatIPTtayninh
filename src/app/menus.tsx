import React from 'react';
import { Icon as IconifyIcon } from '@iconify/react';
import type { IconifyIcon as IconifyIconData } from '@iconify/types';
import gear3d from '@iconify-icons/fluent-emoji/gear';
import people3d from '@iconify-icons/fluent-emoji/busts-in-silhouette';
import briefcase3d from '@iconify-icons/fluent-emoji/briefcase';
import factory3d from '@iconify-icons/fluent-emoji/factory';
import deliveryTruck3d from '@iconify-icons/fluent-emoji/delivery-truck';
import manager3d from '@iconify-icons/fluent-emoji/man-office-worker';
import shield3d from '@iconify-icons/fluent-emoji/shield';
import worker3d from '@iconify-icons/fluent-emoji/factory-worker';
import warehouse3d from '@iconify-icons/fluent-emoji/package';
import inventory3d from '@iconify-icons/fluent-emoji/card-file-box';
import warehouseSlip3d from '@iconify-icons/fluent-emoji/outbox-tray';
import warehouseHistory3d from '@iconify-icons/fluent-emoji/open-file-folder';
import facility3d from '@iconify-icons/fluent-emoji/office-building';
import reportEntry3d from '@iconify-icons/fluent-emoji/memo';
import reportList3d from '@iconify-icons/fluent-emoji/clipboard';
import testTube3d from '@iconify-icons/fluent-emoji/test-tube';
import scale3d from '@iconify-icons/fluent-emoji/balance-scale';
import stopwatch3d from '@iconify-icons/fluent-emoji/stopwatch';
import notebook3d from '@iconify-icons/fluent-emoji/notebook';
import chartIncreasing3d from '@iconify-icons/fluent-emoji/chart-increasing';
import buildingConstruction3d from '@iconify-icons/fluent-emoji/building-construction';
import spiralCalendar3d from '@iconify-icons/fluent-emoji/spiral-calendar';
import bentoBox3d from '@iconify-icons/fluent-emoji/bento-box';
import wrench3d from '@iconify-icons/fluent-emoji/wrench';
import pushpin3d from '@iconify-icons/fluent-emoji/round-pushpin';
import idCard3d from '@iconify-icons/fluent-emoji/identification-card';
import receipt3d from '@iconify-icons/fluent-emoji/receipt';
import controlKnobs3d from '@iconify-icons/fluent-emoji/control-knobs';
import microscope3d from '@iconify-icons/fluent-emoji/microscope';
import robot3d from '@iconify-icons/fluent-emoji/robot';
import passportControl3d from '@iconify-icons/fluent-emoji/passport-control';
import articulatedLorry3d from '@iconify-icons/fluent-emoji/articulated-lorry';
import handshake3d from '@iconify-icons/fluent-emoji/handshake';
import moneyBag3d from '@iconify-icons/fluent-emoji/money-bag';
import spiralNotepad3d from '@iconify-icons/fluent-emoji/spiral-notepad';
import books3d from '@iconify-icons/fluent-emoji/books';
import abacus3d from '@iconify-icons/fluent-emoji/abacus';
import cardIndex3d from '@iconify-icons/fluent-emoji/card-index';
import puzzlePiece3d from '@iconify-icons/fluent-emoji/puzzle-piece';
import cardIndexDividers3d from '@iconify-icons/fluent-emoji/card-index-dividers';
import alarmClock3d from '@iconify-icons/fluent-emoji/alarm-clock';
import notebookCover3d from '@iconify-icons/fluent-emoji/notebook-with-decorative-cover';
import noEntry3d from '@iconify-icons/fluent-emoji/no-entry';
import checkMarkButton3d from '@iconify-icons/fluent-emoji/check-mark-button';
import openBook3d from '@iconify-icons/fluent-emoji/open-book';
import bustSingle3d from '@iconify-icons/fluent-emoji/bust-in-silhouette';
import toolbox3d from '@iconify-icons/fluent-emoji/toolbox';
import calendarPlain3d from '@iconify-icons/fluent-emoji/calendar';
import ledger3d from '@iconify-icons/fluent-emoji/page-facing-up';
import {
  FilePlus2, Layers, History, UsersRound, Building2, BriefcaseBusiness, Package, Cpu, Boxes,
  ClipboardList, Factory, LayoutDashboard, FlaskConical, ArrowDownToLine, PackageMinus, Scale, Settings, Receipt,
  CalendarDays, ChevronRight, ChevronLeft, ClipboardCheck, PackageX, BarChart3, Activity, Truck,
  ArrowRight, ArrowDown, ArrowUpRight, ShieldCheck, UserRound, Warehouse, Ban, ArrowLeftRight, ScanBarcode, BadgeCheck,
  Sparkles, X, Settings2, Users, Store, Calculator, GanttChart, Wrench, Database, NotebookPen
} from 'lucide-react';
import type { AppTab } from '../routes';
import { hubHasAllowedChild, resolveAccessTab } from './tabAccess';
import { pathFromTab } from '../routes';
import MachineDowntimeIcon from '../components/icons/MachineDowntimeIcon';
import { CanTuDongEntryForm } from '../features/can-tu-dong/entry-form';

export type MenuCardConfig = {
  title: string;
  desc: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  icon3d?: IconifyIconData;
  tab: AppTab;
  /** Mục chưa có trang — hiển thị tên/icon nhưng không cho bấm vào (làm sau). */
  disabled?: boolean;
  /** Tạm ẩn khỏi lưới menu (vẫn giữ trong danh sách để bật lại dễ). */
  hidden?: boolean;
  /** Mở nội dung nhúng trong modal thay vì điều hướng sang tab khác. */
  modalUrl?: string;
  /** Form nhập tay, không mở trạm cân ngoài. */
  entryForm?: 'can-tu-dong';
  /** Màu nhấn cho ô menu (Tailwind class icon bg/text). */
  accent?: string;
};

export const MAIN_MENU_ITEMS: MenuCardConfig[] = [
  {
    title: 'Quản trị',
    desc: 'Dashboard quản trị, người dùng/phân quyền, cấu hình hệ thống và danh mục dùng chung.',
    icon: Settings2,
    tab: 'quan-tri',
    accent: 'bg-slate-100 text-slate-600'
  },
  {
    title: 'HCNS',
    desc: 'Hồ sơ nhân sự, cơ cấu tổ chức, ca làm việc và báo cáo nhân sự.',
    icon: Users,
    tab: 'hcns',
    accent: 'bg-amber-50 text-amber-600'
  },
  {
    title: 'Kinh doanh',
    desc: 'Khách hàng, đơn đặt hàng, lệnh giao/xuất hàng và báo cáo kinh doanh.',
    icon: Store,
    tab: 'business',
    accent: 'bg-sky-50 text-sky-600'
  },
  {
    title: 'Kế toán',
    desc: 'Bảng giá NVL và các báo cáo phục vụ hạch toán.',
    icon: Calculator,
    tab: 'accounting',
    accent: 'bg-emerald-50 text-emerald-600'
  },
  {
    title: 'Quản Đốc',
    desc: 'Kế hoạch sản xuất, lệnh sản xuất, theo dõi và báo cáo sản xuất.',
    icon: GanttChart,
    tab: 'factory-quan-doc',
    accent: 'bg-indigo-50 text-indigo-600'
  },
  {
    title: 'QC',
    desc: 'Danh mục sản phẩm, BOM/tỷ lệ phối trộn, kiểm soát hàng hỏng, kiểm soát cân và chất lượng.',
    icon: ShieldCheck,
    tab: 'factory-qc',
    accent: 'bg-violet-50 text-violet-600'
  },
  {
    title: 'Sản xuất',
    desc: 'Công việc được giao, nhập báo cáo ca và lịch sử công việc.',
    icon: Factory,
    tab: 'factory-cong-nhan',
    accent: 'bg-orange-50 text-orange-600'
  },
  {
    title: 'Kho',
    desc: 'Danh mục kho, kho NVL, kho thành phẩm, kiểm kho và xuất nhập kho.',
    icon: Warehouse,
    tab: 'factory-kho',
    accent: 'bg-cyan-50 text-cyan-600'
  },
  {
    title: 'Quản lý máy',
    desc: 'Danh sách máy móc, tình trạng và thông tin vận hành.',
    icon: Wrench,
    tab: 'machines',
    accent: 'bg-rose-50 text-rose-600'
  },
  {
    title: 'Lái xe',
    desc: 'Công việc được giao, tuyến giao hàng, nhật ký, chi phí và thu tiền khách hàng.',
    icon: Truck,
    tab: 'vehicles',
    accent: 'bg-teal-50 text-teal-600'
  }
];

export function MenuPageHeader({ title, desc }: { title: string; desc: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-card">
      <h2 className="font-display text-base font-semibold tracking-tight text-slate-900">{title}</h2>
      <p className="mt-0.5 text-[11.5px] leading-snug text-slate-500">{desc}</p>
    </div>
  );
}

export const REPORT_FORM_MENU_ITEMS: MenuCardConfig[] = [
  {
    title: 'Báo cáo tồn',
    desc: 'Theo dõi NVL tồn theo từng máy và ca sản xuất.',
    icon: Boxes,
    icon3d: abacus3d,
    tab: 'machine-nvl-report'
  },
  {
    title: 'Nhận vật tư về máy',
    desc: 'Công nhân nhận NVL về máy; thủ kho xác nhận xuất kho.',
    icon: ClipboardList,
    tab: 'material-request'
  },
  {
    title: 'Bảng trộn',
    desc: 'Nhập bảng trộn vật tư theo ca, máy và lần phối trộn.',
    icon: FlaskConical,
    icon3d: testTube3d,
    tab: 'mixing-report'
  },
  {
    title: 'Báo cáo sản lượng',
    desc: 'Ghi nhận mặt hàng, số lượng và ảnh sản lượng theo ca.',
    icon: ClipboardCheck,
    icon3d: chartIncreasing3d,
    tab: 'acceptance-report'
  },
  {
    title: 'Phiếu báo dừng máy',
    desc: 'Ghi nhận thời gian dừng, lý do và số cuộn ảnh hưởng theo ca.',
    icon: MachineDowntimeIcon,
    icon3d: stopwatch3d,
    tab: 'machine-downtime-report'
  },
  {
    title: 'Nhật ký chạy máy',
    desc: 'Thợ chính ghi mỗi 2 giờ: tốc độ, nhiệt độ, cuộn ra và hiệu suất ca.',
    icon: Activity,
    icon3d: notebook3d,
    tab: 'machine-run-log'
  },
  {
    title: 'Trả kho NVL',
    desc: 'Lưu phiếu để nhập lại kho và trừ số trả vào tồn cuối ca của máy.',
    icon: PackageMinus,
    tab: 'tra-kho-nvl'
  }
];

export const PRODUCTION_REPORT_MENU_ITEMS: MenuCardConfig[] = [
  {
    title: 'Nhập báo cáo',
    desc: 'Mở các phiếu nhập báo cáo theo ca sản xuất.',
    icon: FilePlus2,
    icon3d: reportEntry3d,
    tab: 'report-forms'
  },
  {
    title: 'Xem báo cáo',
    desc: 'Mở danh sách phiếu cân, phối trộn và báo cáo sản lượng đã lưu.',
    icon: ClipboardList,
    icon3d: openBook3d,
    tab: 'report-lists'
  }
];

export const FACILITY_MENU_ITEMS: MenuCardConfig[] = [
  {
    title: 'Kho NVL',
    desc: 'Quản lý nguyên phụ liệu, trọng lượng, khổ cuộn và tồn nhập xuất.',
    icon: Boxes,
    icon3d: inventory3d,
    tab: 'materials'
  },
  {
    title: 'Sản phẩm',
    desc: 'Xem danh mục mã hàng, nhóm VTHH, đơn vị và tồn kho.',
    icon: Package,
    icon3d: bentoBox3d,
    tab: 'products'
  },
  {
    title: 'Danh sách máy',
    desc: 'Quản lý danh sách máy móc, tình trạng và thông tin vận hành.',
    icon: Cpu,
    icon3d: wrench3d,
    tab: 'machines'
  },
  {
    title: 'Lệnh sản xuất',
    desc: 'Xem danh sách lệnh SX, mã hàng, trạng thái và kế hoạch sản xuất.',
    icon: Factory,
    icon3d: factory3d,
    tab: 'production-orders'
  },
  {
    title: 'Phiếu xuất nhập kho',
    desc: 'Lập phiếu nhập hoặc xuất NVL theo từng mã NPL.',
    icon: ArrowDownToLine,
    icon3d: warehouseSlip3d,
    tab: 'warehouse-slip'
  },
  {
    title: 'Trả kho NVL',
    desc: 'Lưu phiếu để nhập lại kho và trừ số trả vào tồn cuối ca của máy.',
    icon: PackageMinus,
    icon3d: warehouseSlip3d,
    tab: 'tra-kho-nvl'
  },
  {
    title: 'Lịch sử xuất nhập kho',
    desc: 'Tra cứu phiếu đã lưu, lọc theo loại và ngày.',
    icon: History,
    icon3d: warehouseHistory3d,
    tab: 'warehouse-history'
  },
  {
    title: 'Quản lý kho',
    desc: 'Danh mục kho: tên kho, vị trí, tên vị trí và người phụ trách.',
    icon: Warehouse,
    icon3d: pushpin3d,
    tab: 'quan-ly-kho'
  }
];

export const REPORT_LIST_MENU_ITEMS: MenuCardConfig[] = [
  {
    title: 'Lệnh sản xuất',
    desc: 'Xem, tra cứu và in lệnh sản xuất theo ngày, ca và máy.',
    icon: ClipboardList,
    tab: 'production-orders'
  },
  {
    title: 'Nhật ký công việc',
    desc: 'Nhân sự làm việc gì, từ giờ đến giờ — gộp từ lệnh SX và phân công CV.',
    icon: NotebookPen,
    icon3d: spiralNotepad3d,
    tab: 'work-diary'
  },
  {
    title: 'Danh sách báo cáo tồn',
    desc: 'Xem báo cáo NVL tồn theo từng máy và ca sản xuất.',
    icon: Boxes,
    icon3d: cardIndex3d,
    tab: 'machine-nvl-report-list'
  },
  {
    title: 'Phiếu trả kho',
    desc: 'Xem phiếu trả kho NVL đã lưu theo ngày, ca và máy.',
    icon: ClipboardList,
    tab: 'tra-kho-nvl'
  },
  {
    title: 'Danh sách phiếu nhận NVL',
    desc: 'Xem yêu cầu nhận NVL về máy theo ngày, ca, máy và trạng thái xuất kho.',
    icon: ClipboardList,
    icon3d: cardIndex3d,
    tab: 'material-request-list'
  },
  {
    title: 'Danh sách trộn nguyên vật liệu',
    desc: 'Lấy danh sách báo cáo phối trộn đã lưu theo ngày, ca và máy.',
    icon: Layers,
    icon3d: puzzlePiece3d,
    tab: 'mixing-report-list'
  },
  {
    title: 'Danh sách cân',
    desc: 'Danh sách dữ liệu cân (can_tu_dong); bấm ảnh để xem trong app.',
    icon: Scale,
    icon3d: robot3d,
    tab: 'can-tu-dong'
  },
  {
    title: 'Danh sách báo cáo hàng hỏng',
    desc: 'Xem, sửa và in các phiếu hàng hỏng đã lưu theo ngày, ca và máy.',
    icon: PackageX,
    icon3d: noEntry3d,
    tab: 'damaged-goods-report-list'
  },
  {
    title: 'Danh sách báo cáo sản lượng',
    desc: 'Xem, sửa và in các phiếu báo cáo sản lượng đã lưu.',
    icon: ClipboardList,
    icon3d: checkMarkButton3d,
    tab: 'acceptance-report-list'
  },
  {
    title: 'Danh sách phiếu nhập kho thành phẩm',
    desc: 'Tra cứu các phiếu nhập kho thành phẩm đã lưu.',
    icon: ArrowDownToLine,
    icon3d: warehouseHistory3d,
    tab: 'warehouse-history'
  },
  {
    title: 'Danh sách nhật ký chạy máy',
    desc: 'Xem các nhật ký chạy máy BM-SX-11 đã lưu và in lại.',
    icon: Activity,
    icon3d: notebookCover3d,
    tab: 'machine-run-log-list'
  },
  {
    title: 'Danh sách phiếu giao ca',
    desc: 'Xem nhật ký sản xuất kiêm phiếu giao ca đã lưu, lọc theo ngày/ca và in lại.',
    icon: ArrowLeftRight,
    tab: 'shift-handover-list'
  },
  {
    title: 'Danh sách báo cáo dừng máy',
    desc: 'Xem các phiếu báo dừng máy đã lưu và lịch sử gần nhất.',
    icon: MachineDowntimeIcon,
    icon3d: alarmClock3d,
    tab: 'machine-downtime-list'
  }
];

export const ADMIN_MENU_ITEMS: MenuCardConfig[] = [
  { title: 'Báo cáo ngày', desc: 'KPI sản xuất theo ngày, ca và máy.', icon: ClipboardList, icon3d: chartIncreasing3d, tab: 'bao-cao-ngay' },
  {
    title: 'Báo cáo mới',
    desc: 'Phân tích tự động — báo cáo tổng hợp máy BB theo ngày/ca.',
    icon: ClipboardList,
    icon3d: chartIncreasing3d,
    tab: 'dashboard-auto'
  },
  {
    title: 'Biểu đồ TH',
    desc: 'Bảng theo ngày từ bao_cao_tong_hop (KPI tổng hợp sau Tính toán).',
    icon: BarChart3,
    icon3d: chartIncreasing3d,
    tab: 'bieu-do-th'
  },
  {
    title: 'Người dùng và phân quyền',
    desc: 'Tài khoản, vị trí, vai trò và thiết lập quyền xem menu theo phòng ban.',
    icon: UsersRound,
    icon3d: passportControl3d,
    tab: 'settings'
  },
  {
    title: 'Cấu hình hệ thống',
    desc: 'Tham số vận hành, ca làm việc/ca sản xuất và cấu hình chung.',
    icon: Settings,
    icon3d: toolbox3d,
    tab: 'settings'
  },
  {
    title: 'Quản trị DB',
    desc: 'Duyệt bảng và chạy SQL trên các project Supabase đã cấu hình.',
    icon: Database,
    icon3d: cardIndexDividers3d,
    tab: 'db-admin'
  },
  {
    title: 'Danh mục dùng chung',
    desc: 'Sản phẩm, nguyên vật liệu, máy móc, kho/vị trí kho và phương tiện.',
    icon: Boxes,
    icon3d: books3d,
    tab: 'quan-tri',
    disabled: true
  }
];

export const HCNS_MENU_ITEMS: MenuCardConfig[] = [
  {
    title: 'Hồ sơ nhân sự',
    desc: 'Bảng danh sách nhân viên.',
    icon: UsersRound,
    icon3d: bustSingle3d,
    tab: 'hr'
  },
  {
    title: 'Cơ cấu tổ chức',
    desc: 'Chi nhánh, bộ phận và vị trí công việc.',
    icon: Building2,
    icon3d: buildingConstruction3d,
    tab: 'hcns',
    disabled: true
  },
  {
    title: 'Ca làm việc',
    desc: 'Danh mục ca và phân ca nhân sự.',
    icon: CalendarDays,
    icon3d: calendarPlain3d,
    tab: 'hcns',
    disabled: true
  },
  {
    title: 'Báo cáo nhân sự',
    desc: 'Báo cáo tổng hợp nhân sự.',
    icon: BarChart3,
    icon3d: ledger3d,
    tab: 'hcns',
    disabled: true
  }
];

export const ACCOUNTING_MENU_ITEMS: MenuCardConfig[] = [
  {
    title: 'Bảng giá NVL',
    desc: 'Xem đơn giá danh mục nguyên vật liệu theo mã NPL.',
    icon: Receipt,
    icon3d: abacus3d,
    tab: 'nvl-price-list'
  }
];

export const BUSINESS_MENU_ITEMS: MenuCardConfig[] = [
  {
    title: 'Khách hàng',
    desc: 'Xem danh sách khách hàng phục vụ lập và tra cứu đơn hàng.',
    icon: BriefcaseBusiness,
    icon3d: idCard3d,
    tab: 'customers'
  },
  {
    title: 'Đơn đặt hàng',
    desc: 'Tạo đơn hàng, theo dõi mã đơn, khách hàng, mã hàng và lệnh sản xuất.',
    icon: ClipboardList,
    icon3d: receipt3d,
    tab: 'orders'
  },
  {
    title: 'Lệnh giao / xuất hàng',
    desc: 'Tạo lệnh xuất hàng cho khách hàng, chọn khách từ danh mục.',
    icon: Truck,
    icon3d: articulatedLorry3d,
    tab: 'shipping-orders'
  },
  {
    title: 'Phiếu bán hàng',
    desc: 'Lập phiếu bán và lấy khách hàng, mặt hàng từ lệnh xuất hàng.',
    icon: Receipt,
    icon3d: receipt3d,
    tab: 'sales-invoices'
  },
  {
    title: 'Báo cáo đơn hàng',
    desc: 'Tổng hợp số lượng theo ngày giao hàng, sale và mã sản phẩm.',
    icon: BarChart3,
    icon3d: chartIncreasing3d,
    tab: 'business-order-summary'
  },
  {
    title: 'Báo cáo kinh doanh',
    desc: 'Báo cáo tổng hợp kinh doanh.',
    icon: BarChart3,
    icon3d: moneyBag3d,
    tab: 'business',
    disabled: true
  }
];

export const FACTORY_MENU_ITEMS: MenuCardConfig[] = [
  {
    title: 'Quản Đốc',
    desc: 'Theo dõi lệnh SX, kế hoạch và báo cáo tổng hợp nhà máy.',
    icon: BriefcaseBusiness,
    icon3d: manager3d,
    tab: 'factory-quan-doc'
  },
  {
    title: 'QC',
    desc: 'Danh mục sản phẩm, quản lý chất lượng: sản lượng, hàng hỏng và phiếu cân ca.',
    icon: ShieldCheck,
    icon3d: shield3d,
    tab: 'factory-qc'
  },
  {
    title: 'Sản xuất',
    desc: 'Nhập và xem báo cáo sản xuất theo ca làm việc.',
    icon: UserRound,
    icon3d: worker3d,
    tab: 'factory-cong-nhan'
  },
  {
    title: 'Kho',
    desc: 'Kho NVL, phiếu xuất nhập và lịch sử xuất nhập kho.',
    icon: Warehouse,
    icon3d: warehouse3d,
    tab: 'factory-kho'
  },
  {
    title: 'Quản lý CSVC',
    desc: 'Kho NVL, sản phẩm, máy móc và phiếu xuất nhập kho.',
    icon: Building2,
    icon3d: facility3d,
    tab: 'facility-management'
  }
];

export const FACTORY_QUAN_DOC_MENU_ITEMS: MenuCardConfig[] = [
  {
    title: 'Tổng hợp đơn hàng',
    desc: 'Số lượng hàng đi theo ngày, sale và mã sản phẩm.',
    icon: BarChart3,
    icon3d: chartIncreasing3d,
    tab: 'order-summary'
  },
  {
    title: 'Báo cáo ngày',
    desc: 'KPI sản xuất theo ngày, ca và máy.',
    icon: ClipboardList,
    icon3d: chartIncreasing3d,
    tab: 'bao-cao-ngay'
  },
  {
    title: 'Báo cáo mới',
    desc: 'Phân tích tự động — báo cáo tổng hợp máy BB theo ngày/ca.',
    icon: ClipboardList,
    icon3d: chartIncreasing3d,
    tab: 'dashboard-auto'
  },
  {
    title: 'Kế hoạch sản xuất',
    desc: 'Lập kế hoạch, danh sách kế hoạch và tra cứu snapshot đã lưu theo ngày.',
    icon: CalendarDays,
    icon3d: spiralCalendar3d,
    tab: 'production-plan-history'
  },
  {
    title: 'Lệnh sản xuất',
    desc: 'Xem danh sách lệnh SX, mã hàng, trạng thái và kế hoạch sản xuất.',
    icon: Factory,
    icon3d: factory3d,
    tab: 'production-orders'
  },
  {
    title: 'Theo dõi sản xuất',
    desc: 'Nhân sự, đơn hàng, sản phẩm và danh sách máy trên một màn hình.',
    icon: LayoutDashboard,
    icon3d: controlKnobs3d,
    tab: 'control-board'
  },
  {
    title: 'Báo cáo sản xuất',
    desc: 'Phiếu cân ca, phối trộn, sản lượng và các báo cáo theo ca.',
    icon: BarChart3,
    icon3d: spiralNotepad3d,
    tab: 'production-reports'
  }
];

export const FACTORY_QC_MENU_ITEMS: MenuCardConfig[] = [
  {
    title: 'Danh sách sản phẩm',
    desc: 'Xem danh mục mã hàng, nhóm VTHH, đơn vị, định mức và tồn kho.',
    icon: Package,
    icon3d: bentoBox3d,
    tab: 'products'
  },
  {
    title: 'BOM và tỷ lệ phối trộn',
    desc: 'Tỷ lệ trộn theo mặt hàng, theo lệnh và theo mẻ.',
    icon: Layers,
    icon3d: puzzlePiece3d,
    tab: 'mixing-report-list'
  },
  {
    title: 'Kiểm soát hàng hỏng',
    desc: 'Xem, sửa và in các phiếu hàng hỏng đã lưu theo ngày, ca và máy.',
    icon: PackageX,
    icon3d: noEntry3d,
    tab: 'damaged-goods-report-list'
  },
  {
    title: 'Phiếu cân ca',
    desc: 'Xem danh sách phiếu cân và cộng dồn theo ca.',
    icon: History,
    icon3d: cardIndexDividers3d,
    tab: 'weighing-summary-list'
  },
  {
    title: 'Danh sách cân',
    desc: 'Danh sách dữ liệu cân (can_tu_dong); bấm ảnh để xem trong app.',
    icon: Scale,
    icon3d: robot3d,
    tab: 'can-tu-dong'
  },
  {
    title: 'Kiểm tra kho thành phẩm',
    desc: 'Xem, sửa và in các phiếu báo cáo sản lượng đã lưu.',
    icon: ClipboardCheck,
    icon3d: checkMarkButton3d,
    tab: 'acceptance-report-list'
  },
  {
    title: 'Báo cáo chất lượng',
    desc: 'Đối chiếu chất lượng theo lệnh SX và ca sản xuất.',
    icon: LayoutDashboard,
    icon3d: microscope3d,
    tab: 'factory-qc',
    disabled: true
  }
];

export const FACTORY_CONG_NHAN_MENU_ITEMS: MenuCardConfig[] = [
  {
    title: 'Công việc được giao',
    desc: 'Lệnh sản xuất, máy được phân công và mặt hàng cần sản xuất theo ca.',
    icon: Factory,
    icon3d: factory3d,
    tab: 'production-orders'
  },
  {
    title: 'Nhập báo cáo ca',
    desc: 'Mở các phiếu nhập báo cáo theo ca sản xuất.',
    icon: FilePlus2,
    icon3d: reportEntry3d,
    tab: 'report-forms'
  },
  {
    title: 'Lịch sử công việc',
    desc: 'Mở danh sách phiếu cân, phối trộn và báo cáo sản lượng đã lưu.',
    icon: ClipboardList,
    icon3d: openBook3d,
    tab: 'report-lists'
  }
];

export const FACTORY_KHO_MENU_ITEMS: MenuCardConfig[] = [
  {
    title: 'Danh mục kho',
    desc: 'Tên kho, vị trí kho và người phụ trách.',
    icon: Warehouse,
    icon3d: pushpin3d,
    tab: 'quan-ly-kho'
  },
  {
    title: 'Kho hàng',
    desc: 'Quản lý nguyên vật liệu, thành phẩm và kho lưu trữ của từng mặt hàng.',
    icon: Boxes,
    icon3d: inventory3d,
    tab: 'inventory-catalog'
  },
  {
    title: 'Phiếu xuất nhập kho',
    desc: 'Lập phiếu nhập hoặc xuất NVL theo từng mã NPL.',
    icon: ArrowDownToLine,
    icon3d: warehouseSlip3d,
    tab: 'warehouse-slip'
  },
  {
    title: 'Trả kho NVL',
    desc: 'Lưu phiếu để nhập lại kho và trừ số trả vào tồn cuối ca của máy.',
    icon: PackageMinus,
    icon3d: warehouseSlip3d,
    tab: 'tra-kho-nvl'
  },
  {
    title: 'Kiểm kho',
    desc: 'Tạo đợt kiểm kho, quét mã SP và xử lý chênh lệch tồn kho.',
    icon: ClipboardList,
    icon3d: reportList3d,
    tab: 'kiem-kho'
  },
  {
    title: 'Kiểm soát tồn',
    desc: 'Cảnh báo tồn âm, dưới tồn tối thiểu, sắp hết và phiếu treo lâu chưa chốt.',
    icon: ShieldCheck,
    icon3d: chartIncreasing3d,
    tab: 'kiem-soat-ton'
  },
  {
    title: 'Tìm mã lỗi',
    desc: 'Quét QR và đối chiếu nhap_kho — cảnh báo nếu tem chưa nhập kho.',
    icon: ScanBarcode,
    tab: 'tim-ma-loi'
  },
  {
    title: 'Kiểm định tem',
    desc: 'Quét QR tem, xem ngày/ca/người sản xuất, đối chiếu trạm cân AI và lập biên bản.',
    icon: BadgeCheck,
    tab: 'kiem-dinh-tem'
  },
  {
    title: 'Xử lý chênh lệch',
    desc: 'Đối chiếu số lượng kiểm kê với tồn cuối và tạo phiếu điều chỉnh.',
    icon: ArrowLeftRight,
    tab: 'kiem-kho-chenh-lech',
    // Tạm ẩn trên /nha-may/kho
    hidden: true
  },
  {
    title: 'Lịch sử xuất nhập',
    desc: 'Tra cứu phiếu đã lưu, lọc theo loại và ngày.',
    icon: History,
    icon3d: warehouseHistory3d,
    tab: 'warehouse-history'
  },
  {
    title: 'Tồn kho',
    desc: 'Xem tổng hợp tồn kho theo kho, loại và khoảng ngày.',
    icon: BarChart3,
    icon3d: chartIncreasing3d,
    tab: 'ton-kho',
    // Tạm ẩn trên /nha-may/kho
    hidden: true
  },
  {
    title: 'Chuẩn bị xuất hàng',
    desc: 'Danh sách lệnh giao hàng, xác nhận đủ hàng và bàn giao cho lái xe.',
    icon: Truck,
    icon3d: handshake3d,
    tab: 'factory-kho',
    disabled: true,
    // Tạm ẩn trên /nha-may/kho
    hidden: true
  }
];

export function MenuCardGrid({
  items,
  onNavigate
}: {
  items: MenuCardConfig[];
  onNavigate: (tab: AppTab) => void;
}) {
  const [modalItem, setModalItem] = React.useState<MenuCardConfig | null>(null);
  const visibleItems = items.filter(item => !item.hidden);
  return (
    <>
    <section className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
      {visibleItems.map(item => {
        const Icon = item.icon;
        const disabled = item.disabled;
        const accent = item.accent || 'bg-brand-50 text-brand-500';
        const clickable = !disabled && !item.modalUrl && !item.entryForm;
        return (
          <button
            key={item.title}
            type="button"
            aria-disabled={disabled}
            onClick={() => !disabled && (item.modalUrl || item.entryForm ? setModalItem(item) : onNavigate(item.tab))}
            className={`group relative min-h-[88px] overflow-hidden rounded-2xl border border-slate-200 bg-white p-3.5 md:p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/30 ${
              disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer active:scale-[0.99]'
            }`}
          >
            <div className="flex items-start gap-3.5">
              <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-all duration-200 group-hover:scale-105 ${
                item.icon3d ? 'bg-gradient-to-br from-white to-slate-100 shadow-sm ring-1 ring-slate-200/70' : accent
              }`}>
                {item.icon3d ? (
                  <IconifyIcon icon={item.icon3d} className="h-9 w-9 drop-shadow-sm" />
                ) : (
                  <Icon className="h-[20px] w-[20px]" strokeWidth={1.9} />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  <span className="block truncate font-display font-semibold tracking-tight text-[13.5px] text-slate-900">
                    {item.title}
                  </span>
                  {clickable ? (
                    <ArrowUpRight
                      className="h-3.5 w-3.5 shrink-0 text-slate-300 transition-all duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-brand-500"
                      strokeWidth={2.5}
                    />
                  ) : null}
                </span>
                <span className="mt-1 block text-[11.5px] leading-snug text-slate-500 line-clamp-2">{item.desc}</span>
              </span>
            </div>
          </button>
        );
      })}
    </section>
    {modalItem?.entryForm === 'can-tu-dong' ? (
      <CanTuDongEntryForm variant="modal" title="Trạm cân AI" onClose={() => setModalItem(null)} />
    ) : modalItem?.modalUrl ? (
      <div className="fixed inset-0 z-[100] bg-white" role="dialog" aria-modal="true">
        <div className="flex h-dvh w-screen flex-col overflow-hidden bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <div>
              <h3 className="font-display text-base font-bold text-slate-950">{modalItem.title}</h3>
              <p className="text-xs font-semibold text-slate-500">Trạm cân cũ</p>
            </div>
            <button type="button" onClick={() => setModalItem(null)} className="grid h-9 w-9 place-items-center rounded-lg text-slate-600 hover:bg-slate-100" aria-label="Đóng">
              <X className="h-5 w-5" />
            </button>
          </div>
          <iframe
            title={modalItem.title}
            src={modalItem.modalUrl}
            className="min-h-0 w-full flex-1 border-0 bg-white"
            referrerPolicy="no-referrer-when-downgrade"
            allow="camera; microphone; clipboard-read; clipboard-write"
          />
        </div>
      </div>
    ) : null}
    </>
  );
}

function MainMenuFlowCard({
  item,
  step,
  showStep = true,
  largeIcon = false,
  onNavigate
}: {
  item: MenuCardConfig;
  step: number;
  showStep?: boolean;
  largeIcon?: boolean;
  onNavigate: (tab: AppTab) => void;
}) {
  const Icon = item.icon;
  const disabled = item.disabled;

  return (
    <button
      type="button"
      aria-disabled={disabled}
      onClick={() => !disabled && onNavigate(item.tab)}
      className={`group relative z-10 min-h-[112px] overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-elevated focus-visible:ring-2 focus-visible:ring-brand-500/25 ${
        disabled ? 'cursor-not-allowed' : 'active:scale-[0.99]'
      }`}
    >
      {showStep && !disabled && (
        <span className="absolute right-4 top-3 text-[10px] font-bold uppercase tracking-[0.15em] text-slate-300 transition group-hover:text-brand-400">
          Bước {String(step).padStart(2, '0')}
        </span>
      )}
      <span className={`flex items-start ${largeIcon ? 'gap-4' : 'gap-3.5'} pt-2`}>
        <span className={`flex shrink-0 items-center justify-center transition ${
          largeIcon ? 'h-16 w-16 rounded-2xl' : 'h-11 w-11 rounded-xl'
        } ${
          item.icon3d
            ? 'bg-gradient-to-br from-white via-slate-50 to-slate-100 shadow-md ring-1 ring-slate-200/80 group-hover:scale-105'
            : 'bg-brand-50 text-brand-500 group-hover:bg-brand-500 group-hover:text-white'
        }`}>
          {item.icon3d ? (
            <IconifyIcon
              icon={item.icon3d}
              className={largeIcon ? 'h-[52px] w-[52px] drop-shadow-md' : 'h-9 w-9 drop-shadow-sm'}
            />
          ) : (
            <Icon className={largeIcon ? 'h-8 w-8' : 'h-5 w-5'} strokeWidth={largeIcon ? 1.8 : 2} />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-[14px] font-semibold tracking-tight text-slate-900">
            {item.title}
          </span>
          <span className="mt-1 block text-[11.5px] leading-snug text-slate-500 line-clamp-2">
            {item.desc}
          </span>
        </span>
      </span>
    </button>
  );
}

function FlowArrow({ direction }: { direction: 'right' | 'left' | 'down' }) {
  if (direction === 'down') {
    return (
      <div className="flex items-center justify-center text-brand-400" aria-hidden="true">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-50 ring-4 ring-slate-50">
          <ArrowDown className="h-4 w-4" strokeWidth={2.5} />
        </span>
      </div>
    );
  }

  return (
    <div className="flex items-center text-brand-400" aria-hidden="true">
      <span className="h-px flex-1 bg-brand-200" />
      <ArrowRight
        className={`h-5 w-5 shrink-0 ${direction === 'left' ? 'rotate-180' : ''}`}
        strokeWidth={2.5}
      />
      <span className="h-px flex-1 bg-brand-200" />
    </div>
  );
}

export function MainMenuFlow({
  items,
  onNavigate
}: {
  items: MenuCardConfig[];
  onNavigate: (tab: AppTab) => void;
}) {
  const enabled = items.filter(item => !item.disabled && !item.hidden);
  return (
    <div className="space-y-4">
      <header className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-gradient-to-br from-white via-slate-50 to-brand-50/40 px-4 py-4 shadow-card sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-brand-600 ring-1 ring-brand-100">
              <Sparkles className="h-3 w-3" />
              Hệ thống quản lý sản xuất
            </span>
          </div>
          <h1 className="mt-1.5 font-display text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
            Chào mừng trở lại
          </h1>
          <p className="mt-0.5 max-w-xl text-[12px] leading-snug text-slate-500">
            Chọn chức năng để bắt đầu — mọi dữ liệu sản xuất, kho và vận hành đều được đồng bộ theo ca, máy và ngày.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-center shadow-soft">
            <span className="block font-display text-base font-bold tabular-nums text-slate-900">{enabled.length}</span>
            <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">Chức năng</span>
          </span>
        </div>
      </header>
      <MenuCardGrid items={items} onNavigate={onNavigate} />
    </div>
  );
}

export function FourStepMenuFlow({
  items,
  onNavigate,
  showFlow = true
}: {
  items: MenuCardConfig[];
  onNavigate: (tab: AppTab) => void;
  showFlow?: boolean;
}) {
  if (items.length !== 4) {
    return <MenuCardGrid items={items} onNavigate={onNavigate} />;
  }

  return (
    <>
      <div className="lg:hidden">
        <MenuCardGrid items={items} onNavigate={onNavigate} />
      </div>
      <section
        className={`relative hidden ${showFlow
          ? 'grid-cols-[minmax(0,1fr)_38px_minmax(0,1fr)_38px_minmax(0,1fr)_38px_minmax(0,1fr)]'
          : 'grid-cols-4 gap-4'
        } lg:grid`}
        aria-label={showFlow ? 'Lưu đồ chức năng nhà máy' : 'Chức năng quản trị'}
      >
        {items.map((item, index) => (
          <React.Fragment key={`${item.tab}-${item.title}`}>
            <div style={showFlow ? { gridColumnStart: index * 2 + 1 } : undefined}>
              <MainMenuFlowCard item={item} step={index + 1} showStep={showFlow} onNavigate={onNavigate} />
            </div>
            {showFlow && index < items.length - 1 && (
              <div style={{ gridColumnStart: index * 2 + 2 }}>
                <FlowArrow direction="right" />
              </div>
            )}
          </React.Fragment>
        ))}
      </section>
    </>
  );
}

export const PRIMARY_NAV_GROUPS: {
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  tab: AppTab;
  children: { label: string; tab: AppTab; disabled?: boolean }[];
}[] = [
  {
    title: 'Quản trị',
    icon: Settings,
    tab: 'quan-tri',
    children: [
      { label: 'Báo cáo mới', tab: 'dashboard-auto' },
      { label: 'Báo cáo ngày', tab: 'bao-cao-ngay' },
      { label: 'Biểu đồ TH', tab: 'bieu-do-th' },
      { label: 'Người dùng và phân quyền', tab: 'settings' },
      { label: 'Cấu hình hệ thống', tab: 'settings' },
      { label: 'Quản trị DB', tab: 'db-admin' },
      { label: 'Danh mục dùng chung', tab: 'quan-tri', disabled: true }
    ]
  },
  {
    title: 'HCNS',
    icon: UsersRound,
    tab: 'hcns',
    children: [
      { label: 'Hồ sơ nhân sự', tab: 'hr' },
      { label: 'Cơ cấu tổ chức', tab: 'hcns', disabled: true },
      { label: 'Ca làm việc', tab: 'hcns', disabled: true },
      { label: 'Báo cáo nhân sự', tab: 'hcns', disabled: true }
    ]
  },
  {
    title: 'Kinh doanh',
    icon: BriefcaseBusiness,
    tab: 'business',
    children: [
      { label: 'Khách hàng', tab: 'customers' },
      { label: 'Đơn đặt hàng', tab: 'orders' },
      { label: 'Lệnh giao / xuất hàng', tab: 'shipping-orders' },
      { label: 'Phiếu bán hàng', tab: 'sales-invoices' },
      { label: 'Báo cáo đơn hàng', tab: 'business-order-summary' },
      { label: 'Báo cáo kinh doanh', tab: 'business', disabled: true }
    ]
  },
  {
    title: 'Kế toán',
    icon: Receipt,
    tab: 'accounting',
    children: [{ label: 'Bảng giá NVL', tab: 'nvl-price-list' }]
  },
  {
    title: 'Quản Đốc',
    icon: Factory,
    tab: 'factory-quan-doc',
    children: [
      { label: 'Tổng hợp đơn hàng', tab: 'order-summary' },
      { label: 'Báo cáo ngày', tab: 'bao-cao-ngay' },
      { label: 'Báo cáo mới', tab: 'dashboard-auto' },
      { label: 'Kế hoạch sản xuất', tab: 'production-plan-history' },
      { label: 'Lệnh sản xuất', tab: 'production-orders' },
      { label: 'Theo dõi sản xuất', tab: 'control-board' },
      { label: 'Báo cáo sản xuất', tab: 'production-reports' }
    ]
  },
  {
    title: 'QC',
    icon: ShieldCheck,
    tab: 'factory-qc',
    children: [
      { label: 'Danh sách sản phẩm', tab: 'products' },
      { label: 'BOM và tỷ lệ phối trộn', tab: 'mixing-report-list' },
      { label: 'Kiểm soát hàng hỏng', tab: 'damaged-goods-report-list' },
      { label: 'Phiếu cân ca', tab: 'weighing-summary-list' },
      { label: 'Danh sách cân', tab: 'can-tu-dong' },
      { label: 'Kiểm tra kho thành phẩm', tab: 'acceptance-report-list' },
      { label: 'Báo cáo chất lượng', tab: 'factory-qc', disabled: true }
    ]
  },
  {
    title: 'Sản xuất',
    icon: UserRound,
    tab: 'factory-cong-nhan',
    children: [
      { label: 'Công việc được giao', tab: 'production-orders' },
      { label: 'Nhập báo cáo ca', tab: 'report-forms' },
      { label: 'Lịch sử công việc', tab: 'report-lists' }
    ]
  },
  {
    title: 'Kho',
    icon: Warehouse,
    tab: 'factory-kho',
    children: [
      { label: 'Danh mục kho', tab: 'quan-ly-kho' },
      { label: 'Kho hàng', tab: 'inventory-catalog' },
      { label: 'Kho hàng hỏng', tab: 'damaged-goods-warehouse' },
      { label: 'Phiếu xuất nhập kho', tab: 'warehouse-slip' },
      { label: 'Trả kho NVL', tab: 'tra-kho-nvl' },
      { label: 'Kiểm kho', tab: 'kiem-kho' },
      { label: 'Tìm mã lỗi', tab: 'tim-ma-loi' },
      { label: 'Kiểm định tem', tab: 'kiem-dinh-tem' },
      { label: 'Lịch sử xuất nhập', tab: 'warehouse-history' },
      { label: 'Tồn kho', tab: 'ton-kho' },
      { label: 'Kiểm soát tồn', tab: 'kiem-soat-ton' },
      { label: 'Chuẩn bị xuất hàng', tab: 'factory-kho', disabled: true }
    ]
  },
  {
    title: 'Quản lý máy',
    icon: Cpu,
    tab: 'machines',
    children: []
  },
  {
    title: 'Lái xe',
    icon: Truck,
    tab: 'vehicles',
    children: []
  }
];

export const TAB_TITLE_MAP: Record<string, { group: string; sub: string }> = {
  'menu': { group: 'Trang chủ', sub: 'Chọn chức năng' },
  'quan-tri': { group: 'Trang chủ', sub: 'Quản trị' },
  'hcns': { group: 'Trang chủ', sub: 'HCNS' },
  'business': { group: 'Trang chủ', sub: 'Kinh doanh' },
  'accounting': { group: 'Trang chủ', sub: 'Kế toán' },
  'nvl-price-list': { group: 'Kế toán', sub: 'Bảng giá NVL' },
  'control-board': { group: 'Quản Đốc', sub: 'Theo dõi sản xuất' },
  'report-forms': { group: 'Sản xuất', sub: 'Nhập báo cáo ca' },
  'form': { group: 'Sản xuất', sub: 'Nhập báo cáo ca' },
  'report-lists': { group: 'Sản xuất', sub: 'Lịch sử công việc' },
  'work-diary': { group: 'Sản xuất', sub: 'Nhật ký công việc' },
  'acceptance-report-list': { group: 'QC', sub: 'Kiểm tra kho thành phẩm' },
  'weighing-summary-list': { group: 'QC', sub: 'Phiếu cân ca' },
  'can-tu-dong': { group: 'Sản xuất', sub: 'Danh sách cân' },
  'kiem-kho': { group: 'Kho', sub: 'Kiểm kho' },
  'tim-ma-loi': { group: 'Kho', sub: 'Tìm mã lỗi' },
  'kiem-dinh-tem': { group: 'Kho', sub: 'Kiểm định tem' },
  'quan-ly-kho': { group: 'Kho', sub: 'Danh mục kho' },
  'damaged-goods-report': { group: 'Sản xuất', sub: 'Báo cáo hàng hư' },
  'damaged-goods-report-list': { group: 'QC', sub: 'Kiểm soát hàng hỏng' },
  'mixing-report': { group: 'Sản xuất', sub: 'Báo cáo trộn' },
  'mixing-report-list': { group: 'QC', sub: 'BOM và tỷ lệ phối trộn' },
  'machine-nvl-report': { group: 'Sản xuất', sub: 'Báo cáo máy-NVL' },
  'machine-nvl-report-list': { group: 'Kho', sub: 'Báo cáo tồn máy' },
  'material-request-list': { group: 'Kho', sub: 'Phiếu nhận NVL' },
  'acceptance-report': { group: 'Sản xuất', sub: 'Phiếu nghiệm thu' },
  'machine-downtime-report': { group: 'Sản xuất', sub: 'Báo cáo máy dừng' },
  'machine-downtime-list': { group: 'Quản Đốc', sub: 'DS máy dừng' },
  'shift-handover-report': { group: 'Sản xuất', sub: 'Phiếu giao ca' },
  'doi-soat': { group: 'Sản xuất', sub: 'Đối soát' },
  'shift-handover-list': { group: 'Quản Đốc', sub: 'DS phiếu giao ca' },
  'machine-run-log': { group: 'Sản xuất', sub: 'Nhật ký chạy máy' },
  'machine-run-log-list': { group: 'Quản Đốc', sub: 'DS nhật ký chạy máy' },
  'production-plan-history': { group: 'Quản Đốc', sub: 'Kế hoạch sản xuất' },
  'facility-management': { group: 'Kho', sub: 'Quản lý CSVC' },
  'factory': { group: 'Trang chủ', sub: 'Chọn vai trò' },
  'materials': { group: 'Kho', sub: 'Kho nguyên vật liệu' },
  'materials-inventory': { group: 'Kho', sub: 'Kho nguyên vật liệu' },
  'products': { group: 'Kho', sub: 'Kho thành phẩm' },
  'inventory-catalog': { group: 'Kho', sub: 'Kho hàng' },
  'machines': { group: 'Trang chủ', sub: 'Quản lý máy' },
  'warehouse-slip': { group: 'Kho', sub: 'Phiếu xuất nhập kho' },
  'tra-kho-nvl': { group: 'Kho', sub: 'Trả kho NVL' },
  'warehouse-history': { group: 'Kho', sub: 'Lịch sử xuất nhập' },
  'warehouse-history-detail': { group: 'Kho', sub: 'Chi tiết phiếu' },
  'damaged-goods-warehouse': { group: 'Kho', sub: 'Kho hàng hỏng' },
  'ton-kho': { group: 'Kho', sub: 'Tồn kho' },
  'kiem-soat-ton': { group: 'Kho', sub: 'Kiểm soát tồn' },
  'settings': { group: 'Quản trị', sub: 'Người dùng và phân quyền / Cấu hình hệ thống' },
  'db-admin': { group: 'Quản trị', sub: 'Quản trị DB' },
  'hr': { group: 'HCNS', sub: 'Hồ sơ nhân sự' },
  'vehicles': { group: 'Trang chủ', sub: 'Lái xe' },
  'orders': { group: 'Kinh doanh', sub: 'Đơn đặt hàng' },
  'orders-detail': { group: 'Kinh doanh', sub: 'Chi tiết đơn hàng' },
  'customers': { group: 'Kinh doanh', sub: 'Khách hàng' },
  'business-order-summary': { group: 'Kinh doanh', sub: 'Báo cáo đơn hàng' },
  'shipping-orders': { group: 'Kinh doanh', sub: 'Lệnh giao / xuất hàng' },
  'order-summary': { group: 'Quản Đốc', sub: 'Tổng hợp đơn hàng' },
  'sales-invoices': { group: 'Kinh doanh', sub: 'Phiếu bán hàng' },
  'production-orders': { group: 'Quản Đốc', sub: 'Lệnh sản xuất' },
  'production-order-detail': { group: 'Quản Đốc', sub: 'Chi tiết lệnh sản xuất' },
  'factory-quan-doc': { group: 'Trang chủ', sub: 'Quản Đốc' },
  'factory-qc': { group: 'Trang chủ', sub: 'QC' },
  'factory-cong-nhan': { group: 'Trang chủ', sub: 'Sản xuất' },
  'factory-kho': { group: 'Trang chủ', sub: 'Kho' },
  'dashboard': { group: 'Quản trị', sub: 'Báo cáo mới' },
  'dashboard-auto': { group: 'Quản trị', sub: 'Báo cáo mới' },
  'bao-cao-ngay': { group: 'Quản trị', sub: 'Báo cáo ngày' },
  'bieu-do-th': { group: 'Quản trị', sub: 'Biểu đồ TH' }
};

export function getActivePageMeta(tab: AppTab): { group: string; sub: string } {
  if (TAB_TITLE_MAP[tab]) return TAB_TITLE_MAP[tab];
  for (const group of PRIMARY_NAV_GROUPS) {
    if (group.tab === tab) return { group: group.title, sub: '' };
    const child = group.children.find(c => c.tab === tab);
    if (child) return { group: group.title, sub: child.label };
  }
  return { group: 'Trang chủ', sub: '' };
}

export function SubNav({
  activeTab,
  onNavigate,
  allowedTabs,
  fullAccess = true
}: {
  activeTab: AppTab;
  onNavigate: (tab: AppTab) => void;
  allowedTabs?: Set<string>;
  fullAccess?: boolean;
}) {
  const canSee = (tab: AppTab) => {
    if (fullAccess) return true;
    if (!allowedTabs) return false;
    const accessTab = resolveAccessTab(tab);
    return (
      allowedTabs.has(tab) ||
      allowedTabs.has(accessTab) ||
      hubHasAllowedChild(tab, allowedTabs) ||
      hubHasAllowedChild(accessTab, allowedTabs)
    );
  };
  const visibleGroups = PRIMARY_NAV_GROUPS
    .map(group => ({
      ...group,
      children: group.children.filter(child => canSee(child.tab))
    }))
    .filter(group => canSee(group.tab) || group.children.length > 0);

  const findOwnerGroupTitle = (tab: AppTab) => {
    const owner = PRIMARY_NAV_GROUPS.find(
      group => group.tab === tab || group.children.some(child => child.tab === tab)
    );
    return owner?.title;
  };

  const [expanded, setExpanded] = React.useState<Set<string>>(() => {
    const owner = findOwnerGroupTitle(activeTab);
    return new Set(owner ? [owner] : []);
  });

  // Tự động sổ ra nhóm chứa trang đang xem khi điều hướng từ nơi khác.
  React.useEffect(() => {
    const owner = findOwnerGroupTitle(activeTab);
    if (owner) {
      setExpanded(prev => (prev.has(owner) ? prev : new Set(prev).add(owner)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  const toggleGroup = (title: string) => {
    setExpanded(prev => {
      const next = new Set(prev);
      if (next.has(title)) {
        next.delete(title);
      } else {
        next.add(title);
      }
      return next;
    });
  };

  return (
    <nav className="rounded-xl bg-white border border-slate-100 p-2">
      <ul className="flex flex-col gap-0.5">
        {visibleGroups.map(group => {
          const Icon = group.icon;
          const hasChildren = group.children.length > 0;
          const isExpanded = expanded.has(group.title);
          const isActiveGroup = activeTab === group.tab || group.children.some(c => c.tab === activeTab);
          const isExact = activeTab === group.tab;
          return (
            <li key={group.title}>
              <button
                type="button"
                onClick={() => (hasChildren ? toggleGroup(group.title) : onNavigate(group.tab))}
                aria-expanded={hasChildren ? isExpanded : undefined}
                className={`relative flex w-full items-center gap-2 rounded-lg pl-3 pr-2.5 py-2 text-left text-sm font-semibold transition ${
                  isExact
                    ? 'bg-slate-100 text-slate-900 font-bold'
                    : isActiveGroup
                    ? 'bg-slate-50 text-slate-800'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                {isExact && (
                  <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-full bg-brand-500" aria-hidden />
                )}
                <Icon className="h-[18px] w-[18px] shrink-0" />
                <span className="flex-1 truncate font-display font-semibold tracking-tight">{group.title}</span>
                {hasChildren && (
                  <ChevronRight
                    className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${isExpanded ? 'rotate-90' : ''}`}
                  />
                )}
              </button>
              {hasChildren && isExpanded && (
                <ul className="mt-0.5 ml-3 flex flex-col gap-0.5 border-l-2 border-slate-200 pl-2">
                  {group.children.map(child => (
                    <li key={`${group.title}-${child.tab}-${child.label}`}>
                      <button
                        type="button"
                        aria-disabled={child.disabled}
                        onClick={() => !child.disabled && onNavigate(child.tab)}
                        className={`group/child relative w-full overflow-hidden rounded-md px-2 py-1.5 text-left text-[13.5px] font-semibold transition ${
                          activeTab === child.tab
                            ? 'bg-brand-50 text-brand-700 font-bold'
                            : 'text-slate-500 hover:bg-slate-50 hover:text-brand-600'
                        } ${child.disabled ? 'cursor-not-allowed' : ''}`}
                      >
                        {child.label}
                        {child.disabled && (
                          <span className="pointer-events-none absolute inset-0 z-10 flex items-center justify-end gap-1 pr-2 opacity-0 transition group-hover/child:opacity-100">
                            <Ban className="h-3.5 w-3.5 text-slate-400" strokeWidth={1.75} />
                          </span>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
