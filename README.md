# Perde Defteri

Perde, ev tekstili ve çeyiz mağazaları için müşteri, ölçü, teklif, sipariş, tedarik ve montaj takibi.
Tek kod tabanından web, tablet ve telefon (Expo / React Native + TypeScript).

## Durum

**Ölçü ekranı** (müşteri → adres → oda → pencere):

- Pencere tipleri: normal, balkon kapısı (açılma yönü), cam balkon (panel panel; açılış penceresi işaretlenir, ölçüden düşüm yapılmaz).
- Çizim üzerinde harfli ölçüler: A en, B/C yükseklik sol/sağ, D/E kartonpiyer aralığı sol/sağ (duvardan kartonpiyere yatay mesafe), F/G kartonpiyer yüksekliği sol/sağ, H duvardan duvara (pencere duvarının bir yan duvardan diğerine eni; cam balkonda isteğe bağlı).
- Korniş durumu, aparat, katmanlar ve pile oranı, not, fotoğraf; ölçüyü alan kişi ve tarih otomatik. Eksik alan ve yamuk duvar uyarısı.

**Müşteri siparişleri, fiyat ve ödeme:**

- Müşteri sayfasında "Siparişler": her siparişin toplamı, kaporası, ödenen ve kalan tutarı; birden çok siparişte müşterinin toplam kalan borcu.
- Kalemler hızlı düğmelerle eklenir (Tül, Fon, Stor, Zebra, Plise, Jaluzi, Halı, Korniş, Aksesuar, Montaj). Fiyatlama şekli: metre × pile, metrekare, metre, adet. Satıcı miktarı elle girer; en × pile veya en × boy yazılırsa miktar hesaplanır. Tutar = miktar × birim fiyat (TL, KDV dahil); siparişte indirim.
- Ödeme şekli: peşin, kredi kartı, vadeli (taksit sayısı, vade tarihi; vade geçince uyarı). Alınan her ödeme ayrı yazılır (nakit, kart, havale/EFT; kapora işareti); kalan otomatik hesaplanır.
- Siparişi sahip, satış, usta; ödemeyi sahip, satış, muhasebe yazar.

**Tedarikçi siparişleri** (başka firmaya verilen siparişler):

- Müşteri sayfasında "Tedarikçi siparişleri" bölümü: tedarikçi, ne sipariş edildi, sipariş / tahmini geliş / geliş tarihi, kargo firması, takip no, not.
- Durum: Sipariş verildi → Üretimde → Yolda → Geldi; listede tek dokunuşla bir sonraki duruma geçer.
- Takip numarası girilen siparişte "Kargo nerede?" bağlantısı kargonun takip sayfasını açar (17TRACK, kargo firmasını numaradan tanır).
- Biri siparişi "Yolda" (kargoya verildi) veya "Geldi" yapınca işletme sahiplerine uygulama içi bildirim gider (ana sayfadaki zil). Telefon bildirimi mağaza sürümüyle gelecek.
- Ana sayfadaki "Tedarikçi siparişleri" ekranı tüm müşterilerin siparişlerini gösterir: bekleyenler, gecikenler (tahmini tarih geçmiş), bu hafta gelecekler, gelenler; tedarikçi, müşteri, ürün veya takip no ile arama.

**Sunucu, giriş ve eşitleme:**

- E-posta + şifre ile giriş. İlk kullanıcı firmayı kurar ve işletme sahibi olur; şube ekler, ekibi e-postayla davet eder.
- Roller: işletme sahibi, satış, usta/montaj, muhasebe, atölye. Sahip ve muhasebe tüm şubeleri, diğerleri kendi şubelerini görür; muhasebe ölçüyü yalnızca okur, atölye müşteri verisi görmez. Kurallar veritabanında (RLS) uygulanır.
- Veriler önce cihaza yazılır, internet varken arka planda eşitlenir. Aynı pencere iki kişi tarafından farklı sürümler üzerinden değiştirilirse hiçbiri ezilmez; "Çakışan ölçüler" ekranında sahip/satış karar verir.
- Fotoğraflar şimdilik yalnızca çekildiği cihazda; sunucuya yükleme sonraki adım.
- `EXPO_PUBLIC_LOCAL_ONLY=1` ile yerel modda çalışır (giriş yok, veri yalnızca cihazda).

## Sunucu kurulumu (Supabase, ücretsiz plan)

1. [supabase.com](https://supabase.com) üzerinde proje açın (bölge: Frankfurt / eu-central-1).
2. **SQL Editor**'de `supabase/migrations/` klasöründeki dosyaları ad sırasıyla çalıştırın
   (ya da Supabase CLI ile: `npx supabase link` → `npx supabase db push`).
3. **Authentication → Providers → Email** açık olsun. Pilotta e-posta onayını kapatmak isterseniz "Confirm email" seçeneğini kapatın.
4. **Project Settings → API** sayfasındaki adres ve publishable anahtarı `apps/uygulama/src/server/config.ts`
   dosyasına yazın (ya da `apps/uygulama/.env` ile ezin). Gizli anahtar asla depoya girmez.

Canlı proje: `gzkohoqpszrfmhmiqnbt` (Frankfurt). Sunucusuz denemek için `EXPO_PUBLIC_LOCAL_ONLY=1 npm run web`.

Uygulamadaki sunucuya özel kodun tamamı `apps/uygulama/src/server/supabase.ts` dosyasındadır; başka bir
sağlayıcıya veya kendi sunucumuza geçişte yalnızca bu dosya ve `auth` fonksiyonlarının karşılığı değişir.

## Web adresi

`main` dalına her birleştirmede web sürümü otomatik derlenip GitHub Pages'e konur:
**https://yusufsimsek001.github.io/perde-takip/** (`.github/workflows/pages.yml`).
Supabase → Authentication → URL Configuration → **Site URL** bu adres olmalı (e-posta bağlantıları buraya döner).

## Mağaza (Play Store / App Store)

Hesaplar, uygulama kimliği ve derleme adımları: [docs/magaza.md](docs/magaza.md).

## Klasörler

| Klasör | İçerik |
| --- | --- |
| `apps/uygulama` | Expo uygulaması (web + iOS + Android), ekranlar `src/app` altında |
| `packages/core` | Ölçü kuralları, veri modeli, cm ayrıştırma; testli, hem cihazda hem sunucuda kullanılacak |
| `supabase/migrations` | PostgreSQL şeması, firma/şube bazlı satır güvenliği (RLS), eşitleme işlemleri |
| `supabase/tests` | Veritabanı güvenlik testleri (rol, şube ve firma ayrımı) |

## Çalıştırma

```bash
npm install
npm run web        # tarayıcıda açar
npm start          # telefonda/tablette Expo Go ile QR kodu okutun
npm test           # ölçü ve eşitleme kuralı testleri
supabase/tests/run.sh  # veritabanı güvenlik testleri (yerel PostgreSQL gerekir)
npm run typecheck
```
