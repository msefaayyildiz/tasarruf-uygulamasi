import { useMemo, useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, View } from 'react-native';
import Svg, { G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { AppText, EmptyState, LegendDot, tap } from '@/components/ui';
import { formatTL, MONTHS, MONTHS_SHORT } from '@/lib/format';
import type { Bucket } from '@/lib/stats';
import type { Period } from '@/lib/types';
import { radius, space, useTheme } from '@/theme';

interface BarChartProps {
  data: Bucket[];
  period: Period;
  height?: number;
}

interface Scale {
  max: number;
  ticks: number[];
}

const Y_AXIS_WIDTH = 52;
const RIGHT_PAD = 6;
const TOP_PAD = 10;
const X_AXIS_HEIGHT = 24;
const GRID_STEPS = 3;

function computeScale(rawMax: number): Scale {
  if (rawMax <= 0) {
    return { max: 90, ticks: [0, 30, 60, 90] };
  }
  const niceBases = [1, 2, 2.5, 5, 10];
  const roughStep = rawMax / GRID_STEPS;
  const mag = Math.pow(10, Math.floor(Math.log10(roughStep)));

  let step = roughStep;
  for (const base of niceBases) {
    const candidate = base * mag;
    const adjusted = candidate < 1 && rawMax >= 1 ? Math.ceil(candidate) : candidate;
    if (adjusted * GRID_STEPS >= rawMax) {
      step = adjusted;
      break;
    }
  }

  const ticks: number[] = [];
  for (let i = 0; i <= GRID_STEPS; i++) {
    ticks.push(Math.round(step * i * 100) / 100);
  }
  return { max: Math.round(step * GRID_STEPS * 100) / 100, ticks };
}

function shouldShowXLabel(period: Period, index: number): boolean {
  if (period === 'month') {
    const day = index + 1;
    return day === 1 || (day % 5 === 0 && day <= 30);
  }
  return true;
}

function formatTooltipLabel(bucket: Bucket, period: Period): string {
  const d = new Date(bucket.start);
  if (period === 'week') {
    return `${bucket.label}, ${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
  }
  if (period === 'month') {
    return `${bucket.label} ${MONTHS_SHORT[d.getMonth()]}`;
  }
  return MONTHS[d.getMonth()];
}

/** Sadece üst köşeleri yuvarlatılmış dikdörtgen SVG yolu. */
function topRoundedBarPath(x: number, y: number, w: number, h: number, r: number): string {
  const cr = Math.min(r, w / 2, h);
  if (cr <= 0.1) {
    return `M ${x} ${y} H ${x + w} V ${y + h} H ${x} Z`;
  }
  return [
    `M ${x} ${y + h}`,
    `V ${y + cr}`,
    `A ${cr} ${cr} 0 0 1 ${x + cr} ${y}`,
    `H ${x + w - cr}`,
    `A ${cr} ${cr} 0 0 1 ${x + w} ${y + cr}`,
    `V ${y + h}`,
    'Z',
  ].join(' ');
}

export function BarChart({ data, period, height = 180 }: BarChartProps) {
  const { c } = useTheme();
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);

  const hasData = useMemo(
    () => data.some((b) => b.expense > 0 || b.saving > 0),
    [data],
  );

  const periodTotals = useMemo(
    () =>
      data.reduce(
        (acc, b) => ({
          expense: acc.expense + b.expense,
          saving: acc.saving + b.saving,
        }),
        { expense: 0, saving: 0 },
      ),
    [data],
  );

  const scale = useMemo(() => {
    const rawMax = data.reduce((m, b) => Math.max(m, b.expense, b.saving), 0);
    return computeScale(rawMax);
  }, [data]);

  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.floor(e.nativeEvent.layout.width);
    if (w !== width) setWidth(w);
  };

  if (!hasData) {
    return <EmptyState icon="analytics" title="Bu dönemde kayıt yok" />;
  }

  const plotWidth = Math.max(0, width - Y_AXIS_WIDTH - RIGHT_PAD);
  const plotHeight = Math.max(40, height - TOP_PAD - X_AXIS_HEIGHT);
  const n = data.length || 1;
  const slotWidth = plotWidth / n;
  const barGap = slotWidth > 14 ? 2 : 1;
  const groupPad = Math.max(1, slotWidth * 0.16);
  const barWidth = Math.min(10, Math.max(1.5, (slotWidth - groupPad * 2 - barGap) / 2));
  const pairWidth = barWidth * 2 + barGap;
  const baseY = TOP_PAD + plotHeight;

  const selectedBucket = selected !== null ? data[selected] : undefined;
  const infoLabel = selectedBucket ? formatTooltipLabel(selectedBucket, period) : 'Dönem toplamı';
  const infoExpense = selectedBucket ? selectedBucket.expense : periodTotals.expense;
  const infoSaving = selectedBucket ? selectedBucket.saving : periodTotals.saving;

  return (
    <View style={styles.root}>
      {/* Sabit yükseklikli bilgi satırı: seçim yoksa dönem toplamı gösterilir */}
      <View style={[styles.infoRow, { backgroundColor: c.surfaceAlt }]}>
        <AppText variant="callout" numberOfLines={1} style={styles.infoLabel}>
          {infoLabel}
        </AppText>
        <View style={styles.infoValues}>
          <AppText variant="caption" tone="secondary" numeric>
            {'Harcama '}
            <AppText variant="caption" tone="primary" numeric>
              {formatTL(infoExpense)}
            </AppText>
          </AppText>
          <AppText variant="caption" tone="secondary" numeric>
            {'Vazgeçildi '}
            <AppText variant="caption" tone="positive" numeric>
              {formatTL(infoSaving)}
            </AppText>
          </AppText>
        </View>
      </View>

      {/* Grafik alanı */}
      <View onLayout={onLayout} style={{ height }}>
        {width > 0 && (
          <>
            <Svg width={width} height={height}>
              {/* 3 kesikli yatay ızgara çizgisi, taban çizgisi ve Y ekseni etiketleri */}
              {scale.ticks.map((tick) => {
                const ratio = scale.max > 0 ? tick / scale.max : 0;
                const y = baseY - ratio * plotHeight;
                const isBase = tick === 0;
                return (
                  <G key={tick}>
                    <Line
                      x1={Y_AXIS_WIDTH}
                      y1={y}
                      x2={Y_AXIS_WIDTH + plotWidth}
                      y2={y}
                      stroke={c.divider}
                      strokeWidth={1}
                      strokeDasharray={isBase ? undefined : '3,3'}
                    />
                    <SvgText
                      x={Y_AXIS_WIDTH - 6}
                      y={y + 4}
                      fill={c.textTertiary}
                      fontFamily="Inter_500Medium"
                      fontSize={12}
                      textAnchor="end">
                      {formatTL(tick, { compact: true })}
                    </SvgText>
                  </G>
                );
              })}

              {/* Sütun grupları */}
              {data.map((b, i) => {
                const slotX = Y_AXIS_WIDTH + i * slotWidth;
                const groupX = slotX + (slotWidth - pairWidth) / 2;
                const isSelected = selected === i;
                const isDimmed = selected !== null && !isSelected;

                const expH =
                  b.expense > 0
                    ? Math.max(2, (b.expense / scale.max) * plotHeight)
                    : 0;
                const savH =
                  b.saving > 0
                    ? Math.max(2, (b.saving / scale.max) * plotHeight)
                    : 0;

                const barRadius = Math.min(3, barWidth / 2);

                return (
                  <G key={`${b.start}-${i}`}>
                    {isSelected && (
                      <Rect
                        x={slotX + 1}
                        y={TOP_PAD - 2}
                        width={Math.max(0, slotWidth - 2)}
                        height={plotHeight + 4}
                        rx={radius.xs}
                        fill={c.surfaceAlt}
                        opacity={0.7}
                      />
                    )}
                    <G opacity={isDimmed ? 0.35 : 1}>
                      {expH > 0 && (
                        <Path
                          d={topRoundedBarPath(groupX, baseY - expH, barWidth, expH, barRadius)}
                          fill={c.text}
                          fillOpacity={0.85}
                        />
                      )}
                      {savH > 0 && (
                        <Path
                          d={topRoundedBarPath(
                            groupX + barWidth + barGap,
                            baseY - savH,
                            barWidth,
                            savH,
                            barRadius,
                          )}
                          fill={c.positive}
                        />
                      )}
                    </G>
                    {shouldShowXLabel(period, i) && (
                      <SvgText
                        x={slotX + slotWidth / 2}
                        y={baseY + 16}
                        fill={isSelected ? c.text : c.textTertiary}
                        fontFamily={isSelected ? 'Inter_600SemiBold' : 'Inter_500Medium'}
                        fontSize={period === 'year' ? 10 : 11}
                        textAnchor="middle">
                        {b.label}
                      </SvgText>
                    )}
                  </G>
                );
              })}
            </Svg>

            {/* Dokunmatik sütun katmanı */}
            <View
              style={[
                styles.touchOverlay,
                { left: Y_AXIS_WIDTH, width: plotWidth, height },
              ]}>
              {data.map((b, i) => (
                <Pressable
                  key={`${b.start}-hit-${i}`}
                  accessibilityRole="button"
                  accessibilityLabel={`${formatTooltipLabel(b, period)}: Harcama ${formatTL(b.expense)}, Vazgeçildi ${formatTL(b.saving)}`}
                  onPress={() => {
                    tap();
                    setSelected((cur) => (cur === i ? null : i));
                  }}
                  style={styles.touchSlot}
                />
              ))}
            </View>
          </>
        )}
      </View>

      {/* Gösterge */}
      <View style={styles.legend}>
        <LegendDot color={c.text} label="Harcama" />
        <LegendDot color={c.positive} label="Vazgeçildi" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.sm },
  infoRow: {
    height: 36,
    borderRadius: radius.sm,
    paddingHorizontal: space.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  infoLabel: { flex: 1 },
  infoValues: { flexDirection: 'row', alignItems: 'center', gap: space.md, flexShrink: 0 },
  touchOverlay: {
    position: 'absolute',
    top: 0,
    flexDirection: 'row',
  },
  touchSlot: { flex: 1, height: '100%' },
  legend: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: space.lg,
    paddingTop: space.xs,
  },
});
