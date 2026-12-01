import { router } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { showDialog } from '@/components/Dialog';
import { Icon } from '@/components/Icon';
import { toast } from '@/components/Toast';
import { AppText, Button, Card, EmptyState } from '@/components/ui';
import { formatTime } from '@/lib/format';
import {
  createSession,
  deleteSession,
  flushNow,
  leaveSession,
  openSession,
  personalLink,
  retryLoad,
  session,
  useSync,
} from '@/lib/webSession';
import { useStore } from '@/store/useStore';
import { radius, space, useTheme } from '@/theme';

const WARNING =
  'Bu link bir şifre gibidir: linki bilen herkes verilerini görebilir ve değiştirebilir. Kimseyle paylaşma ve güvenli bir yere kaydet; kaybedersen verilere ulaşılamaz.';

/** Şu anki verileri, sunucuya gönderilecek biçimde (zustand persist biçimi) döndürür. Fiyat önbelleği hariç. */
function currentSnapshot(): Record<string, unknown> {
  const s = useStore.getState();
  return {
    state: { transactions: s.transactions, settings: s.settings, transfers: s.transfers, trades: s.trades },
    version: 1,
  };
}

async function createAndOpen(setBusy: (b: boolean) => void) {
  setBusy(true);
  try {
    const token = await createSession(currentSnapshot());
    openSession(token);
  } catch (e) {
    setBusy(false);
    showDialog('Link oluşturulamadı', e instanceof Error ? e.message : 'Bir sorun oluştu.');
  }
}

// ------------------------------------------------------------------ kapı

/**
 * Kişisel linkte veriler yüklenemezse boş uygulama yerine açıklayıcı ekran gösterir
 * (boş verinin sunucudakinin üstüne yazılması zaten engellidir). Çakışmada bildirim verir.
 */
