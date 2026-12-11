import { useState } from 'react';

import { Muted, Notice } from '@/components/ui';
import { isAccessExpired, useSession } from '@/store/session';

const DAY = 24 * 60 * 60 * 1000;
const fmt = (iso: string) =>
  new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });

/**
 * Firmanın deneme / abonelik durumu.
 * Mağaza kuralları gereği uygulamada fiyat, satın alma düğmesi ya da ödeme bağlantısı gösterilmez.
 *  compact: ana ekranda yalnızca süre bitmişse ya da 3 günden az kaldıysa görünür.
 */
export function SubscriptionNotice({ compact }: { compact?: boolean }) {
  const membership = useSession((s) => s.membership);
  const [now] = useState(() => Date.now());
  if (!membership?.accessUntil) return null;
  const until = membership.accessUntil;
  const isOwner = membership.roles.includes('owner');

  if (isAccessExpired(membership, now)) {
    return (
      <Notice tone="danger">
        {membership.onTrial ? 'Deneme süreniz' : 'Aboneliğiniz'} {fmt(until)} tarihinde sona erdi. Kayıtları
        görebilirsiniz; yeni müşteri ve ölçü girişi kapalı.
        {isOwner ? '' : ' İşletme sahibi aboneliği yenileyince giriş kendiliğinden açılır.'}
      </Notice>
    );
  }

  const daysLeft = Math.ceil((new Date(until).getTime() - now) / DAY);
  if (compact) {
    if (daysLeft > 3) return null;
    return (
      <Notice tone="warn">
        {membership.onTrial ? 'Deneme süresinin' : 'Aboneliğin'} bitmesine {daysLeft} gün kaldı ({fmt(until)}).
      </Notice>
    );
  }
  return (
    <Muted>
      {membership.onTrial ? 'Ücretsiz deneme' : 'Abonelik'}: {fmt(until)} tarihine kadar ({daysLeft} gün).
    </Muted>
  );
}
