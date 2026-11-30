-- Phiếu cũ để NULL; không suy đoán lệnh sản xuất từ ngày/ca/máy.
alter table public.quy_doi_vat_lieu add column if not exists lenh_sx_id uuid;
create index if not exists quy_doi_vat_lieu_lenh_sx_id_idx on public.quy_doi_vat_lieu (lenh_sx_id) where lenh_sx_id is not null;
