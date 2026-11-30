import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Donut } from '@/components/Donut';
import { Icon, type IconName } from '@/components/Icon';
import { toast } from '@/components/Toast';
import {
  AppText,
  Button,
  Card,
  Chip,
  Divider,
  EmptyState,
  IconButton,
  ScreenHeader,
  Segmented,
  type SegmentOption,
} from '@/components/ui';
import { bistName } from '@/lib/bist';
import { formatDate, formatDayHeader, formatPct, formatSignedTL, formatTime, formatTL } from '@/lib/format';
import {
  holdings,
  mainBalance,
  periodChange,
  PERIOD_DAYS,
  summarize,
  type InvestPeriod,
} from '@/lib/portfolio';
import type { InvestTransfer, Trade } from '@/lib/types';
import { ACTIVITY_WINDOW_MS, useStore } from '@/store/useStore';
import { radius, space, useTheme, type Palette } from '@/theme';

type AssetFilter = 'all' | 'stock' | 'cash';
type InnerTab = 'holdings' | 'history';

type HistoryEntry =
  | { kind: 'transfer'; id: string; createdAt: number; item: InvestTransfer }
  | { kind: 'trade'; id: string; createdAt: number; item: Trade };

const PERIOD_OPTIONS: SegmentOption<InvestPeriod>[] = [
  { value: '1m', label: '1 Ay' },
  { value: '3m', label: '3 Ay' },
  { value: '6m', label: '6 Ay' },
  { value: '1y', label: '1 Yıl' },
];

const INNER_TAB_OPTIONS: SegmentOption<InnerTab>[] = [
  { value: 'holdings', label: 'Varlığım' },
  { value: 'history', label: 'Son işlemlerim' },
];

type HistoryRange = 'day' | 'week' | 'month';

const HISTORY_RANGE_OPTIONS: SegmentOption<HistoryRange>[] = [
  { value: 'day', label: 'Günlük' },
  { value: 'week', label: 'Haftalık' },
  { value: 'month', label: 'Aylık' },
];

const STALE_MS = 5 * 60_000;
const DAY_MS = 86_400_000;

function plColor(value: number, c: Palette): string {
  if (value > 0.005) return c.positive;
  if (value < -0.005) return c.negative;
  return c.textSecondary;
}

