import { TopTabs } from 'expo-router/js-top-tabs';
import { StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { fonts, useTheme } from '@/theme';

/**
 * Sekmeler sağa/sola kaydırılarak değişir (react-native-pager-view üstünde
 * expo-router'ın JS top-tabs navigator'ı). Sekme çubuğu altta durur.
 */
export default function TabLayout() {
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
