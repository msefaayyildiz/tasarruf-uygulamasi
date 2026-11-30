import { useId, useRef, useState } from 'react';
import { type GestureResponderEvent, type LayoutChangeEvent, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';

import { useTheme } from '@/theme';

export interface LinePoint {
  t: number;
  v: number;
}

interface LineChartProps {
  points: LinePoint[];
  height?: number;
  color: string;
  baseline?: number;
  onScrub?: (point: LinePoint | null) => void;
}

const PAD_X = 6;
const PAD_TOP = 10;
const PAD_BOTTOM = 10;

export function LineChart({
  points,
  height = 160,
  color,
  baseline,
  onScrub,
}: LineChartProps) {
  const { c } = useTheme();
  const rawId = useId();
  const gradId = `line-grad-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const [width, setWidth] = useState(0);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const lastIndexRef = useRef<number | null>(null);

  if (points.length < 2) {
    return null;
  }

  const plotW = Math.max(1, width - PAD_X * 2);
  const plotH = Math.max(1, height - PAD_TOP - PAD_BOTTOM);

  let minV = points[0].v;
  let maxV = points[0].v;
  for (const p of points) {
    if (p.v < minV) minV = p.v;
    if (p.v > maxV) maxV = p.v;
  }
  if (baseline !== undefined && Number.isFinite(baseline)) {
    if (baseline < minV) minV = baseline;
    if (baseline > maxV) maxV = baseline;
  }

  const span = maxV - minV;
  const toY = (v: number) =>
    span === 0 ? PAD_TOP + plotH / 2 : PAD_TOP + ((maxV - v) / span) * plotH;
  const toX = (i: number) => PAD_X + (i / (points.length - 1)) * plotW;

  const coords = points.map((p, i) => ({ x: toX(i), y: toY(p.v) }));

  let linePath = '';
  for (let i = 0; i < coords.length; i++) {
    linePath += `${i === 0 ? 'M' : ' L'} ${coords[i].x.toFixed(2)} ${coords[i].y.toFixed(2)}`;
  }

  const baseBottomY = (PAD_TOP + plotH).toFixed(2);
  const areaPath =
    `${linePath} L ${coords[coords.length - 1].x.toFixed(2)} ${baseBottomY}` +
    ` L ${coords[0].x.toFixed(2)} ${baseBottomY} Z`;

  const baselineY =
    baseline !== undefined && Number.isFinite(baseline) ? toY(baseline) : null;

  const safeIndex =
    activeIndex !== null && activeIndex >= 0 && activeIndex < points.length
      ? activeIndex
      : null;
  const activeCoord = safeIndex !== null ? coords[safeIndex] : null;

  const onLayout = (e: LayoutChangeEvent) => {
    const nextW = Math.floor(e.nativeEvent.layout.width);
    if (nextW !== width) setWidth(nextW);
  };

  const handleScrub = (e: GestureResponderEvent) => {
    if (width <= 0) return;
    const rel = (e.nativeEvent.locationX - PAD_X) / plotW;
    const clamped = Math.max(0, Math.min(1, rel));
    const idx = Math.round(clamped * (points.length - 1));
    if (idx !== lastIndexRef.current) {
      lastIndexRef.current = idx;
      setActiveIndex(idx);
      onScrub?.(points[idx]);
    }
  };

  const endScrub = () => {
    if (lastIndexRef.current !== null) {
      lastIndexRef.current = null;
      setActiveIndex(null);
      onScrub?.(null);
    }
  };

  return (
    <View onLayout={onLayout} style={[styles.container, { height }]}>
      {width > 0 && (
        <>
          <Svg width={width} height={height}>
            <Defs>
              <LinearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={color} stopOpacity={0.18} />
                <Stop offset="1" stopColor={color} stopOpacity={0} />
              </LinearGradient>
            </Defs>

            {baselineY !== null && (
              <Line
                x1={PAD_X}
                y1={baselineY}
                x2={PAD_X + plotW}
                y2={baselineY}
                stroke={c.divider}
                strokeWidth={1}
                strokeDasharray="4,4"
              />
            )}

            <Path d={areaPath} fill={`url(#${gradId})`} />
            <Path
              d={linePath}
              fill="none"
              stroke={color}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {activeCoord !== null && (
              <>
                <Line
                  x1={activeCoord.x}
                  y1={PAD_TOP}
                  x2={activeCoord.x}
                  y2={PAD_TOP + plotH}
                  stroke={c.textTertiary}
                  strokeWidth={1}
                  strokeDasharray="3,3"
                />
                <Circle
                  cx={activeCoord.x}
                  cy={activeCoord.y}
                  r={7}
                  fill={color}
                  fillOpacity={0.22}
                />
                <Circle
                  cx={activeCoord.x}
                  cy={activeCoord.y}
                  r={4}
                  fill={color}
                  stroke={c.surface}
                  strokeWidth={1.5}
                />
              </>
            )}
          </Svg>

          <View
            style={styles.overlay}
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onResponderTerminationRequest={() => false}
            onResponderGrant={handleScrub}
            onResponderMove={handleScrub}
            onResponderRelease={endScrub}
            onResponderTerminate={endScrub}
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    position: 'relative',
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'transparent',
  },
});
