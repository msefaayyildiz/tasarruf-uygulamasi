import { useColorScheme, type TextStyle } from 'react-native';

import { useStore } from '@/store/useStore';

/**
 * Tasarım tokenları. Ekranlar yalnız bu anahtarları kullanır; ham renk yazılmaz.
 * Eski anahtarlar (card, cardAlt, input, textMuted, textFaint, red, green, blue ...)
 * yeni anlamlarına takma ad olarak duruyor.
 */
export interface Palette {
  // Yüzeyler
  bg: string;
  surface: string;
  surfaceAlt: string;
  surfaceRaised: string;
  border: string;
  divider: string;
  // Metin
  text: string;
  textSecondary: string;
  textTertiary: string;
  textOnAccent: string;
  // Anlam renkleri
  accent: string;
  accentSoft: string;
  positive: string;
  positiveSoft: string;
  negative: string;
  negativeSoft: string;
  income: string;
  incomeSoft: string;
  want: string;
  wantSoft: string;
  need: string;
  needSoft: string;
  warning: string;
  // Navigasyon
  tabBar: string;
  overlay: string;

  // --- Geriye dönük takma adlar ---
  card: string;
  cardAlt: string;
  input: string;
  textMuted: string;
  textFaint: string;
  red: string;
  redSoft: string;
  green: string;
  greenSoft: string;
  blue: string;
  blueSoft: string;
  hero: string;
  heroText: string;
  heroMuted: string;
}

function withAliases(p: Omit<Palette, 'card' | 'cardAlt' | 'input' | 'textMuted' | 'textFaint' | 'red' | 'redSoft' | 'green' | 'greenSoft' | 'blue' | 'blueSoft' | 'hero' | 'heroText' | 'heroMuted'>): Palette {
  return {
    ...p,
    card: p.surface,
    cardAlt: p.surfaceAlt,
    input: p.surfaceAlt,
    textMuted: p.textSecondary,
    textFaint: p.textTertiary,
    red: p.negative,
    redSoft: p.negativeSoft,
    green: p.positive,
    greenSoft: p.positiveSoft,
    blue: p.income,
    blueSoft: p.incomeSoft,
    hero: p.surface,
    heroText: p.textOnAccent,
    heroMuted: p.textSecondary,
  };
}

export const palettes: Record<'light' | 'dark', Palette> = {
  dark: withAliases({
    bg: '#0B0C0E',
    surface: '#151619',
    surfaceAlt: '#1C1D21',
    surfaceRaised: '#202227',
    border: '#26282D',
    divider: '#202226',
    text: '#F3F4F6',
    textSecondary: '#A0A4AB',
    textTertiary: '#6A6F78',
    textOnAccent: '#FFFFFF',
    accent: '#2EBD85',
    accentSoft: 'rgba(46,189,133,0.14)',
    positive: '#2EBD85',
    positiveSoft: 'rgba(46,189,133,0.14)',
    negative: '#F6465D',
    negativeSoft: 'rgba(246,70,93,0.14)',
    income: '#4C8DFF',
    incomeSoft: 'rgba(76,141,255,0.14)',
    want: '#F0A43A',
    wantSoft: 'rgba(240,164,58,0.14)',
    need: '#8B98AD',
    needSoft: 'rgba(139,152,173,0.16)',
    warning: '#F0A43A',
    tabBar: '#0E0F11',
    overlay: 'rgba(0,0,0,0.6)',
  }),
  light: withAliases({
    bg: '#F5F6F8',
    surface: '#FFFFFF',
    surfaceAlt: '#F0F1F4',
    surfaceRaised: '#FFFFFF',
    border: '#E4E6EA',
    divider: '#EEF0F2',
    text: '#0E1116',
    textSecondary: '#5B616E',
    textTertiary: '#8D939D',
    textOnAccent: '#FFFFFF',
    accent: '#0E9F6E',
    accentSoft: 'rgba(14,159,110,0.10)',
    positive: '#0E9F6E',
    positiveSoft: 'rgba(14,159,110,0.10)',
    negative: '#E5484D',
    negativeSoft: 'rgba(229,72,77,0.10)',
    income: '#2F6FEB',
    incomeSoft: 'rgba(47,111,235,0.10)',
    want: '#C77C0E',
    wantSoft: 'rgba(199,124,14,0.10)',
    need: '#5E6B80',
    needSoft: 'rgba(94,107,128,0.10)',
    warning: '#C77C0E',
    tabBar: '#FFFFFF',
    overlay: 'rgba(0,0,0,0.35)',
  }),
};

/** Ayarlardaki tema tercihini ve sistem temasını birleştirir. */
export function useTheme(): { scheme: 'light' | 'dark'; c: Palette } {
  const mode = useStore((s) => s.settings.themeMode);
  const system = useColorScheme();
  const scheme = mode === 'system' ? (system === 'light' ? 'light' : 'dark') : mode;
  return { scheme, c: palettes[scheme] };
}

export const radius = { xs: 6, sm: 10, md: 14, lg: 20, xl: 28, pill: 999 };
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

/** Yüklenen Inter ağırlıkları (app/_layout.tsx içinde useFonts ile). */
export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

/**
 * Yazı ölçeği. fontWeight yerine fontFamily ile ağırlık seçilir
 * (Android'de özel fontlarda fontWeight güvenilir değil).
 */
export const type = {
  display: { fontFamily: fonts.bold, fontSize: 40, lineHeight: 46, letterSpacing: -1.2 },
  title1: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 34, letterSpacing: -0.6 },
  title2: { fontFamily: fonts.semibold, fontSize: 20, lineHeight: 26, letterSpacing: -0.3 },
  headline: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22, letterSpacing: -0.1 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21 },
  bodyMedium: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 21 },
  callout: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 19 },
  caption: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16 },
  overline: { fontFamily: fonts.semibold, fontSize: 11, lineHeight: 14, letterSpacing: 0.8, textTransform: 'uppercase' },
} satisfies Record<string, TextStyle>;

export type TypeVariant = keyof typeof type;

/** Rakamların hizalı durması için (tutar sütunları). */
export const tabular: TextStyle = { fontVariant: ['tabular-nums'] };
