-- Abonelik: her firma kuruluşta 14 gün deneme alır; ödeme yapıldıkça paid_until ileri alınır.
-- Süre (deneme veya ödeme) bitince kayıtlar görülebilir ama yeni ölçü/müşteri yazılamaz.
-- paid_until yalnızca sunucu tarafından (ödeme sağlayıcısının bildirimi ya da yönetici) değiştirilir;
-- uygulamadaki kullanıcılar bu sütunlara yazamaz.

alter table company
  add column if not exists trial_ends_at timestamptz not null default now() + interval '14 days',
  add column if not exists paid_until timestamptz;

-- Kullanıcılar firmanın yalnızca adını ve ayarlarını değiştirebilir.
revoke update on company from authenticated;
grant update (name, settings) on company to authenticated;

-- Oturumdaki kullanıcının firmasının kullanım süresi devam ediyor mu?
create or replace function company_access_active() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select greatest(trial_ends_at, coalesce(paid_until, '-infinity'::timestamptz)) > now()
       from company where id = current_company_id()),
    false)
$$;

create or replace function can_write_measurements() returns boolean
language sql stable as $$
  select has_any_role(array['owner','sales','installer']::user_role[]) and company_access_active()
$$;

revoke execute on function company_access_active() from anon, public;
grant execute on function company_access_active() to authenticated;
