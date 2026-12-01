import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AmountInput } from '@/components/AmountInput';
import { showDialog } from '@/components/Dialog';
import { Icon } from '@/components/Icon';
import { toast } from '@/components/Toast';
import { AppText, Button, Card, Chip, Divider, IconButton, Segmented, type SegmentOption } from '@/components/ui';
import { categoriesFor, defaultCategoryFor, getCategory } from '@/lib/categories';
import { amountToInput, formatDayHeader, formatTime, formatTL, parseAmount } from '@/lib/format';
import { getRange, inRange, totals } from '@/lib/stats';
import type { Transaction, TxKind, TxNature } from '@/lib/types';
import { useStore } from '@/store/useStore';
import { fonts, space, type as typeScale, useTheme } from '@/theme';

const DAY_MS = 86_400_000;

const KIND_HINT: Record<TxKind, string> = {
  expense: 'Harcadığın tutar',
  saving: 'Almaktan vazgeçtiğin şeyin tutarı',
  income: 'Hesabına giren tutar',
};

/**
 * Yeni kayıt ve düzenleme için ortak form. `initial` verilirse düzenleme modundadır.
 */
export function TransactionForm({ initial, presetKind }: { initial?: Transaction; presetKind?: TxKind }) {
  const { c } = useTheme();
  const addTransaction = useStore((s) => s.addTransaction);
  const updateTransaction = useStore((s) => s.updateTransaction);
  const removeTransaction = useStore((s) => s.removeTransaction);
  const restoreTransaction = useStore((s) => s.restoreTransaction);

  const editing = !!initial;
  const [kind, setKind] = useState<TxKind>(initial?.kind ?? presetKind ?? 'expense');
  const [nature, setNature] = useState<TxNature>(initial?.nature ?? 'want');
  const [amount, setAmount] = useState(() => amountToInput(initial?.amount));
  const [title, setTitle] = useState(initial?.title ?? '');
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? defaultCategoryFor(initial?.kind ?? presetKind ?? 'expense'));
  const [note, setNote] = useState(initial?.note ?? '');
  const [openedAt] = useState(() => Date.now());
  const [createdAt, setCreatedAt] = useState(initial?.createdAt ?? openedAt);

  const kindColor = kind === 'saving' ? c.positive : kind === 'income' ? c.income : c.text;

  const kindOptions: SegmentOption<TxKind>[] = [
    { value: 'expense', label: 'Harcama', icon: 'spend' },
    { value: 'saving', label: 'Vazgeçtim', icon: 'save', activeColor: c.positive },
    { value: 'income', label: 'Gelir', icon: 'income', activeColor: c.income },
  ];

  function changeKind(next: TxKind) {
    setKind(next);
    if (!categoriesFor(next).some((x) => x.id === categoryId)) setCategoryId(defaultCategoryFor(next));
  }

  function shiftDay(delta: number) {
    setCreatedAt((t) => Math.min(Date.now(), t + delta * DAY_MS));
  }

  function save() {
    const value = parseAmount(amount);
    if (value === null) {
      showDialog('Tutar gerekli', 'Lütfen sıfırdan büyük bir tutar gir.');
      return;
    }
    const name = title.trim() || getCategory(categoryId).label;
    const trimmedNote = note.trim();
    const payload = {
      title: name,
      amount: value,
      kind,
      nature: kind === 'income' ? null : nature,
      categoryId,
      createdAt,
      note: trimmedNote ? trimmedNote : undefined,
    };

    if (editing && initial) {
      updateTransaction(initial.id, payload);
      toast.show({ title: 'Kayıt güncellendi' });
    } else {
      addTransaction(payload);
      // Bildirim metni: kaydın bu aya etkisini kısa ve sakin bir dille söyler.
      const month = totals(inRange(useStore.getState().transactions, getRange('month', 0)));
      if (kind === 'saving') {
        toast.show({
          tone: 'positive',
          title: `${formatTL(value)} cebinde kaldı`,
          message: `Bu ay vazgeçtiğin toplam ${formatTL(month.saving)}`,
        });
      } else if (kind === 'income') {
        toast.show({ tone: 'income', title: 'Gelir kaydedildi', message: `Bu ayki gelirin ${formatTL(month.income)}` });
      } else {
        toast.show({
          tone: 'negative',
          title: 'Harcama kaydedildi',
          message: nature === 'want' ? `Bu ay keyfi harcaman ${formatTL(month.want)}` : `Bu ayki harcaman ${formatTL(month.expense)}`,
        });
      }
    }
    router.back();
  }

  function remove() {
    if (!initial) return;
    showDialog(
      'Kaydı kalıcı olarak sil',
      'Kayıt tamamen silinir; ana bakiyen ve analizlerin buna göre değişir. Yalnızca listeden kaldırmak istiyorsan İşlemler ekranında kayda uzun bas.',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Kalıcı olarak sil',
          style: 'destructive',
          onPress: () => {
            const removed = removeTransaction(initial.id);
            router.back();
            if (removed) {
              toast.show({ title: 'Kayıt silindi', action: { label: 'Geri al', onPress: () => restoreTransaction(removed) } });
            }
          },
        },
      ],
    );
  }

  const isToday = formatDayHeader(createdAt, openedAt) === 'Bugün';

  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {/* Üst çubuk */}
        <View style={styles.topBar}>
          <IconButton icon="close" tone="plain" accessibilityLabel="Kapat" onPress={() => router.back()} />
          <AppText variant="headline">{editing ? 'Kaydı düzenle' : 'Yeni kayıt'}</AppText>
          {editing ? (
            <IconButton icon="trash" tone="plain" accessibilityLabel="Kaydı sil" onPress={remove} />
          ) : (
            <View style={{ width: 40 }} />
          )}
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Segmented options={kindOptions} value={kind} onChange={changeKind} />

          {/* Tutar */}
          <View style={styles.amountBlock}>
            <View style={styles.amountRow}>
              <AppText variant="title1" color={amount ? kindColor : c.textTertiary} style={styles.currency}>
                ₺
              </AppText>
              <AmountInput
                value={amount}
                onChangeValue={setAmount}
                autoFocus={!editing}
                placeholder="0"
                placeholderTextColor={c.textTertiary}
                selectionColor={c.accent}
                style={[styles.amountInput, { color: kindColor }]}
              />
            </View>
            <AppText variant="caption" tone="tertiary">
              {KIND_HINT[kind]}
            </AppText>
          </View>

          {kind !== 'income' && (
            <Segmented<TxNature>
              value={nature}
              onChange={setNature}
              options={[
                { value: 'want', label: 'Keyfi', activeColor: c.want },
                { value: 'need', label: 'Zorunlu', activeColor: c.need },
              ]}
            />
          )}

          {/* Açıklama ve not */}
          <Card padded={false}>
            <View style={styles.fieldRow}>
              <Icon name="edit" size={18} color={c.textTertiary} />
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder={kind === 'income' ? 'Gelir kaynağı' : 'Ne için? (ör. kahve)'}
                placeholderTextColor={c.textTertiary}
                style={[styles.fieldInput, { color: c.text }]}
                returnKeyType="done"
              />
            </View>
            <Divider inset={46} />
            <View style={styles.fieldRow}>
              <Icon name="note" size={18} color={c.textTertiary} />
              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder="Not (isteğe bağlı)"
                placeholderTextColor={c.textTertiary}
                style={[styles.fieldInput, { color: c.text }]}
                multiline
              />
            </View>
            <Divider inset={46} />
            <View style={styles.fieldRow}>
              <Icon name="calendar" size={18} color={c.textTertiary} />
              <AppText variant="body" style={{ flex: 1 }} numeric>
                {formatDayHeader(createdAt, openedAt)}, {formatTime(createdAt)}
              </AppText>
              <IconButton icon="chevronLeft" size={32} accessibilityLabel="Bir gün önce" onPress={() => shiftDay(-1)} />
              <IconButton
                icon="chevronRight"
                size={32}
                accessibilityLabel="Bir gün sonra"
                disabled={isToday}
                onPress={() => shiftDay(1)}
              />
            </View>
          </Card>

          {/* Kategori */}
          <View style={{ gap: space.sm }}>
            <AppText variant="overline" tone="tertiary" style={{ marginLeft: space.xs }}>
              Kategori
            </AppText>
            <View style={styles.chipWrap}>
              {categoriesFor(kind).map((cat) => (
                <Chip
                  key={cat.id}
                  label={cat.label}
                  icon={cat.icon}
                  color={cat.color}
                  active={cat.id === categoryId}
                  onPress={() => setCategoryId(cat.id)}
                />
              ))}
            </View>
          </View>
        </ScrollView>

        <View style={[styles.footer, { borderTopColor: c.border, backgroundColor: c.bg }]}>
          <Button
            label={editing ? 'Değişiklikleri kaydet' : kind === 'saving' ? 'Vazgeçtim olarak kaydet' : 'Kaydet'}
            variant={kind === 'saving' ? 'positive' : 'primary'}
            onPress={save}
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl },
  amountBlock: { alignItems: 'center', gap: space.xs, paddingVertical: space.lg },
  amountRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', maxWidth: '100%' },
  currency: { marginRight: 4 },
  amountInput: {
    ...typeScale.display,
    fontFamily: fonts.semibold,
    fontVariant: ['tabular-nums'],
    minWidth: 60,
    paddingVertical: 0,
    textAlign: 'center',
  },
  fieldRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, minHeight: 52 },
  fieldInput: { flex: 1, ...typeScale.body, paddingVertical: 14 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  footer: { paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: space.md, borderTopWidth: StyleSheet.hairlineWidth },
});

