import { Link, Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme';

export default function NotFoundScreen() {
  const { c } = useTheme();
  return (
    <>
      <Stack.Screen options={{ title: 'Bulunamadı' }} />
      <View style={[styles.container, { backgroundColor: c.bg }]}>
        <Text style={[styles.title, { color: c.text }]}>Bu sayfa yok.</Text>
        <Link href="/" style={[styles.link, { color: c.green }]}>
          Ana sayfaya dön
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  title: { fontSize: 20, fontWeight: '700' },
  link: { marginTop: 16, paddingVertical: 12, fontSize: 15, fontWeight: '600' },
});
