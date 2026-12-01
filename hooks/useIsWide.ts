import { Platform, useWindowDimensions } from 'react-native';

/** Masaüstü web genişliğinde (900px ve üzeri) yan menülü düzeni etkinleştirir. */
export function useIsWide(): boolean {
  const { width } = useWindowDimensions();
  return Platform.OS === 'web' && width >= 900;
}
