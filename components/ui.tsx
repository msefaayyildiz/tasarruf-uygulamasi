import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ColorValue,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { Icon, type IconName } from '@/components/Icon';
import { categoriesFor, getCategory } from '@/lib/categories';
import type { TxKind } from '@/lib/types';
import { radius, space, tabular, type as typeScale, useTheme, type TypeVariant } from '@/theme';

/** Hafif dokunsal geri bildirim. */
export function tap() {
  Haptics.selectionAsync().catch(() => {});
}

// ---------------------------------------------------------------- Metin

type Tone = 'primary' | 'secondary' | 'tertiary' | 'positive' | 'negative' | 'income' | 'onAccent';

export function AppText({
  variant = 'body',
  tone = 'primary',
  color,
  numeric,
  style,
  ...rest
}: TextProps & {
  variant?: TypeVariant;
  tone?: Tone;
  /** tone yerine doğrudan renk */
  color?: ColorValue;
  /** Rakamları sabit genişlikte göster (tutarlar için). */
  numeric?: boolean;
}) {
  const { c } = useTheme();
  const toneColor: Record<Tone, string> = {
    primary: c.text,
    secondary: c.textSecondary,
    tertiary: c.textTertiary,
    positive: c.positive,
    negative: c.negative,
    income: c.income,
    onAccent: c.textOnAccent,
  };
  return (
    <Text
      {...rest}
      style={[typeScale[variant] as TextStyle, { color: color ?? toneColor[tone] }, numeric && tabular, style]}
    />
  );
}

// ---------------------------------------------------------------- Yüzeyler

export function Card({
  children,
  style,
  padded = true,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  padded?: boolean;
}) {
  const { c } = useTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: c.surface, borderColor: c.border },
        padded && { padding: space.lg },
        style,
      ]}>
      {children}
    </View>
  );
}

/** Kart ya da liste üstündeki küçük başlık; sağda isteğe bağlı bir eylem. */
export function SectionHeader({
  title,
  action,
  onAction,
  style,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  return (
    <View style={[styles.sectionRow, style]}>
      <AppText variant="headline">{title}</AppText>
      {action && onAction ? (
        <Pressable onPress={onAction} hitSlop={10}>
          <AppText variant="callout" color={c.accent}>
            {action}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Eski API: <SectionTitle right={...}>Başlık</SectionTitle> */
export function SectionTitle({ children, right }: { children: string; right?: ReactNode }) {
  return (
    <View style={styles.sectionRow}>
      <AppText variant="headline">{children}</AppText>
      {right}
    </View>
  );
}

export function Divider({ inset = 0 }: { inset?: number }) {
  const { c } = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.border, marginLeft: inset }} />;
}

// ---------------------------------------------------------------- Düğmeler

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'positive';

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled,
  size = 'lg',
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  icon?: IconName;
  disabled?: boolean;
  size?: 'md' | 'lg';
  style?: StyleProp<ViewStyle>;
}) {
  const { c, scheme } = useTheme();
  const look: Record<ButtonVariant, { bg: string; fg: string; border?: string }> = {
    primary: { bg: scheme === 'dark' ? c.text : '#0E1116', fg: scheme === 'dark' ? '#0B0C0E' : '#FFFFFF' },
    positive: { bg: c.positive, fg: c.textOnAccent },
    secondary: { bg: c.surfaceAlt, fg: c.text },
    danger: { bg: 'transparent', fg: c.negative, border: c.negative },
    ghost: { bg: 'transparent', fg: c.textSecondary },
  };
  const l = look[variant];
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [
        styles.button,
        size === 'md' && styles.buttonMd,
        { backgroundColor: l.bg, borderColor: l.border ?? 'transparent', opacity: disabled ? 0.4 : pressed ? 0.75 : 1 },
        style,
      ]}>
      {icon ? <Icon name={icon} size={18} color={l.fg} /> : null}
      <AppText variant={size === 'lg' ? 'headline' : 'callout'} color={l.fg}>
        {label}
      </AppText>
    </Pressable>
  );
}

export function IconButton({
  icon,
  onPress,
  accessibilityLabel,
  size = 40,
  tone = 'surface',
  disabled,
}: {
  icon: IconName;
  onPress: () => void;
  accessibilityLabel: string;
  size?: number;
  tone?: 'surface' | 'plain' | 'accent';
  disabled?: boolean;
}) {
  const { c } = useTheme();
  const bg = tone === 'surface' ? c.surfaceAlt : tone === 'accent' ? c.accent : 'transparent';
  const fg = tone === 'accent' ? c.textOnAccent : c.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      hitSlop={6}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [
        styles.iconButton,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: bg, opacity: disabled ? 0.35 : pressed ? 0.7 : 1 },
      ]}>
      <Icon name={icon} size={Math.round(size * 0.5)} color={fg} />
    </Pressable>
  );
}

