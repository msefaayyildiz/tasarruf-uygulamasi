import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TransactionForm } from '@/components/TransactionForm';
import { Button, EmptyState } from '@/components/ui';
import { useStore } from '@/store/useStore';
import { space, useTheme } from '@/theme';

export default function EditTransactionScreen() {
  const { c } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const tx = useStore((s) => s.transactions.find((t) => t.id === id));

  if (!tx) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg, justifyContent: 'center', padding: space.lg }}>
        <EmptyState icon="empty" title="Kayıt bulunamadı" subtitle="Bu kayıt silinmiş olabilir." />
        <View style={{ paddingHorizontal: space.xl }}>
          <Button label="Geri dön" variant="secondary" onPress={() => router.back()} />
        </View>
      </SafeAreaView>
    );
  }
  return <TransactionForm key={tx.id} initial={tx} />;
}
