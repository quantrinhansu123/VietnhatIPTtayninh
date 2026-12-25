-- Chay trong Supabase SQL Editor (an toan khi chay lai)
-- Chot tong hop don hang theo ngay giao: khoa sua/xoa don cua ngay do.

create table if not exists public.don_hang_chot_ngay (
  ngay_giao date primary key,
  nguoi_chot text not null default '',
  chot_luc timestamptz not null default now()
);

comment on table public.don_hang_chot_ngay is 'Ngay giao hang da chot tong hop don hang (khoa sua/xoa don).';

-- Quan doc xac nhan sau khi chot
alter table public.don_hang_chot_ngay add column if not exists xac_nhan_boi text;
alter table public.don_hang_chot_ngay add column if not exists xac_nhan_luc timestamptz;
