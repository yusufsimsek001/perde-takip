-- Yerel PostgreSQL'de çalışan güvenlik testleri.
-- Çalıştırma: supabase/tests/run.sh  (auth şemasını taklit eder, şemayı kurar, bu dosyayı çalıştırır)
\set ON_ERROR_STOP 1

insert into auth.users values
  ('00000000-0000-0000-0000-00000000000a', 'sahip@a.com'),
  ('00000000-0000-0000-0000-00000000000b', 'satis@a.com'),
  ('00000000-0000-0000-0000-00000000000c', 'usta@a.com'),
  ('00000000-0000-0000-0000-00000000000d', 'muhasebe@a.com'),
  ('00000000-0000-0000-0000-00000000000e', 'atolye@a.com'),
  ('00000000-0000-0000-0000-0000000000b1', 'sahip@b.com');

create function pg_temp.login(uid text, email text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', uid, false), set_config('request.jwt.claim.email', email, false);
$$;
create function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if not coalesce(cond, false) then raise exception 'BAŞARISIZ: %', msg; end if;
  raise notice 'geçti: %', msg;
end $$;

set role authenticated;

-- 1) Firma A kuruluşu
select pg_temp.login('00000000-0000-0000-0000-00000000000a', 'sahip@a.com');
select create_company('Perde A', 'Merkez', 'Ali Sahip');
insert into branch(id, company_id, name) values ('10000000-0000-0000-0000-000000000002', current_company_id(), 'Şube 2');
select pg_temp.ok((select count(*) = 2 from branch), 'sahip iki şubeyi görür');
insert into invitation(company_id, email, full_name, roles, branch_ids)
select current_company_id(), 'satis@a.com', 'Sena Satış', '{sales}'::user_role[], array['10000000-0000-0000-0000-000000000002'::uuid]
union all select current_company_id(), 'usta@a.com', 'Usta Can', '{installer}'::user_role[], array[(select id from branch where name = 'Merkez')]
union all select current_company_id(), 'muhasebe@a.com', 'Mine Muhasebe', '{accounting}'::user_role[], '{}'::uuid[]
union all select current_company_id(), 'atolye@a.com', 'Atölye', '{workshop}'::user_role[], '{}'::uuid[];

-- Merkez şubeye müşteri zinciri (sahip)
select push_changes('customer', jsonb_build_array(jsonb_build_object(
  'id', '20000000-0000-0000-0000-000000000001', 'name', 'Ayşe', 'phones', jsonb_build_array('0532'),
  'branch_id', (select id from branch where name = 'Merkez'))));
select push_changes('address', '[{"id":"30000000-0000-0000-0000-000000000001","customer_id":"20000000-0000-0000-0000-000000000001","label":"Ev","text":"Cadde 1"}]');
select push_changes('room', '[{"id":"40000000-0000-0000-0000-000000000001","address_id":"30000000-0000-0000-0000-000000000001","name":"Salon"}]');
select push_changes('window_measurement', '[{"id":"50000000-0000-0000-0000-000000000001","room_id":"40000000-0000-0000-0000-000000000001","name":"Pencere 1","type":"normal","width":320,"wall_to_wall":410.5,"height_left":262.5,"panels":[],"layers":[{"id":"l1","kind":"tul","pleatRatio":3}],"rod":{"situation":"existing"}}]');
select pg_temp.ok((select branch_id = (select id from branch where name = 'Merkez') from window_measurement), 'pencere şubeyi üst kayıttan alır');
select pg_temp.ok((select version = 1 and width = 320 and wall_to_wall = 410.5 from window_measurement), 'pencere eklendi (duvardan duvara dahil), sürüm 1');

-- Güncelleme doğru sürümle uygulanır
select pg_temp.ok((select (push_changes('window_measurement', '[{"id":"50000000-0000-0000-0000-000000000001","base_version":1,"room_id":"40000000-0000-0000-0000-000000000001","name":"Pencere 1","type":"normal","width":321}]') -> 'applied') ? '50000000-0000-0000-0000-000000000001'), 'doğru sürümle güncelleme uygulanır');
select pg_temp.ok((select version = 2 and width = 321 from window_measurement), 'sürüm 2 oldu');

