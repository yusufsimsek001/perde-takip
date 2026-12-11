-- H: Duvardan duvara ölçüsü (pencerenin bulunduğu duvarın bir yan duvardan diğerine eni, cm).
-- Eşitleme (push_changes) yazılabilir sütunları tablodan okuduğu için başka değişiklik gerekmez.
alter table window_measurement
  add column if not exists wall_to_wall numeric(7,2) check (wall_to_wall > 0);
