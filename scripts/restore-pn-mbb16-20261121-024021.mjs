// Khoi phuc phieu nhap PN-MBB16-20261121-024021 (6 cuon MN-BB333, may bao bi 16, ca 12C1)
// bi xoa luc 10:28:07 21/11/2026 (log DELETE /rest/v1/phieu_nhap).
// Mac dinh chay thu (khong ghi). Them --apply de ghi that.
import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs';

const e = process.env;
const MA_PHIEU = 'PN-MBB16-20261121-024021';
const QR = [
  'MN-BB333_PCMB0RQMHKI',
  'MN-BB333_MVUZT1EJS1E',
  'MN-BB333_JB1O2GI7WLC',
  'MN-BB333_UUETB9Z439T',
  'MN-BB333_QJA5N6VX36B',
  'MN-BB333_X3D94AXZOMQ',
];
const CREATED_AT = '2026-11-21T02:40:27+00:00'; // 09:40:27 gio VN theo anh danh sach phieu
const apply = process.argv.includes('--apply');

const kho = createClient(e.SUPABASE_KHO_URL, e.SUPABASE_KHO_SERVICE_KEY || e.SUPABASE_KHO_KEY);
const can = createClient(e.SUPABASE_WEIGHING_URL, e.SUPABASE_WEIGHING_SERVICE_KEY);

const fail = msg => { console.error('DUNG:', msg); process.exit(1); };

// 1. Phieu / dong chua ton tai
{
  const { data, error } = await kho.from('phieu_nhap').select('ma_phieu').eq('ma_phieu', MA_PHIEU);
  if (error) fail(error.message);
  if (data.length) fail('Phieu da ton tai, khong ghi de.');
  const { data: lines, error: e2 } = await kho.from('nhap_kho').select('id,ma_phieu').in('ma_sp_quet', QR);
  if (e2) fail(e2.message);
  if (lines.length) fail(`Da co ${lines.length} dong nhap cho cac ma nay (${lines.map(l => l.ma_phieu).join(', ')}).`);
}

// 2. event_id tu tram can
const { data: weigh, error: wErr } = await can.from('can_tu_dong').select('qr_code,event_id,captured_at,status').in('qr_code', QR);
if (wErr) fail(wErr.message);
const events = {};
for (const q of QR) {
  const rows = weigh.filter(w => w.qr_code === q);
  if (rows.length !== 1) fail(`Ma ${q} co ${rows.length} ban ghi can (can dung 1).`);
  events[q] = rows[0].event_id;
}

const header = {
  ma_phieu: MA_PHIEU,
  ngay: '2026-11-21',
  gio: null,
  nhan_su: 'Trạm cân',
  created_at: CREATED_AT,
  updated_at: CREATED_AT,
  kho: 'Kho thành phẩm',
  ca: '12C1',
  may: 'MÁY BAO BÌ 16',
  ghi_chu: JSON.stringify({
    source: 'TramCanQR',
    events,
    event_qrs: Object.fromEntries(Object.entries(events).map(([q, id]) => [id, q])),
    so_cuon: QR.length,
    duplicate_codes: [],
    khoi_phuc: 'Khoi phuc phieu bi xoa luc 10:28:07 21/11/2026',
  }),
  status: 'da_chot',
  ly_do: null,
  nguoi_lap: null,
  da_in: false,
  treo: false,
};
const lines = QR.map(q => ({
  ma_sp: 'MN-BB333',
  loai: 'san_pham',
  so_luong: 1,
  ma_phieu: MA_PHIEU,
  created_at: CREATED_AT,
  updated_at: CREATED_AT,
  ma_sp_quet: q,
  ten_sp: null,
  don_vi: 'kg',
  so_luong_chung_tu: null,
  don_gia: 0,
  thanh_tien: 0,
  ca: '12C1',
  may: 'MÁY BAO BÌ 16',
  ngay: '2026-11-21',
  nguoi_thao_tac: 'Trạm cân',
  trang_thai: 'Đang chờ',
}));

fs.mkdirSync('backups', { recursive: true });
const plan = `backups/restore-${MA_PHIEU}-${Date.now()}.json`;
fs.writeFileSync(plan, JSON.stringify({ header, lines }, null, 2));
console.log(apply ? 'APPLY' : 'CHAY THU (khong ghi)', '- ke hoach luu tai', plan);
console.log(JSON.stringify({ phieu: MA_PHIEU, so_dong: lines.length, ma: QR }, null, 1));
if (!apply) process.exit(0);

// 3. Ghi: header truoc, dong sau; loi thi hoan tac
const { error: hErr } = await kho.from('phieu_nhap').insert(header);
if (hErr) fail('Khong tao duoc header: ' + hErr.message);
const { error: lErr } = await kho.from('nhap_kho').insert(lines);
if (lErr) {
  await kho.from('nhap_kho').delete().eq('ma_phieu', MA_PHIEU);
  await kho.from('phieu_nhap').delete().eq('ma_phieu', MA_PHIEU);
  fail('Khong ghi duoc dong nhap, da hoan tac: ' + lErr.message);
}
const { data: chk } = await kho.from('nhap_kho').select('id').eq('ma_phieu', MA_PHIEU);
console.log('XONG - dong nhap da ghi:', chk.length);