-- Eski sürümle güncelleme ezmez, çakışma yazılır
select pg_temp.ok((select (push_changes('window_measurement', '[{"id":"50000000-0000-0000-0000-000000000001","base_version":1,"room_id":"40000000-0000-0000-0000-000000000001","name":"Pencere 1","type":"normal","width":999}]') -> 'conflicts') ? '50000000-0000-0000-0000-000000000001'), 'eski sürüm çakışma olur');
select pg_temp.ok((select width = 321 from window_measurement), 'çakışmada sunucu değeri ezilmez');
select pg_temp.ok((select count(*) = 1 from sync_conflict), 'çakışma kaydı tutulur');

-- Fiziksel silme yapılamaz
do $$ begin
  delete from window_measurement;
  raise exception 'BAŞARISIZ: silme yapılabildi';
exception when insufficient_privilege then raise notice 'geçti: fiziksel silme yasak';
end $$;

-- 2) Davet kabulü ve roller
select pg_temp.login('00000000-0000-0000-0000-00000000000b', 'satis@a.com');
select pg_temp.ok(accept_invitation() is not null, 'satış daveti kabul edildi');
select pg_temp.ok((select count(*) = 0 from customer), 'Şube 2 satışçısı Merkez müşterisini görmez');
select push_changes('customer', '[{"id":"20000000-0000-0000-0000-000000000002","name":"Şube2 Müşteri","branch_id":"10000000-0000-0000-0000-000000000002"}]');
select pg_temp.ok((select count(*) = 1 from customer), 'satışçı kendi şubesine müşteri ekler');
do $$ begin
  perform push_changes('customer', jsonb_build_array(jsonb_build_object('id','20000000-0000-0000-0000-000000000003','name','X','branch_id',(select id from branch where name='Merkez'))));
  raise exception 'BAŞARISIZ: başka şubeye yazabildi';
exception when insufficient_privilege then raise notice 'geçti: satışçı başka şubeye müşteri ekleyemez';
end $$;

select pg_temp.login('00000000-0000-0000-0000-00000000000c', 'usta@a.com');
select accept_invitation();
select pg_temp.ok((select count(*) = 1 from window_measurement), 'usta kendi şubesindeki pencereyi görür');
select pg_temp.ok((select (push_changes('window_measurement', '[{"id":"50000000-0000-0000-0000-000000000001","base_version":2,"room_id":"40000000-0000-0000-0000-000000000001","name":"Pencere 1","type":"normal","width":322}]') -> 'applied') ? '50000000-0000-0000-0000-000000000001'), 'usta ölçü güncelleyebilir');
select pg_temp.ok((select count(*) = 0 from sync_conflict), 'usta çakışma listesini görmez');

select pg_temp.login('00000000-0000-0000-0000-00000000000d', 'muhasebe@a.com');
select accept_invitation();
select pg_temp.ok((select count(*) = 2 from customer), 'muhasebe tüm şubeleri görür');
select pg_temp.ok((select count(*) > 0 from audit_log), 'muhasebe değişiklik geçmişini görür');
do $$ begin
  perform push_changes('room', '[{"id":"40000000-0000-0000-0000-000000000009","address_id":"30000000-0000-0000-0000-000000000001","name":"Yeni"}]');
  raise exception 'BAŞARISIZ: muhasebe ölçü yazabildi';
exception when insufficient_privilege then raise notice 'geçti: muhasebe ölçü yazamaz';
end $$;

select pg_temp.login('00000000-0000-0000-0000-00000000000e', 'atolye@a.com');
select accept_invitation();
select pg_temp.ok((select count(*) = 0 from customer), 'atölye müşteri görmez');

-- 3) Başka firma hiçbir şey görmez
select pg_temp.login('00000000-0000-0000-0000-0000000000b1', 'sahip@b.com');
select pg_temp.ok(accept_invitation() is null, 'B sahibinin daveti yok');
select create_company('Perde B', 'Merkez', 'Banu');
select pg_temp.ok((select count(*) = 0 from customer), 'B firması A müşterilerini görmez');
select pg_temp.ok((select count(*) = 0 from window_measurement), 'B firması A ölçülerini görmez');
select pg_temp.ok((select count(*) = 1 from branch), 'B firması yalnızca kendi şubesini görür');
select pg_temp.ok((select count(*) = 1 from membership), 'B firması A kullanıcılarını görmez');
do $$ begin
  perform push_changes('window_measurement', '[{"id":"50000000-0000-0000-0000-000000000001","base_version":3,"room_id":"40000000-0000-0000-0000-000000000001","name":"ele geçir","type":"normal"}]');
  raise exception 'BAŞARISIZ: başka firmanın kaydına yazabildi';
