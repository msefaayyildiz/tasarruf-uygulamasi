import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AmountInput } from '@/components/AmountInput';
import { showDialog } from '@/components/Dialog';
import { Icon, type IconName } from '@/components/Icon';
import { toast } from '@/components/Toast';
import { AppText, Button, Card, Chip, EmptyState, IconButton, Segmented, tap, type SegmentOption } from '@/components/ui';
import { amountToInput, formatTL, parseAmount } from '@/lib/format';
import { investCash, mainBalance } from '@/lib/portfolio';
import type { InvestTransfer } from '@/lib/types';
import { useStore } from '@/store/useStore';
import { fonts, radius, space, type as typeScale, useTheme } from '@/theme';

type Direction = InvestTransfer['direction'];

const QUICK_RATIOS: { label: string; ratio: number }[] = [
  { label: '%25', ratio: 0.25 },
  { label: '%50', ratio: 0.5 },
  { label: 'Tümü', ratio: 1 },
];

const DISCLAIMER =
  "Bu bölüm yalnızca takip içindir; gerçek alım satım ya da para transferi yapılmaz. Fiyatlar Yahoo Finance'ten (erişilemezse TradingView ve İş Yatırım'dan) alınır ve ~15 dk gecikmelidir.";

function formatBalance(value: number): string {
  if (value < -0.005) return `−${formatTL(Math.abs(value))}`;
  return formatTL(Math.max(0, value));
}

function floorTo2(available: number, ratio: number): number {
  const cents = Math.round(Math.max(0, available) * 100);
  return Math.floor(cents * ratio) / 100;
}

