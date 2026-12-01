import Constants from 'expo-constants';
import { useMemo, useState, type ReactNode } from 'react';
import {
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AmountInput } from '@/components/AmountInput';
import { showDialog } from '@/components/Dialog';
import { Icon, type IconName } from '@/components/Icon';
import { toast } from '@/components/Toast';
import {
  AppText,
  Button,
  Card,
  Divider,
  ProgressBar,
  ScreenHeader,
  Segmented,
  tap,
  type SegmentOption,
} from '@/components/ui';
import { amountToInput, formatTL, parseAmount } from '@/lib/format';
import { getRange, inRange, totals } from '@/lib/stats';
import type { ThemeMode } from '@/lib/types';
import { SessionSettingsCard } from '@/components/Session';
import { useStore } from '@/store/useStore';
import { radius, space, tabular, type, useTheme } from '@/theme';

const THEME_OPTIONS: SegmentOption<ThemeMode>[] = [
  { value: 'system', label: 'Sistem' },
  { value: 'light', label: 'Açık' },
  { value: 'dark', label: 'Koyu' },
];

function SettingsGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View>
      <AppText variant="overline" tone="tertiary" style={styles.groupLabel}>
        {title}
      </AppText>
      <Card padded={false}>{children}</Card>
    </View>
  );
}

function SettingsRow({
  icon,
  iconBg,
  iconColor,
  title,
  titleColor,
  subtitle,
  right,
  onPress,
}: {
  icon: IconName;
  iconBg: string;
  iconColor: string;
  title: string;
  titleColor?: string;
  subtitle?: string;
  right?: ReactNode;
  onPress?: () => void;
}) {
  const content = (
    <>
      <View style={[styles.iconBox, { backgroundColor: iconBg }]}>
        <Icon name={icon} size={16} color={iconColor} />
      </View>
      <View style={styles.rowBody}>
        <AppText variant="bodyMedium" color={titleColor}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" tone="secondary">
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {right}
    </>
  );

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}>
        {content}
      </Pressable>
    );
  }

  return <View style={styles.row}>{content}</View>;
}

