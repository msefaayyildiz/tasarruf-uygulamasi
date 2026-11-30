import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Donut } from '@/components/Donut';
import { Icon } from '@/components/Icon';
import { BarChart } from '@/components/charts/BarChart';
import {
  AppText,
  Card,
  CategoryBadge,
  Divider,
  EmptyState,
  IconButton,
  LegendDot,
  ProgressBar,
  ScreenHeader,
  SectionHeader,
  Segmented,
  type SegmentOption,
} from '@/components/ui';
import { getCategory } from '@/lib/categories';
import { formatTL } from '@/lib/format';
import {
  buckets,
  byCategory,
  getRange,
  inRange,
  resistRate,
  savingStreak,
  topItems,
  totals,
} from '@/lib/stats';
import type { Period } from '@/lib/types';
import { useStore } from '@/store/useStore';
import { radius, space, useTheme } from '@/theme';

const PERIOD_OPTIONS: SegmentOption<Period>[] = [
  { value: 'week', label: 'Hafta' },
  { value: 'month', label: 'Ay' },
  { value: 'year', label: 'Yıl' },
];

interface CategoryRow {
  key: string;
  categoryId: string;
  label: string;
  color: string;
  total: number;
  isMergedOther?: boolean;
}

function formatSignedAmount(value: number, prefix: '+' | '−'): string {
  if (value <= 0) return formatTL(0);
  return `${prefix}${formatTL(value)}`;
}

function formatNetAmount(net: number): string {
  if (net === 0) return formatTL(0);
  return `${net > 0 ? '+' : '−'}${formatTL(net)}`;
}

