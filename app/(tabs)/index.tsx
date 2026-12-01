import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/Icon';
import { SessionBanner } from '@/components/Session';
import { TxRow } from '@/components/TxRow';
import { AppText, Card, EmptyState, IconButton, ProgressBar, ScreenHeader, SectionHeader, tap } from '@/components/ui';
import { formatSignedTL, formatTL, MONTHS } from '@/lib/format';
import { mainBalance, summarize } from '@/lib/portfolio';
import { getRange, inRange, resistRate, savingStreak, totals } from '@/lib/stats';
import type { TxKind } from '@/lib/types';
import { useStore } from '@/store/useStore';
import { radius, space, useTheme } from '@/theme';

const RECENT_COUNT = 6;

export default function OverviewScreen() {
  const { c, scheme } = useTheme();
  const transactions = useStore((s) => s.transactions);
  const budget = useStore((s) => s.settings.monthlyBudget);
  const setSettings = useStore((s) => s.setSettings);
  const transfers = useStore((s) => s.transfers);
  const trades = useStore((s) => s.trades);
  const quotes = useStore((s) => s.quotes);
  // Ekranın açıldığı an: kalan gün hesabı için (render sırasında Date.now() çağırmamak adına).
  const [now] = useState(() => Date.now());

  const allTime = useMemo(() => totals(transactions), [transactions]);
  const month = useMemo(() => totals(inRange(transactions, getRange('month', 0, now))), [transactions, now]);
  const streak = useMemo(() => savingStreak(transactions, now), [transactions, now]);
  const resist = resistRate(month);
  const balance = useMemo(() => mainBalance(transactions, transfers), [transactions, transfers]);
  const portfolio = useMemo(() => summarize(transfers, trades, quotes), [transfers, trades, quotes]);
  const hasInvest = transfers.length > 0;

  const d = new Date(now);
  const daysInMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  const daysLeft = daysInMonth - d.getDate() + 1;
  const budgetRatio = budget ? month.expense / budget : 0;
  const budgetColor = budgetRatio > 1 ? c.negative : budgetRatio >= 0.8 ? c.warning : c.positive;
  const remaining = budget ? budget - month.expense : 0;

  const recent = transactions.slice(0, RECENT_COUNT);
  const openNew = (kind: TxKind) => router.push({ pathname: '/tx/new', params: { kind } });

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ScreenHeader
          subtitle={`${MONTHS[d.getMonth()]} ${d.getFullYear()}`}
          title="Özet"
          right={
            <IconButton
              icon={scheme === 'dark' ? 'sun' : 'moon'}
              accessibilityLabel="Temayı değiştir"
              onPress={() => setSettings({ themeMode: scheme === 'dark' ? 'light' : 'dark' })}
            />
          }
        />

        {/* Web: geçici oturum uyarısı ya da kişisel link durumu */}
        <SessionBanner />

        {/* Ana kart: toplam vazgeçilen */}
        <Card style={{ gap: space.lg }}>
          <View style={{ gap: space.xs }}>
            <AppText variant="overline" tone="tertiary">
              Toplam vazgeçtiğin
            </AppText>
            <AppText variant="display" numeric adjustsFontSizeToFit numberOfLines={1}>
              {formatTL(allTime.saving)}
            </AppText>
            {month.saving > 0 ? (
              <View style={[styles.pill, { backgroundColor: c.positiveSoft }]}>
                <Icon name="trendUp" size={14} color={c.positive} />
                <AppText variant="caption" color={c.positive} numeric>
                  Bu ay {formatTL(month.saving)}
                </AppText>
              </View>
            ) : (
              <AppText variant="caption" tone="secondary">
                Almaktan vazgeçtiğin her şey burada birikir.
              </AppText>
            )}
          </View>

          <View style={[styles.metrics, { borderTopColor: c.border }]}>
            <Metric label="Harcama" value={formatTL(month.expense)} />
            <View style={[styles.vDivider, { backgroundColor: c.border }]} />
            <Metric label="Gelir" value={formatTL(month.income)} color={month.income > 0 ? c.income : undefined} />
            <View style={[styles.vDivider, { backgroundColor: c.border }]} />
            <Metric
              label="Net"
              value={formatTL(month.net, { sign: month.net < 0 ? '-' : undefined })}
              color={month.income === 0 && month.expense === 0 ? undefined : month.net >= 0 ? c.positive : c.negative}
            />
          </View>
        </Card>

        {/* Bakiye ve yatırım */}
        <Pressable onPress={() => router.push('/invest')} accessibilityRole="button" accessibilityLabel="Yatırım hesabını aç">
          {({ pressed }) => (
            <Card style={[styles.balanceCard, { opacity: pressed ? 0.75 : 1 }]}>
              <View style={styles.balanceCol}>
                <AppText variant="overline" tone="tertiary">
                  Ana bakiye
                </AppText>
                <AppText variant="headline" numeric color={balance < 0 ? c.negative : undefined} numberOfLines={1} adjustsFontSizeToFit>
                  {formatTL(balance, { sign: balance < 0 ? '-' : undefined })}
                </AppText>
                <AppText variant="caption" tone="tertiary">
                  Gelir − harcama
                </AppText>
              </View>
              <View style={[styles.vDivider, { backgroundColor: c.border }]} />
              <View style={styles.balanceCol}>
                <AppText variant="overline" tone="tertiary">
                  Yatırım hesabı
                </AppText>
                <AppText variant="headline" numeric numberOfLines={1} adjustsFontSizeToFit>
                  {formatTL(portfolio.total)}
                </AppText>
                {hasInvest ? (
                  <AppText variant="caption" numeric color={portfolio.totalPL >= 0 ? c.positive : c.negative}>
                    {formatSignedTL(portfolio.totalPL)} kâr/zarar
                  </AppText>
                ) : (
                  <AppText variant="caption" color={c.accent}>
                    Para aktar →
                  </AppText>
                )}
              </View>
            </Card>
          )}
        </Pressable>

        {/* Hızlı ekleme */}
        <View style={styles.actions}>
          <ActionTile icon="save" label="Vazgeçtim" hint="Almadığını kaydet" color={c.positive} onPress={() => openNew('saving')} />
          <ActionTile icon="spend" label="Harcama" hint="Yaptığın alışveriş" color={c.text} onPress={() => openNew('expense')} />
          <ActionTile icon="income" label="Gelir" hint="Maaş, ek gelir" color={c.income} onPress={() => openNew('income')} />
        </View>

        {/* Bütçe */}
        {budget ? (
          <Card style={{ gap: space.md }}>
            <View style={styles.rowBetween}>
              <AppText variant="headline">Aylık bütçe</AppText>
              <AppText variant="callout" tone="secondary" numeric>
                {formatTL(month.expense)} / {formatTL(budget)}
              </AppText>
            </View>
            <ProgressBar value={budgetRatio} color={budgetColor} height={8} />
            <AppText variant="caption" tone="secondary" numeric>
              {remaining >= 0
                ? `${formatTL(remaining)} kaldı · günde yaklaşık ${formatTL(remaining / daysLeft)} harcayabilirsin`
                : `Limit ${formatTL(-remaining)} aşıldı`}
            </AppText>
          </Card>
        ) : (
          <Pressable onPress={() => router.push('/settings')}>
            {({ pressed }) => (
              <Card style={[styles.budgetInvite, { opacity: pressed ? 0.7 : 1 }]}>
                <View style={[styles.inviteIcon, { backgroundColor: c.accentSoft }]}>
                  <Icon name="target" size={18} color={c.accent} />
                </View>
                <View style={{ flex: 1 }}>
                  <AppText variant="bodyMedium">Aylık bütçe belirle</AppText>
                  <AppText variant="caption" tone="secondary">
                    Harcamalarını bir limite göre takip et
                  </AppText>
                </View>
                <Icon name="chevronRight" size={18} color={c.textTertiary} />
              </Card>
            )}
          </Pressable>
        )}

        {/* İçgörüler */}
        <View style={styles.insights}>
          <Card style={styles.insight}>
            <View style={[styles.insightIcon, { backgroundColor: c.wantSoft }]}>
              <Icon name="streak" size={16} color={c.want} />
            </View>
            <AppText variant="title2" numeric>
              {streak} gün
            </AppText>
            <AppText variant="caption" tone="secondary">
              Vazgeçme serisi
            </AppText>
          </Card>
          <Card style={styles.insight}>
            <View style={[styles.insightIcon, { backgroundColor: c.positiveSoft }]}>
              <Icon name="save" size={16} color={c.positive} />
            </View>
            <AppText variant="title2" numeric>
              %{Math.round(resist * 100)}
            </AppText>
            <AppText variant="caption" tone="secondary">
              Bu ay keyfi isteklerden vazgeçme
            </AppText>
          </Card>
        </View>

        {/* Son işlemler */}
        <View>
          <SectionHeader
            title="Son işlemler"
            action={transactions.length > RECENT_COUNT ? 'Tümünü gör' : undefined}
            onAction={() => router.push('/history')}
          />
          <Card padded={false} style={{ paddingHorizontal: space.lg }}>
            {recent.length === 0 ? (
              <EmptyState
                icon="wallet"
                title="Henüz kayıt yok"
                subtitle="Yukarıdaki düğmelerle ilk kaydını ekle."
              />
            ) : (
              recent.map((t, i) => <TxRow key={t.id} tx={t} showDate last={i === recent.length - 1} />)
            )}
          </Card>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Metric({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={styles.metric}>
      <AppText variant="overline" tone="tertiary">
        {label}
      </AppText>
      <AppText variant="headline" numeric color={color} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </AppText>
    </View>
  );
}

function ActionTile({
  icon,
  label,
  hint,
  color,
  onPress,
}: {
  icon: IconName;
  label: string;
  hint: string;
  color: string;
  onPress: () => void;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label} ekle`}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [
        styles.tile,
        { backgroundColor: c.surface, borderColor: c.border, opacity: pressed ? 0.7 : 1 },
      ]}>
      <View style={[styles.tileIcon, { backgroundColor: c.surfaceAlt }]}>
        <Icon name={icon} size={18} color={color} />
      </View>
      <View>
        <AppText variant="bodyMedium">{label}</AppText>
        <AppText variant="caption" tone="tertiary" numberOfLines={1}>
          {hint}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: space.lg, paddingBottom: space.xxl, gap: space.lg },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.pill,
    marginTop: 4,
  },
  metrics: { flexDirection: 'row', alignItems: 'center', paddingTop: space.lg, borderTopWidth: StyleSheet.hairlineWidth },
  metric: { flex: 1, gap: 4 },
  vDivider: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch', marginHorizontal: space.md },
  actions: { flexDirection: 'row', gap: space.sm },
  balanceCard: { flexDirection: 'row', alignItems: 'stretch' },
  balanceCol: { flex: 1, gap: 4 },
  tile: {
    flex: 1,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space.md,
    gap: space.md,
    minHeight: 104,
    justifyContent: 'space-between',
  },
  tileIcon: { width: 34, height: 34, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  budgetInvite: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  inviteIcon: { width: 36, height: 36, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  insights: { flexDirection: 'row', gap: space.sm },
  insight: { flex: 1, gap: space.xs },
  insightIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.xs,
  },
});
