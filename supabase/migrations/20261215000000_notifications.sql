-- Uygulama içi bildirimler.
-- Tedarikçi siparişi "Yolda" (kargoya verildi) veya "Geldi" olunca firmanın işletme sahiplerine
-- bildirim yazılır. Değişikliği yapan kişiye bildirim gitmez. Bildirimi yalnızca alıcısı görür;
-- uygulama yalnızca "okundu" zamanını değiştirebilir.

create table if not exists notification (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references company(id) on delete cascade,
  recipient uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null default '',
  -- Uygulamada açılacak ekran, ör. /tedarik/<id>
  link text,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists notification_recipient_idx on notification(recipient, created_at desc);

alter table notification enable row level security;
drop policy if exists notification_read on notification;
create policy notification_read on notification for select using (recipient = auth.uid());
drop policy if exists notification_mark_read on notification;
create policy notification_mark_read on notification for update
  using (recipient = auth.uid()) with check (recipient = auth.uid());

revoke all on notification from anon, authenticated;
grant select on notification to authenticated;
grant update (read_at) on notification to authenticated;

-- Tedarikçi siparişi durumu değişince sahiplere bildirim.
create or replace function notify_supplier_order() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_customer text;
  v_title text;
  v_body text;
  v_kind text;
begin
  if new.deleted_at is not null then return new; end if;
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then return new; end if;
  if new.status not in ('shipped', 'arrived') then return new; end if;

  select name into v_customer from customer where id = new.customer_id;
  if new.status = 'shipped' then
    v_kind := 'supplier_order_shipped';
    v_title := coalesce(v_customer, 'Müşteri') || ' siparişi kargoya verildi';
    v_body := concat_ws(' · ',
      nullif(new.supplier, ''),
      nullif(new.items, ''),
      nullif(new.cargo_company, ''),
      case when new.tracking_no <> '' then 'takip no ' || new.tracking_no end,
      case when new.expected_at is not null then 'tahmini geliş ' || to_char(new.expected_at, 'DD.MM.YYYY') end);
  else
    v_kind := 'supplier_order_arrived';
    v_title := coalesce(v_customer, 'Müşteri') || ' siparişi geldi';
    v_body := concat_ws(' · ', nullif(new.supplier, ''), nullif(new.items, ''));
  end if;

  insert into notification(company_id, recipient, kind, title, body, link)
  select new.company_id, m.user_id, v_kind, v_title, v_body, '/tedarik/' || new.id
    from membership m
   where m.company_id = new.company_id
     and m.active
     and 'owner' = any(m.roles)
     and m.user_id is distinct from auth.uid();
  return new;
end $$;

drop trigger if exists supplier_order_notify on supplier_order;
create trigger supplier_order_notify after insert or update of status on supplier_order
  for each row execute function notify_supplier_order();

revoke execute on function notify_supplier_order() from anon, public, authenticated;