export default function StatsScreen() {
  const { c } = useTheme();
  const transactions = useStore((s) => s.transactions);

  const [period, setPeriod] = useState<Period>('month');
  const [offset, setOffset] = useState(0);

  const {
    range,
    currentTotals,
    prevTotals,
    chartBuckets,
    categoryRows,
    topExpenses,
    topSavings,
  } = useMemo(() => {
    const currentRange = getRange(period, offset);
    const currentTxs = inRange(transactions, currentRange);
    const curTotals = totals(currentTxs);

    const prevRange = getRange(period, offset - 1);
    const previousTotals = totals(inRange(transactions, prevRange));

    const periodBuckets = buckets(transactions, period, currentRange);

    const rawCats = byCategory(currentTxs, 'expense');
    const toRow = (categoryId: string, total: number, isMergedOther = false): CategoryRow => {
      const cat = getCategory(categoryId);
      return {
        key: isMergedOther ? 'merged_other' : categoryId,
        categoryId,
        label: cat.label,
        color: cat.color,
        total,
        isMergedOther,
      };
    };

    let catRows: CategoryRow[] = [];
    if (rawCats.length > 0 && rawCats.length <= 5) {
      catRows = rawCats.map((item) => toRow(item.categoryId, item.total));
    } else if (rawCats.length > 5) {
      const top = rawCats.slice(0, 5);
      const restTotal = rawCats.slice(5).reduce((sum, item) => sum + item.total, 0);
      const otherIdx = top.findIndex((item) => item.categoryId === 'other');
      if (otherIdx >= 0) {
        catRows = top
          .map((item, idx) =>
            idx === otherIdx
              ? toRow('other', item.total + restTotal, true)
              : toRow(item.categoryId, item.total),
          )
          .sort((a, b) => b.total - a.total);
      } else {
        catRows = [
          ...top.map((item) => toRow(item.categoryId, item.total)),
          {
            key: 'merged_other',
            categoryId: 'other',
            label: 'Diğer',
            color: getCategory('other').color,
            total: restTotal,
            isMergedOther: true,
          },
        ];
      }
    }

    return {
      range: currentRange,
      currentTotals: curTotals,
      prevTotals: previousTotals,
      chartBuckets: periodBuckets,
      categoryRows: catRows,
      topExpenses: topItems(currentTxs, 'expense', 5),
      topSavings: topItems(currentTxs, 'saving', 3),
    };
  }, [transactions, period, offset]);

  const streak = useMemo(() => savingStreak(transactions), [transactions]);

  const handlePeriodChange = (next: Period) => {
    if (next === period) return;
    setPeriod(next);
    setOffset(0);
  };

  let expenseDiff: { text: string; icon: 'trendUp' | 'trendDown'; color: string } | null = null;
  if (prevTotals.expense > 0) {
    const pct = Math.round(((currentTotals.expense - prevTotals.expense) / prevTotals.expense) * 100);
    if (pct < 0) {
      expenseDiff = {
        text: `Önceki döneme göre %${Math.abs(pct)} daha az harcama`,
        icon: 'trendDown',
        color: c.positive,
      };
    } else if (pct > 0) {
      expenseDiff = {
        text: `Önceki döneme göre %${pct} daha fazla harcama`,
        icon: 'trendUp',
        color: c.negative,
      };
    } else {
      expenseDiff = {
        text: 'Önceki döneme göre harcama aynı seviyede',
        icon: 'trendUp',
        color: c.textSecondary,
      };
    }
  }

  const wantNeedTotal = currentTotals.want + currentTotals.need;
  const wantPct = wantNeedTotal > 0 ? Math.round((currentTotals.want / wantNeedTotal) * 100) : 0;
  const needPct = wantNeedTotal > 0 ? 100 - wantPct : 0;

  const resist = resistRate(currentTotals);
  const resistPct = Math.round(resist * 100);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.bg }]} edges={['top']}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}>
        {/* 1. Başlık */}
        <ScreenHeader title="Analiz" subtitle={range.label} />

        {/* 2. Dönem seçici ve tarih aralığı */}
        <View style={styles.periodBlock}>
          <Segmented options={PERIOD_OPTIONS} value={period} onChange={handlePeriodChange} />
          <View style={styles.rangeRow}>
            <IconButton
              icon="chevronLeft"
              accessibilityLabel="Önceki dönem"
              size={40}
              onPress={() => setOffset((o) => o - 1)}
            />
            <AppText variant="callout" tone="secondary" style={styles.rangeLabel} numberOfLines={1}>
              {range.label}
            </AppText>
            <IconButton
              icon="chevronRight"
              accessibilityLabel="Sonraki dönem"
              size={40}
              disabled={offset === 0}
              onPress={() => setOffset((o) => Math.min(0, o + 1))}
            />
          </View>
        </View>

        {/* 3. Genel bakış kartı */}
        <Card style={styles.cardGap}>
          <AppText variant="overline" tone="tertiary">
            Bu dönem
          </AppText>

          <View style={styles.metricGrid}>
            <View style={styles.metricRow}>
              <View style={styles.metricCell}>
                <AppText variant="overline" tone="tertiary">
                  Harcama
                </AppText>
                <AppText variant="title2" tone="primary" numeric numberOfLines={1} adjustsFontSizeToFit>
                  {formatSignedAmount(currentTotals.expense, '−')}
                </AppText>
              </View>
              <View style={styles.metricCell}>
                <AppText variant="overline" tone="tertiary">
                  Vazgeçildi
                </AppText>
                <AppText variant="title2" tone="positive" numeric numberOfLines={1} adjustsFontSizeToFit>
                  {formatSignedAmount(currentTotals.saving, '+')}
                </AppText>
              </View>
            </View>

            <View style={styles.metricRow}>
              <View style={styles.metricCell}>
                <AppText variant="overline" tone="tertiary">
                  Gelir
                </AppText>
                <AppText variant="title2" tone="income" numeric numberOfLines={1} adjustsFontSizeToFit>
                  {formatSignedAmount(currentTotals.income, '+')}
                </AppText>
              </View>
              <View style={styles.metricCell}>
                <AppText variant="overline" tone="tertiary">
                  Net
                </AppText>
                <AppText
                  variant="title2"
                  tone={currentTotals.net >= 0 ? 'positive' : 'negative'}
                  numeric
                  numberOfLines={1}
                  adjustsFontSizeToFit>
                  {formatNetAmount(currentTotals.net)}
                </AppText>
              </View>
            </View>
          </View>

          {expenseDiff ? (
            <>
              <Divider />
              <View style={styles.diffRow}>
                <Icon name={expenseDiff.icon} size={14} color={expenseDiff.color} />
                <AppText variant="caption" color={expenseDiff.color} style={styles.diffText}>
                  {expenseDiff.text}
                </AppText>
              </View>
            </>
          ) : null}
        </Card>

        {/* 4. Harcama ve vazgeçilen çubuk grafik */}
        <Card>
          <SectionHeader title="Harcama ve vazgeçilen" />
          {/* key: dönem değişince seçili sütun sıfırlanır */}
          <BarChart key={`${period}:${offset}`} data={chartBuckets} period={period} />
        </Card>

        {/* 5. Kategoriler */}
        <Card>
          <SectionHeader title="Kategoriler" />
          {categoryRows.length === 0 ? (
            <EmptyState icon="empty" title="Bu dönemde harcama yok" />
          ) : (
            <View style={styles.catContent}>
              <View style={styles.donutWrap}>
                <Donut
                  size={132}
                  thickness={14}
                  slices={categoryRows.map((r) => ({
                    value: r.total,
                    color: r.isMergedOther ? c.textTertiary : r.color,
                  }))}>
                  <AppText variant="overline" tone="tertiary">
                    Toplam
                  </AppText>
                  <AppText
                    variant="headline"
                    numeric
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    style={styles.donutTotal}>
                    {formatTL(currentTotals.expense, { compact: currentTotals.expense >= 100_000 })}
                  </AppText>
                </Donut>
              </View>

              <View style={styles.catList}>
                {categoryRows.map((row) => {
                  const rowColor = row.isMergedOther ? c.textTertiary : row.color;
                  const share = currentTotals.expense > 0 ? row.total / currentTotals.expense : 0;
                  const pct = Math.round(share * 100);
                  return (
                    <View key={row.key} style={styles.catRow}>
                      {row.isMergedOther ? (
                        <View style={[styles.otherBadge, { backgroundColor: c.surfaceAlt }]}>
                          <Icon name="other" size={15} color={c.textTertiary} />
                        </View>
                      ) : (
                        <CategoryBadge categoryId={row.categoryId} size={32} />
                      )}
                      <View style={styles.catMiddle}>
                        <View style={styles.catTopRow}>
                          <AppText variant="bodyMedium" numberOfLines={1} style={styles.catLabel}>
                            {row.label}
                          </AppText>
                          <View style={styles.catRight}>
                            <AppText variant="callout" numeric>
                              {formatTL(row.total)}
                            </AppText>
                            <AppText variant="caption" tone="tertiary" numeric>
                              %{pct}
                            </AppText>
                          </View>
                        </View>
                        <ProgressBar value={share} color={rowColor} height={4} />
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>
          )}
        </Card>

        {/* 6. Keyfi ve zorunlu & Vazgeçme oranı */}
        <Card style={styles.cardGap}>
          <SectionHeader title="Keyfi ve zorunlu" style={styles.noMarginBottom} />
          {wantNeedTotal > 0 ? (
            <View style={styles.wantNeedBlock}>
              <View
                style={[
                  styles.stackedTrack,
                  {
                    backgroundColor: c.surfaceAlt,
                    gap: currentTotals.want > 0 && currentTotals.need > 0 ? 2 : 0,
                  },
                ]}>
                {currentTotals.want > 0 && (
                  <View
                    style={[
                      styles.stackedSegment,
                      { flex: currentTotals.want, backgroundColor: c.want },
                    ]}
                  />
                )}
                {currentTotals.need > 0 && (
                  <View
                    style={[
                      styles.stackedSegment,
                      { flex: currentTotals.need, backgroundColor: c.need },
                    ]}
                  />
                )}
              </View>

              <View style={styles.wantNeedColumns}>
                <View style={styles.wantNeedCol}>
                  <LegendDot color={c.want} label="Keyfi" />
                  <View style={styles.wantNeedAmountRow}>
                    <AppText variant="bodyMedium" numeric>
                      {formatTL(currentTotals.want)}
                    </AppText>
                    <AppText variant="caption" tone="tertiary" numeric>
                      %{wantPct}
                    </AppText>
                  </View>
                </View>

                <View style={[styles.wantNeedCol, styles.wantNeedColRight]}>
                  <LegendDot color={c.need} label="Zorunlu" />
                  <View style={styles.wantNeedAmountRow}>
                    <AppText variant="bodyMedium" numeric>
                      {formatTL(currentTotals.need)}
                    </AppText>
                    <AppText variant="caption" tone="tertiary" numeric>
                      %{needPct}
                    </AppText>
                  </View>
                </View>
              </View>
            </View>
          ) : (
            <AppText variant="caption" tone="secondary">
              Bu dönemde keyfi veya zorunlu harcama yok.
            </AppText>
          )}

          <Divider />

          <View style={styles.resistBlock}>
            <View style={styles.resistHeader}>
              <AppText variant="headline">Vazgeçme oranı</AppText>
              <AppText variant="title2" tone="positive" numeric>
                %{resistPct}
              </AppText>
            </View>
            <ProgressBar value={resist} color={c.positive} />
            <AppText variant="caption" tone="secondary">
              Keyfi isteklerinden vazgeçme oranın
            </AppText>
          </View>
        </Card>

        {/* 7. Öne çıkanlar */}
        <Card style={styles.cardGap}>
          <SectionHeader title="Öne çıkanlar" style={styles.noMarginBottom} />
          {topExpenses.length === 0 && topSavings.length === 0 ? (
            <EmptyState icon="empty" title="Bu dönemde kayıt yok" />
          ) : (
            <>
              <View style={styles.rankSection}>
                <AppText variant="overline" tone="tertiary">
                  En çok harcanan
                </AppText>
                {topExpenses.length === 0 ? (
                  <AppText variant="caption" tone="secondary">
                    Bu dönemde harcama yok.
                  </AppText>
                ) : (
                  <View>
                    {topExpenses.map((item, i) => (
                      <View
                        key={`expense-${item.title}-${i}`}
                        style={[
                          styles.rankRow,
                          i < topExpenses.length - 1 && {
                            borderBottomWidth: StyleSheet.hairlineWidth,
                            borderBottomColor: c.border,
                          },
                        ]}>
                        <AppText variant="caption" tone="tertiary" numeric style={styles.rankIndex}>
                          {i + 1}
                        </AppText>
                        <View style={styles.rankInfo}>
                          <AppText variant="bodyMedium" numberOfLines={1}>
                            {item.title}
                          </AppText>
                          <AppText variant="caption" tone="secondary">
                            {item.count} kez
                          </AppText>
                        </View>
                        <AppText variant="callout" tone="primary" numeric>
                          {`−${formatTL(item.total)}`}
                        </AppText>
                      </View>
                    ))}
                  </View>
                )}
              </View>

              {topSavings.length > 0 && (
                <>
                  <Divider />
                  <View style={styles.rankSection}>
                    <AppText variant="overline" tone="tertiary">
                      En çok vazgeçilen
                    </AppText>
                    <View>
                      {topSavings.map((item, i) => (
                        <View
                          key={`saving-${item.title}-${i}`}
                          style={[
                            styles.rankRow,
                            i < topSavings.length - 1 && {
                              borderBottomWidth: StyleSheet.hairlineWidth,
                              borderBottomColor: c.border,
                            },
                          ]}>
                          <AppText variant="caption" tone="tertiary" numeric style={styles.rankIndex}>
                            {i + 1}
                          </AppText>
                          <View style={styles.rankInfo}>
                            <AppText variant="bodyMedium" numberOfLines={1}>
                              {item.title}
                            </AppText>
                            <AppText variant="caption" tone="secondary">
                              {item.count} kez
                            </AppText>
                          </View>
                          <AppText variant="callout" tone="positive" numeric>
                            {`+${formatTL(item.total)}`}
                          </AppText>
                        </View>
                      ))}
                    </View>
                  </View>
                </>
              )}
            </>
          )}
        </Card>

        {/* 8. Seri kartı */}
        <Card>
          <View style={styles.streakRow}>
            <View style={[styles.streakCircle, { backgroundColor: c.wantSoft }]}>
              <Icon name="streak" size={20} color={c.want} />
            </View>
            <AppText
              variant="bodyMedium"
              tone={streak > 0 ? 'primary' : 'secondary'}
              style={styles.streakText}>
              {streak > 0
                ? `${streak} gündür her gün en az bir şeyden vazgeçtin`
                : 'Bugün bir harcamadan vazgeçerek seriyi başlat'}
            </AppText>
          </View>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scrollContent: {
    padding: space.lg,
    gap: space.lg,
    paddingBottom: space.xxl,
  },
  periodBlock: {
    gap: space.sm,
  },
  rangeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
  },
  rangeLabel: {
    flex: 1,
    textAlign: 'center',
  },
  cardGap: {
    gap: space.lg,
  },
  noMarginBottom: {
    marginBottom: 0,
  },
  metricGrid: {
    gap: space.lg,
  },
  metricRow: {
    flexDirection: 'row',
    gap: space.lg,
  },
  metricCell: {
    flex: 1,
    gap: space.xs,
  },
  diffRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  diffText: {
    flex: 1,
  },
  catContent: {
    gap: space.lg,
  },
  donutWrap: {
    alignItems: 'center',
  },
  donutTotal: {
    maxWidth: 88,
    textAlign: 'center',
  },
  catList: {
    gap: space.md,
  },
  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  otherBadge: {
    width: 32,
    height: 32,
    borderRadius: 32 * 0.32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catMiddle: {
    flex: 1,
    gap: 6,
  },
  catTopRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  catLabel: {
    flex: 1,
  },
  catRight: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: space.xs,
  },
  wantNeedBlock: {
    gap: space.md,
  },
  stackedTrack: {
    height: 10,
    borderRadius: radius.pill,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  stackedSegment: {
    height: '100%',
    borderRadius: radius.pill,
  },
  wantNeedColumns: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: space.md,
  },
  wantNeedCol: {
    gap: space.xs,
  },
  wantNeedColRight: {
    alignItems: 'flex-end',
  },
  wantNeedAmountRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: space.xs,
  },
  resistBlock: {
    gap: space.sm,
  },
  resistHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  rankSection: {
    gap: space.xs,
  },
  rankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: space.sm,
    gap: space.sm,
  },
  rankIndex: {
    width: 20,
  },
  rankInfo: {
    flex: 1,
    gap: 2,
  },
  streakRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  streakCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  streakText: {
    flex: 1,
  },
});
