-- Perde Defteri – ilk şema
--
-- Firma (kiracı) → Şube → Kullanıcı (üyelik, roller)
-- Müşteri → Adres → Oda → Pencere (paneller ve katmanlar pencere satırında jsonb)
--
-- Güvenlik:
--   * Her satır company_id taşır; satır güvenliği (RLS) başka firmanın verisini göstermez.
--   * Müşteri zinciri ayrıca branch_id taşır: sahip ve muhasebe tüm şubeleri,
--     diğer roller yalnızca atandıkları şubeleri görür.
--   * Ölçü yazma: sahip, satış, usta. Muhasebe okur. Atölye müşteri verisi görmez.
--   * Kayıtlar silinmez, deleted_at ile gizlenir; her değişiklik audit_log'a yazılır.
--
-- Eşitleme:
--   * id'ler cihazda üretilir (çevrimdışı kayıt açılabilsin diye).
--   * updated_at sunucuda atanır ve "şu tarihten sonra değişenler" sorgusunun imlecidir.
--   * version her güncellemede artar. Cihaz, bildiği sürümle gönderir; sunucudaki sürüm
--     farklıysa kayıt ezilmez, sync_conflict tablosuna iki taraf da yazılır.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Firma, şube, üyelik, davet
-- ---------------------------------------------------------------------------

create type user_role as enum ('owner', 'sales', 'installer', 'accounting', 'workshop');