export default function TransferScreen() {
  const { c } = useTheme();
  const params = useLocalSearchParams<{ direction?: string }>();
  const initialDirection: Direction = params.direction === 'out' ? 'out' : 'in';

  const transactions = useStore((s) => s.transactions);
  const transfers = useStore((s) => s.transfers);
  const trades = useStore((s) => s.trades);
  const addTransfer = useStore((s) => s.addTransfer);

  const [direction, setDirection] = useState<Direction>(initialDirection);
  const [amount, setAmount] = useState('');

  const mainBal = useMemo(() => mainBalance(transactions, transfers), [transactions, transfers]);
  const cash = useMemo(() => investCash(transfers, trades), [transfers, trades]);

  const isIn = direction === 'in';
  const available = Math.max(0, isIn ? mainBal : cash);
  const noMainBalance = isIn && mainBal <= 0;

  const parsed = parseAmount(amount);
  const exceedsAvailable = parsed !== null && parsed > available + 0.005;
  const canSubmit = !noMainBalance && parsed !== null && !exceedsAvailable;

  const directionOptions: SegmentOption<Direction>[] = [
    { value: 'in', label: 'Yatırıma aktar', icon: 'deposit', activeColor: c.positive },
    { value: 'out', label: 'Ana bakiyeye çek', icon: 'withdraw' },
  ];

  const amountColor = isIn ? c.positive : c.text;

  const fromAccount: { icon: IconName; label: string; balance: number } = isIn
    ? { icon: 'wallet', label: 'Ana bakiye', balance: mainBal }
    : { icon: 'cash', label: 'Yatırım hesabı', balance: cash };

  const toAccount: { icon: IconName; label: string; balance: number } = isIn
    ? { icon: 'cash', label: 'Yatırım hesabı', balance: cash }
    : { icon: 'wallet', label: 'Ana bakiye', balance: mainBal };

  function selectRatio(ratio: number) {
    if (available <= 0) return;
    const val = floorTo2(available, ratio);
    if (val > 0) setAmount(amountToInput(val));
  }

  function swapDirection() {
    tap();
    setDirection((d) => (d === 'in' ? 'out' : 'in'));
  }

  function submit() {
    const value = parseAmount(amount);
    if (value === null || noMainBalance || exceedsAvailable) return;
    const res = addTransfer(direction, value);
    if (!res.ok) {
      showDialog('Aktarım yapılamadı', res.error);
      return;
    }
    toast.show({
      tone: 'positive',
      title: isIn ? `${formatTL(res.value.amount)} yatırım hesabına aktarıldı` : `${formatTL(res.value.amount)} ana bakiyeye çekildi`,
    });
    router.back();
  }

  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {/* Üst çubuk */}
        <View style={styles.topBar}>
          <IconButton icon="close" tone="plain" accessibilityLabel="Kapat" onPress={() => router.back()} />
          <AppText variant="headline">{isIn ? 'Para yatır' : 'Para çek'}</AppText>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Segmented options={directionOptions} value={direction} onChange={setDirection} />

          {/* Kaynak → Hedef kartı */}
          <Card padded={false}>
            <AccountRow icon={fromAccount.icon} role="Kaynak" label={fromAccount.label} balance={fromAccount.balance} />

            <View style={styles.transferDividerRow}>
              <View style={[styles.transferLine, { backgroundColor: c.border }]} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Aktarım yönünü değiştir"
                hitSlop={10}
                onPress={swapDirection}
                style={({ pressed }) => [
                  styles.transferBadge,
                  { backgroundColor: c.surfaceAlt, borderColor: c.border, opacity: pressed ? 0.7 : 1 },
                ]}>
                <Icon name="transfer" size={14} color={c.textSecondary} />
              </Pressable>
              <View style={[styles.transferLine, { backgroundColor: c.border }]} />
            </View>

            <AccountRow icon={toAccount.icon} role="Hedef" label={toAccount.label} balance={toAccount.balance} />
          </Card>

          {noMainBalance ? (
            <Card padded={false}>
              <EmptyState icon="wallet" title="Ana bakiyen yok" subtitle="Önce Özet ekranından gelir ekle." />
            </Card>
          ) : (
            <>
              {/* Tutar alanı */}
              <View style={styles.amountBlock}>
                <View style={styles.amountRow}>
                  <AppText variant="title1" color={amount ? amountColor : c.textTertiary} style={styles.currency}>
                    ₺
                  </AppText>
                  <AmountInput
                    value={amount}
                    onChangeValue={setAmount}
                    autoFocus={available > 0}
                    placeholder="0"
                    placeholderTextColor={c.textTertiary}
                    selectionColor={c.accent}
                    style={[styles.amountInput, { color: amountColor }]}
                  />
                </View>

                <AppText variant="caption" tone="secondary" numeric>
                  Kullanılabilir: {formatTL(available)}
                </AppText>

                {exceedsAvailable ? (
                  <AppText variant="caption" tone="negative">
                    Kullanılabilir tutardan fazla aktaramazsın.
                  </AppText>
                ) : null}
              </View>

              {/* Hızlı oranlar */}
              <View style={styles.chipRow}>
                {QUICK_RATIOS.map(({ label, ratio }) => {
                  const chipVal = floorTo2(available, ratio);
                  const chipStr = chipVal > 0 ? amountToInput(chipVal) : '';
                  const active = chipStr.length > 0 && amount === chipStr;
                  return (
                    <Chip
                      key={label}
                      label={label}
                      active={active}
                      color={isIn ? c.positive : c.accent}
                      onPress={() => selectRatio(ratio)}
                    />
                  );
                })}
              </View>
            </>
          )}

          {/* Bilgilendirme */}
          <View style={styles.disclaimer}>
            <Icon name="info" size={15} color={c.textTertiary} style={{ marginTop: 1 }} />
            <AppText variant="caption" tone="tertiary" style={{ flex: 1 }}>
              {DISCLAIMER}
            </AppText>
          </View>
        </ScrollView>

        <View style={[styles.footer, { borderTopColor: c.border, backgroundColor: c.bg }]}>
          <Button label="Aktar" variant={isIn ? 'positive' : 'primary'} disabled={!canSubmit} onPress={submit} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function AccountRow({
  icon,
  role,
  label,
  balance,
}: {
  icon: IconName;
  role: string;
  label: string;
  balance: number;
}) {
  const { c } = useTheme();
  return (
    <View style={styles.accountRow}>
      <View style={[styles.accountIcon, { backgroundColor: c.surfaceAlt }]}>
        <Icon name={icon} size={18} color={c.textSecondary} />
      </View>
      <View style={{ flex: 1 }}>
        <AppText variant="caption" tone="tertiary">
          {role}
        </AppText>
        <AppText variant="bodyMedium">{label}</AppText>
      </View>
      <AppText variant="headline" numeric color={balance < -0.005 ? c.negative : c.text}>
        {formatBalance(balance)}
      </AppText>
    </View>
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
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    minHeight: 62,
  },
  accountIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  transferDividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.lg,
    gap: space.sm,
  },
  transferLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },
  transferBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  amountBlock: { alignItems: 'center', gap: space.xs, paddingVertical: space.md },
  amountRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', maxWidth: '100%' },
  currency: { marginRight: 4 },
  amountInput: {
    ...typeScale.display,
    fontFamily: fonts.semibold,
    fontVariant: ['tabular-nums'],
    minWidth: 60,
    paddingVertical: 0,
    textAlign: 'center',
  },
  chipRow: { flexDirection: 'row', justifyContent: 'center', gap: space.sm },
  disclaimer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.sm,
    paddingTop: space.sm,
  },
  footer: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    paddingBottom: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
