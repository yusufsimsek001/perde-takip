#!/usr/bin/env bash
# Şemayı boş bir yerel PostgreSQL veritabanına kurup güvenlik testlerini çalıştırır.
# Kullanım: PGDATABASE=perde_test supabase/tests/run.sh   (psql bağlantı ayarları ortamdan okunur)
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
db="${PGDATABASE:-perde_test}"
dropdb --if-exists "$db" && createdb "$db"
migrations=()
for f in "$here"/../migrations/*.sql; do migrations+=(-f "$f"); done
psql -q -v ON_ERROR_STOP=1 -d "$db" -f "$here/auth_stub.sql" "${migrations[@]}" -f "$here/rls_test.sql" -f "$here/supplier_order_test.sql" -f "$here/sales_order_test.sql" -f "$here/notification_test.sql"
