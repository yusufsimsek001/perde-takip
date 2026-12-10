-- Perde Defteri – ilk şema: firma (kiracı), şube, kullanıcı ve ölçü zinciri
-- Müşteri → Adres → Oda → Pencere → (Panel, Katman, Fotoğraf)
--
-- Çok kiracılık: her tabloda company_id (dokümandaki firma_id) bulunur ve
-- satır güvenliği (RLS) kullanıcının yalnızca kendi firmasının satırlarını görmesini sağlar.
-- Silme yoktur: deleted_at ile gizlenir. Ölçüler cm, numeric(7,2).
--
-- Not: Bu dosya henüz bir Supabase projesine uygulanmadı; uygulama şu an veriyi cihazda tutuyor.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Firma, şube, üyelik
-- ---------------------------------------------------------------------------

create table company (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  settings jsonb not null default '{}'::jsonb, -- yamuk duvar eşiği, pile oranları, açılış düşümü...
  created_at timestamptz not null default now()
);

create table branch (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references company(id),
  name text not null,
  address text,
  phone text,
  created_at timestamptz not null default now()
);

create type user_role as enum ('owner', 'sales', 'installer', 'accounting', 'workshop');

create table membership (
  user_id uuid not null references auth.users(id),
  company_id uuid not null references company(id),
  full_name text not null,
  roles user_role[] not null default '{}',
  branch_ids uuid[] not null default '{}',
  active boolean not null default true,
  primary key (user_id, company_id)
);

-- Oturumdaki kullanıcının firması (tek firmaya üye varsayımı; çoklu firma geçişi sonra).
create or replace function current_company_id() returns uuid
language sql stable security definer set search_path = public as $$
  select company_id from membership where user_id = auth.uid() and active limit 1
$$;

-- ---------------------------------------------------------------------------
-- Müşteri → Adres → Oda
-- ---------------------------------------------------------------------------

create table customer (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references company(id) default current_company_id(),
  branch_id uuid references branch(id),
  name text not null,
  phones text[] not null default '{}',
  email text,
  note text,
  kvkk_consent_at timestamptz,
  kvkk_text_version text,
  kvkk_consent_by uuid references auth.users(id),
  custom_fields jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index customer_company_idx on customer(company_id);
create index customer_phones_idx on customer using gin(phones);

create table address (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references company(id) default current_company_id(),
  customer_id uuid not null references customer(id),
  label text not null default 'Ev',
  text text not null,
  city text,
  district text,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table room (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references company(id) default current_company_id(),
  address_id uuid not null references address(id),
  name text not null,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- ---------------------------------------------------------------------------
-- Pencere ve bağlı kayıtlar
-- ---------------------------------------------------------------------------

create type window_type as enum ('normal', 'balcony_door', 'glass_balcony');
create type rod_situation as enum ('none_we_install', 'existing');
create type rod_kind as enum ('single', 'double', 'triple', 'iron', 'rail', 'motorized');
create type door_side as enum ('left', 'right');

create table window_measurement (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references company(id) default current_company_id(),
  room_id uuid not null references room(id),
  name text not null,
  sort_order int not null default 0,
  type window_type not null default 'normal',

  width numeric(7,2),                 -- A
  height_left numeric(7,2),           -- B
  height_right numeric(7,2),          -- C
  cornice_gap_left numeric(7,2),      -- D: duvardan kartonpiyere yatay mesafe
  cornice_gap_right numeric(7,2),     -- E
  cornice_height_left numeric(7,2),   -- F
  cornice_height_right numeric(7,2),  -- G

  door_side door_side,
  door_note text not null default '',

  rod_situation rod_situation,
  rod_kind rod_kind,
  rod_unsuitable boolean not null default false,
  rod_note text not null default '',

  bracket_needed boolean,
  bracket_type text not null default '',
  bracket_quantity int,

  note text not null default '',
  measured_by uuid references auth.users(id),
  measured_at timestamptz,
  -- Siparişe dönen ölçü kilitlenir; düzeltme yeni sürüm olarak kaydedilir.
  version int not null default 1,
  locked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,

  constraint positive_dims check (
    coalesce(width, 1) > 0 and coalesce(height_left, 1) > 0 and coalesce(height_right, 1) > 0
    and coalesce(cornice_gap_left, 1) > 0 and coalesce(cornice_gap_right, 1) > 0
    and coalesce(cornice_height_left, 1) > 0 and coalesce(cornice_height_right, 1) > 0
  )
);

create table glass_panel (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references company(id) default current_company_id(),
  window_id uuid not null references window_measurement(id),
  sort_order int not null,
  width numeric(7,2),        -- girilen en; açılış düşümü hesapta uygulanır
  height numeric(7,2),
  is_opening boolean not null default false,
  note text not null default ''
);

create table layer (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references company(id) default current_company_id(),
  window_id uuid not null references window_measurement(id),
  kind text not null,        -- tul, fon, stor, plise, zebra, jaluzi, gunesik (firmaya göre genişler)
  pleat_ratio numeric(4,2),
  panel_count int,
  note text not null default '',
  sort_order int not null default 0
);

create table photo (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references company(id) default current_company_id(),
  customer_id uuid references customer(id),
  address_id uuid references address(id),
  room_id uuid references room(id),
  window_id uuid references window_measurement(id),
  storage_path text not null, -- company_id/... önekli
  kind text not null default 'measurement',
  taken_by uuid references auth.users(id),
  taken_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- ---------------------------------------------------------------------------
-- Değişiklik geçmişi
-- ---------------------------------------------------------------------------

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
    coalesce(new.company_id, old.company_id), auth.uid(), tg_table_name,
    coalesce(new.id, old.id),
    case when tg_op = 'INSERT' then null else to_jsonb(old) end,
    case when tg_op = 'DELETE' then null else to_jsonb(new) end
  );
  return coalesce(new, old);
end $$;

-- ---------------------------------------------------------------------------
-- Satır güvenliği: her tablo yalnızca kendi firmasının satırlarını gösterir
-- ---------------------------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array['branch','customer','address','room','window_measurement','glass_panel','layer','photo']
  loop
    execute format('alter table %I enable row level security', t);
    execute format(
      'create policy %I on %I for all using (company_id = current_company_id()) with check (company_id = current_company_id())',
      t || '_tenant', t);
  end loop;
  foreach t in array array['customer','address','room','window_measurement','glass_panel','layer']
  loop
    execute format(
      'create trigger %I after insert or update or delete on %I for each row execute function write_audit()',
      t || '_audit', t);
  end loop;
end $$;

alter table company enable row level security;
create policy company_self on company for select using (id = current_company_id());

alter table membership enable row level security;
create policy membership_same_company on membership for select using (company_id = current_company_id());

alter table audit_log enable row level security;
create policy audit_owner_accounting on audit_log for select using (
  company_id = current_company_id()
  and exists (
    select 1 from membership m
    where m.user_id = auth.uid() and m.company_id = audit_log.company_id
      and m.roles && array['owner','accounting']::user_role[]
  )
);
