import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { toast } from '@/components/Toast';
import { LineChart, type LinePoint } from '@/components/charts/LineChart';
import {
  AppText,
  Button,
  Card,
  Divider,
  EmptyState,
  IconButton,
  SectionHeader,
  Segmented,
  type SegmentOption,
} from '@/components/ui';
import { bistName } from '@/lib/bist';
import { formatDate, formatPct, formatSignedTL, formatTime, formatTL } from '@/lib/format';
import { fetchQuote, normalizeSymbol } from '@/lib/market';
import { PERIOD_DAYS, positions, type InvestPeriod } from '@/lib/portfolio';
import { useStore } from '@/store/useStore';
import { space, useTheme, type Palette } from '@/theme';

const PERIOD_OPTIONS: SegmentOption<InvestPeriod>[] = [
  { value: '1m', label: '1A' },
  { value: '3m', label: '3A' },
  { value: '6m', label: '6A' },
  { value: '1y', label: '1Y' },
];

const DAY_MS = 86_400_000;

function plColor(value: number, c: Palette): string {
  if (value > 0.005) return c.positive;
  if (value < -0.005) return c.negative;
  return c.textSecondary;
}

export default function StockDetailScreen() {
  const { c } = useTheme();
  const { symbol } = useLocalSearchParams<{ symbol?: string | string[] }>();
  const rawSymbol = Array.isArray(symbol) ? symbol[0] : symbol;
  const sym = normalizeSymbol(rawSymbol ?? '');

  const quote = useStore((s) => (sym ? s.quotes[sym] : undefined));
  const trades = useStore((s) => s.trades);
  const upsertQuotes = useStore((s) => s.upsertQuotes);

  const [now] = useState(() => Date.now());
  const [period, setPeriod] = useState<InvestPeriod>('3m');
  const [scrubPoint, setScrubPoint] = useState<LinePoint | null>(null);
  const [loading, setLoading] = useState(() => !quote && Boolean(sym));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!sym || quote) return;
    let cancelled = false;
    fetchQuote(sym)
      .then((q) => {
        if (cancelled) return;
        // Önce yerel durumu kapat: upsertQuotes `quote`u değiştirip bu effect'i iptal edebilir.
        setError(null);
        setLoading(false);
        upsertQuotes([q]);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : 'Fiyat alınamadı.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sym, quote, upsertQuotes]);

  const handleRetry = () => {
    if (!sym || loading) return;
    setLoading(true);
    setError(null);
    fetchQuote(sym)
      .then((q) => {
        upsertQuotes([q]);
      })
      .catch((e: unknown) => {
        const msg = e instanceof Error ? e.message : 'Fiyat alınamadı.';
        setError(msg);
        if (quote) {
          toast.show({
            title: 'Fiyat güncellenemedi',
            message: msg,
            tone: 'negative',
          });
        }
      })
      .finally(() => {
        setLoading(false);
      });
  };

  const handlePeriodChange = (next: InvestPeriod) => {
    setPeriod(next);
    setScrubPoint(null);
  };

  const chartPoints = useMemo<LinePoint[]>(() => {
    if (!quote) return [];
    const cutoff = now - PERIOD_DAYS[period] * DAY_MS;
    return quote.history
      .filter((p) => p.t >= cutoff)
      .map((p) => ({ t: p.t, v: p.c }));
  }, [quote, period, now]);

  const pos = useMemo(() => {
    if (!sym) return undefined;
    return positions(trades).get(sym);
  }, [trades, sym]);

  const symbolTrades = useMemo(
    () =>
      trades
        .filter((t) => t.symbol === sym)
        .sort((a, b) => b.createdAt - a.createdAt),
    [trades, sym],
  );

  const firstVal = chartPoints[0]?.v ?? 0;
  const lastVal = chartPoints[chartPoints.length - 1]?.v ?? 0;
  const periodDiff = lastVal - firstVal;
  const periodPct = firstVal > 0 ? periodDiff / firstVal : 0;
  const chartColor = lastVal >= firstVal ? c.positive : c.negative;

  const dayDiff = quote ? quote.price - quote.prevClose : 0;
  const dayPct = quote && quote.prevClose > 0 ? dayDiff / quote.prevClose : 0;
  const displayName = quote ? (bistName(sym) ?? quote.name) : (bistName(sym) ?? sym);
  const priceTime = quote ? (quote.marketTime > 0 ? quote.marketTime : quote.fetchedAt) : 0;

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.safe, { backgroundColor: c.bg }]}>
      {/* Üst çubuk */}
      <View style={styles.topBar}>
        <IconButton
          icon="back"
          tone="plain"
          accessibilityLabel="Geri"
          onPress={() => router.back()}
        />
        <AppText variant="headline" style={styles.topTitle} numberOfLines={1}>
          {sym || 'Hisse'}
        </AppText>
        {sym ? (
          <IconButton
            icon="refresh"
            tone="plain"
            accessibilityLabel="Fiyatı yenile"
            disabled={loading}
            onPress={handleRetry}
          />
        ) : (
          <View style={styles.topSpacer} />
        )}
      </View>

      {!sym ? (
        <View style={styles.centerBox}>
          <EmptyState
            icon="stock"
            title="Geçersiz hisse kodu"
            subtitle="Hisse kodu bulunamadı."
            action={<Button size="md" label="Geri dön" onPress={() => router.back()} />}
          />
        </View>
      ) : !quote && loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={c.accent} />
          <AppText variant="callout" tone="secondary">
            Fiyat yükleniyor...
          </AppText>
        </View>
      ) : !quote ? (
        <View style={styles.centerBox}>
          <EmptyState
            icon="stock"
            title="Fiyat alınamadı"
            subtitle={error ?? 'Hisse bilgisi yüklenemedi.'}
            action={
              <Button
                size="md"
                icon="refresh"
                label="Tekrar dene"
                onPress={handleRetry}
              />
            }
          />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}>
          {/* Başlık */}
          <View style={styles.headerBlock}>
            <AppText variant="body" tone="secondary" numberOfLines={2}>
              {displayName}
            </AppText>
            <AppText variant="display" numeric numberOfLines={1} adjustsFontSizeToFit>
              {formatTL(quote.price)}
            </AppText>
            <View style={styles.dailyRow}>
              <AppText variant="callout" numeric color={plColor(dayDiff, c)}>
                {`${formatSignedTL(dayDiff)} (${formatPct(dayPct, { sign: true })})`}
              </AppText>
              <AppText variant="caption" tone="tertiary">
                Bugün
              </AppText>
            </View>
            <AppText variant="caption" tone="tertiary" numeric>
              {`Son fiyat: ${formatDate(priceTime)} ${formatTime(priceTime)}`}
            </AppText>
          </View>

          {/* Fiyat grafiği */}
          <Card style={styles.cardGap}>
            <Segmented
              options={PERIOD_OPTIONS}
              value={period}
              onChange={handlePeriodChange}
            />

            <View style={styles.scrubRow}>
              {scrubPoint ? (
                <>
                  <AppText variant="callout" tone="secondary" numeric>
                    {formatDate(scrubPoint.t)}
                  </AppText>
                  <AppText variant="headline" numeric>
                    {formatTL(scrubPoint.v)}
                  </AppText>
                </>
              ) : chartPoints.length >= 2 ? (
                <>
                  <AppText variant="callout" tone="secondary">
                    Dönem değişimi
                  </AppText>
                  <AppText variant="callout" numeric color={chartColor}>
                    {`${formatPct(periodPct, { sign: true })} / ${formatSignedTL(periodDiff)}`}
                  </AppText>
                </>
              ) : (
                <>
                  <AppText variant="callout" tone="secondary">
                    Dönem değişimi
                  </AppText>
                  <AppText variant="callout" tone="secondary">
                    —
                  </AppText>
                </>
              )}
            </View>

            {chartPoints.length >= 2 ? (
              <LineChart
                points={chartPoints}
                height={160}
                color={chartColor}
                baseline={firstVal}
                onScrub={setScrubPoint}
              />
            ) : (
              <EmptyState icon="stock" title="Grafik için yeterli veri yok" />
            )}
          </Card>

          {/* Pozisyon kartı */}
          {pos && pos.lots > 0 ? (
            <Card style={styles.cardGap}>
              <SectionHeader title="Pozisyonum" style={styles.noMarginBottom} />
              <PositionRow label="Lot" value={`${pos.lots}`} />
              <Divider />
              <PositionRow label="Ortalama maliyet" value={formatTL(pos.avgCost)} />
              <Divider />
              <PositionRow label="Maliyet" value={formatTL(pos.cost)} />
              <Divider />
              <PositionRow
                label="Piyasa değeri"
                value={formatTL(pos.lots * quote.price)}
              />
              <Divider />
              {(() => {
                const marketVal = pos.lots * quote.price;
                const unrealized = marketVal - pos.cost;
                const returnPct = pos.cost > 0 ? unrealized / pos.cost : 0;
                return (
                  <PositionRow
                    label="Getiri"
                    value={`${formatPct(returnPct, { sign: true })} / ${formatSignedTL(unrealized)}`}
                    valueColor={plColor(unrealized, c)}
                  />
                );
              })()}
              <Divider />
              <PositionRow
                label="Gerçekleşen kâr / zarar"
                value={formatSignedTL(pos.realized)}
                valueColor={plColor(pos.realized, c)}
              />
            </Card>
          ) : null}

          {/* Al / Sat */}
          <View style={styles.tradeButtons}>
            <Button
              label="Al"
              variant="primary"
              icon="buy"
              style={styles.tradeBtn}
              onPress={() =>
                router.push({
                  pathname: '/invest/trade',
                  params: { symbol: sym, side: 'buy' },
                })
              }
            />
            <Button
              label="Sat"
              variant="secondary"
              icon="sell"
              disabled={!pos || pos.lots <= 0}
              style={styles.tradeBtn}
              onPress={() =>
                router.push({
                  pathname: '/invest/trade',
                  params: { symbol: sym, side: 'sell' },
                })
              }
            />
          </View>

          {/* İşlemler */}
          <View style={styles.tradesSection}>
            <SectionHeader title="İşlemler" style={styles.noMarginBottom} />
            {symbolTrades.length === 0 ? (
              <Card>
                <EmptyState icon="history" title="Bu hissede henüz işlem yok" />
              </Card>
            ) : (
              <Card padded={false} style={styles.listCard}>
                {symbolTrades.map((t, idx) => {
                  const isBuy = t.side === 'buy';
                  const total = t.lots * t.price;
                  const isLast = idx === symbolTrades.length - 1;
                  return (
                    <View
                      key={t.id}
                      style={[
                        styles.tradeRow,
                        !isLast && {
                          borderBottomWidth: StyleSheet.hairlineWidth,
                          borderBottomColor: c.border,
                        },
                      ]}>
                      <View
                        style={[
                          styles.circleIcon,
                          { backgroundColor: isBuy ? c.surfaceAlt : c.positiveSoft },
                        ]}>
                        <Icon
                          name={isBuy ? 'buy' : 'sell'}
                          size={18}
                          color={isBuy ? c.text : c.positive}
                        />
                      </View>
                      <View style={styles.tradeInfo}>
                        <AppText variant="bodyMedium">
                          {isBuy ? 'Alım' : 'Satış'}
                        </AppText>
                        <AppText variant="caption" tone="secondary" numeric>
                          {`${formatDate(t.createdAt, false)} ${formatTime(t.createdAt)} · ${t.lots} lot × ${formatTL(t.price)}`}
                        </AppText>
                      </View>
                      <AppText
                        variant="bodyMedium"
                        numeric
                        color={isBuy ? c.text : c.positive}>
                        {isBuy ? `−${formatTL(total)}` : `+${formatTL(total)}`}
                      </AppText>
                    </View>
                  );
                })}
              </Card>
            )}
          </View>

          {/* Sorumluluk reddi */}
          <View style={styles.disclaimer}>
            <Icon name="info" size={14} color={c.textTertiary} />
            <AppText variant="caption" tone="tertiary" style={styles.disclaimerText}>
              Bu bölüm yalnızca takip içindir; gerçek alım satım ya da para transferi yapılmaz. Fiyatlar Yahoo Finance&apos;ten (erişilemezse TradingView ve İş Yatırım&apos;dan) alınır ve ~15 dk gecikmelidir.
            </AppText>
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

function PositionRow({
  label,
  value,
  valueColor,
}: {
  label: string;
  value: string;
  valueColor?: string;
}) {
  return (
    <View style={styles.posRow}>
      <AppText variant="body" tone="secondary">
        {label}
      </AppText>
      <AppText variant="bodyMedium" numeric color={valueColor}>
        {value}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  topTitle: {
    flex: 1,
    textAlign: 'center',
  },
  topSpacer: {
    width: 40,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.lg,
    gap: space.md,
  },
  content: {
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    paddingBottom: space.xxl,
    gap: space.lg,
  },
  headerBlock: {
    gap: space.xs,
  },
  dailyRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: space.sm,
  },
  cardGap: {
    gap: space.md,
  },
  noMarginBottom: {
    marginBottom: 0,
  },
  scrubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 24,
  },
  posRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
  },
  tradeButtons: {
    flexDirection: 'row',
    gap: space.sm,
  },
  tradeBtn: {
    flex: 1,
  },
  tradesSection: {
    gap: space.md,
  },
  listCard: {
    paddingHorizontal: space.lg,
  },
  tradeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: 14,
  },
  circleIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tradeInfo: {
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
