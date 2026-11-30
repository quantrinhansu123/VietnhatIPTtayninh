-- Tra cuu: phieu nhap PN-MBB16-20261121-024021 (6 cuon MN-BB333) bi xoa luc may gio?
-- DB kho: project djdwfzxdyjgikppvnknc
-- Chi doc (SELECT), khong sua du lieu.
-- Gio Supabase la UTC; gio Viet Nam = UTC + 7.
--
-- !!! KHONG chay ca file trong mot cho.
--   PHAN A (A1-A4)  -> chi chay o  Logs > Logs Explorer  (cu phap BigQuery).
--                      Chay o SQL Editor se bao loi 42601 "syntax error at or near 7".
--   PHAN B (B1-B5)  -> chi chay o  SQL Editor  (Postgres).

/* =====================================================================
   PHAN A - Chay trong  Dashboard > Logs > Logs Explorer  (BigQuery SQL)
   Day la noi DUY NHAT con dau vet thoi diem xoa. SQL Editor khong co.
   ===================================================================== */

-- A1. Request DELETE vao phieu_nhap / nhap_kho (API edge logs)
-- Dat khoang thoi gian (Last 24 hours / Custom) bao gom 21/11 09:40 -> 17:00 gio VN
select
  cast(timestamp as datetime) as thoi_diem_utc,
  datetime_add(cast(timestamp as datetime), interval 7 hour) as thoi_diem_vn,
  request.method,
  request.path,
  request.search,
  response.status_code,
  event_message
from edge_logs
  cross join unnest(metadata) as m
  cross join unnest(m.request) as request
  cross join unnest(m.response) as response
where request.method = 'DELETE'
  and (request.path like '%phieu_nhap%' or request.path like '%nhap_kho%')
order by timestamp asc
limit 500;

-- A2. Neu A1 loi ten cot, dung ban don gian (tim theo noi dung log)
select
  cast(timestamp as datetime) as thoi_diem_utc,
  datetime_add(cast(timestamp as datetime), interval 7 hour) as thoi_diem_vn,
  event_message
from edge_logs
where event_message like '%DELETE%'
  and (event_message like '%phieu_nhap%' or event_message like '%nhap_kho%')
order by timestamp asc
limit 500;

-- A3. Loc dung phieu (ma phieu nam trong query string cua request)
select
  cast(timestamp as datetime) as thoi_diem_utc,
  datetime_add(cast(timestamp as datetime), interval 7 hour) as thoi_diem_vn,
  event_message
from edge_logs
where event_message like '%PN-MBB16-20261121-024021%'
order by timestamp asc
limit 200;

-- A4. Postgres logs: cau lenh DELETE co nhac toi phieu (neu log_statement bat)
select
  cast(timestamp as datetime) as thoi_diem_utc,
  datetime_add(cast(timestamp as datetime), interval 7 hour) as thoi_diem_vn,
  event_message
from postgres_logs
where event_message like '%PN-MBB16-20261121-024021%'
   or (event_message like '%DELETE%' and event_message like '%nhap_kho%')
order by timestamp asc
limit 200;


/* =====================================================================
   PHAN B - Chay trong  SQL Editor  (Postgres)  - doi chieu hien trang
   ===================================================================== */

-- B1. Phieu 024021 con khong? (ky vong: 0 dong = da bi xoa)
select ma_phieu, ngay, gio, status, created_at, updated_at
from phieu_nhap
where ma_phieu = 'PN-MBB16-20261121-024021';

-- B2. Cac phieu nhap MBB16 ngay 21/11 (xem phieu nao thieu giua 020702 va 035031)
select ma_phieu, status, created_at at time zone 'Asia/Ho_Chi_Minh' as tao_luc_vn
from phieu_nhap
where ma_phieu like 'PN-MBB16-20261121-%'
order by created_at;

-- B3. 6 cuon da duoc xuat nhung chua co dong nhap
with x as (
  select ma_sp_quet, ma_phieu as phieu_xuat, created_at
  from xuat_kho
  where ma_sp like 'MN-BB333%'
)
select x.*
from x
left join nhap_kho n on n.ma_sp_quet = x.ma_sp_quet
where n.id is null
order by x.created_at, x.ma_sp_quet;

-- B4. Ton BB333 = nhap - xuat (ky vong hien tai: 110 - 125 = -15)
select
  (select coalesce(sum(so_luong),0) from nhap_kho where ma_sp like 'MN-BB333%') as tong_nhap,
  (select coalesce(sum(so_luong),0) from xuat_kho where ma_sp like 'MN-BB333%') as tong_xuat,
  (select coalesce(sum(so_luong),0) from nhap_kho where ma_sp like 'MN-BB333%')
  - (select coalesce(sum(so_luong),0) from xuat_kho where ma_sp like 'MN-BB333%') as ton;

-- B5. Gioi han cua DB: dong da xoa khong con trong bang, trigger/audit khong co san.
-- Neu muon ghi lai ai xoa tu nay ve sau, can tao bang audit + trigger (chua tao).
