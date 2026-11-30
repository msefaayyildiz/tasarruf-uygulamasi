import Constants from 'expo-constants';
import { useMemo, useState, type ReactNode } from 'react';
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AmountInput } from '@/components/AmountInput';
import { Icon, type IconName } from '@/components/Icon';
import { toast } from '@/components/Toast';
import {
  AppText,
  Button,
  Card,
  Divider,
  IconButton,
  ProgressBar,
  ScreenHeader,
  Segmented,
  tap,
  type SegmentOption,
} from '@/components/ui';
import { mergeById, parseInvestmentBackup } from '@/lib/backup';
import { amountToInput, formatTL, parseAmount } from '@/lib/format';
import { ledgerError } from '@/lib/portfolio';
import { getRange, inRange, totals } from '@/lib/stats';
import type { ThemeMode, Transaction, TxKind, TxNature } from '@/lib/types';
import { useStore } from '@/store/useStore';
import { radius, space, tabular, type, useTheme } from '@/theme';

const THEME_OPTIONS: SegmentOption<ThemeMode>[] = [
  { value: 'system', label: 'Sistem' },
  { value: 'light', label: 'Açık' },
  { value: 'dark', label: 'Koyu' },
];

const VALID_KINDS: readonly TxKind[] = ['expense', 'saving', 'income'];

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function validateTransaction(item: unknown): Transaction | null {
  if (!isRecord(item)) return null;
  const { id, title, amount, kind, nature, categoryId, createdAt, note } = item;

  if (typeof id !== 'string' || id.trim().length === 0) return null;
  if (typeof title !== 'string' || title.trim().length === 0) return null;
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) return null;
  if (typeof kind !== 'string' || !VALID_KINDS.includes(kind as TxKind)) return null;
  const validKind = kind as TxKind;
  if (typeof createdAt !== 'number' || !Number.isFinite(createdAt)) return null;
  if (typeof categoryId !== 'string' || categoryId.trim().length === 0) return null;

  let validNature: TxNature | null;
  if (validKind === 'income') {
    if (nature !== null) return null;
    validNature = null;
  } else {
    if (nature !== 'want' && nature !== 'need') return null;
    validNature = nature;
  }

  if (note !== undefined && typeof note !== 'string') return null;

  const trimmedNote = typeof note === 'string' ? note.trim() : '';
  return {
    id: id.trim(),
    title: title.trim(),
    amount: Math.round(amount * 100) / 100,
    kind: validKind,
    nature: validNature,
    categoryId: categoryId.trim(),
    createdAt,
    ...(trimmedNote.length > 0 ? { note: trimmedNote } : {}),
  };
}

