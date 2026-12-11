import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { Card, Muted, SectionTitle } from '@/components/ui';
import { colors, space } from '@/theme';

/** Mağazaların istediği iletişim adresi. Boşsa iletişim satırı gösterilmez. */
const CONTACT_EMAIL = '';
const UPDATED = '11 Aralık 2026';

/**
 * Gizlilik politikası. Girişsiz açılır; App Store ve Google Play'e bu sayfanın web adresi verilir:
 * https://yusufsimsek001.github.io/perde-takip/gizlilik
 */
export default function PrivacyScreen() {
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.inner}>
      <Muted>Son güncelleme: {UPDATED}</Muted>
      <Section title="Kimler için">
        Perde Defteri, perde ve ev tekstili firmalarının müşteri, ölçü ve iş takibi için kullandığı bir iş uygulamasıdır.
        Uygulamayı firma ve çalışanları kullanır; firma, müşterilerine ait bilgilerin sorumlusudur.
      </Section>
      <Section title="Hangi bilgiler tutulur">
        {'• Hesap: e-posta adresi, ad soyad, firma ve şube bilgisi, rol.\n' +
          '• Firmanın girdiği iş kayıtları: müşteri adı, telefon, adres, oda ve pencere ölçüleri, notlar.\n' +
          '• Kim, neyi, ne zaman değiştirdi bilgisi (değişiklik geçmişi).\n' +
          '• Fotoğraflar şu an yalnızca çekildiği cihazda kalır, sunucuya gönderilmez.'}
      </Section>
      <Section title="Ne için kullanılır">
        Bilgiler yalnızca uygulamanın çalışması için, yani firmanın kendi ekibiyle ölçü ve iş kaydı paylaşabilmesi için
        kullanılır. Reklam yapılmaz, bilgiler satılmaz, üçüncü kişilerle paylaşılmaz.
      </Section>
      <Section title="Nerede saklanır">
        Veriler Supabase altyapısında, Avrupa Birliği (Frankfurt) bölgesindeki sunucularda saklanır. Bağlantılar
        şifrelidir. Her firma yalnızca kendi verisini görür; firma içinde de herkes yalnızca rolünün izin verdiğini
        görür.
      </Section>
      <Section title="Hesabı ve verileri silme">
        Uygulamada Ayarlar → “Hesabımı sil” ile hesabınızı kalıcı olarak silebilirsiniz. İşletme sahibi, firmada başka
        kimse kalmadığında hesabını silerse firmanın tüm kayıtları da silinir. Çalışanın hesabı silindiğinde aldığı
        ölçüler firmanın kaydı olduğu için firmada kalır.
      </Section>
      <Section title="Haklarınız">
        6698 sayılı Kişisel Verilerin Korunması Kanunu (KVKK) kapsamındaki haklarınız için önce kaydınızın bulunduğu
        firmaya, uygulamayla ilgili konular için bize başvurabilirsiniz.
        {CONTACT_EMAIL ? `\n\nİletişim: ${CONTACT_EMAIL}` : ''}
      </Section>
    </ScrollView>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <SectionTitle>{title}</SectionTitle>
      <Text style={styles.body}>{children}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  inner: { width: '100%', maxWidth: 760, alignSelf: 'center', padding: space.lg, gap: space.lg },
  body: { fontSize: 15, lineHeight: 22, color: colors.text },
});
