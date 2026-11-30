import { useLocalSearchParams } from 'expo-router';

import { TransactionForm } from '@/components/TransactionForm';
import type { TxKind } from '@/lib/types';

const KINDS: TxKind[] = ['expense', 'saving', 'income'];

/** Yeni kayıt. /tx/new?kind=saving gibi bir türle önceden seçili açılabilir. */
export default function NewTransactionScreen() {
  const { kind } = useLocalSearchParams<{ kind?: string }>();
  const preset = KINDS.find((k) => k === kind);
  return <TransactionForm presetKind={preset} />;
}
