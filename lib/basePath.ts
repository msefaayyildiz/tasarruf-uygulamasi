import Constants from 'expo-constants';

/**
 * Web sitesinin yayınlandığı alt yol, ör. "/tasarruf" (site.com/tasarruf).
 * Tek kaynak: app.json → expo.experiments.baseUrl. Expo Router linklerine ve derlenen dosya
 * adreslerine bu önek kendiliğinden eklenir; elle yazılan adresler (fetch, window.location) için
 * bu sabit kullanılır.
 *
 * Expo bu ayarı yalnız üretim derlemesinde uygular; geliştirme sunucusunda (__DEV__) önek yoktur.
 */
const configured = (Constants.expoConfig?.experiments as { baseUrl?: string } | undefined)?.baseUrl ?? '';

export const BASE_PATH = __DEV__ ? '' : configured.replace(/\/+$/, '');

/** Sitenin kendi adresine önek ekler: withBase('/api/health') → '/tasarruf/api/health'. */
export function withBase(path: string): string {
  return `${BASE_PATH}${path.startsWith('/') ? path : `/${path}`}`;
}
