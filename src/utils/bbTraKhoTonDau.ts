import type { MachineNvlSavedLine, MachineNvlSavedReport } from './machineNvlReports';
import { getProductionShiftOptions, resolveShiftName, type ShiftSetting } from './shiftSettings';
/** Số máy từ «MBB_5» / «MÁY BAO BÌ 5» (cùng quy tắc extractBbMachineNumber, tách ra để không kéo module báo cáo lớn). */
export function extractTraKhoMachineNumber(...candidates: Array<string | undefined | null>): string | null {
  for (const value of candidates) {
    const raw = String(value || '').trim();
    if (!raw) continue;
    const tagged = raw.match(/(?:mbb|bb|bao\s*b[iì])[_\s-]*0*(\d+)/i);
    if (tagged?.[1]) return String(Number(tagged[1]));
  }
  return null;
}

/** Một dòng phiếu Trả kho NVL (bảng `tra_kho_nvl_dong`). */
export type TraKhoLine = { maNvl: string; tenNvl: string; donVi: string; soLuong: number };

/** Phiếu Trả kho NVL đã nạp kèm dòng (`GET /api/tra-kho-nvl?include_lines=1`). */
export type TraKhoSlip = {
  maPhieu: string;
  ngay: string;
  ca: string;
  may: string;
  status: string;
  lyDo: string;
  nguoiLap: string;
  lines: TraKhoLine[];
};

