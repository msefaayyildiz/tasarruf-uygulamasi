import { Redirect } from 'expo-router';

/**
 * Kişisel link: /s/<kod>. Kod, uygulama açılırken lib/webSession.ts tarafından adres çubuğundan
 * okunup bu sekmeye kaydedilir; burada yalnız ana ekrana yönlendirilir.
 */
export default function SessionEntry() {
  return <Redirect href="/" />;
}
