import { SymbolView } from 'expo-symbols';
import type { ColorValue, StyleProp, ViewStyle } from 'react-native';

/**
 * Uygulamadaki tüm ikonlar: iOS'ta SF Symbols, Android/web'de Material Symbols.
 * Yeni ikon gerekirse buraya anlamlı bir anahtarla eklenir; ekranlar ham ad kullanmaz.
 */
export const ICONS = {
  // Navigasyon
  home: { ios: 'house.fill', android: 'home' },
  analytics: { ios: 'chart.bar.xaxis', android: 'bar_chart' },
  history: { ios: 'list.bullet.rectangle', android: 'receipt_long' },
  settings: { ios: 'gearshape.fill', android: 'settings' },
  invest: { ios: 'chart.pie.fill', android: 'pie_chart' },
  // Eylemler
  add: { ios: 'plus', android: 'add' },
  close: { ios: 'xmark', android: 'close' },
  back: { ios: 'chevron.left', android: 'chevron_left' },
  chevronLeft: { ios: 'chevron.left', android: 'chevron_left' },
  chevronRight: { ios: 'chevron.right', android: 'chevron_right' },
  check: { ios: 'checkmark', android: 'check' },
  search: { ios: 'magnifyingglass', android: 'search' },
  trash: { ios: 'trash', android: 'delete' },
  edit: { ios: 'pencil', android: 'edit' },
  calendar: { ios: 'calendar', android: 'calendar_today' },
  note: { ios: 'text.alignleft', android: 'notes' },
  undo: { ios: 'arrow.uturn.backward', android: 'undo' },
  export: { ios: 'square.and.arrow.up', android: 'ios_share' },
  import: { ios: 'square.and.arrow.down', android: 'download' },
  sample: { ios: 'wand.and.stars', android: 'auto_awesome' },
  info: { ios: 'info.circle', android: 'info' },
  sun: { ios: 'sun.max.fill', android: 'light_mode' },
  moon: { ios: 'moon.fill', android: 'dark_mode' },
  palette: { ios: 'paintpalette', android: 'palette' },
  // Yatırım
  deposit: { ios: 'arrow.down.circle.fill', android: 'arrow_circle_down' },
  withdraw: { ios: 'arrow.up.circle.fill', android: 'arrow_circle_up' },
  buy: { ios: 'plus.circle.fill', android: 'add_circle' },
  sell: { ios: 'minus.circle.fill', android: 'do_not_disturb_on' },
  refresh: { ios: 'arrow.clockwise', android: 'refresh' },
  stock: { ios: 'chart.line.uptrend.xyaxis', android: 'candlestick_chart' },
  cash: { ios: 'turkishlirasign.circle.fill', android: 'currency_lira' },
  transfer: { ios: 'arrow.left.arrow.right', android: 'sync_alt' },
  // Anlam
  spend: { ios: 'arrow.up.right', android: 'north_east' },
  save: { ios: 'shield.lefthalf.filled', android: 'savings' },
  income: { ios: 'arrow.down.left', android: 'south_west' },
  target: { ios: 'target', android: 'track_changes' },
  streak: { ios: 'flame.fill', android: 'local_fire_department' },
  trendUp: { ios: 'arrow.up.right', android: 'trending_up' },
  trendDown: { ios: 'arrow.down.right', android: 'trending_down' },
  wallet: { ios: 'wallet.pass.fill', android: 'account_balance_wallet' },
  empty: { ios: 'tray', android: 'inbox' },
  // Kategoriler
  food: { ios: 'fork.knife', android: 'restaurant' },
  coffee: { ios: 'cup.and.saucer.fill', android: 'local_cafe' },
  market: { ios: 'cart.fill', android: 'shopping_cart' },
  transport: { ios: 'bus.fill', android: 'directions_bus' },
  shopping: { ios: 'bag.fill', android: 'shopping_bag' },
  fun: { ios: 'gamecontroller.fill', android: 'sports_esports' },
  bills: { ios: 'doc.text.fill', android: 'receipt' },
  health: { ios: 'cross.case.fill', android: 'medical_services' },
  education: { ios: 'graduationcap.fill', android: 'school' },
  other: { ios: 'square.grid.2x2.fill', android: 'category' },
  salary: { ios: 'briefcase.fill', android: 'work' },
  side: { ios: 'chart.line.uptrend.xyaxis', android: 'show_chart' },
  gift: { ios: 'gift.fill', android: 'redeem' },
  incomeOther: { ios: 'banknote.fill', android: 'payments' },
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({
  name,
  size = 20,
  color,
  style,
}: {
  name: IconName;
  size?: number;
  color: ColorValue;
  style?: StyleProp<ViewStyle>;
}) {
  const n = ICONS[name];
  return (
    <SymbolView
      name={{ ios: n.ios, android: n.android, web: n.android }}
      tintColor={color}
      size={size}
      style={[{ width: size, height: size }, style]}
    />
  );
}
