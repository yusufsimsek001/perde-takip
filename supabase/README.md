# Sunucu (Supabase / PostgreSQL)

- `migrations/` – veritabanı şeması, firma/şube bazlı satır güvenliği (RLS), eşitleme işlemleri.
- `tests/` – güvenlik testleri. Herhangi bir PostgreSQL 15+ üzerinde çalışır:
  `PGDATABASE=perde_test supabase/tests/run.sh`
- `config.jsonc` – Supabase CLI ile yerel geliştirme ayarları (`npx supabase start`).

Şema standart PostgreSQL'dir. Supabase'e özgü olan yalnızca `auth.users`, `auth.uid()` ve `auth.jwt()`
kullanımıdır; kendi sunucumuza taşınırken bunların karşılığı verilir (bkz. `tests/auth_stub.sql`).
