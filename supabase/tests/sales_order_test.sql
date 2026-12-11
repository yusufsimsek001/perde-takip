-- Müşteri siparişi ve ödeme güvenlik testleri. rls_test.sql ve supplier_order_test.sql'den sonra
-- aynı oturumda çalışır (kullanıcılar, firma A ve müşteriler orada kurulur).
\set ON_ERROR_STOP 1
set role authenticated;

-- Sahip, Merkez müşterisine sipariş açar; şube müşteriden gelir
select pg_temp.login('00000000-0000-0000-0000-00000000000a', 'sahip@a.com');
select pg_temp.ok((select (push_changes('sales_order', '[{"id":"70000000-0000-0000-0000-000000000001","customer_id":"20000000-0000-0000-0000-000000000001","title":"Salon","order_date":"2026-12-11","lines":[{"id":"l1","description":"Tül","method":"meter_pleat","width":3.2,"pleat":3,"quantity":null,"unitPrice":250}],"discount":100,"payment_plan":"installment","due_date":"2027-01-11","installments":3}]') -> 'applied') ? '70000000-0000-0000-0000-000000000001'), 'sipariş eklendi');
select pg_temp.ok((select branch_id = (select branch_id from customer where id = '20000000-0000-0000-0000-000000000001') and payment_plan = 'installment' and jsonb_array_length(lines) = 1 from sales_order), 'sipariş şubeyi müşteriden alır, kalemler saklanır');

-- Kapora: müşteri ve şube siparişten gelir (yanlış müşteri gönderilse bile)
select push_changes('payment', '[{"id":"80000000-0000-0000-0000-000000000001","sales_order_id":"70000000-0000-0000-0000-000000000001","customer_id":"20000000-0000-0000-0000-000000000002","amount":1000,"method":"cash","paid_at":"2026-12-11","is_deposit":true}]');
select pg_temp.ok((select customer_id = '20000000-0000-0000-0000-000000000001' and amount = 1000 and is_deposit from payment), 'ödeme siparişin müşterisine bağlanır');

-- Geçersiz değerler
do $$ begin
  perform push_changes('payment', '[{"id":"80000000-0000-0000-0000-000000000009","sales_order_id":"70000000-0000-0000-0000-000000000001","customer_id":"20000000-0000-0000-0000-000000000001","amount":0}]');
  raise exception 'BAŞARISIZ: sıfır ödeme kabul edildi';
exception when check_violation then raise notice 'geçti: sıfır ödeme reddedilir';
end $$;
do $$ begin
  perform push_changes('sales_order', '[{"id":"70000000-0000-0000-0000-000000000009","customer_id":"20000000-0000-0000-0000-000000000001","payment_plan":"bedava"}]');
  raise exception 'BAŞARISIZ: geçersiz ödeme şekli kabul edildi';
exception when check_violation then raise notice 'geçti: geçersiz ödeme şekli reddedilir';
end $$;
do $$ begin
  delete from payment;
  raise exception 'BAŞARISIZ: ödeme silinebildi';
exception when insufficient_privilege then raise notice 'geçti: ödeme fiziksel silinemez';
end $$;

-- Şube 2 satışçısı görmez
select pg_temp.login('00000000-0000-0000-0000-00000000000b', 'satis@a.com');
select pg_temp.ok((select count(*) = 0 from sales_order) and (select count(*) = 0 from payment), 'başka şubenin siparişi ve ödemesi görünmez');

-- Muhasebe siparişi görür, ödeme ekler, sipariş yazamaz
select pg_temp.login('00000000-0000-0000-0000-00000000000d', 'muhasebe@a.com');
select pg_temp.ok((select count(*) = 1 from sales_order), 'muhasebe siparişi görür');
select pg_temp.ok((select (push_changes('payment', '[{"id":"80000000-0000-0000-0000-000000000002","sales_order_id":"70000000-0000-0000-0000-000000000001","customer_id":"20000000-0000-0000-0000-000000000001","amount":500.5,"method":"card"}]') -> 'applied') ? '80000000-0000-0000-0000-000000000002'), 'muhasebe ödeme ekler');
do $$ begin
  perform push_changes('sales_order', '[{"id":"70000000-0000-0000-0000-000000000002","customer_id":"20000000-0000-0000-0000-000000000001","title":"X"}]');
  raise exception 'BAŞARISIZ: muhasebe sipariş açabildi';
exception when insufficient_privilege then raise notice 'geçti: muhasebe sipariş açamaz';
end $$;

-- Atölye ve başka firma görmez
select pg_temp.login('00000000-0000-0000-0000-00000000000e', 'atolye@a.com');
select pg_temp.ok((select count(*) = 0 from sales_order) and (select count(*) = 0 from payment), 'atölye sipariş ve ödeme görmez');
select pg_temp.login('00000000-0000-0000-0000-0000000000b1', 'sahip@b.com');
select pg_temp.ok((select count(*) = 0 from payment), 'başka firma ödemeleri görmez');

reset role;
\echo 'SİPARİŞ VE ÖDEME TESTLERİ GEÇTİ'
