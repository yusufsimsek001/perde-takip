#!/usr/bin/env bash
# Şemayı boş bir yerel PostgreSQL veritabanına kurup güvenlik testlerini çalıştırır.
# Kullanım: PGDATABASE=perde_test supabase/tests/run.sh   (psql bağlantı ayarları ortamdan okunur)
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
db="${PGDATABASE:-perde_test}"
dropdb --if-exists "$db" && createdb "$db"
psql -q -v ON_ERROR_STOP=1 -d "$db" -f "$here/auth_stub.sql" -f "$here/../migrations/20261210000000_init.sql" -f "$here/rls_test.sql"