export function SessionGate({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  const status = useSync((s) => s.status);
  const conflicts = useSync((s) => s.conflicts);
  const seen = useRef(0);

  useEffect(() => {
    if (conflicts > seen.current) {
      seen.current = conflicts;
      toast.show({ title: 'Veriler güncellendi', message: 'Başka bir cihazdaki değişiklikler yüklendi.' });
    }
  }, [conflicts]);

  if (session.mode !== 'remote' || (status !== 'notfound' && status !== 'error')) return <>{children}</>;

  return (
    <SafeAreaView style={[styles.gate, { backgroundColor: c.bg }]}>
      <View style={styles.gateInner}>
        {status === 'notfound' ? (
          <EmptyState
            icon="info"
            title="Bu link geçersiz"
            subtitle="Link yanlış yazılmış ya da veriler silinmiş olabilir. Ana sayfadan yeni bir oturum başlatabilirsin."
          />
        ) : (
          <EmptyState
            icon="info"
            title="Veriler yüklenemedi"
            subtitle="Sunucuya ulaşılamadı. Verilerin güvende; bağlantın düzelince tekrar dene."
          />
        )}
        <View style={{ gap: space.sm }}>
          {status === 'error' ? <Button label="Tekrar dene" onPress={retryLoad} /> : null}
          <Button label="Ana sayfaya git" variant="secondary" onPress={leaveSession} />
        </View>
      </View>
    </SafeAreaView>
  );
}

// ------------------------------------------------------------------ Özet şeridi

/** Web'de Özet ekranının üstünde: geçici oturum uyarısı ya da kişisel link kayıt durumu. */
export function SessionBanner() {
  const { c } = useTheme();
  const status = useSync((s) => s.status);
  const savedAt = useSync((s) => s.savedAt);
  const [busy, setBusy] = useState(false);

  if (Platform.OS !== 'web') return null;

  if (session.mode === 'temp') {
    return (
      <Card style={{ gap: space.md }}>
        <View style={styles.row}>
          <View style={[styles.iconWrap, { backgroundColor: c.wantSoft }]}>
            <Icon name="info" size={18} color={c.want} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="bodyMedium">Geçici oturum</AppText>
            <AppText variant="caption" tone="secondary">
              Bu sekmeyi kapattığında verilerin silinir. Saklamak için sana özel bir link oluştur.
            </AppText>
          </View>
        </View>
        <Button
          label={busy ? 'Oluşturuluyor…' : 'Kişisel link oluştur'}
          size="md"
          variant="positive"
          disabled={busy}
          onPress={() => void createAndOpen(setBusy)}
        />
      </Card>
    );
  }

  const label =
    status === 'saving'
      ? 'Kaydediliyor…'
      : status === 'offline'
        ? 'Bağlantı yok, tekrar denenecek'
        : savedAt
          ? `Kaydedildi ${formatTime(savedAt)}`
          : 'Bağlı';
  const color = status === 'offline' ? c.warning : c.positive;

  return (
    <Pressable onPress={() => router.push('/settings')} accessibilityRole="button" accessibilityLabel="Kişisel link ayarları">
      {({ pressed }) => (
        <View style={[styles.pill, { backgroundColor: c.surface, borderColor: c.border, opacity: pressed ? 0.7 : 1 }]}>
          <View style={[styles.dot, { backgroundColor: color }]} />
          <AppText variant="caption" tone="secondary">
            Kişisel link · {label}
          </AppText>
        </View>
      )}
    </Pressable>
  );
}

// ------------------------------------------------------------------ Ayarlar kartı

/** Ayarlar ekranında kişisel link yönetimi (yalnız web). */
export function SessionSettingsCard() {
  const { c } = useTheme();
  const status = useSync((s) => s.status);
  const savedAt = useSync((s) => s.savedAt);
  const [busy, setBusy] = useState(false);

  if (Platform.OS !== 'web') return null;

  if (session.mode === 'temp' || !session.token) {
    return (
      <Card style={{ gap: space.md }}>
        <AppText variant="headline">Kişisel link</AppText>
        <AppText variant="body" tone="secondary">
          Şu an geçici bir oturumdasın; sekmeyi kapatınca veriler silinir. Kişisel link oluşturursan verilerin sunucuda
          saklanır ve linki açtığın her cihazda aynen görünür. Mevcut kayıtların linke taşınır.
        </AppText>
        <AppText variant="caption" tone="tertiary">
          {WARNING}
        </AppText>
        <Button
          label={busy ? 'Oluşturuluyor…' : 'Kişisel link oluştur'}
          variant="positive"
          disabled={busy}
          onPress={() => void createAndOpen(setBusy)}
        />
      </Card>
    );
  }

  const token = session.token;
  const link = personalLink(token);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      toast.show({ title: 'Link kopyalandı', tone: 'positive' });
    } catch {
      showDialog('Kopyalanamadı', 'Tarayıcın izin vermedi. Linki seçip elle kopyalayabilirsin.');
    }
  }

  function leave() {
    showDialog(
      'Linkten çık',
      'Bu sekme ana sayfaya döner. Verilerin sunucuda kalır; linki tekrar açınca aynen görürsün.',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Çık',
          onPress: () => {
            void flushNow().finally(leaveSession);
          },
        },
      ],
    );
  }

  function destroy() {
    showDialog('Linki ve verileri sil', 'Bu link ve sunucudaki tüm verilerin kalıcı olarak silinir. Geri alınamaz.', [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Devam et',
        style: 'destructive',
        onPress: () =>
          showDialog('Emin misin?', 'Link artık açılmayacak ve verilere hiçbir şekilde ulaşılamayacak.', [
            { text: 'Vazgeç', style: 'cancel' },
            {
              text: 'Kalıcı olarak sil',
              style: 'destructive',
              onPress: () => {
                deleteSession(token)
                  .then(leaveSession)
                  .catch((e: unknown) => showDialog('Silinemedi', e instanceof Error ? e.message : 'Bir sorun oluştu.'));
              },
            },
          ]),
      },
    ]);
  }

  return (
    <Card style={{ gap: space.md }}>
      <View style={styles.rowBetween}>
        <AppText variant="headline">Kişisel link</AppText>
        <AppText variant="caption" color={status === 'offline' ? c.warning : c.positive}>
          {status === 'saving'
            ? 'Kaydediliyor…'
            : status === 'offline'
              ? 'Bağlantı yok'
              : savedAt
                ? `Kaydedildi ${formatTime(savedAt)}`
                : 'Bağlı'}
        </AppText>
      </View>
      <View style={[styles.linkBox, { backgroundColor: c.surfaceAlt }]}>
        <AppText variant="callout" selectable numberOfLines={2}>
          {link}
        </AppText>
      </View>
      <AppText variant="caption" tone="tertiary">
        {WARNING}
      </AppText>
      <Button label="Linki kopyala" icon="export" size="md" onPress={() => void copy()} />
      <Button label="Bu sekmede linkten çık" size="md" variant="secondary" onPress={leave} />
      <Button label="Linki ve verileri kalıcı sil" size="md" variant="danger" icon="trash" onPress={destroy} />
    </Card>
  );
}

const styles = StyleSheet.create({
  gate: { flex: 1, justifyContent: 'center' },
  gateInner: { width: '100%', maxWidth: 420, alignSelf: 'center', padding: space.lg, gap: space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  iconWrap: { width: 36, height: 36, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  linkBox: { borderRadius: radius.md, padding: space.md },
});