function parseImportJson(raw: string): Transaction[] | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || !Array.isArray(parsed.transactions)) return null;

  const result: Transaction[] = [];
  for (const item of parsed.transactions) {
    const tx = validateTransaction(item);
    if (!tx) return null;
    result.push(tx);
  }
  return result;
}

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
  const loadSampleData = useStore((s) => s.loadSampleData);
  const replaceAll = useStore((s) => s.replaceAll);
  const transfers = useStore((s) => s.transfers);
  const trades = useStore((s) => s.trades);
  const replaceInvestments = useStore((s) => s.replaceInvestments);
  const clearAll = useStore((s) => s.clearAll);

  const [budgetInput, setBudgetInput] = useState(() => amountToInput(settings.monthlyBudget));
  const [importVisible, setImportVisible] = useState(false);
  const [importText, setImportText] = useState('');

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
      Alert.alert('Geçersiz tutar', 'Lütfen sıfırdan büyük geçerli bir bütçe tutarı gir.');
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

  const handleLoadSample = () => {
    tap();
    Alert.alert(
      'Örnek veri yükle',
      'Mevcut kayıtların yanına örnek kayıtlar eklenecek. Devam edilsin mi?',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Yükle',
          onPress: () => {
            tap();
            loadSampleData();
            toast.show({ title: 'Örnek veriler yüklendi', tone: 'positive' });
          },
        },
      ],
    );
  };

  const handleExport = async () => {
    tap();
    const payload = JSON.stringify(
      { version: 2, exportedAt: Date.now(), transactions, transfers, trades },
      null,
      2,
    );
    try {
      await Share.share({ message: payload });
    } catch {
      Alert.alert('Paylaşım hatası', 'Veriler dışa aktarılırken bir sorun oluştu.');
    }
  };

  const handleImportSubmit = () => {
    const imported = parseImportJson(importText);
    const invest = parseInvestmentBackup(importText);
    if (imported === null || invest === null) {
      Alert.alert(
        'Geçersiz JSON',
        'Girilen veri beklenen biçimde değil. Lütfen geçerli bir dışa aktarma JSON metni yapıştır.',
      );
      return;
    }

    Alert.alert(
      'İçe aktar',
      `${imported.length} kayıt${invest.transfers.length + invest.trades.length > 0 ? ` ve ${invest.transfers.length + invest.trades.length} yatırım işlemi` : ''} doğrulandı. Mevcut kayıtlarınla nasıl birleştirilsin?`,
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Ekle',
          onPress: () => {
            tap();
            const byId = new Map<string, Transaction>();
            for (const tx of transactions) byId.set(tx.id, tx);
            let added = 0;
            for (const tx of imported) {
              if (!byId.has(tx.id)) {
                byId.set(tx.id, tx);
                added++;
              }
            }
            const nextTransfers = mergeById(transfers, invest.transfers);
            const nextTrades = mergeById(trades, invest.trades);
            const err = ledgerError(nextTransfers, nextTrades);
            if (err) {
              Alert.alert('İçe aktarılamadı', `Yatırım kayıtları mevcut kayıtlarla tutarsız: ${err}`);
              return;
            }
            replaceAll([...byId.values()]);
            replaceInvestments(nextTransfers, nextTrades);
            setImportText('');
            setImportVisible(false);
            const skipped = imported.length - added;
            toast.show({
              title: `${added} kayıt eklendi`,
              message: skipped > 0 ? `${skipped} kayıt zaten vardı, atlandı` : undefined,
              tone: 'positive',
            });
          },
        },
        {
          text: 'Değiştir',
          style: 'destructive',
          onPress: () => {
            tap();
            const byId = new Map<string, Transaction>();
            for (const tx of imported) byId.set(tx.id, tx);
            const err = ledgerError(invest.transfers, invest.trades);
            if (err) {
              Alert.alert('İçe aktarılamadı', `Yedekteki yatırım kayıtları tutarsız: ${err}`);
              return;
            }
            replaceAll([...byId.values()]);
            replaceInvestments(invest.transfers, invest.trades);
            setImportText('');
            setImportVisible(false);
            toast.show({ title: `${imported.length} kayıt içe aktarıldı`, tone: 'positive' });
          },
        },
      ],
    );
  };

  const handleClearAll = () => {
    tap();
    Alert.alert(
      'Tüm verileri sil',
      'Tüm gelir, harcama ve yatırım kayıtların kalıcı olarak silinecek. Devam etmek istiyor musun?',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Devam et',
          style: 'destructive',
          onPress: () => {
            Alert.alert(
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

          {/* Veriler */}
          <SettingsGroup title="Veriler">
            <SettingsRow
              icon="export"
              iconBg={c.incomeSoft}
              iconColor={c.income}
              title="Dışa aktar"
              subtitle="JSON olarak paylaş"
              right={<Icon name="chevronRight" size={16} color={c.textTertiary} />}
              onPress={handleExport}
            />
            <Divider inset={58} />
            <SettingsRow
              icon="import"
              iconBg={c.accentSoft}
              iconColor={c.accent}
              title="İçe aktar"
              right={<Icon name="chevronRight" size={16} color={c.textTertiary} />}
              onPress={() => {
                tap();
                setImportVisible(true);
              }}
            />
            <Divider inset={58} />
            <SettingsRow
              icon="sample"
              iconBg={c.wantSoft}
              iconColor={c.want}
              title="Örnek veri yükle"
              right={<Icon name="chevronRight" size={16} color={c.textTertiary} />}
              onPress={handleLoadSample}
            />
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

      <Modal
        visible={importVisible}
        animationType="slide"
        presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'}
        onRequestClose={() => setImportVisible(false)}>
        <SafeAreaView
          edges={Platform.OS === 'ios' ? ['bottom'] : ['top', 'bottom']}
          style={[styles.modalSafe, { backgroundColor: c.bg }]}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={styles.modalFlex}>
            <View style={[styles.modalHeader, { borderBottomColor: c.border }]}>
              <AppText variant="title2" style={styles.modalTitle}>
                İçe aktar
              </AppText>
              <IconButton
                icon="close"
                tone="surface"
                size={36}
                accessibilityLabel="Kapat"
                onPress={() => setImportVisible(false)}
              />
            </View>

            <View style={styles.modalBody}>
              <AppText variant="body" tone="secondary">
                Daha önce dışa aktardığın JSON metnini aşağıya yapıştır.
              </AppText>
              <TextInput
                value={importText}
                onChangeText={setImportText}
                placeholder='{"version": 1, "transactions": [...]}'
                placeholderTextColor={c.textTertiary}
                multiline
                textAlignVertical="top"
                autoCapitalize="none"
                autoCorrect={false}
                accessibilityLabel="JSON verisi"
                style={[
                  styles.importInput,
                  { backgroundColor: c.surfaceAlt, color: c.text, borderColor: c.border },
                ]}
              />
            </View>

            <View style={[styles.modalFooter, { borderTopColor: c.border }]}>
              <Button
                label="Doğrula ve içe aktar"
                variant="primary"
                size="lg"
                disabled={importText.trim().length === 0}
                onPress={handleImportSubmit}
              />
            </View>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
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
  modalSafe: {
    flex: 1,
  },
  modalFlex: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  modalTitle: {
    flex: 1,
  },
  modalBody: {
    flex: 1,
    padding: space.lg,
    gap: space.md,
  },
  importInput: {
    ...type.body,
    flex: 1,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space.lg,
  },
  modalFooter: {
    padding: space.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