export default function InvestScreen() {
  const { c } = useTheme();
  const transactions = useStore((s) => s.transactions);
  const transfers = useStore((s) => s.transfers);
  const trades = useStore((s) => s.trades);
  const quotes = useStore((s) => s.quotes);
  const quotesLoading = useStore((s) => s.quotesLoading);
  const refreshQuotes = useStore((s) => s.refreshQuotes);

  // "Şimdi": dönem değişimi ve son işlemler penceresi için. Yenilemede güncellenir.
  const [now, setNow] = useState(() => Date.now());
  const [historyRange, setHistoryRange] = useState<HistoryRange>('week');
  const [period, setPeriod] = useState<InvestPeriod>('1m');
  const [filter, setFilter] = useState<AssetFilter>('all');
  const [innerTab, setInnerTab] = useState<InnerTab>('holdings');
  const [pullRefreshing, setPullRefreshing] = useState(false);

  // İlk açılışta eksik ya da 5 dakikadan eski fiyat varsa arka planda yenile.
  useEffect(() => {
    const state = useStore.getState();
    const symbols = [...new Set(state.trades.map((t) => t.symbol))];
    if (symbols.length === 0) return;
    const current = Date.now();
    const needsRefresh = symbols.some((sym) => {
      const q = state.quotes[sym];
      return !q || current - q.fetchedAt > STALE_MS;
    });
    if (needsRefresh) {
      void state.refreshQuotes(symbols);
    }
  }, []);

  const handleRefresh = async (fromPull = false) => {
    setNow(Date.now());
    if (fromPull) setPullRefreshing(true);
    try {
      const failed = await refreshQuotes();
      if (failed.length > 0) {
        toast.show({
          title: 'Fiyatlar güncellenemedi',
          message: failed.map((f) => f.symbol).join(', '),
          tone: 'negative',
        });
      }
    } finally {
      if (fromPull) setPullRefreshing(false);
    }
  };

  const derived = useMemo(() => {
    const mainBal = mainBalance(transactions, transfers);
    const summary = summarize(transfers, trades, quotes);
    const holdingList = holdings(trades, quotes);
    const periodStats = periodChange(transfers, trades, quotes, period, now);
    const fallbackFrom = now - PERIOD_DAYS[period] * DAY_MS;

    const rawAlloc: { key: string; label: string; value: number; kind: 'stock' | 'cash' }[] = [
      ...holdingList.map((h) => ({
        key: h.symbol,
        label: h.symbol,
        value: h.marketValue,
        kind: 'stock' as const,
      })),
      ...(summary.cash > 0
        ? [{ key: '__cash__', label: 'Nakit', value: summary.cash, kind: 'cash' as const }]
        : []),
    ].sort((a, b) => b.value - a.value);

    const allocEntries: { key: string; label: string; value: number; kind: 'stock' | 'cash' | 'other' }[] =
      rawAlloc.length <= 5
        ? rawAlloc
        : [
            ...rawAlloc.slice(0, 5),
            {
              key: '__other__',
              label: 'Diğer',
              value: rawAlloc.slice(5).reduce((sum, x) => sum + x.value, 0),
              kind: 'other',
            },
          ];

    const allocTotal = allocEntries.reduce((sum, x) => sum + x.value, 0);

    const historyList: HistoryEntry[] = [
      ...transfers.map((item) => ({
        kind: 'transfer' as const,
        id: `x-${item.id}`,
        createdAt: item.createdAt,
        item,
      })),
      ...trades.map((item) => ({
        kind: 'trade' as const,
        id: `t-${item.id}`,
        createdAt: item.createdAt,
        item,
      })),
    ].sort((a, b) => b.createdAt - a.createdAt);

    return {
      mainBal,
      summary,
      holdingList,
      periodStats,
      fallbackFrom,
      allocEntries,
      allocTotal,
      historyList,
    };
  }, [transactions, transfers, trades, quotes, period, now]);

  const {
    mainBal,
    summary,
    holdingList,
    periodStats,
    fallbackFrom,
    allocEntries,
    allocTotal,
    historyList,
  } = derived;

  const historySections = useMemo(() => {
    const today = new Date(now);
    const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    const from =
      historyRange === 'day'
        ? startOfToday
        : historyRange === 'week'
          ? now - 7 * DAY_MS
          : now - ACTIVITY_WINDOW_MS;
    const sections: { key: string; title: string; data: HistoryEntry[] }[] = [];
    for (const e of historyList) {
      if (e.createdAt < from) continue;
      const d = new Date(e.createdAt);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      const last = sections[sections.length - 1];
      if (last && last.key === key) last.data.push(e);
      else sections.push({ key, title: formatDayHeader(e.createdAt, now), data: [e] });
    }
    return sections;
  }, [historyList, historyRange, now]);

  const stockColors = [c.income, c.want, c.need, c.negative, c.textSecondary];
  // Hisseler sırayla paletten renk alır; nakit ve "Diğer" sabit renkli.
  const stockOrder = allocEntries.filter((e) => e.kind !== 'cash' && e.kind !== 'other');
  const allocSlices = allocEntries.map((entry) => {
    if (entry.kind === 'cash') return { ...entry, color: c.positive };
    if (entry.kind === 'other') return { ...entry, color: c.textTertiary };
    return { ...entry, color: stockColors[stockOrder.indexOf(entry) % stockColors.length] };
  });

  const openDeposit = () => router.push({ pathname: '/invest/transfer', params: { direction: 'in' } });
  const openWithdraw = () => router.push({ pathname: '/invest/transfer', params: { direction: 'out' } });
  const openBuy = () => router.push({ pathname: '/invest/trade', params: { side: 'buy' } });

  // Son işlemler silinemez ya da gizlenemez; dokununca yalnız düzeltme ekranı açılır.
  const openEdit = (entry: HistoryEntry) =>
    router.push({ pathname: '/invest/edit', params: { kind: entry.kind, id: entry.item.id } });

  const renderHistoryRow = (entry: HistoryEntry, isLast: boolean) => {
    let iconName: IconName;
    let iconBg: string;
    let iconColor: string;
    let title: string;
    let subtitle: string;
    let amountText: string;
    let amountColor: string;

    if (entry.kind === 'trade') {
      const t = entry.item;
      const total = t.lots * t.price;
      const isBuy = t.side === 'buy';
      iconName = isBuy ? 'buy' : 'sell';
      iconBg = isBuy ? c.surfaceAlt : c.positiveSoft;
      iconColor = isBuy ? c.text : c.positive;
      title = isBuy ? `${t.symbol} alım` : `${t.symbol} satış`;
      subtitle = `${t.lots} lot × ${formatTL(t.price)} · ${formatTime(t.createdAt)}`;
      amountText = isBuy ? `−${formatTL(total)}` : `+${formatTL(total)}`;
      amountColor = isBuy ? c.text : c.positive;
    } else {
      const x = entry.item;
      const isIn = x.direction === 'in';
      iconName = isIn ? 'deposit' : 'withdraw';
      iconBg = isIn ? c.incomeSoft : c.surfaceAlt;
      iconColor = isIn ? c.income : c.textSecondary;
      title = isIn ? 'Yatırım hesabına aktarım' : 'Ana bakiyeye çekim';
      subtitle = formatTime(x.createdAt);
      amountText = formatTL(x.amount);
      amountColor = c.textSecondary;
    }

    return (
      <Pressable
        key={entry.id}
        onPress={() => openEdit(entry)}
        accessibilityRole="button"
        accessibilityHint="Kaydı düzeltmek için dokun"
        style={({ pressed }) => [
          styles.listRow,
          !isLast && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border },
          { opacity: pressed ? 0.65 : 1 },
        ]}>
        <View style={[styles.circleIcon, { backgroundColor: iconBg }]}>
          <Icon name={iconName} size={18} color={iconColor} />
        </View>
        <View style={styles.rowCenter}>
          <AppText variant="bodyMedium" numberOfLines={1}>
            {title}
          </AppText>
          <AppText variant="caption" tone="secondary" numeric numberOfLines={1}>
            {subtitle}
          </AppText>
        </View>
        <AppText variant="bodyMedium" numeric color={amountColor}>
          {amountText}
        </AppText>
        <Icon name="chevronRight" size={16} color={c.textTertiary} />
      </Pressable>
    );
  };

  const hasAnyAccountActivity = transfers.length > 0 || trades.length > 0;
  const showHoldingsRows = (filter === 'all' || filter === 'stock') && holdingList.length > 0;
  const showCashRow = filter === 'all' || filter === 'cash';

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: c.bg }]}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={pullRefreshing}
            onRefresh={() => void handleRefresh(true)}
            tintColor={c.textSecondary}
          />
        }>
        {/* 1. Başlık */}
        <ScreenHeader
          title="Yatırım"
          subtitle="Portföy"
          right={
            <IconButton
              icon="refresh"
              accessibilityLabel="Fiyatları yenile"
              disabled={quotesLoading}
              onPress={() => void handleRefresh(false)}
            />
          }
        />

        {/* 2. Özet kartı */}
        <Card style={styles.cardGap}>
          <View style={styles.summaryRow}>
            <AppText variant="body" tone="secondary">
              Toplam varlık
            </AppText>
            <AppText variant="title2" numeric>
              {formatTL(summary.total)}
            </AppText>
          </View>

          <View style={styles.summaryRowTop}>
            <AppText variant="body" tone="secondary">
              Toplam kâr / zarar
            </AppText>
            <View style={styles.rightStack}>
              <AppText variant="bodyMedium" numeric color={plColor(summary.totalPL, c)}>
                {formatSignedTL(summary.totalPL)}
              </AppText>
              <AppText variant="caption" numeric color={plColor(summary.returnPct, c)}>
                {formatPct(summary.returnPct, { sign: true })}
              </AppText>
            </View>
          </View>

          <View style={styles.summaryRow}>
            <AppText variant="body" tone="secondary">
              Bugün
            </AppText>
            <AppText variant="callout" numeric color={plColor(summary.dayChange, c)}>
              {formatSignedTL(summary.dayChange)}
            </AppText>
          </View>

          <Divider />

          <Segmented options={PERIOD_OPTIONS} value={period} onChange={setPeriod} />

          <View style={styles.summaryRow}>
            <AppText variant="body" tone="secondary">
              {`${formatDate(periodStats ? periodStats.from : fallbackFrom)} varlığın`}
            </AppText>
            <AppText variant="headline" numeric>
              {periodStats ? formatTL(periodStats.startValue) : '—'}
            </AppText>
          </View>

          <View style={styles.summaryRow}>
            <AppText variant="body" tone="secondary">
              Değişim
            </AppText>
            {periodStats ? (
              <AppText variant="callout" numeric color={plColor(periodStats.change, c)}>
                {`${formatPct(periodStats.changePct, { sign: true })} / ${formatSignedTL(periodStats.change)}`}
              </AppText>
            ) : (
              <AppText variant="callout" tone="secondary">
                —
              </AppText>
            )}
          </View>
        </Card>

        {/* 3. Bakiye & hızlı işlemler */}
        <Card style={styles.cardGap}>
          <View style={styles.balanceRow}>
            <View style={styles.balanceCol}>
              <AppText variant="overline" tone="tertiary">
                Ana bakiye
              </AppText>
              <AppText variant="headline" numeric numberOfLines={1} adjustsFontSizeToFit>
                {formatTL(mainBal)}
              </AppText>
            </View>
            <View style={[styles.vDivider, { backgroundColor: c.border }]} />
            <View style={styles.balanceCol}>
              <AppText variant="overline" tone="tertiary">
                Yatırım nakdi
              </AppText>
              <AppText variant="headline" numeric numberOfLines={1} adjustsFontSizeToFit>
                {formatTL(summary.cash)}
              </AppText>
            </View>
          </View>

          <View style={styles.actionRow}>
            <Button
              size="md"
              variant="secondary"
              icon="deposit"
              label="Para yatır"
              onPress={openDeposit}
              style={styles.actionBtn}
            />
            <Button
              size="md"
              variant="secondary"
              icon="withdraw"
              label="Para çek"
              onPress={openWithdraw}
              style={styles.actionBtn}
            />
            <Button
              size="md"
              variant="primary"
              icon="buy"
              label="Hisse al"
              onPress={openBuy}
              style={styles.actionBtn}
            />
          </View>
        </Card>

        {/* 4. Varlık filtresi */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}>
          <Chip
            label="Tümü"
            active={filter === 'all'}
            onPress={() => setFilter('all')}
          />
          <Chip
            label="Hisse Senedi"
            icon="stock"
            color={c.income}
            active={filter === 'stock'}
            onPress={() => setFilter('stock')}
          />
          <Chip
            label="Nakit (TL)"
            icon="cash"
            color={c.positive}
            active={filter === 'cash'}
            onPress={() => setFilter('cash')}
          />
        </ScrollView>

        {/* 5. Dağılım */}
        {holdingList.length > 0 && allocTotal > 0 ? (
          <Card>
            <View style={styles.allocRow}>
              <Donut
                size={96}
                thickness={12}
                slices={allocSlices.map((s) => ({ value: s.value, color: s.color }))}>
                <AppText variant="caption" tone="secondary" numeric>
                  {`${holdingList.length} hisse`}
                </AppText>
              </Donut>
              <View style={styles.allocLegend}>
                {allocSlices.map((item) => (
                  <View key={item.key} style={styles.allocLegendRow}>
                    <View style={styles.allocLeft}>
                      <View style={[styles.dot, { backgroundColor: item.color }]} />
                      <AppText variant="caption" numberOfLines={1}>
                        {item.label}
                      </AppText>
                    </View>
                    <AppText variant="caption" tone="secondary" numeric>
                      {formatPct(item.value / allocTotal, { digits: 1 })}
                    </AppText>
                  </View>
                ))}
              </View>
            </View>
          </Card>
        ) : null}

        {/* 6. İç sekmeler */}
        <View style={styles.innerSection}>
          <Segmented
            options={INNER_TAB_OPTIONS}
            value={innerTab}
            onChange={setInnerTab}
          />

          {innerTab === 'holdings' ? (
            !hasAnyAccountActivity ? (
              <Card>
                <EmptyState
                  icon="invest"
                  title="Yatırım hesabın boş"
                  subtitle="Önce ana bakiyenden para aktar, sonra BİST hisselerini lot bazında ekle."
                  action={
                    <Button
                      size="md"
                      icon="deposit"
                      label="Para yatır"
                      onPress={openDeposit}
                    />
                  }
                />
              </Card>
            ) : (
              <View style={styles.innerSection}>
                {(showHoldingsRows || showCashRow) && (
                  <Card padded={false} style={styles.listCard}>
                    {showHoldingsRows &&
                      holdingList.map((h, idx) => {
                        const isLast = !showCashRow && idx === holdingList.length - 1;
                        const displayName = bistName(h.symbol) ?? h.name;
                        return (
                          <Pressable
                            key={h.symbol}
                            onPress={() =>
                              router.push({
                                pathname: '/invest/[symbol]',
                                params: { symbol: h.symbol },
                              })
                            }
                            style={({ pressed }) => [
                              styles.listRow,
                              !isLast && {
                                borderBottomWidth: StyleSheet.hairlineWidth,
                                borderBottomColor: c.border,
                              },
                              { opacity: pressed ? 0.65 : 1 },
                            ]}>
                            <View style={styles.holdingLeft}>
                              <AppText variant="headline">{h.symbol}</AppText>
                              <AppText variant="caption" tone="secondary" numberOfLines={1}>
                                {displayName}
                              </AppText>
                              <AppText variant="caption" tone="tertiary" numeric>
                                {`${h.lots} lot · ort. ${formatTL(h.avgCost)}`}
                              </AppText>
                            </View>
                            <View style={styles.holdingRight}>
                              <AppText variant="bodyMedium" numeric>
                                {formatTL(h.marketValue)}
                              </AppText>
                              {h.hasPrice ? (
                                <AppText
                                  variant="caption"
                                  numeric
                                  color={plColor(h.unrealized, c)}>
                                  {`${formatPct(h.returnPct, { sign: true })} · ${formatSignedTL(h.unrealized)}`}
                                </AppText>
                              ) : (
                                <AppText variant="caption" tone="tertiary">
                                  fiyat bekleniyor
                                </AppText>
                              )}
                            </View>
                            <Icon name="chevronRight" size={18} color={c.textTertiary} />
                          </Pressable>
                        );
                      })}

                    {showCashRow && (
                      <View style={styles.listRow}>
                        <View style={[styles.circleIcon, { backgroundColor: c.positiveSoft }]}>
                          <Icon name="cash" size={18} color={c.positive} />
                        </View>
                        <View style={styles.rowCenter}>
                          <AppText variant="bodyMedium">Nakit (TL)</AppText>
                          <AppText variant="caption" tone="secondary">
                            Yatırım hesabı nakdi
                          </AppText>
                        </View>
                        <AppText variant="bodyMedium" numeric>
                          {formatTL(summary.cash)}
                        </AppText>
                      </View>
                    )}
                  </Card>
                )}

                {filter !== 'cash' && holdingList.length === 0 ? (
                  <Card>
                    <EmptyState
                      icon="stock"
                      title="Henüz hisse yok"
                      action={
                        <Button
                          size="md"
                          icon="buy"
                          label="Hisse al"
                          onPress={openBuy}
                        />
                      }
                    />
                  </Card>
                ) : null}
              </View>
            )
          ) : (
            <View style={{ gap: space.md }}>
              <Segmented options={HISTORY_RANGE_OPTIONS} value={historyRange} onChange={setHistoryRange} />
              {historySections.length === 0 ? (
                <Card>
                  <EmptyState
                    icon="history"
                    title={historyList.length === 0 ? 'Henüz işlem yok' : 'Bu dönemde işlem yok'}
                    subtitle={
                      historyList.length === 0
                        ? 'Para aktarımların ve hisse işlemlerin burada listelenir.'
                        : 'Başka bir dönem seçebilirsin.'
                    }
                  />
                </Card>
              ) : (
                historySections.map((section) => (
                  <View key={section.key} style={{ gap: space.sm }}>
                    <AppText variant="overline" tone="tertiary" style={{ marginLeft: space.xs }}>
                      {section.title}
                    </AppText>
                    <Card padded={false} style={styles.listCard}>
                      {section.data.map((entry, idx) => renderHistoryRow(entry, idx === section.data.length - 1))}
                    </Card>
                  </View>
                ))
              )}
              <AppText variant="caption" tone="tertiary" style={{ marginLeft: space.xs }}>
                Son 1 ayın işlemleri gösterilir; daha eskiler listeden otomatik kalkar ama silinmez. Bir kaydı
                düzeltmek için üzerine dokun.
              </AppText>
            </View>
          )}
        </View>

        {/* 7. Sorumluluk reddi */}
        <View style={styles.disclaimer}>
          <Icon name="info" size={14} color={c.textTertiary} />
          <AppText variant="caption" tone="tertiary" style={styles.disclaimerText}>
            Bu bölüm yalnızca takip içindir; gerçek alım satım ya da para transferi yapılmaz. Fiyatlar Yahoo Finance&apos;ten (erişilemezse TradingView ve İş Yatırım&apos;dan) alınır ve ~15 dk gecikmelidir.
          </AppText>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: {
    paddingHorizontal: space.lg,
    paddingBottom: space.xxl,
    gap: space.lg,
  },
  cardGap: {
    gap: space.md,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
  },
  summaryRowTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: space.md,
  },
  rightStack: {
    alignItems: 'flex-end',
    gap: 2,
  },
  balanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  balanceCol: {
    flex: 1,
    gap: space.xs,
  },
  vDivider: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
    marginHorizontal: space.md,
  },
  actionRow: {
    flexDirection: 'row',
    gap: space.xs,
  },
  actionBtn: {
    flex: 1,
    paddingHorizontal: space.xs,
    gap: 4,
  },
  filterRow: {
    gap: space.sm,
  },
  allocRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
  },
  allocLegend: {
    flex: 1,
    gap: 6,
  },
  allocLegendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  allocLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    flex: 1,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: radius.pill,
  },
  innerSection: {
    gap: space.md,
  },
  listCard: {
    paddingHorizontal: space.lg,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: 14,
    minHeight: 56,
  },
  holdingLeft: {
    flex: 1,
    gap: 2,
  },
  holdingRight: {
    alignItems: 'flex-end',
    gap: 2,
  },
  circleIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowCenter: {
    flex: 1,
    gap: 2,
  },
  disclaimer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.sm,
    paddingHorizontal: space.xs,
  },
  disclaimerText: {
    flex: 1,
  },
});
