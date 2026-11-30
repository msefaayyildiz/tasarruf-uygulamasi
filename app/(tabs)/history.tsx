import { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  ScrollView,
  SectionList,
  StyleSheet,
  TextInput,
  View,
  type SectionListRenderItemInfo,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { toast } from '@/components/Toast';
import { TxRow } from '@/components/TxRow';
import {
  AppText,
  Card,
  Chip,
  EmptyState,
  IconButton,
  ScreenHeader,
  Segmented,
  tap,
  type SegmentOption,
} from '@/components/ui';
import { CATEGORIES } from '@/lib/categories';
import { formatDayHeader, formatTL } from '@/lib/format';
import { totals } from '@/lib/stats';
import type { Transaction, TxKind } from '@/lib/types';
import { useStore } from '@/store/useStore';
import { radius, space, type, useTheme } from '@/theme';

type KindFilter = 'all' | TxKind;

interface DaySection {
  key: string;
  dayTs: number;
  title: string;
  expenseTotal: number;
  data: Transaction[];
}

function dayKeyOf(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

export default function HistoryScreen() {
  const { c } = useTheme();
  const transactions = useStore((s) => s.transactions);
  const removeTransaction = useStore((s) => s.removeTransaction);
  const restoreTransaction = useStore((s) => s.restoreTransaction);

  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [categoryId, setCategoryId] = useState<string | null>(null);

  const kindOptions = useMemo<SegmentOption<KindFilter>[]>(
    () => [
      { value: 'all', label: 'Tümü' },
      { value: 'expense', label: 'Harcama' },
      { value: 'saving', label: 'Vazgeçildi', activeColor: c.positive },
      { value: 'income', label: 'Gelir', activeColor: c.income },
    ],
    [c.income, c.positive],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr');
    return transactions.filter((tx) => {
      if (kindFilter !== 'all' && tx.kind !== kindFilter) return false;
      if (categoryId !== null && tx.categoryId !== categoryId) return false;
      if (q.length > 0 && !tx.title.toLocaleLowerCase('tr').includes(q)) return false;
      return true;
    });
  }, [transactions, kindFilter, categoryId, query]);

  const summary = useMemo(() => totals(filtered), [filtered]);

  const sections = useMemo<DaySection[]>(() => {
    const map = new Map<string, DaySection>();
    for (const tx of filtered) {
      const key = dayKeyOf(tx.createdAt);
      let sec = map.get(key);
      if (!sec) {
        sec = {
          key,
          dayTs: tx.createdAt,
          title: formatDayHeader(tx.createdAt),
          expenseTotal: 0,
          data: [],
        };
        map.set(key, sec);
      }
      sec.data.push(tx);
      if (tx.kind === 'expense') {
        sec.expenseTotal += tx.amount;
      }
    }
    return [...map.values()];
  }, [filtered]);

  const handleDelete = useCallback(
    (tx: Transaction) => {
      tap();
      const removed = removeTransaction(tx.id);
      if (!removed) return;
      toast.show({
        title: 'Kayıt silindi',
        tone: 'neutral',
        action: {
          label: 'Geri al',
          onPress: () => {
            tap();
            restoreTransaction(removed);
          },
        },
      });
    },
    [removeTransaction, restoreTransaction],
  );

  const confirmDelete = useCallback(
    (tx: Transaction) => {
      tap();
      Alert.alert('Kaydı sil', 'Bu işlem silinecek.', [
        { text: 'Vazgeç', style: 'cancel' },
        { text: 'Sil', style: 'destructive', onPress: () => handleDelete(tx) },
      ]);
    },
    [handleDelete],
  );

  const renderItem = useCallback(
    ({ item, index, section }: SectionListRenderItemInfo<Transaction, DaySection>) => {
      const isFirst = index === 0;
      const isLast = index === section.data.length - 1;
      return (
        <View
          style={[
            styles.cardSlice,
            { backgroundColor: c.surface, borderColor: c.border },
            isFirst && styles.cardFirst,
            isLast && styles.cardLast,
          ]}>
          <TxRow tx={item} last={isLast} onLongPress={confirmDelete} />
        </View>
      );
    },
    [c.border, c.surface, confirmDelete],
  );

  const renderSectionHeader = useCallback(
    ({ section }: { section: DaySection }) => (
      <View style={styles.sectionHeader}>
        <AppText variant="overline" tone="tertiary">
          {section.title}
        </AppText>
        {section.expenseTotal > 0 ? (
          <AppText variant="caption" numeric tone="secondary">
            {`−${formatTL(section.expenseTotal)}`}
          </AppText>
        ) : null}
      </View>
    ),
    [],
  );

  const listHeader = useMemo(
    () => (
      <Card padded={false} style={styles.summaryCard}>
        <View style={styles.summaryCol}>
          <AppText variant="overline" tone="tertiary">
            Harcama
          </AppText>
          <AppText variant="callout" numeric tone="primary" numberOfLines={1}>
            {summary.expense > 0 ? `−${formatTL(summary.expense)}` : formatTL(0)}
          </AppText>
        </View>
        <View style={[styles.summaryDivider, { backgroundColor: c.border }]} />
        <View style={styles.summaryCol}>
          <AppText variant="overline" tone="tertiary">
            Vazgeçildi
          </AppText>
          <AppText variant="callout" numeric tone="positive" numberOfLines={1}>
            {summary.saving > 0 ? `+${formatTL(summary.saving)}` : formatTL(0)}
          </AppText>
        </View>
        <View style={[styles.summaryDivider, { backgroundColor: c.border }]} />
        <View style={styles.summaryCol}>
          <AppText variant="overline" tone="tertiary">
            Gelir
          </AppText>
          <AppText variant="callout" numeric tone="income" numberOfLines={1}>
            {summary.income > 0 ? `+${formatTL(summary.income)}` : formatTL(0)}
          </AppText>
        </View>
      </Card>
    ),
    [c.border, summary.expense, summary.income, summary.saving],
  );

  const isFiltered = query.trim().length > 0 || kindFilter !== 'all' || categoryId !== null;
  const countLabel = isFiltered
    ? `${filtered.length} / ${transactions.length} kayıt`
    : `${transactions.length} kayıt`;

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: c.bg }]}>
      <View style={styles.topArea}>
        <ScreenHeader title="İşlemler" subtitle={countLabel} />

        <View style={styles.filters}>
          <View style={[styles.searchBox, { backgroundColor: c.surfaceAlt }]}>
            <Icon name="search" size={18} color={c.textTertiary} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="İşlem ara"
              placeholderTextColor={c.textTertiary}
              returnKeyType="search"
              clearButtonMode="never"
              accessibilityLabel="İşlemlerde ara"
              style={[styles.searchInput, { color: c.text }]}
            />
            {query.length > 0 ? (
              <IconButton
                icon="close"
                tone="plain"
                size={28}
                accessibilityLabel="Aramayı temizle"
                onPress={() => setQuery('')}
              />
            ) : null}
          </View>

          <Segmented options={kindOptions} value={kindFilter} onChange={setKindFilter} />

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.chipsScroll}
            contentContainerStyle={styles.chipsContent}>
            <Chip
              label="Tümü"
              active={categoryId === null}
              onPress={() => setCategoryId(null)}
            />
            {CATEGORIES.map((cat) => (
              <Chip
                key={cat.id}
                label={cat.label}
                icon={cat.icon}
                color={cat.color}
                active={categoryId === cat.id}
                onPress={() => setCategoryId((prev) => (prev === cat.id ? null : cat.id))}
              />
            ))}
          </ScrollView>
        </View>
      </View>

      {transactions.length === 0 ? (
        <View style={styles.emptyWrap}>
          <EmptyState
            icon="empty"
            title="Henüz kayıt yok"
            subtitle="Özet ekranındaki + düğmesiyle ilk kaydını ekleyebilirsin."
          />
        </View>
      ) : filtered.length === 0 ? (
        <View style={styles.emptyWrap}>
          <EmptyState
            icon="search"
            title="Sonuç bulunamadı"
            subtitle="Filtreleri değiştirmeyi dene."
          />
        </View>
      ) : (
        <SectionList<Transaction, DaySection>
          sections={sections}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          renderSectionHeader={renderSectionHeader}
          ListHeaderComponent={listHeader}
          stickySectionHeadersEnabled={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topArea: {
    paddingHorizontal: space.lg,
    paddingBottom: space.md,
  },
  filters: {
    gap: space.md,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.md,
    height: 44,
    paddingLeft: space.md,
    paddingRight: space.sm,
    gap: space.sm,
  },
  searchInput: {
    ...type.body,
    flex: 1,
    paddingVertical: 0,
  },
  chipsScroll: {
    marginHorizontal: -space.lg,
  },
  chipsContent: {
    paddingHorizontal: space.lg,
    gap: space.sm,
  },
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: space.md,
    paddingHorizontal: space.xs,
    marginBottom: space.xs,
  },
  summaryCol: {
    flex: 1,
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.xs,
  },
  summaryDivider: {
    width: StyleSheet.hairlineWidth,
    height: 28,
  },
  listContent: {
    paddingHorizontal: space.lg,
    paddingTop: space.xs,
    paddingBottom: space.xxl,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: space.lg,
    paddingBottom: space.sm,
    paddingHorizontal: space.xs,
  },
  cardSlice: {
    paddingHorizontal: space.lg,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  cardFirst: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  cardLast: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
    marginBottom: space.xs,
  },
  emptyWrap: {
    flex: 1,
    justifyContent: 'center',
  },
});
