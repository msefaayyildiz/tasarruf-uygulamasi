import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AmountInput } from '@/components/AmountInput';
import { showDialog } from '@/components/Dialog';
import { Icon, type IconName } from '@/components/Icon';
import { toast } from '@/components/Toast';
import { AppText, Button, Card, Divider, EmptyState, IconButton } from '@/components/ui';
import { amountToInput, formatDate, formatTime, formatTL, parseAmount } from '@/lib/format';
import { mainBalance, priceAt } from '@/lib/portfolio';
import type { InvestTransfer, Trade } from '@/lib/types';
import { useStore } from '@/store/useStore';
import { fonts, space, type as typeScale, useTheme } from '@/theme';

/**
 * Yatırım kaydını düzeltme: /invest/edit?kind=trade|transfer&id=...
 * Kayıt silinemez; yalnız tutar (aktarım) ya da lot/fiyat (alım-satım) düzeltilir.
 * Tarih, yön ve hisse değişmez. Kurallar store'da denetlenir.
 */
export default function EditInvestRecordScreen() {
  const { kind, id } = useLocalSearchParams<{ kind: string; id: string }>();
  const transfer = useStore((s) => (kind === 'transfer' ? s.transfers.find((x) => x.id === id) : undefined));
  const trade = useStore((s) => (kind === 'trade' ? s.trades.find((t) => t.id === id) : undefined));

  if (transfer) return <TransferEditor key={transfer.id} transfer={transfer} />;
  if (trade) return <TradeEditor key={trade.id} trade={trade} />;
  return <Missing />;
}