export default function SettingsScreen() {
  const { c } = useTheme();
  const transactions = useStore((s) => s.transactions);
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const clearAll = useStore((s) => s.clearAll);

  const [budgetInput, setBudgetInput] = useState(() => amountToInput(settings.monthlyBudget));

  const monthExpense = useMemo(() => {
    const range = getRange('month', 0);
    return totals(inRange(transactions, range)).expense;
  }, [transactions]);

  const budgetRatio =
    settings.monthlyBudget !== null && settings.monthlyBudget > 0
      ? monthExpense / settings.monthlyBudget
      : 0;

  const budgetBarColor =
    budgetRatio > 1 ? c.negative : budgetRatio >= 0.8 ? c.warning : c.positive;

  const handleSaveBudget = () => {
    const parsed = parseAmount(budgetInput);
    if (parsed === null) {
      showDialog('Geçersiz tutar', 'Lütfen sıfırdan büyük geçerli bir bütçe tutarı gir.');
      return;
    }
    setSettings({ monthlyBudget: parsed });
    setBudgetInput(amountToInput(parsed));
    Keyboard.dismiss();
    toast.show({ title: 'Bütçe kaydedildi', tone: 'positive' });
  };

  const handleClearBudget = () => {
    setSettings({ monthlyBudget: null });
    setBudgetInput('');
    Keyboard.dismiss();
    toast.show({ title: 'Bütçe limiti kaldırıldı', tone: 'neutral' });
  };

  const handleClearAll = () => {
    tap();
    showDialog(
      'Tüm verileri sil',
      'Tüm gelir, harcama ve yatırım kayıtların kalıcı olarak silinecek. Devam etmek istiyor musun?',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Devam et',
          style: 'destructive',
          onPress: () => {
            showDialog(
              'Son onay',
              'Bu işlem geri alınamaz. Gerçekten tüm veriler silinsin mi?',
              [
                { text: 'Vazgeç', style: 'cancel' },
                {
                  text: 'Tümünü sil',
                  style: 'destructive',
                  onPress: () => {
                    tap();
                    clearAll();
                    toast.show({ title: 'Tüm veriler silindi' });
                  },
                },
              ],
            );
          },
        },
      ],
    );
  };

  const version = Constants.expoConfig?.version ?? '1.0.0';

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: c.bg }]}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <ScreenHeader title="Ayarlar" />

        {/* Web: kişisel link (geçici oturum / kalıcı link yönetimi) */}
        <SessionSettingsCard />

        <View style={styles.groups}>
          {/* Görünüm */}
          <SettingsGroup title="Görünüm">
            <View style={styles.cardBlock}>
              <View style={styles.blockHeader}>
                <View style={[styles.iconBox, { backgroundColor: c.accentSoft }]}>
                  <Icon name="palette" size={16} color={c.accent} />
                </View>
                <AppText variant="bodyMedium">Tema</AppText>
              </View>
              <Segmented
                options={THEME_OPTIONS}
                value={settings.themeMode}
                onChange={(themeMode) => setSettings({ themeMode })}
              />
            </View>
          </SettingsGroup>

          {/* Bütçe */}
          <SettingsGroup title="Bütçe">
            <View style={styles.cardBlock}>
              <View style={styles.blockHeader}>
                <View style={[styles.iconBox, { backgroundColor: c.accentSoft }]}>
                  <Icon name="target" size={16} color={c.accent} />
                </View>
                <AppText variant="bodyMedium">Aylık harcama limiti</AppText>
              </View>

              <View style={styles.budgetRow}>
                <View
                  style={[
                    styles.budgetInputWrap,
                    { backgroundColor: c.surfaceAlt, borderColor: c.border },
                  ]}>
                  <AppText variant="bodyMedium" tone="tertiary">
                    ₺
                  </AppText>
                  <AmountInput
                    value={budgetInput}
                    onChangeValue={setBudgetInput}
                    placeholder="15.000"
                    placeholderTextColor={c.textTertiary}
                    accessibilityLabel="Aylık harcama limiti"
                    style={[styles.budgetInput, { color: c.text }]}
                  />
                </View>
                <Button label="Kaydet" size="md" variant="primary" onPress={handleSaveBudget} />
              </View>

              {settings.monthlyBudget !== null ? (
                <View style={styles.budgetStatus}>
                  <View style={styles.budgetMetaRow}>
                    <AppText variant="callout" numeric>
                      {`Bu ay: ${formatTL(monthExpense)} / ${formatTL(settings.monthlyBudget)}`}
                    </AppText>
                    <AppText variant="caption" numeric color={budgetBarColor}>
                      {`%${Math.round(budgetRatio * 100)}`}
                    </AppText>
                  </View>
                  <ProgressBar value={budgetRatio} color={budgetBarColor} />
                  <AppText
                    variant="caption"
                    numeric
                    tone={budgetRatio > 1 ? 'negative' : 'secondary'}>
                    {budgetRatio > 1
                      ? `${formatTL(monthExpense - settings.monthlyBudget)} aşıldı`
                      : `${formatTL(settings.monthlyBudget - monthExpense)} kaldı`}
                  </AppText>
                  <Button
                    label="Limiti kaldır"
                    variant="ghost"
                    size="md"
                    onPress={handleClearBudget}
                    style={styles.removeBudgetBtn}
                  />
                </View>
              ) : (
                <AppText variant="caption" tone="secondary">
                  {`Bu ay toplam harcama: ${formatTL(monthExpense)}. Limit belirleyerek aylık harcamanı takip edebilirsin.`}
                </AppText>
              )}
            </View>
          </SettingsGroup>

          {/* Tehlikeli bölge */}
          <SettingsGroup title="Tehlikeli bölge">
            <SettingsRow
              icon="trash"
              iconBg={c.negativeSoft}
              iconColor={c.negative}
              title="Tüm verileri sil"
              titleColor={c.negative}
              right={<Icon name="chevronRight" size={16} color={c.negative} />}
              onPress={handleClearAll}
            />
          </SettingsGroup>

          {/* Hakkında */}
          <View>
            <SettingsGroup title="Hakkında">
              <SettingsRow
                icon="info"
                iconBg={c.needSoft}
                iconColor={c.need}
                title="Sürüm"
                right={
                  <AppText variant="callout" tone="secondary" numeric>
                    {version}
                  </AppText>
                }
              />
              <Divider inset={58} />
              <SettingsRow
                icon="history"
                iconBg={c.needSoft}
                iconColor={c.need}
                title="Kayıt sayısı"
                right={
                  <AppText variant="callout" tone="secondary" numeric>
                    {transactions.length}
                  </AppText>
                }
              />
            </SettingsGroup>
            <AppText variant="caption" tone="tertiary" style={styles.footerCaption}>
              Tasarruf Uygulaması — küçük harcamalar birikir; vazgeçtiklerin cebinde kalır.
            </AppText>
          </View>
        </View>
      </ScrollView>

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scrollContent: {
    paddingHorizontal: space.lg,
    paddingBottom: space.xxl,
  },
  groups: {
    gap: space.xl,
  },
  groupLabel: {
    marginBottom: space.sm,
    marginLeft: space.xs,
  },
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    gap: space.md,
  },
  iconBox: {
    width: 30,
    height: 30,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBody: {
    flex: 1,
    gap: 2,
  },
  cardBlock: {
    padding: space.lg,
    gap: space.md,
  },
  blockHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  budgetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  budgetInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: space.md,
    gap: space.xs,
  },
  budgetInput: {
    ...type.bodyMedium,
    ...tabular,
    flex: 1,
    paddingVertical: 0,
  },
  budgetStatus: {
    gap: space.sm,
    paddingTop: space.xs,
  },
  budgetMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  removeBudgetBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: 0,
    minHeight: 44,
  },
  footerCaption: {
    textAlign: 'center',
    marginTop: space.md,
    paddingHorizontal: space.md,
  },
});