// ---------------------------------------------------------------- Seçiciler

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  icon?: IconName;
  /** Seçiliyken metin/ikon rengi (varsayılan: ana metin rengi) */
  activeColor?: string;
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  style,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (v: T) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  return (
    <View style={[styles.segment, { backgroundColor: c.surfaceAlt }, style]}>
      {options.map((o) => {
        const active = o.value === value;
        const fg = active ? (o.activeColor ?? c.text) : c.textSecondary;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => {
              if (!active) tap();
              onChange(o.value);
            }}
            style={[styles.segmentItem, active && [styles.segmentActive, { backgroundColor: c.surfaceRaised, borderColor: c.border }]]}>
            {o.icon ? <Icon name={o.icon} size={15} color={fg} /> : null}
            <AppText variant="callout" color={fg} numberOfLines={1}>
              {o.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chip({
  label,
  icon,
  active,
  color,
  onPress,
}: {
  label: string;
  icon?: IconName;
  active: boolean;
  /** Aktifken kullanılacak vurgu */
  color?: string;
  onPress: () => void;
}) {
  const { c } = useTheme();
  const accent = color ?? c.accent;
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: active ? accent + '1F' : c.surfaceAlt,
          borderColor: active ? accent : 'transparent',
          opacity: pressed ? 0.75 : 1,
        },
      ]}>
      {icon ? <Icon name={icon} size={15} color={active ? accent : c.textSecondary} /> : null}
      <AppText variant="callout" color={active ? c.text : c.textSecondary}>
        {label}
      </AppText>
    </Pressable>
  );
}

export function CategoryChips({
  kind,
  value,
  onChange,
}: {
  kind: TxKind;
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
      {categoriesFor(kind).map((cat) => (
        <Chip
          key={cat.id}
          label={cat.label}
          icon={cat.icon}
          color={cat.color}
          active={cat.id === value}
          onPress={() => onChange(cat.id)}
        />
      ))}
    </ScrollView>
  );
}

/** Kategori ikonu, yumuşak renkli yuvarlak rozet içinde. */
export function CategoryBadge({ categoryId, size = 40 }: { categoryId: string; size?: number }) {
  const cat = getCategory(categoryId);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.32,
        backgroundColor: cat.color + '24',
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Icon name={cat.icon} size={Math.round(size * 0.48)} color={cat.color} />
    </View>
  );
}

// ---------------------------------------------------------------- Göstergeler

export function ProgressBar({
  value,
  color,
  track,
  height = 6,
}: {
  value: number;
  color: string;
  track?: string;
  height?: number;
}) {
  const { c } = useTheme();
  const pct = Math.max(0, Math.min(1, value));
  return (
    <View style={[styles.track, { height, backgroundColor: track ?? c.surfaceAlt }]}>
      <View style={[styles.fill, { width: `${pct * 100}%`, backgroundColor: color }]} />
    </View>
  );
}

/** Renkli nokta + etiket (grafik açıklamaları için). */
export function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legend}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <AppText variant="caption" tone="secondary">
        {label}
      </AppText>
    </View>
  );
}

export function EmptyState({
  icon = 'empty',
  title,
  subtitle,
  action,
}: {
  icon?: IconName;
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  const { c } = useTheme();
  return (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: c.surfaceAlt }]}>
        <Icon name={icon} size={24} color={c.textSecondary} />
      </View>
      <AppText variant="headline" style={{ textAlign: 'center' }}>
        {title}
      </AppText>
      {subtitle ? (
        <AppText variant="body" tone="secondary" style={{ textAlign: 'center' }}>
          {subtitle}
        </AppText>
      ) : null}
      {action}
    </View>
  );
}

/** Ekran başlığı: büyük başlık, isteğe bağlı alt yazı ve sağda eylem. */
export function ScreenHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <View style={styles.header}>
      <View style={{ flex: 1 }}>
        {subtitle ? (
          <AppText variant="overline" tone="tertiary">
            {subtitle}
          </AppText>
        ) : null}
        <AppText variant="title1">{title}</AppText>
      </View>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.md },
  button: {
    minHeight: 52,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  buttonMd: { minHeight: 42, borderRadius: radius.sm + 2 },
  iconButton: { alignItems: 'center', justifyContent: 'center' },
  segment: { flexDirection: 'row', borderRadius: radius.md, padding: 3 },
  segmentItem: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 9,
    borderRadius: radius.sm + 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'transparent',
  },
  segmentActive: {
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  track: { borderRadius: radius.pill, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.pill },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  empty: { alignItems: 'center', paddingVertical: space.xxl, paddingHorizontal: space.xl, gap: space.sm },
  emptyIcon: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  header: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md, paddingTop: space.sm, paddingBottom: space.lg },
});
