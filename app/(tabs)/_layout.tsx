import { Tabs } from 'expo-router';
import { TopTabs } from 'expo-router/js-top-tabs';
import type { ComponentProps } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { WebSidebar } from '@/components/WebSidebar';
import { useIsWide } from '@/hooks/useIsWide';
import { fonts, useTheme } from '@/theme';

const renderEmptyTabBar = () => null;

type IconName = ComponentProps<typeof Icon>['name'];

/** Sekmelerin sırası, başlığı ve ikonu (mobil ve web aynı). */
const TAB_DEFS: { name: string; title: string; icon: IconName }[] = [
  { name: 'index', title: 'Özet', icon: 'home' },
  { name: 'invest', title: 'Yatırım', icon: 'invest' },
  { name: 'stats', title: 'Analiz', icon: 'analytics' },
  { name: 'history', title: 'İşlemler', icon: 'history' },
  { name: 'settings', title: 'Ayarlar', icon: 'settings' },
];

/**
 * Web: kaydırmalı sayfa (pager) kullanılmaz. Pager'ın web yedeği, yeniden çizimde (ör. tema değişince)
 * sayfa konumunu yanlış hesaplayıp içeriği kaydırıyordu. Web'de standart sekmeler: geniş ekranda sol menü,
 * dar ekranda (mobil tarayıcı) alt sekme çubuğu.
 */
function WebTabLayout() {
  const { c } = useTheme();
  const isWide = useIsWide();

  const tabs = (
    <Tabs
      tabBar={isWide ? renderEmptyTabBar : undefined}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.text,
        tabBarInactiveTintColor: c.textTertiary,
        tabBarStyle: { backgroundColor: c.tabBar, borderTopColor: c.border, borderTopWidth: StyleSheet.hairlineWidth },
        tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 11 },
        sceneStyle: { backgroundColor: c.bg },
      }}>
      {TAB_DEFS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{ title: t.title, tabBarIcon: ({ color }) => <Icon name={t.icon} size={22} color={color} /> }}
        />
      ))}
    </Tabs>
  );

  if (!isWide) return tabs;
  return (
    <View style={[styles.webRoot, { backgroundColor: c.bg }]}>
      <WebSidebar />
      <View style={[styles.webContent, { backgroundColor: c.bg }]}>
        <View style={styles.webInner}>{tabs}</View>
      </View>
    </View>
  );
}

export default function TabLayout() {
  return Platform.OS === 'web' ? <WebTabLayout /> : <NativeTabLayout />;
}

/**
 * Sekmeler sağa/sola kaydırılarak değişir (react-native-pager-view üstünde
 * expo-router'ın JS top-tabs navigator'ı). Sekme çubuğu altta durur;
 * geniş web ekranlarında sol yan menüyle gösterilir.
 */
/** Mobil uygulama: sekmeler sağa/sola kaydırılarak değişir; sekme çubuğu altta. */
function NativeTabLayout() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <TopTabs
      tabBarPosition="bottom"
      screenOptions={{
        swipeEnabled: true,
        animationEnabled: true,
        lazy: true,
        lazyPreloadDistance: 1,
        tabBarShowIcon: true,
        tabBarActiveTintColor: c.text,
        tabBarInactiveTintColor: c.textTertiary,
        tabBarPressColor: 'transparent',
        tabBarStyle: {
          backgroundColor: c.tabBar,
          borderTopColor: c.border,
          borderTopWidth: StyleSheet.hairlineWidth,
          paddingBottom: insets.bottom,
          elevation: 0,
          shadowOpacity: 0,
        },
        tabBarIndicatorStyle: { backgroundColor: c.accent, top: 0, height: 2 },
        tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 11, textTransform: 'none', marginTop: 2 },
        tabBarItemStyle: { paddingVertical: 6 },
        sceneStyle: { backgroundColor: c.bg },
      }}>
      <TopTabs.Screen
        name="index"
        options={{
          title: 'Özet',
          tabBarIcon: ({ color }) => (
            <Icon name="home" size={22} color={color} />
          ),
        }}
      />
      <TopTabs.Screen
        name="invest"
        options={{
          title: 'Yatırım',
          tabBarIcon: ({ color }) => (
            <Icon name="invest" size={22} color={color} />
          ),
        }}
      />
      <TopTabs.Screen
        name="stats"
        options={{
          title: 'Analiz',
          tabBarIcon: ({ color }) => (
            <Icon name="analytics" size={22} color={color} />
          ),
        }}
      />
      <TopTabs.Screen
        name="history"
        options={{
          title: 'İşlemler',
          tabBarIcon: ({ color }) => (
            <Icon name="history" size={22} color={color} />
          ),
        }}
      />
      <TopTabs.Screen
        name="settings"
        options={{
          title: 'Ayarlar',
          tabBarIcon: ({ color }) => (
            <Icon name="settings" size={22} color={color} />
          ),
        }}
      />
    </TopTabs>
  );
}

const styles = StyleSheet.create({
  webRoot: {
    flex: 1,
    flexDirection: 'row',
  },
  webContent: {
    flex: 1,
  },
  webInner: {
    flex: 1,
    maxWidth: 760,
    width: '100%',
    alignSelf: 'center',
  },
});
