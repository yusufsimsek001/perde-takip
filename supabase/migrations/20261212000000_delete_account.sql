-- Hesabı silme (App Store ve Google Play, uygulamada hesap açılabiliyorsa uygulamadan silinebilmesini şart koşar).
--
-- * Çalışan (sahip olmayan) kullanıcı: üyeliği ve giriş hesabı silinir; aldığı ölçüler firmada kalır.
-- * İşletme sahibi, firmada başka etkin kişi yoksa: firmanın TÜM verileri ve hesabı silinir.
-- * İşletme sahibi, firmada başka etkin kişi varsa ve başka sahip yoksa: silinmez, önce ekibi
--   pasifleştirmesi ya da başka birine sahip rolü vermesi istenir (firma sahipsiz kalmasın diye).
create or replace function delete_my_account() returns text
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  m membership;
  v_others int;
  v_other_owners int;
begin
  if v_uid is null then raise exception 'Giriş yapılmamış'; end if;

  select * into m from membership where user_id = v_uid;

  if found and 'owner' = any(m.roles) then
    select count(*) filter (where active),
           count(*) filter (where active and 'owner' = any(roles))
      into v_others, v_other_owners
      from membership where company_id = m.company_id and user_id <> v_uid;

    if v_others > 0 and v_other_owners = 0 then
      raise exception 'Firmada başka kişiler var. Önce Ekip ekranından onları pasifleştirin ya da birine "İşletme sahibi" rolü verin.';
    end if;

    if v_others = 0 then
      -- Firmanın tamamını sil (çocuktan ebeveyne).
      delete from sync_conflict where company_id = m.company_id;
      delete from window_measurement where company_id = m.company_id;
      delete from room where company_id = m.company_id;
      delete from address where company_id = m.company_id;
      delete from customer where company_id = m.company_id;
      delete from audit_log where company_id = m.company_id;
      delete from invitation where company_id = m.company_id;
      delete from membership where company_id = m.company_id;
      delete from branch where company_id = m.company_id;
      delete from company where id = m.company_id;
    end if;
  end if;

  -- Kalan kayıtlarda kullanıcıya bağlantıyı kopar (kayıtlar firmada kalır).
  update invitation set created_by = null where created_by = v_uid;
  update invitation set accepted_by = null where accepted_by = v_uid;
  update sync_conflict set resolved_by = null where resolved_by = v_uid;
  -- Ölçüyü alan kişinin adı (measured_by) kayıtta kalır, yalnızca hesap bağlantısı kalkar.
  update window_measurement set measured_by_user = null where measured_by_user = v_uid;
  delete from membership where user_id = v_uid;

  delete from auth.users where id = v_uid;
  return 'silindi';
end $$;

revoke execute on function delete_my_account() from anon, public;
grant execute on function delete_my_account() to authenticated;
