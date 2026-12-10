# Perde Defteri

Perde, ev tekstili ve çeyiz mağazaları için müşteri, ölçü, teklif, sipariş, tedarik ve montaj takibi.
Tek kod tabanından web, tablet ve telefon (Expo / React Native + TypeScript).

## Durum

İlk adım: **ölçü ekranı** (müşteri → adres → oda → pencere).

- Pencere tipleri: normal, balkon kapısı (açılma yönü), cam balkon (panel panel; açılış penceresi işaretlenir, çizimde ve panelin altında not olarak görünür, ölçüden düşüm yapılmaz).
- Çizim üzerinde harfli ölçüler: A en, B/C yükseklik sol/sağ, D/E kartonpiyer aralığı sol/sağ (duvardan kartonpiyere yatay mesafe), F/G kartonpiyer yüksekliği sol/sağ.
- Korniş durumu (yok – biz takacağız / mevcut; tekli, ikili, üçlü, demir, ray, motorlu), aparat, katmanlar (tül, fon, stor, plise, zebra, jaluzi, güneşlik) ve pile oranı, not, fotoğraf.
- Ölçüyü alan kişi ve tarih otomatik yazılır. Eksik alan varsa pencere "Eksik" görünür; sol/sağ yükseklik farkı eşiği aşarsa "yamuk duvar" uyarısı çıkar.
- Veriler şimdilik cihazda saklanır (internetsiz çalışır). Sunucu (Supabase) bağlantısı sonraki adımda; şema `supabase/migrations` altında hazır.

## Klasörler

| Klasör | İçerik |
| --- | --- |
| `apps/uygulama` | Expo uygulaması (web + iOS + Android), ekranlar `src/app` altında |
| `packages/core` | Ölçü kuralları, veri modeli, cm ayrıştırma; testli, hem cihazda hem sunucuda kullanılacak |
| `supabase/migrations` | PostgreSQL şeması ve firma bazlı satır güvenliği (RLS) |

## Çalıştırma

```bash
npm install
npm run web        # tarayıcıda açar
npm start          # telefonda/tablette Expo Go ile QR kodu okutun
npm test           # ölçü kuralı testleri
npm run typecheck
```
