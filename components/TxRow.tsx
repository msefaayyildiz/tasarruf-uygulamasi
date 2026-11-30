import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, CategoryBadge } from '@/components/ui';
import { getCategory, KIND_LABEL } from '@/lib/categories';
import { formatDate, formatTime, formatTL } from '@/lib/format';
import type { Transaction } from '@/lib/types';
import { space, useTheme } from '@/theme';

/**
 * Tek bir işlem satırı. Dokununca düzenleme ekranını (/tx/[id]) açar.
 * showDate: saatin yanında tarihi de gösterir. onLongPress: uzun basınca (ör. silme).
 */
export function TxRow({
  tx,
  showDate = false,
  last = false,
  onLongPress,
}: {
  tx: Transaction;
  showDate?: boolean;
  last?: boolean;
  onLongPress?: (tx: Transaction) => void;
}) {
  const { c } = useTheme();
  const cat = getCategory(tx.categoryId);

  const amountColor = tx.kind === 'expense' ? c.text : tx.kind === 'saving' ? c.positive : c.income;
  const sign = tx.kind === 'expense' ? '−' : '+';
  const nature = tx.kind === 'income' ? null : tx.nature === 'need' ? 'Zorunlu' : 'Keyfi';

  const when = `${showDate ? formatDate(tx.createdAt, false) + ', ' : ''}${formatTime(tx.createdAt)}`;

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/tx/[id]', params: { id: tx.id } })}
      onLongPress={onLongPress ? () => onLongPress(tx) : undefined}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}>
      <CategoryBadge categoryId={tx.categoryId} />
      <View style={[styles.body, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border }]}>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="bodyMedium" numberOfLines={1}>
            {tx.title}
          </AppText>
          <AppText variant="caption" tone="secondary" numberOfLines={1}>
            {cat.label}
            {nature ? (
              <AppText variant="caption" color={tx.nature === 'need' ? c.need : c.want}>
                {'  ·  '}
                {nature}
              </AppText>
            ) : null}
            {'  ·  '}
            {when}
          </AppText>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 2 }}>
          <AppText variant="bodyMedium" numeric color={amountColor}>
            {sign}
            {formatTL(tx.amount)}
          </AppText>
          <AppText variant="caption" tone="tertiary">
            {KIND_LABEL[tx.kind]}
          </AppText>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  body: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 14 },
});
