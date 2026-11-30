import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/Icon';
import { AppText } from '@/components/ui';
import { radius, space, useTheme } from '@/theme';

export type ToastTone = 'positive' | 'negative' | 'neutral' | 'income';

interface ToastMessage {
  id: number;
  title: string;
  message?: string;
  tone: ToastTone;
  action?: { label: string; onPress: () => void };
}

type Listener = (t: ToastMessage) => void;
let listener: Listener | null = null;
let seq = 0;

/** Uygulamanın her yerinden çağrılabilir; ToastHost kök layout'ta durur. */
export const toast = {
  show(t: Omit<ToastMessage, 'id' | 'tone'> & { tone?: ToastTone }) {
    listener?.({ tone: 'neutral', ...t, id: ++seq });
  },
};

const TONE_ICON: Record<ToastTone, IconName> = {
  positive: 'save',
  negative: 'spend',
  income: 'income',
  neutral: 'info',
};

const DURATION = 3200;

export function ToastHost() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [current, setCurrent] = useState<ToastMessage | null>(null);
  // Animated.Value render boyunca sabit kalmalı; useState başlatıcısı bunu sağlar (ref'e render'da erişmeden).
  const [anim] = useState(() => new Animated.Value(0));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const hide = () =>
      Animated.timing(anim, { toValue: 0, duration: 180, useNativeDriver: true }).start(({ finished }) => {
        if (finished) setCurrent(null);
      });

    listener = (t) => {
      if (timer.current) clearTimeout(timer.current);
      setCurrent(t);
      anim.setValue(0);
      Animated.spring(anim, { toValue: 1, useNativeDriver: true, damping: 18, stiffness: 220 }).start();
      timer.current = setTimeout(hide, DURATION);
    };
    return () => {
      listener = null;
      if (timer.current) clearTimeout(timer.current);
    };
  }, [anim]);

  if (!current) return null;

  const toneColor = { positive: c.positive, negative: c.negative, income: c.income, neutral: c.textSecondary }[current.tone];

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.wrap,
        {
          top: insets.top + space.sm,
          opacity: anim,
          transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] }) }],
        },
      ]}>
      <View style={[styles.toast, { backgroundColor: c.surfaceRaised, borderColor: c.border }]}>
        <View style={[styles.iconWrap, { backgroundColor: toneColor + '22' }]}>
          <Icon name={TONE_ICON[current.tone]} size={16} color={toneColor} />
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="bodyMedium" numberOfLines={1}>
            {current.title}
          </AppText>
          {current.message ? (
            <AppText variant="caption" tone="secondary" numberOfLines={2}>
              {current.message}
            </AppText>
          ) : null}
        </View>
        {current.action ? (
          <Pressable
            hitSlop={8}
            onPress={() => {
              current.action?.onPress();
              setCurrent(null);
            }}>
            <AppText variant="callout" color={c.accent}>
              {current.action.label}
            </AppText>
          </Pressable>
        ) : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: space.lg, right: space.lg, zIndex: 1000, elevation: 1000 },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  iconWrap: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
});
