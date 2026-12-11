-- Bildirim testleri. Önceki test dosyalarından sonra aynı oturumda çalışır.
\set ON_ERROR_STOP 1
insert into auth.users values ('00000000-0000-0000-0000-00000000000f', 'usta2@a.com');
set role authenticated;
select pg_temp.login('00000000-0000-0000-0000-00000000000a', 'sahip@a.com');
insert into invitation(company_id, email, full_name, roles, branch_ids)
values (current_company_id(), 'usta2@a.com', 'Usta Veli', '{installer}'::user_role[], array[(select id from branch where name = 'Merkez')]);
select pg_temp.login('00000000-0000-0000-0000-00000000000f', 'usta2@a.com');
select pg_temp.ok(accept_invitation() is not null, 'ikinci usta katıldı');

-- Usta (Merkez şubesi) tedarikçi siparişini "Yolda" yapar → sahibe bildirim
select pg_temp.ok((select (push_changes('supplier_order', '[{"id":"60000000-0000-0000-0000-000000000003","customer_id":"20000000-0000-0000-0000-000000000001","supplier":"Kartela A.Ş.","items":"Fon 2210","status":"ordered"}]') -> 'applied') ? '60000000-0000-0000-0000-000000000003'), 'usta tedarikçi siparişi ekler');
select pg_temp.ok((select count(*) = 0 from notification), 'sipariş verildi durumunda bildirim yok');
select push_changes('supplier_order', '[{"id":"60000000-0000-0000-0000-000000000003","base_version":1,"customer_id":"20000000-0000-0000-0000-000000000001","supplier":"Kartela A.Ş.","status":"shipped","cargo_company":"Aras","tracking_no":"999"}]');
select pg_temp.ok((select count(*) = 0 from notification), 'usta başkasının bildirimini görmez');

select pg_temp.login('00000000-0000-0000-0000-00000000000a', 'sahip@a.com');
select pg_temp.ok((select count(*) = 1 from notification where kind = 'supplier_order_shipped' and title = 'Ayşe siparişi kargoya verildi' and body like '%takip no 999%' and link = '/tedarik/60000000-0000-0000-0000-000000000003'), 'sahip "kargoya verildi" bildirimi alır');

-- Sahip okundu işaretler, başka alanı değiştiremez
update notification set read_at = now();
select pg_temp.ok((select count(*) = 1 from notification where read_at is not null), 'sahip okundu işaretler');
do $$ begin
  update notification set title = 'x';
  raise exception 'BAŞARISIZ: bildirim metni değiştirilebildi';
exception when insufficient_privilege then raise notice 'geçti: bildirim metni değiştirilemez';
end $$;
do $$ begin
  insert into notification(company_id, recipient, kind, title) values (current_company_id(), auth.uid(), 'x', 'x');
  raise exception 'BAŞARISIZ: uygulama bildirim yazabildi';
exception when insufficient_privilege then raise notice 'geçti: uygulama bildirim yazamaz';
end $$;

-- Sahip kendisi "Geldi" yapınca kendine bildirim gitmez
select push_changes('supplier_order', '[{"id":"60000000-0000-0000-0000-000000000003","base_version":2,"customer_id":"20000000-0000-0000-0000-000000000001","supplier":"Kartela A.Ş.","status":"arrived"}]');
select pg_temp.ok((select count(*) = 1 from notification), 'değişikliği yapana bildirim gitmez');

-- Başka firma görmez
select pg_temp.login('00000000-0000-0000-0000-0000000000b1', 'sahip@b.com');
select pg_temp.ok((select count(*) = 0 from notification), 'başka firma bildirimleri görmez');

reset role;
\echo 'BİLDİRİM TESTLERİ GEÇTİ'