function asNumber(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(String(value ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

export function normalizeTraKhoSlips(data: unknown): TraKhoSlip[] {
  const records = (data as { records?: unknown } | null)?.records;
  if (!Array.isArray(records)) return [];
  return records.map((raw): TraKhoSlip => {
    const r = raw as Record<string, unknown>;
    const lines = Array.isArray(r.lines) ? (r.lines as Record<string, unknown>[]) : [];
    return {
      maPhieu: String(r.ma_phieu ?? ''),
      ngay: String(r.ngay ?? '').slice(0, 10),
      ca: String(r.ca ?? ''),
      may: String(r.may ?? ''),
      status: String(r.status ?? ''),
      lyDo: String(r.ly_do ?? ''),
      nguoiLap: String(r.nguoi_lap ?? ''),
      lines: lines.map(l => ({
        maNvl: String(l.ma_npl ?? l.ma_nvl ?? '').trim(),
        tenNvl: String(l.ten_npl ?? l.ten_nvl ?? '').trim(),
        donVi: String(l.don_vi ?? '').trim(),
        soLuong: asNumber(l.so_luong)
      }))
    };
  });
}

function normToken(value: string) {
  return value.replace(/\s+/g, '').toUpperCase();
}

function sameMachine(slipMay: string, report: Pick<MachineNvlSavedReport, 'maMay' | 'tenMay'>) {
  const a = normToken(slipMay);
  if (!a) return false;
  if ([report.maMay, report.tenMay].some(v => normToken(String(v || '')) === a)) return true;
  const slipNo = extractTraKhoMachineNumber(slipMay);
  const reportNo = extractTraKhoMachineNumber(report.maMay, report.tenMay);
  return Boolean(slipNo && reportNo && slipNo === reportNo);
}

/** Mốc thời gian bắt đầu ca (phút trong ngày) từ nhãn «12C1 (06:00 - 18:00)»; thiếu thì suy từ C1/C2. */
function shiftStartMinutes(ca: string, settings: ShiftSetting[]): number {
  const options = getProductionShiftOptions(settings);
  const resolved = resolveShiftName(ca, options);
  const label = options.find(o => o.value === resolved)?.label || ca;
  const time = label.match(/\(\s*(\d{1,2}):(\d{2})/);
  if (time) return Number(time[1]) * 60 + Number(time[2]);
  const num = String(ca).match(/C\s*(\d)/i)?.[1];
  if (num === '1') return 6 * 60;
  if (num === '2') return 18 * 60;
  return 0;
}

function timelineKey(ngay: string, ca: string, settings: ShiftSetting[]) {
  return `${String(ngay).slice(0, 10)}|${String(shiftStartMinutes(ca, settings)).padStart(4, '0')}`;
}

const QTY_FIELDS = [
  'soLuongTrongMay',
  'soLuongTrongBonTron',
  'soLuongNlChuaTron',
  'soLuongTonNgoai',
  'soLuongTonCaTruoc',
  'soLuongTonDinhMuc'
] as const;

function scaleLine(line: MachineNvlSavedLine, factor: number): MachineNvlSavedLine {
  const next: MachineNvlSavedLine = { ...line, soLuongTon: Math.round(line.soLuongTon * factor * 10000) / 10000 };
  for (const field of QTY_FIELDS) {
    const value = line[field];
    if (typeof value === 'number' && Number.isFinite(value)) {
      next[field] = Math.round(value * factor * 10000) / 10000;
    }
  }
  return next;
}

/**
 * Trừ phiếu **Trả kho NVL** (đã chốt) khỏi **tồn đầu ca** của ca kế tiếp cùng máy.
 *
 * Trả kho xảy ra sau khi đếm tồn cuối ca, nên máy bắt đầu ca sau với phần tồn đã trả = 0. Nếu không trừ, khi
 * ca sau xuất lại đúng số đó từ kho thì «đầu + xuất − cuối» bị tính trùng đúng bằng số đã trả (lệch hàng tấn).
 * Mỗi mã trừ tối đa bằng tồn đầu đang có (`min`) → phiếu đầu ca đã nhập sẵn = 0 sau khi trả thì không bị trừ hai lần.
 */
export function applyTraKhoToDauCaReports(
  reports: MachineNvlSavedReport[],
  slips: TraKhoSlip[],
  shiftSettings: ShiftSetting[] = []
): MachineNvlSavedReport[] {
  const active = slips.filter(s => s.status === 'da_chot' && s.lines.some(l => l.maNvl && l.soLuong > 0));
  if (active.length === 0) return reports;

  const dauCa = reports.filter(r => r.reportKind === 'dau_ca');
  if (dauCa.length === 0) return reports;

  // Với mỗi phiếu trả kho → tìm mốc dau_ca sớm nhất của cùng máy nằm SAU thời điểm bắt đầu ca trả kho.
  const deductions = new Map<string, Map<string, number>>(); // reportId -> maNvl -> số lượng trả
  for (const slip of active) {
    const slipKey = timelineKey(slip.ngay, slip.ca, shiftSettings);
    const candidates = dauCa
      .filter(r => sameMachine(slip.may, r))
      .map(r => ({ report: r, key: timelineKey(r.ngay, r.ca, shiftSettings) }))
      .filter(item => item.key > slipKey);
    if (candidates.length === 0) continue;
    const nextKey = candidates.reduce((min, item) => (item.key < min ? item.key : min), candidates[0].key);
    for (const { report, key } of candidates) {
      if (key !== nextKey) continue;
      const map = deductions.get(report.id) || new Map<string, number>();
      for (const line of slip.lines) {
        if (!line.maNvl || line.soLuong <= 0) continue;
        const code = line.maNvl.toUpperCase();
        map.set(code, (map.get(code) || 0) + line.soLuong);
      }
      deductions.set(report.id, map);
    }
  }
  if (deductions.size === 0) return reports;

  return reports.map(report => {
    const map = deductions.get(report.id);
    if (!map) return report;
    const lines = report.lines.map(line => {
      const returned = map.get(String(line.maNvl || '').toUpperCase()) || 0;
      if (returned <= 0 || !(line.soLuongTon > 0)) return line;
      const remaining = Math.max(0, line.soLuongTon - returned);
      return scaleLine(line, remaining / line.soLuongTon);
    });
    return { ...report, lines };
  });
}
