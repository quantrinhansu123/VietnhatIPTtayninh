/**
 * Gán TL nhựa ĐM = tl_nhua_yeu_cau_kg (nhựa yêu cầu lệnh), khôi phục TP nếu bị sửa nhầm.
 * npx tsx scripts/repair-bao-cao-tong-hop-nhua-dm.mjs
 */
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config({ override: true });

const main = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_KEY
);

function round4(n) {
  return Math.round(n * 10000) / 10000;
}

const restoreTp = [
  { ngay: '2026-11-19', ca: '12C1', may: 'MÁY BAO BÌ 16', tp: 982.28 },
  { ngay: '2026-11-19', ca: '12C1', may: 'MÁY BAO BÌ 5', tp: 805.13 },
  { ngay: '2026-11-19', ca: '12C2', may: 'MÁY BAO BÌ 16', tp: 1116.84 },
  { ngay: '2026-11-20', ca: '12C1', may: 'MÁY BAO BÌ 16', tp: 999.7 },
  { ngay: '2026-11-20', ca: '12C1', may: 'MÁY BAO BÌ 5', tp: 792.23 },
  { ngay: '2026-11-20', ca: '12C2', may: 'MÁY BAO BÌ 5', tp: 806.24 }
];

const { data: rows, error } = await main
  .from('bao_cao_tong_hop')
  .select('id,ngay_tu,ca,may,tl_nhua_thanh_pham_kg,tl_nhua_dinh_muc_kg,tl_nhua_yeu_cau_kg')
  .limit(2000);
if (error) throw new Error(error.message);

let updated = 0;
for (const row of rows || []) {
  const ngay = String(row.ngay_tu || '').trim();
  const ca = String(row.ca || '').trim();
  const may = String(row.may || '').trim();
  const yeuCau = Number(row.tl_nhua_yeu_cau_kg) || 0;
  if (!(yeuCau > 0)) continue;

  let tp = Number(row.tl_nhua_thanh_pham_kg) || 0;
  const restore = restoreTp.find(r => r.ngay === ngay && r.ca === ca && r.may === may);
  if (restore) tp = restore.tp;

  const oldDm = Number(row.tl_nhua_dinh_muc_kg) || 0;
  if (
    Math.abs(tp - (Number(row.tl_nhua_thanh_pham_kg) || 0)) < 0.0005 &&
    Math.abs(oldDm - yeuCau) < 0.0005
  ) {
    continue;
  }

  const patch = {
    tl_nhua_thanh_pham_kg: round4(tp),
    tl_nhua_dinh_muc_kg: round4(yeuCau),
    chenh_lech_dinh_muc_kg: round4(tp - yeuCau),
    updated_at: new Date().toISOString()
  };
  const { error: upErr } = await main.from('bao_cao_tong_hop').update(patch).eq('id', row.id);
  if (upErr) {
    console.warn('fail', upErr.message);
    continue;
  }
  updated += 1;
  console.log(
    'OK',
    ngay,
    ca,
    may,
    `tp=${patch.tl_nhua_thanh_pham_kg}`,
    `dm ${oldDm}->${patch.tl_nhua_dinh_muc_kg}`
  );
}
console.log({ updated });
