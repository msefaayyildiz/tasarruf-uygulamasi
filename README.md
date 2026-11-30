# Küçük Kalsın

**Bırakın küçük kalsın.** Harcamalarını, almaktan vazgeçtiklerini ve gelirlerini takip eden bir kişisel finans uygulaması. Uygulamanın fikri basit: bir şeyi almaktan vazgeçtiğinde onu da kaydet. Vazgeçtiklerin, cebinde kalan para olarak birikir.

## Özellikler

- **Özet:** Toplam vazgeçilen tutar, aylık harcama / gelir / net, aylık bütçe ve günlük harcama hakkı, vazgeçme serisi ve oranı, son işlemler.
- **Hızlı kayıt:** Vazgeçtim / Harcama / Gelir. Büyük tutar girişi (binlik ayırma otomatik), Keyfi / Zorunlu ayrımı, kategori, tarih ve not.
- **Analiz:** Haftalık, aylık ve yıllık grafikler. Kategori dağılımı, keyfi–zorunlu oranı, öne çıkan harcamalar ve önceki döneme göre karşılaştırma.
- **İşlemler:** Gün gün gruplanmış liste, arama, tür ve kategori filtresi. Düzenleme, silme ve geri alma.
- **Ayarlar:** Açık / koyu / sistem teması, aylık bütçe, JSON olarak dışa ve içe aktarma, örnek veri.
- Sekmeler arasında kaydırarak geçiş.
- Veriler yalnız cihazda saklanır. Hesap ya da internet bağlantısı gerekmez.

## Teknoloji

- [Expo](https://expo.dev) SDK 58, React Native, TypeScript
- Expo Router (dosya tabanlı yönlendirme, kaydırılabilir sekmeler)
- Zustand + AsyncStorage (kalıcı durum)
- react-native-svg (grafikler), Inter fontu, platform ikonları (SF Symbols / Material Symbols)

## Çalıştırma

```bash
npm install
npx expo start
```

Telefonda [Expo Go](https://expo.dev/go) ile terminaldeki QR kodu okut.

## Kontroller

```bash
npm run typecheck   # TypeScript
npm run lint        # ESLint
npx expo-doctor     # bağımlılık ve yapılandırma kontrolü
```

## Derleme

APK (EAS):

```bash
npx eas-cli@latest build --platform android --profile preview
```

## Proje yapısı

```
app/            ekranlar (Expo Router)
  (tabs)/       Özet, Analiz, İşlemler, Ayarlar
  tx/           yeni kayıt ve düzenleme ekranları
components/     ortak arayüz bileşenleri, grafikler, kayıt formu
lib/            tipler, biçimlendirme, istatistik hesapları, kategoriler
store/          uygulama durumu (zustand)
theme/          renk, yazı ve boşluk tokenları
```
