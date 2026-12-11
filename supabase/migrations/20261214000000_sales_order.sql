-- Müşteri siparişleri (satış) ve ödemeler.
-- Sipariş kalemleri ve fiyat hesabı siparişin "lines" sütununda (jsonb) tutulur:
--   [{ id, description, method (meter_pleat | m2 | meter | piece), width, height, pleat, quantity, unitPrice }]
-- Tutarlar TL ve KDV dahildir. Her ödeme ayrı satırdır (kapora işaretli olabilir); kalan = toplam - ödemeler.
--
-- Kurallar: siparişi sahip, satış, usta yazar; ödemeyi sahip, satış, muhasebe yazar; muhasebe siparişleri okur;
-- atölye görmez. Kullanım süresi bitmiş firmada yazma kapalıdır. Şube müşteriden gelir.

create table if not exists sales_order (
  id uuid primary key,
  company_id uuid not null references company(id) on delete cascade default current_company_id(),
  branch_id uuid references branch(id) on delete cascade,
  customer_id uuid not null references customer(id) on delete cascade,
  title text not null default '',
  order_date date,
  lines jsonb not null default '[]'::jsonb,
  discount numeric(12,2) check (discount >= 0),
  payment_plan text check (payment_plan in ('cash', 'card', 'installment')),
  due_date date,
  installments int check (installments > 0),
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  version int not null default 1
);
create index if not exists sales_order_company_updated_idx on sales_order(company_id, updated_at);
create index if not exists sales_order_customer_idx on sales_order(customer_id);

create table if not exists payment (
  id uuid primary key,
  company_id uuid not null references company(id) on delete cascade default current_company_id(),
  branch_id uuid references branch(id) on delete cascade,
  sales_order_id uuid not null references sales_order(id) on delete cascade,
  customer_id uuid not null references customer(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  method text not null default 'cash' check (method in ('cash', 'card', 'transfer')),
  paid_at date,
  is_deposit boolean not null default false,
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  version int not null default 1
);
create index if not exists payment_company_updated_idx on payment(company_id, updated_at);
create index if not exists payment_order_idx on payment(sales_order_id);

-- Ödeme yazabilenler: sahip, satış, muhasebe (kullanım süresi devam ediyorsa).
create or replace function can_write_payments() returns boolean
language sql stable as $$
  select has_any_role(array['owner','sales','accounting']::user_role[]) and company_access_active()
$$;
revoke execute on function can_write_payments() from anon, public;
grant execute on function can_write_payments() to authenticated;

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
  elsif tg_table_name in ('supplier_order', 'sales_order') then
    select branch_id into new.branch_id from customer where id = new.customer_id;
  elsif tg_table_name = 'payment' then
    -- Ödemenin müşterisi her zaman siparişin müşterisidir.
    select customer_id, branch_id into new.customer_id, new.branch_id from sales_order where id = new.sales_order_id;
  end if;
  return new;
end $$;

drop trigger if exists sales_order_branch on sales_order;
create trigger sales_order_branch before insert or update of customer_id on sales_order
  for each row execute function inherit_branch();
drop trigger if exists payment_branch on payment;
create trigger payment_branch before insert or update of sales_order_id, customer_id on payment
  for each row execute function inherit_branch();

do $$
declare t text;
begin
  foreach t in array array['sales_order', 'payment'] loop
    execute format('drop trigger if exists %I on %I', t || '_touch', t);
    execute format('create trigger %I before insert or update on %I for each row execute function touch_row()', t || '_touch', t);
    execute format('drop trigger if exists %I on %I', t || '_audit', t);
    execute format('create trigger %I after insert or update on %I for each row execute function write_audit()', t || '_audit', t);
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists %I on %I', t || '_read', t);
    execute format($p$create policy %I on %I for select using (
      company_id = current_company_id() and can_read_customers() and can_see_branch(branch_id))$p$, t || '_read', t);
  end loop;
end $$;

drop policy if exists sales_order_insert on sales_order;
create policy sales_order_insert on sales_order for insert with check (
  company_id = current_company_id() and can_write_measurements() and can_see_branch(branch_id));
drop policy if exists sales_order_update on sales_order;
create policy sales_order_update on sales_order for update using (
  company_id = current_company_id() and can_write_measurements() and can_see_branch(branch_id))
  with check (company_id = current_company_id() and can_see_branch(branch_id));

drop policy if exists payment_insert on payment;
create policy payment_insert on payment for insert with check (
  company_id = current_company_id() and can_write_payments() and can_see_branch(branch_id));
drop policy if exists payment_update on payment;
create policy payment_update on payment for update using (
  company_id = current_company_id() and can_write_payments() and can_see_branch(branch_id))
  with check (company_id = current_company_id() and can_see_branch(branch_id));
-- Silme politikası yok: fiziksel silme yapılamaz (deleted_at ile gizlenir).

grant select, insert, update on sales_order, payment to authenticated;
revoke all on sales_order, payment from anon;

-- Eşitleme işlemi yeni tabloları da kabul etsin (yalnızca tablo listesi değişti).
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
  if p_table not in ('customer', 'address', 'room', 'window_measurement', 'supplier_order', 'sales_order', 'payment') then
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
