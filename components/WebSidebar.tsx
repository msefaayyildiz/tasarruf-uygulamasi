import { router, usePathname } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/Icon';
import { AppText, Button, tap } from '@/components/ui';
import { radius, space, useTheme } from '@/theme';

type TabHref = '/' | '/invest' | '/stats' | '/history' | '/settings';

interface NavItem {
  href: TabHref;
  label: string;
  icon: IconName;
}

const NAV_ITEMS: readonly NavItem[] = [
  { href: '/', label: 'Özet', icon: 'home' },
  { href: '/invest', label: 'Yatırım', icon: 'invest' },
  { href: '/stats', label: 'Analiz', icon: 'analytics' },
  { href: '/history', label: 'İşlemler', icon: 'history' },
  { href: '/settings', label: 'Ayarlar', icon: 'settings' },
];

export function WebSidebar() {
  const { c } = useTheme();
  const pathname = usePathname();

  return (
    <View style={[styles.sidebar, { backgroundColor: c.surface, borderRightColor: c.border }]}>
      <View style={styles.brand}>
        <AppText variant="title2">Tasarruf Uygulaması</AppText>
        <AppText variant="caption" tone="tertiary">
          Harcama · Vazgeçme · Yatırım
        </AppText>
      </View>

      <View style={styles.nav}>
        {NAV_ITEMS.map((item) => {
          const active = item.href === '/' ? pathname === '/' || pathname === '/index' : pathname === item.href;
          const color = active ? c.text : c.textSecondary;

          return (
            <Pressable
              key={item.href}
              accessibilityRole="button"
              accessibilityLabel={item.label}
              accessibilityState={{ selected: active }}
              onPress={() => {
                tap();
                router.navigate(item.href);
              }}
              style={(state) => {
                const hovered = (state as { hovered?: boolean }).hovered;
                return [
                  styles.navItem,
                  {
                    backgroundColor: active ? c.surfaceAlt : hovered ? c.surfaceAlt + '80' : 'transparent',
                    opacity: state.pressed ? 0.75 : 1,
                  },
                ];
              }}>
              <Icon name={item.icon} size={20} color={color} />
              <AppText variant="bodyMedium" color={color}>
                {item.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      <Button label="Yeni kayıt" icon="add" onPress={() => router.push('/tx/new')} />
    </View>
  );
}

const styles = StyleSheet.create({
  sidebar: {
    width: 240,
    height: '100%',
    padding: space.lg,
    borderRightWidth: StyleSheet.hairlineWidth,
  },
  brand: {
    gap: space.xs,
    marginBottom: space.xl,
  },
  nav: {
    flex: 1,
    gap: space.xs,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: radius.md,
  },
});
