-- Tedarikçi siparişi güvenlik testleri. rls_test.sql'den sonra aynı oturumda çalışır
-- (kullanıcılar, firma A ve müşteriler orada kurulur).
\set ON_ERROR_STOP 1
set role authenticated;

-- Sahip, Merkez müşterisine tedarikçi siparişi ekler; şube müşteriden gelir
select pg_temp.login('00000000-0000-0000-0000-00000000000a', 'sahip@a.com');
select pg_temp.ok((select (push_changes('supplier_order', '[{"id":"60000000-0000-0000-0000-000000000001","customer_id":"20000000-0000-0000-0000-000000000001","supplier":"Kartela A.Ş.","items":"Tül 4021, 9,6 m","status":"ordered","ordered_at":"2026-12-11","expected_at":"2026-12-18"}]') -> 'applied') ? '60000000-0000-0000-0000-000000000001'), 'tedarikçi siparişi eklendi');
select pg_temp.ok((select branch_id = (select branch_id from customer where id = '20000000-0000-0000-0000-000000000001') and expected_at = date '2026-12-18' and version = 1 from supplier_order where id = '60000000-0000-0000-0000-000000000001'), 'sipariş şubeyi müşteriden alır');

-- Durum güncellenir
select pg_temp.ok((select (push_changes('supplier_order', '[{"id":"60000000-0000-0000-0000-000000000001","base_version":1,"customer_id":"20000000-0000-0000-0000-000000000001","supplier":"Kartela A.Ş.","status":"shipped","cargo_company":"Yurtiçi","tracking_no":"123"}]') -> 'applied') ? '60000000-0000-0000-0000-000000000001'), 'durum güncellendi');
select pg_temp.ok((select status = 'shipped' and tracking_no = '123' and version = 2 from supplier_order), 'yolda, takip no yazıldı');

-- Geçersiz durum kabul edilmez
do $$ begin
  perform push_changes('supplier_order', '[{"id":"60000000-0000-0000-0000-000000000009","customer_id":"20000000-0000-0000-0000-000000000001","supplier":"X","status":"kayip"}]');
  raise exception 'BAŞARISIZ: geçersiz durum kabul edildi';
exception when check_violation then raise notice 'geçti: geçersiz durum reddedilir';
end $$;

-- Fiziksel silme yapılamaz
do $$ begin
  delete from supplier_order;
  raise exception 'BAŞARISIZ: tedarikçi siparişi silinebildi';
exception when insufficient_privilege then raise notice 'geçti: tedarikçi siparişi fiziksel silinemez';
end $$;

-- Şube 2 satışçısı Merkez'in siparişini görmez
select pg_temp.login('00000000-0000-0000-0000-00000000000b', 'satis@a.com');
select pg_temp.ok((select count(*) = 0 from supplier_order), 'başka şubenin tedarikçi siparişi görünmez');

-- Muhasebe görür ama yazamaz
select pg_temp.login('00000000-0000-0000-0000-00000000000d', 'muhasebe@a.com');
select pg_temp.ok((select count(*) = 1 from supplier_order), 'muhasebe tedarikçi siparişini görür');
do $$ begin
  perform push_changes('supplier_order', '[{"id":"60000000-0000-0000-0000-000000000002","customer_id":"20000000-0000-0000-0000-000000000001","supplier":"X"}]');
  raise exception 'BAŞARISIZ: muhasebe tedarikçi siparişi ekleyebildi';
exception when insufficient_privilege then raise notice 'geçti: muhasebe tedarikçi siparişi ekleyemez';
end $$;

-- Atölye görmez
select pg_temp.login('00000000-0000-0000-0000-00000000000e', 'atolye@a.com');
select pg_temp.ok((select count(*) = 0 from supplier_order), 'atölye tedarikçi siparişi görmez');

-- Başka firma görmez
select pg_temp.login('00000000-0000-0000-0000-0000000000b1', 'sahip@b.com');
select pg_temp.ok((select count(*) = 0 from supplier_order), 'B firması A firmasının siparişini görmez');

reset role;
\echo 'TEDARİKÇİ SİPARİŞİ TESTLERİ GEÇTİ'
