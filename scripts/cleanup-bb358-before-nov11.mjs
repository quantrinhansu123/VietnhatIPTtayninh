import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs';
const e = process.env;
const db = createClient(e.SUPABASE_KHO_URL || e.NEXT_PUBLIC_SUPABASE_KHO_URL, e.SUPABASE_KHO_SERVICE_KEY || e.SUPABASE_KHO_KEY || e.SUPABASE_KHO_PUBLISHABLE_KEY || e.NEXT_PUBLIC_SUPABASE_KHO_PUBLISHABLE_KEY);
const cutoff = '2026-11-11';
const code = 'MN-BB358';
const plans = [];
for (const type of ['nhap', 'xuat']) {
  const rows = [];
  for (let offset = 0;; offset += 1000) {
    const { data, error } = await db.from(`${type}_kho`).select('*').eq('ma_sp', code).order('id').range(offset, offset + 999);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 1000) break;
  }
  const headers = [];
  const codes = [...new Set(rows.map(r => r.ma_phieu))];
  for (let i = 0; i < codes.length; i += 100) {
    const { data, error } = await db.from(`phieu_${type}`).select('*').in('ma_phieu', codes.slice(i, i + 100));
    if (error) throw error;
    headers.push(...data);
  }
  const headerMap = new Map(headers.map(h => [h.ma_phieu, h]));
  const date = r => String(headerMap.get(r.ma_phieu)?.ngay || r.ngay || '').slice(0, 10);
  if (rows.some(r => !/^\d{4}-\d{2}-\d{2}$/.test(date(r)))) throw new Error('Missing date');
  plans.push({ type, headers, remove: rows.filter(r => date(r) < cutoff), keep: rows.filter(r => date(r) >= cutoff) });
}
const backup = `backups/bb358-before-20261111-${Date.now()}.json`;
fs.mkdirSync('backups', { recursive: true });
fs.writeFileSync(backup, JSON.stringify({ cutoff, code, plans }, null, 2));
console.log(JSON.stringify({ backup, plans: plans.map(p => ({ type: p.type, remove: p.remove.length, keep: p.keep.length, removeQuantity: p.remove.reduce((s,r) => s + Number(r.so_luong || 0), 0) })) }));
if (process.argv.includes('--apply')) {
  for (const p of plans) {
    for (let i = 0; i < p.remove.length; i += 100) {
      const ids = p.remove.slice(i, i + 100).map(r => r.id);
      const { data, error } = await db.from(`${p.type}_kho`).delete().eq('ma_sp', code).in('id', ids).select('id');
      if (error) throw error;
      if (data.length !== ids.length) throw new Error('Delete count mismatch');
    }
    const remaining = [];
    for (let offset = 0;; offset += 1000) {
      const { data, error } = await db.from(`${p.type}_kho`).select('*').eq('ma_sp', code).order('id').range(offset, offset + 999);
      if (error) throw error;
      remaining.push(...data);
      if (data.length < 1000) break;
    }
    const expected = new Map(p.keep.map(r => [r.id, JSON.stringify(r)]));
    if (remaining.length !== expected.size || remaining.some(r => expected.get(r.id) !== JSON.stringify(r))) throw new Error('Retained rows mismatch');
    console.log(JSON.stringify({ type: p.type, deleted: p.remove.length, verifiedUnchanged: remaining.length }));
  }
}

