-- Ngay giao hang cua don hang (co the de trong). Chay trong Supabase SQL Editor cua project chinh.
alter table public.don_hang
  add column if not exists ngay_giao_hang date;

comment on column public.don_hang.ngay_giao_hang is 'Ngay giao hang du kien cua don hang.';