function Shell({
  title,
  children,
  onSave,
  canSave,
}: {
  title: string;
  children: ReactNode;
  onSave: () => void;
  canSave: boolean;
}) {
  const { c } = useTheme();
  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.topBar}>
          <IconButton icon="close" tone="plain" accessibilityLabel="Kapat" onPress={() => router.back()} />
          <AppText variant="headline">{title}</AppText>
          <View style={{ width: 40 }} />
        </View>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {children}
          <View style={styles.note}>
            <Icon name="info" size={14} color={c.textTertiary} />
            <AppText variant="caption" tone="tertiary" style={{ flex: 1 }}>
              Kayıtlar silinemez, yalnızca düzeltilebilir. Tarih ve işlem türü değişmez. Düzeltme sonraki işlemlerle
              çelişirse kaydedilmez.
            </AppText>
          </View>
        </ScrollView>
        <View style={[styles.footer, { borderTopColor: c.border, backgroundColor: c.bg }]}>
          <Button label="Düzeltmeyi kaydet" onPress={onSave} disabled={!canSave} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function InfoRow({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  const { c } = useTheme();
  return (
    <View style={styles.row}>
      <Icon name={icon} size={18} color={c.textTertiary} />
      <AppText variant="body" tone="secondary" style={{ flex: 1 }}>
        {label}
      </AppText>
      <AppText variant="bodyMedium" numeric>
        {value}
      </AppText>
    </View>
  );
}

function TransferEditor({ transfer }: { transfer: InvestTransfer }) {
  const { c } = useTheme();
  const transactions = useStore((s) => s.transactions);
  const transfers = useStore((s) => s.transfers);
  const updateTransfer = useStore((s) => s.updateTransfer);
  const [amount, setAmount] = useState(() => amountToInput(transfer.amount));

  const isIn = transfer.direction === 'in';
  const value = parseAmount(amount);
  const available = mainBalance(transactions, transfers);
  const maxIn = transfer.amount + Math.max(0, available);
  const overMain = isIn && value !== null && value > maxIn + 0.005;
  const changed = value !== null && Math.abs(value - transfer.amount) > 0.005;

  function save() {
    if (value === null) return;
    const res = updateTransfer(transfer.id, value);
    if (!res.ok) {
      showDialog('Düzeltilemedi', res.error);
      return;
    }
    toast.show({ tone: 'positive', title: 'Aktarım düzeltildi', message: `Yeni tutar ${formatTL(value)}` });
    router.back();
  }

  return (
    <Shell title={isIn ? 'Aktarımı düzelt' : 'Çekimi düzelt'} onSave={save} canSave={changed && !overMain}>
      <Card padded={false}>
        <InfoRow icon={isIn ? 'deposit' : 'withdraw'} label="İşlem" value={isIn ? 'Yatırım hesabına aktarım' : 'Ana bakiyeye çekim'} />
        <Divider inset={46} />
        <InfoRow icon="calendar" label="Tarih" value={`${formatDate(transfer.createdAt)} ${formatTime(transfer.createdAt)}`} />
      </Card>

      <View style={styles.amountBlock}>
        <AppText variant="overline" tone="tertiary">
          Tutar
        </AppText>
        <View style={styles.amountRow}>
          <AppText variant="title1" tone="secondary">
            ₺
          </AppText>
          <AmountInput
            value={amount}
            onChangeValue={setAmount}
            placeholder="0"
            placeholderTextColor={c.textTertiary}
            selectionColor={c.accent}
            style={[styles.bigInput, { color: c.text }]}
          />
        </View>
        <AppText variant="caption" tone={overMain ? 'negative' : 'tertiary'} numeric>
          {isIn
            ? overMain
              ? `Ana bakiyen yetersiz: en fazla ${formatTL(maxIn)}`
              : `Önceki tutar ${formatTL(transfer.amount)} · en fazla ${formatTL(maxIn)}`
            : `Önceki tutar ${formatTL(transfer.amount)}`}
        </AppText>
      </View>
    </Shell>
  );
}

function TradeEditor({ trade }: { trade: Trade }) {
  const { c } = useTheme();
  const quote = useStore((s) => s.quotes[trade.symbol]);
  const updateTrade = useStore((s) => s.updateTrade);
  const [lotsText, setLotsText] = useState(String(trade.lots));
  const [priceText, setPriceText] = useState(() => amountToInput(trade.price));

  const isBuy = trade.side === 'buy';
  const lots = lotsText ? Number.parseInt(lotsText, 10) : 0;
  const price = parseAmount(priceText);
  const total = lots > 0 && price !== null ? Math.round(lots * price * 100) / 100 : null;
  const ref = priceAt(quote, trade.createdAt) ?? quote?.price ?? null;
  const tooFar = ref !== null && price !== null && Math.abs(price - ref) / ref > 0.25;
  const changed = lots !== trade.lots || (price !== null && Math.abs(price - trade.price) > 0.005);
  const canSave = changed && lots >= 1 && price !== null && !tooFar;

  function save() {
    if (price === null) return;
    const res = updateTrade(trade.id, { lots, price });
    if (!res.ok) {
      showDialog('Düzeltilemedi', res.error);
      return;
    }
    toast.show({
      tone: 'positive',
      title: `${trade.symbol} ${isBuy ? 'alımı' : 'satışı'} düzeltildi`,
      message: `${lots} lot × ${formatTL(price)} = ${formatTL(total ?? 0)}`,
    });
    router.back();
  }

  return (
    <Shell title={`${trade.symbol} ${isBuy ? 'alımını' : 'satışını'} düzelt`} onSave={save} canSave={canSave}>
      <Card padded={false}>
        <InfoRow icon={isBuy ? 'buy' : 'sell'} label="İşlem" value={`${trade.symbol} ${isBuy ? 'alım' : 'satış'}`} />
        <Divider inset={46} />
        <InfoRow icon="calendar" label="Tarih" value={`${formatDate(trade.createdAt)} ${formatTime(trade.createdAt)}`} />
      </Card>

      <Card padded={false}>
        <View style={styles.row}>
          <AppText variant="bodyMedium" style={{ flex: 1 }}>
            Lot
          </AppText>
          <TextInput
            value={lotsText}
            onChangeText={(t) => setLotsText(t.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 9))}
            keyboardType="number-pad"
            inputMode="numeric"
            placeholder="0"
            placeholderTextColor={c.textTertiary}
            selectionColor={c.accent}
            style={[styles.fieldInput, { color: c.text }]}
          />
        </View>
        <Divider inset={space.lg} />
        <View style={styles.row}>
          <AppText variant="bodyMedium" style={{ flex: 1 }}>
            Pay fiyatı (₺)
          </AppText>
          <AmountInput
            value={priceText}
            onChangeValue={setPriceText}
            placeholder="0,00"
            placeholderTextColor={c.textTertiary}
            selectionColor={c.accent}
            style={[styles.fieldInput, { color: c.text }]}
          />
        </View>
        <View style={styles.hint}>
          <AppText variant="caption" tone={tooFar ? 'negative' : 'tertiary'} numeric>
            {ref === null
              ? 'Piyasa fiyatı henüz alınmadı.'
              : tooFar
                ? `İşlem günündeki fiyattan (${formatTL(ref)}) en fazla %25 sapabilir.`
                : `İşlem günündeki fiyat ${formatTL(ref)} · en fazla %25 sapabilir`}
          </AppText>
        </View>
      </Card>

      <Card padded={false}>
        <View style={styles.row}>
          <AppText variant="body" tone="secondary" style={{ flex: 1 }}>
            Önceki tutar
          </AppText>
          <AppText variant="bodyMedium" numeric tone="secondary">
            {`${trade.lots} lot × ${formatTL(trade.price)} = ${formatTL(trade.lots * trade.price)}`}
          </AppText>
        </View>
        <Divider inset={space.lg} />
        <View style={styles.row}>
          <AppText variant="body" tone="secondary" style={{ flex: 1 }}>
            Yeni tutar
          </AppText>
          <AppText variant="headline" numeric>
            {total !== null ? formatTL(total) : '—'}
          </AppText>
        </View>
      </Card>
    </Shell>
  );
}

function Missing() {
  const { c } = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg, justifyContent: 'center', padding: space.lg }}>
      <EmptyState icon="empty" title="Kayıt bulunamadı" />
      <View style={{ paddingHorizontal: space.xl }}>
        <Button label="Geri dön" variant="secondary" onPress={() => router.back()} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, minHeight: 52 },
  hint: { paddingHorizontal: space.lg, paddingBottom: space.md },
  fieldInput: {
    ...typeScale.headline,
    fontVariant: ['tabular-nums'],
    minWidth: 96,
    textAlign: 'right',
    paddingVertical: 10,
  },
  amountBlock: { alignItems: 'center', gap: space.xs, paddingVertical: space.md },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  bigInput: {
    ...typeScale.display,
    fontFamily: fonts.semibold,
    fontVariant: ['tabular-nums'],
    minWidth: 60,
    paddingVertical: 0,
    textAlign: 'center',
  },
  note: { flexDirection: 'row', gap: space.sm, paddingHorizontal: space.xs },
  footer: { paddingHorizontal: space.lg, paddingVertical: space.md, borderTopWidth: StyleSheet.hairlineWidth },
});
