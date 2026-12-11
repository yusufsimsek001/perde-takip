# Play Store ve App Store'a yükleme

Uygulama Expo ile yazıldığı için aynı koddan Android ve iPhone sürümü çıkar. Dosyaları Expo'nun bulut
hizmeti (EAS) hazırlar; bilgisayara Android Studio veya Xcode kurmak gerekmez.

## Bir kerelik hesaplar (işletme sahibi açar)

| Hesap | Nereden | Ücret |
| --- | --- | --- |
| Google Play geliştirici | play.google.com/console | 25 $ bir kez |
| Apple Developer Program | developer.apple.com/programs | 99 $ / yıl |
| Expo | expo.dev | ücretsiz |

Google Play: yeni **kişisel** hesaplarda uygulama herkese açılmadan önce en az **12 kişinin 14 gün boyunca**
"kapalı test"te uygulamayı kullanması şarttır. Şirket (kuruluş) hesabında bu şart yok ama D-U-N-S numarası istenir.

## Uygulama bilgileri

- Uygulama kimliği (iki mağazada da): `com.perdedefteri.app` — ilk yüklemeden sonra değiştirilemez.
- Gizlilik politikası adresi: https://yusufsimsek001.github.io/perde-takip/gizlilik
- Hesap silme: Ayarlar → "Hesabımı sil" (iki mağaza da şart koşar). Sunucuda
  `supabase/migrations/20261212000000_delete_account.sql` çalıştırılmış olmalı.
- Apple incelemesi için bir **deneme hesabı** (e-posta + şifre, içinde örnek firma) hazırlayıp inceleme notuna yazın.

## Derleme ve gönderme

```bash
cd apps/uygulama
npx eas-cli@latest login
npx eas-cli@latest init                                  # projeyi Expo hesabına bağlar (bir kez)
npx eas-cli@latest build --platform android --profile preview   # telefona doğrudan kurulacak deneme APK'sı
npx eas-cli@latest build --platform all --profile production    # mağaza dosyaları
npx eas-cli@latest submit --platform ios                 # App Store Connect'e gönderir
npx eas-cli@latest submit --platform android             # Play Console'a gönderir (ilk yükleme elle yapılır)
```

Google Play'e ilk sürüm Play Console'dan elle yüklenir (`.aab` dosyası EAS sayfasından indirilir); sonrakiler
`submit` ile gider.

## Abonelik ve mağaza kuralı

Uygulama içinde satın alma düğmesi, fiyat ya da ödeme sayfasına bağlantı **olmaz**. Firma aboneliği web
sitesinden ödenir. Apple bunu, firmaların kendi çalışanları için aldığı hizmetlerde kabul eder
(App Review Guidelines 3.1.3(c) "Enterprise Services"); Google Play de yalnızca kullanım sunan (içeride satış
yapmayan) uygulamaları kabul eder.

## Abonelik (firma başı sabit aylık ücret)

- Firma kurulduğu an **14 gün ücretsiz deneme** başlar (`company.trial_ends_at`).
- Ödeme alındıkça `company.paid_until` ileri alınır. Kullanım, bu iki tarihten hangisi daha geçse o ana kadar sürer.
- Süre bitince firmadaki herkes kayıtları görmeye devam eder; yeni müşteri ve ölçü girişi kapanır
  (hem uygulamada hem veritabanında). Veriler silinmez.
- Kullanıcılar bu tarihleri değiştiremez; yalnızca sunucu (ödeme bildirimi ya da siz) değiştirir.

Web'den ödeme (iyzico) bağlanana kadar ödemeyi elle işlemek için Supabase → SQL Editor:

```sql
-- Firmaları ve sürelerini gör
select name, trial_ends_at, paid_until from company order by created_at;
-- Bir firmaya 1 ay ekle (süresi bitmişse bugünden, bitmemişse kaldığı yerden)
update company
   set paid_until = greatest(coalesce(paid_until, now()), trial_ends_at, now()) + interval '1 month'
 where name = 'Firma Adı';
```
