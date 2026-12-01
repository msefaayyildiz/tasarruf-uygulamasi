# Tasarruf Uygulaması

Harcamalarını, almaktan vazgeçtiklerini ve gelirlerini takip eden bir kişisel finans uygulaması. Uygulamanın fikri basit: bir şeyi almaktan vazgeçtiğinde onu da kaydet. Vazgeçtiklerin, cebinde kalan para olarak birikir.

## Özellikler

- **Özet:** Toplam vazgeçilen tutar, aylık harcama / gelir / net, aylık bütçe ve günlük harcama hakkı, vazgeçme serisi ve oranı, son işlemler.
- **Hızlı kayıt:** Vazgeçtim / Harcama / Gelir. Büyük tutar girişi (binlik ayırma otomatik), Keyfi / Zorunlu ayrımı, kategori, tarih ve not.
- **Yatırım:** Ana bakiyeden yatırım hesabına para aktarma ve geri çekme. BİST hisselerini lot bazında alma/satma, ortalama maliyet, kâr/zarar ve getiri yüzdeleri, 1 ay / 3 ay / 6 ay / 1 yıl değişim, hisse detayında fiyat grafiği. Fiyatlar Yahoo Finance'ten alınır; erişilemezse otomatik olarak TradingView (fiyat) ve İş Yatırım (geçmiş) kullanılır. Veriler ~15 dk gecikmelidir. **Gerçek para hareketi ya da gerçek alım satım yoktur;** bu bölüm yalnızca takip içindir.
- **Analiz:** Haftalık, aylık ve yıllık grafikler. Kategori dağılımı, keyfi–zorunlu oranı, öne çıkan harcamalar ve önceki döneme göre karşılaştırma.
- **İşlemler:** Günlük / haftalık / aylık görünüm (son 1 ay), gün gün gruplanmış liste, arama, tür ve kategori filtresi. Kayıtlar listeden silinmez; dokunarak düzeltilir.
- **Ayarlar:** Açık / koyu / sistem teması, aylık bütçe, kişisel link (web), tüm verileri silme.
- Sekmeler arasında kaydırarak geçiş.
- Veriler yalnız cihazda saklanır; hesap gerekmez. İnternet yalnızca hisse fiyatlarını almak için kullanılır.

## Web sitesi

Uygulama aynı kodla masaüstü ve mobil tarayıcıda da çalışır (geniş ekranda sol menü, mobilde alt sekmeler; "Ana ekrana ekle" desteklenir).

- **Ana link** (`site.com`): geçici oturum. Veriler yalnız o tarayıcı sekmesinde tutulur, sekme kapanınca silinir.
- **Kişisel link** (`site.com/s/<kod>`): "Kişisel link oluştur" ile alınır. Veriler sunucuda saklanır; link hangi cihazda açılırsa açılsın aynı veriler gelir. Link bir şifre gibidir: bilen herkes erişebilir.

Web sunucusu (`server/server.mjs`) ek paket gerektirmez: siteyi yayınlar, kişisel link verilerini dosya olarak saklar ve tarayıcının erişemediği fiyat kaynaklarına aracılık eder. Site `site.com/tasarruf` alt yolunda yayınlanacak şekilde ayarlıdır (`app.json` → `experiments.baseUrl`, sunucuda `BASE_PATH`). Mevcut bir sitenin altına Ubuntu kurulumu: [deploy/KURULUM.md](deploy/KURULUM.md).

```bash
npm run build:web   # dist/
BASE_PATH=/tasarruf npm run serve   # http://127.0.0.1:3000/tasarruf/
```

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