exception when insufficient_privilege or foreign_key_violation or unique_violation then
  raise notice 'geçti: başka firmanın kaydına yazamaz';
end $$;

-- 4) Abonelik: süre bitince yazma kapanır, kullanıcı süreyi kendisi uzatamaz
select pg_temp.ok(company_access_active(), 'yeni firma deneme süresinde');
do $$ begin
  update company set paid_until = now() + interval '10 years';
  raise exception 'BAŞARISIZ: sahip ödeme tarihini değiştirebildi';
exception when insufficient_privilege then raise notice 'geçti: sahip ödeme tarihine yazamaz';
end $$;
update company set name = 'Perde B';
reset role;
select pg_temp.ok((select paid_until is null from company where name = 'Perde B'), 'sahip ödeme tarihini kendisi değiştiremez');
update company set trial_ends_at = now() - interval '1 day' where name = 'Perde B';
set role authenticated;
select pg_temp.ok(not company_access_active(), 'süresi biten firma etkin değil');
do $$ begin
  perform push_changes('customer', jsonb_build_array(jsonb_build_object(
    'id', '20000000-0000-0000-0000-0000000000b9', 'name', 'Süre bitti', 'branch_id', (select id from branch limit 1))));
  raise exception 'BAŞARISIZ: süresi biten firma yazabildi';
exception when insufficient_privilege then raise notice 'geçti: süresi biten firma yazamaz';
end $$;
select pg_temp.ok((select count(*) = 1 from branch), 'süresi biten firma kayıtlarını görmeye devam eder');
reset role;
update company set paid_until = now() + interval '30 days' where name = 'Perde B';
set role authenticated;
select pg_temp.ok(company_access_active(), 'ödeme sonrası firma yeniden etkin');

-- 5) Hesap silme
-- Sahip, firmada etkin başka kişi varken silemez
select pg_temp.login('00000000-0000-0000-0000-00000000000a', 'sahip@a.com');
do $$ begin
  perform delete_my_account();
  raise exception 'BAŞARISIZ: sahip ekip varken hesabını silebildi';
exception when raise_exception then
  if sqlerrm like 'BAŞARISIZ%' then raise; end if;
  raise notice 'geçti: sahip ekip varken silemez';
end $$;

-- Çalışan kendi hesabını siler; aldığı ölçü firmada kalır
select pg_temp.login('00000000-0000-0000-0000-00000000000c', 'usta@a.com');
select delete_my_account();
reset role;
select pg_temp.ok((select count(*) = 0 from auth.users where email = 'usta@a.com'), 'usta hesabı silindi');
select pg_temp.ok((select count(*) = 0 from membership where user_id = '00000000-0000-0000-0000-00000000000c'), 'usta üyeliği silindi');
select pg_temp.ok((select count(*) = 1 from window_measurement where id = '50000000-0000-0000-0000-000000000001'), 'ustanın güncellediği pencere firmada kaldı');
set role authenticated;

-- Tek kişilik firma B: sahip silince firmanın tüm verisi gider, A etkilenmez
select pg_temp.login('00000000-0000-0000-0000-0000000000b1', 'sahip@b.com');
select delete_my_account();
reset role;
select pg_temp.ok((select count(*) = 0 from company where name = 'Perde B'), 'B firması silindi');
select pg_temp.ok((select count(*) = 0 from auth.users where email = 'sahip@b.com'), 'B sahibinin hesabı silindi');
select pg_temp.ok((select count(*) = 1 from company where name = 'Perde A'), 'A firması duruyor');
set role authenticated;

reset role;
select pg_temp.ok((select name = 'Pencere 1' from window_measurement where id = '50000000-0000-0000-0000-000000000001'), 'A penceresi değişmedi');
\echo 'TÜM TESTLER GEÇTİ'
