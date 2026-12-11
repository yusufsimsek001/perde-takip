-- Tedarikçi siparişleri: mağazanın başka firmaya (tedarikçiye) verdiği siparişler ve durumları.
-- Her sipariş bir müşteriye bağlıdır; şube bilgisini müşteriden alır.
-- Görme/yazma kuralları ölçülerle aynıdır: sahip, satış, usta yazar; muhasebe okur; atölye görmez.

create table if not exists supplier_order (
  id uuid primary key,
  company_id uuid not null references company(id) on delete cascade default current_company_id(),
  branch_id uuid references branch(id) on delete cascade,
  customer_id uuid not null references customer(id) on delete cascade,
  supplier text not null default '',
  items text not null default '',
  status text not null default 'ordered'
    check (status in ('ordered', 'in_production', 'shipped', 'arrived')),
  ordered_at date,
  expected_at date,
  arrived_at date,
  cargo_company text not null default '',
  tracking_no text not null default '',
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  version int not null default 1
);
create index if not exists supplier_order_company_updated_idx on supplier_order(company_id, updated_at);
create index if not exists supplier_order_customer_idx on supplier_order(customer_id);

-- Şube bilgisini müşteriden kopyala.
create or replace function inherit_branch() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'address' then
    select branch_id into new.branch_id from customer where id = new.customer_id;
  elsif tg_table_name = 'room' then
    select branch_id into new.branch_id from address where id = new.address_id;
  elsif tg_table_name = 'window_measurement' then
    select branch_id into new.branch_id from room where id = new.room_id;
  elsif tg_table_name = 'supplier_order' then
    select branch_id into new.branch_id from customer where id = new.customer_id;
  end if;
  return new;
end $$;

drop trigger if exists supplier_order_branch on supplier_order;
create trigger supplier_order_branch before insert or update of customer_id on supplier_order
  for each row execute function inherit_branch();
drop trigger if exists supplier_order_touch on supplier_order;
create trigger supplier_order_touch before insert or update on supplier_order
  for each row execute function touch_row();
drop trigger if exists supplier_order_audit on supplier_order;
create trigger supplier_order_audit after insert or update on supplier_order
  for each row execute function write_audit();

alter table supplier_order enable row level security;
drop policy if exists supplier_order_read on supplier_order;
create policy supplier_order_read on supplier_order for select using (
  company_id = current_company_id() and can_read_customers() and can_see_branch(branch_id));
drop policy if exists supplier_order_insert on supplier_order;
create policy supplier_order_insert on supplier_order for insert with check (
  company_id = current_company_id() and can_write_measurements() and can_see_branch(branch_id));
drop policy if exists supplier_order_update on supplier_order;
create policy supplier_order_update on supplier_order for update using (
  company_id = current_company_id() and can_write_measurements() and can_see_branch(branch_id))
  with check (company_id = current_company_id() and can_see_branch(branch_id));
-- Silme politikası yok: fiziksel silme yapılamaz (deleted_at ile gizlenir).

grant select, insert, update on supplier_order to authenticated;
revoke all on supplier_order from anon;

-- Eşitleme işlemi yeni tabloyu da kabul etsin (yalnızca tablo listesi değişti).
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
  if p_table not in ('customer', 'address', 'room', 'window_measurement', 'supplier_order') then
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
