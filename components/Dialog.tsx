import { useEffect, useState, type JSX } from 'react';
import { Alert, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';

import { AppText, Button } from '@/components/ui';
import { radius, space, useTheme } from '@/theme';

export interface DialogButton {
  text: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
}

interface DialogEntry {
  id: number;
  title: string;
  message?: string;
  buttons: DialogButton[];
}

type Listener = (entry: DialogEntry) => void;
let listener: Listener | null = null;
let seq = 0;

/**
 * Çapraz platform onay/bilgi penceresi.
 * Native'de Alert.alert çağırır; web'de kök layout'taki DialogHost üzerinden kuyruklu overlay gösterir.
 */
export function showDialog(title: string, message?: string, buttons?: DialogButton[]): void {
  const resolvedButtons: DialogButton[] =
    buttons && buttons.length > 0 ? buttons : [{ text: 'Tamam' }];
  if (Platform.OS !== 'web') {
    Alert.alert(title, message, resolvedButtons);
    return;
  }
  listener?.({ id: ++seq, title, message, buttons: resolvedButtons });
}

function buttonVariant(style?: DialogButton['style']): 'primary' | 'secondary' | 'danger' {
  if (style === 'cancel') return 'secondary';
  if (style === 'destructive') return 'danger';
  return 'primary';
}

export function DialogHost(): JSX.Element | null {
  const { c } = useTheme();
  const [queue, setQueue] = useState<DialogEntry[]>([]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    listener = (entry) => {
      setQueue((prev) => [...prev, entry]);
    };
    return () => {
      listener = null;
    };
  }, []);

  const current = queue[0] ?? null;

  useEffect(() => {
    if (Platform.OS !== 'web' || !current || typeof window === 'undefined') return;
    const cancelBtn = current.buttons.find((b) => b.style === 'cancel');
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !cancelBtn) return;
      event.preventDefault();
      setQueue((prev) => prev.filter((item) => item.id !== current.id));
      cancelBtn.onPress?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [current]);

  if (Platform.OS !== 'web' || !current) return null;

  const cancelBtn = current.buttons.find((b) => b.style === 'cancel');
  const primaryIndex = current.buttons.findIndex((b) => b.style !== 'cancel');
  const stacked = current.buttons.length >= 3;

  function triggerButton(entryId: number, btn: DialogButton) {
    setQueue((prev) => prev.filter((item) => item.id !== entryId));
    btn.onPress?.();
  }

  function handleBackdropPress() {
    if (!current || !cancelBtn) return;
    triggerButton(current.id, cancelBtn);
  }

  return (
    <Modal visible transparent animationType="none" onRequestClose={() => {}}>
      <View style={styles.root}>
        <Pressable
          accessible={false}
          onPress={handleBackdropPress}
          style={[StyleSheet.absoluteFill, { backgroundColor: c.overlay }]}
        />
        <View
          accessibilityRole="alert"
          style={[
            styles.card,
            { backgroundColor: c.surfaceRaised, borderColor: c.border },
          ]}>
          <AppText variant="headline">{current.title}</AppText>
          {current.message ? (
            <AppText variant="body" tone="secondary">
              {current.message}
            </AppText>
          ) : null}
          <View style={[styles.actions, stacked ? styles.actionsStacked : styles.actionsRow]}>
            {current.buttons.map((btn, index) => {
              const variant = buttonVariant(btn.style);
              const isFirstAction = index === primaryIndex;
              return (
                <Button
                  key={`${current.id}-${index}-${btn.text}`}
                  label={btn.text}
                  variant={variant}
                  size="md"
                  onPress={() => triggerButton(current.id, btn)}
                  style={
                    isFirstAction && variant === 'danger'
                      ? { backgroundColor: c.negativeSoft }
                      : undefined
                  }
                />
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.lg,
  },
  card: {
    width: '90%',
    maxWidth: 400,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space.xl,
    gap: space.md,
    shadowColor: '#000',
    shadowOpacity: 0.24,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
  actions: {
    marginTop: space.sm,
    gap: space.sm,
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  actionsStacked: {
    flexDirection: 'column',
  },
});