create table company (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table branch (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references company(id),
  name text not null check (length(trim(name)) > 0),
  address text,
  phone text,
  created_at timestamptz not null default now()
);
create index branch_company_idx on branch(company_id);

create table membership (
  user_id uuid not null references auth.users(id),
  company_id uuid not null references company(id),
  full_name text not null,
  email text,
  roles user_role[] not null check (cardinality(roles) > 0),
  branch_ids uuid[] not null default '{}',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (user_id, company_id)
);
-- MVP: bir kullanıcı tek firmaya üyedir.
create unique index membership_one_company on membership(user_id);

create table invitation (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references company(id),
  email text not null,
  full_name text not null,
  roles user_role[] not null check (cardinality(roles) > 0),
  branch_ids uuid[] not null default '{}',
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  accepted_by uuid references auth.users(id)
);
create unique index invitation_open_email on invitation(company_id, lower(email)) where accepted_at is null;

-- ---------------------------------------------------------------------------
-- Oturum yardımcıları (RLS içinde kullanılır)
-- ---------------------------------------------------------------------------

create or replace function current_company_id() returns uuid
language sql stable security definer set search_path = public as $$
  select company_id from membership where user_id = auth.uid() and active
$$;

create or replace function current_roles() returns user_role[]
language sql stable security definer set search_path = public as $$
  select coalesce((select roles from membership where user_id = auth.uid() and active), '{}')
$$;

create or replace function has_any_role(wanted user_role[]) returns boolean
language sql stable security definer set search_path = public as $$
  select current_roles() && wanted
$$;

-- Sahip ve muhasebe tüm şubeleri, diğerleri atandıkları şubeleri görür.
create or replace function can_see_branch(b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from membership m
    where m.user_id = auth.uid() and m.active
      and (m.roles && array['owner','accounting']::user_role[] or b = any(m.branch_ids))
  )
$$;

create or replace function can_read_customers() returns boolean
language sql stable as $$
  select has_any_role(array['owner','sales','installer','accounting']::user_role[])
$$;

create or replace function can_write_measurements() returns boolean
language sql stable as $$
  select has_any_role(array['owner','sales','installer']::user_role[])
$$;

-- ---------------------------------------------------------------------------
-- Müşteri → Adres → Oda → Pencere
-- ---------------------------------------------------------------------------

create table customer (
  id uuid primary key,
  company_id uuid not null references company(id) default current_company_id(),
  branch_id uuid not null references branch(id),
  name text not null,
  phones text[] not null default '{}',
  email text,
  note text,
  kvkk_consent jsonb, -- { at, textVersion, by }
  custom_fields jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  version int not null default 1
);
create index customer_company_updated_idx on customer(company_id, updated_at);
create index customer_phones_idx on customer using gin(phones);

create table address (
  id uuid primary key,
  company_id uuid not null references company(id) default current_company_id(),
  branch_id uuid references branch(id),
  customer_id uuid not null references customer(id),
  label text not null default 'Ev',
  text text not null default '',
  city text,
  district text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  version int not null default 1
);
create index address_company_updated_idx on address(company_id, updated_at);

create table room (
  id uuid primary key,
  company_id uuid not null references company(id) default current_company_id(),
  branch_id uuid references branch(id),
  address_id uuid not null references address(id),
  name text not null,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  version int not null default 1
);
create index room_company_updated_idx on room(company_id, updated_at);

create type window_type as enum ('normal', 'balcony_door', 'glass_balcony');
create type rod_situation as enum ('none_we_install', 'existing');
create type rod_kind as enum ('single', 'double', 'triple', 'iron', 'rail', 'motorized');
create type door_side as enum ('left', 'right');

create table window_measurement (
  id uuid primary key,
  company_id uuid not null references company(id) default current_company_id(),
  branch_id uuid references branch(id),
  room_id uuid not null references room(id),
  name text not null,
  sort_order int not null default 0,
  type window_type not null default 'normal',

  width numeric(7,2) check (width > 0),                               -- A
  height_left numeric(7,2) check (height_left > 0),                   -- B
  height_right numeric(7,2) check (height_right > 0),                 -- C
  cornice_gap_left numeric(7,2) check (cornice_gap_left > 0),         -- D: duvardan kartonpiyere yatay mesafe
  cornice_gap_right numeric(7,2) check (cornice_gap_right > 0),       -- E
  cornice_height_left numeric(7,2) check (cornice_height_left > 0),   -- F
  cornice_height_right numeric(7,2) check (cornice_height_right > 0), -- G

  door_side door_side,
  door_note text not null default '',
  -- [{ id, width, height, isOpening, note }] – açılış penceresi yalnızca işarettir, düşüm yok
  panels jsonb not null default '[]'::jsonb,
  -- { situation, kind, unsuitable, note }
  rod jsonb not null default '{}'::jsonb,
  -- { needed, type, quantity }
  bracket jsonb not null default '{}'::jsonb,
  -- [{ id, kind, pleatRatio, panelCount, note }]
  layers jsonb not null default '[]'::jsonb,
  note text not null default '',
  -- Fotoğraf dosyaları sonraki adımda depoya yüklenecek; şimdilik yalnızca üst bilgi.
  photos jsonb not null default '[]'::jsonb,

  measured_by text not null default '',
  measured_by_user uuid references auth.users(id) default auth.uid(),
  measured_at timestamptz,
  -- Siparişe dönen ölçü kilitlenir (sipariş modülüyle gelecek).
  locked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  version int not null default 1
);
create index window_company_updated_idx on window_measurement(company_id, updated_at);

-- Şube bilgisini üst kayıttan kopyala (RLS'nin tek sütuna bakabilmesi için).
create or replace function inherit_branch() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'address' then
    select branch_id into new.branch_id from customer where id = new.customer_id;
  elsif tg_table_name = 'room' then
    select branch_id into new.branch_id from address where id = new.address_id;
  elsif tg_table_name = 'window_measurement' then
    select branch_id into new.branch_id from room where id = new.room_id;
  end if;
  return new;
end $$;

create trigger address_branch before insert or update of customer_id on address
  for each row execute function inherit_branch();
create trigger room_branch before insert or update of address_id on room
  for each row execute function inherit_branch();
create trigger window_branch before insert or update of room_id on window_measurement
  for each row execute function inherit_branch();

-- Sunucu zamanı ve sürüm: istemci ne gönderirse göndersin sunucu belirler.
create or replace function touch_row() returns trigger
language plpgsql as $$
begin
  new.updated_at := clock_timestamp();
  if tg_op = 'INSERT' then
    new.version := 1;
    new.created_at := coalesce(new.created_at, now());
  else
    new.version := old.version + 1;
    new.created_at := old.created_at;
    new.company_id := old.company_id;
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Çakışmalar ve değişiklik geçmişi
-- ---------------------------------------------------------------------------

create table sync_conflict (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references company(id) default current_company_id(),
  table_name text not null,
  record_id uuid not null,
  server_row jsonb not null,
  client_row jsonb not null,
  client_base_version int,
  user_id uuid default auth.uid(),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users(id)
);

create table audit_log (
  id bigint generated always as identity primary key,
  company_id uuid not null references company(id),
  user_id uuid,
  at timestamptz not null default now(),
  table_name text not null,
  record_id uuid not null,
  old_row jsonb,
  new_row jsonb
);

create or replace function write_audit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into audit_log(company_id, user_id, table_name, record_id, old_row, new_row)
  values (
    new.company_id, auth.uid(), tg_table_name, new.id,
    case when tg_op = 'INSERT' then null else to_jsonb(old) end,
    to_jsonb(new)
  );
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table company enable row level security;
create policy company_read on company for select using (id = current_company_id());
create policy company_owner_update on company for update
  using (id = current_company_id() and has_any_role(array['owner']::user_role[]));

alter table branch enable row level security;
create policy branch_read on branch for select using (company_id = current_company_id());
create policy branch_owner_write on branch for insert
  with check (company_id = current_company_id() and has_any_role(array['owner']::user_role[]));
create policy branch_owner_update on branch for update
  using (company_id = current_company_id() and has_any_role(array['owner']::user_role[]));

alter table membership enable row level security;
create policy membership_read on membership for select using (company_id = current_company_id());
create policy membership_owner_update on membership for update
  using (company_id = current_company_id() and has_any_role(array['owner']::user_role[]))
  with check (company_id = current_company_id());

alter table invitation enable row level security;
create policy invitation_owner on invitation for all
  using (company_id = current_company_id() and has_any_role(array['owner']::user_role[]))
  with check (company_id = current_company_id() and has_any_role(array['owner']::user_role[]));

do $$
declare t text;
begin
  foreach t in array array['customer','address','room','window_measurement'] loop
    execute format('alter table %I enable row level security', t);
    execute format($p$create policy %I on %I for select using (
      company_id = current_company_id() and can_read_customers() and can_see_branch(branch_id))$p$,
      t || '_read', t);
    execute format($p$create policy %I on %I for insert with check (
      company_id = current_company_id() and can_write_measurements() and can_see_branch(branch_id))$p$,
      t || '_insert', t);
    execute format($p$create policy %I on %I for update using (
      company_id = current_company_id() and can_write_measurements() and can_see_branch(branch_id))
      with check (company_id = current_company_id() and can_see_branch(branch_id))$p$,
      t || '_update', t);
    -- Silme politikası yok: fiziksel silme yapılamaz.
    execute format('create trigger %I before insert or update on %I for each row execute function touch_row()',
      t || '_touch', t);
    execute format('create trigger %I after insert or update on %I for each row execute function write_audit()',
      t || '_audit', t);
  end loop;
end $$;

alter table sync_conflict enable row level security;
create policy conflict_read on sync_conflict for select using (
  company_id = current_company_id() and has_any_role(array['owner','sales']::user_role[]));
create policy conflict_insert on sync_conflict for insert with check (company_id = current_company_id());
create policy conflict_resolve on sync_conflict for update using (
  company_id = current_company_id() and has_any_role(array['owner','sales']::user_role[]));

alter table audit_log enable row level security;
create policy audit_read on audit_log for select using (
  company_id = current_company_id() and has_any_role(array['owner','accounting']::user_role[]));

-- ---------------------------------------------------------------------------
-- İşlemler (RPC)
-- ---------------------------------------------------------------------------

-- Yeni firma kaydı: firmayı, ilk şubeyi ve sahibin üyeliğini açar.
create or replace function create_company(p_company_name text, p_branch_name text, p_full_name text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_company uuid;
  v_branch uuid;
begin
  if auth.uid() is null then raise exception 'Giriş yapılmamış'; end if;
  if exists (select 1 from membership where user_id = auth.uid()) then
    raise exception 'Bu kullanıcı zaten bir firmaya üye';
  end if;
  insert into company(name) values (trim(p_company_name)) returning id into v_company;
  insert into branch(company_id, name) values (v_company, coalesce(nullif(trim(p_branch_name), ''), 'Merkez'))
    returning id into v_branch;
  insert into membership(user_id, company_id, full_name, email, roles, branch_ids)
  values (auth.uid(), v_company, trim(p_full_name), auth.jwt() ->> 'email', array['owner']::user_role[], array[v_branch]);
  return v_company;
end $$;

-- Davet kabulü: oturumdaki e-postaya açık bir davet varsa üyelik açar.
create or replace function accept_invitation() returns uuid
language plpgsql security definer set search_path = public as $$
declare
  inv invitation;
  v_email text := lower(auth.jwt() ->> 'email');
begin
  if auth.uid() is null or v_email is null then raise exception 'Giriş yapılmamış'; end if;
  if exists (select 1 from membership where user_id = auth.uid()) then
    return (select company_id from membership where user_id = auth.uid());
  end if;
  select * into inv from invitation
   where lower(email) = v_email and accepted_at is null
   order by created_at desc limit 1;
  if not found then return null; end if;
  insert into membership(user_id, company_id, full_name, email, roles, branch_ids)
  values (auth.uid(), inv.company_id, inv.full_name, v_email, inv.roles, inv.branch_ids);
  update invitation set accepted_at = now(), accepted_by = auth.uid() where id = inv.id;
  return inv.company_id;
end $$;

-- Eşitleme: cihazdan gelen satırları uygular.
-- Her satırda istemcinin bildiği sürüm "base_version" olarak gelir (yeni kayıtta null).
-- Sunucudaki sürüm farklıysa satır uygulanmaz, sync_conflict'e yazılır.
create or replace function push_changes(p_table text, p_rows jsonb) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare
  r jsonb;
  v_id uuid;
  v_base int;
  v_cur int;
  v_allowed text[];
  v_cols text;
  v_server jsonb;
  applied jsonb := '[]'::jsonb;
  conflicts jsonb := '[]'::jsonb;
begin
  if p_table not in ('customer', 'address', 'room', 'window_measurement') then
    raise exception 'Geçersiz tablo: %', p_table;
  end if;

  -- İstemcinin yazabileceği sütunlar. Sunucunun yönettikleri (company_id, created_at,
  -- updated_at, version...) hiçbir zaman istemciden alınmaz. branch_id yalnızca müşteride
  -- ve yalnızca ilk kayıtta alınır; alt kayıtlar şubeyi üst kayıttan devralır.
  select array_agg(column_name::text order by ordinal_position) into v_allowed
    from information_schema.columns
   where table_schema = 'public' and table_name = p_table
     and column_name not in ('id', 'company_id', 'branch_id', 'created_at', 'updated_at', 'version', 'measured_by_user');

  for r in select * from jsonb_array_elements(p_rows) loop
    v_id := (r ->> 'id')::uuid;
    v_base := (r ->> 'base_version')::int;
    v_cur := null;
    execute format('select version, to_jsonb(t) from %I t where id = $1', p_table)
      into v_cur, v_server using v_id;

    -- Yalnızca gönderilen alanlar yazılır; gönderilmeyenler varsayılanını/eski değerini korur.
    select string_agg(quote_ident(c), ', ') into v_cols from unnest(v_allowed) c where r ? c;

    if v_cur is null then
      if p_table = 'customer' then
        v_cols := concat_ws(', ', 'branch_id', v_cols);
      end if;
      execute format(
        'insert into %1$I (id%3$s) select $1%3$s from jsonb_populate_record(null::%1$I, $2)',
        p_table, null, case when v_cols is null then '' else ', ' || v_cols end) using v_id, r;
      applied := applied || to_jsonb(v_id);
    elsif v_base is distinct from v_cur then
      insert into sync_conflict(table_name, record_id, server_row, client_row, client_base_version)
      values (p_table, v_id, v_server, r, v_base);
      conflicts := conflicts || to_jsonb(v_id);
    elsif v_cols is not null then
      execute format(
        'update %1$I set (%2$s) = (select %2$s from jsonb_populate_record(null::%1$I, $2)) where id = $1',
        p_table, v_cols) using v_id, r;
      applied := applied || to_jsonb(v_id);
    else
      applied := applied || to_jsonb(v_id);
    end if;
  end loop;

  return jsonb_build_object('applied', applied, 'conflicts', conflicts);
end $$;

-- ---------------------------------------------------------------------------
-- Yetkiler (Supabase'te "authenticated" rolü)
-- ---------------------------------------------------------------------------

grant usage on schema public to authenticated;
grant select, insert, update on all tables in schema public to authenticated;
grant usage on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
revoke all on all tables in schema public from anon;
revoke execute on all functions in schema public from anon, public;
