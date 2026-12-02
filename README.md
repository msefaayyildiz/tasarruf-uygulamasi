# Tasarruf Uygulaması

Harcamalarını, almaktan vazgeçtiklerini ve gelirlerini takip eden bir kişisel finans uygulaması. Uygulamanın fikri basit: bir şeyi almaktan vazgeçtiğinde onu da kaydet. Vazgeçtiklerin, cebinde kalan para olarak birikir.

## Nasıl çalışır

### Temel fikir

Uygulama üç tür kayıt tutar:

| Kayıt | Ne zaman | Etkisi |
|---|---|---|
| **Harcama** | Bir şey aldığında | Bakiyenden düşer |
| **Vazgeçtim** | Almak isteyip vazgeçtiğinde | Bakiyeni değiştirmez; "toplam vazgeçtiğin" olarak birikir |
| **Gelir** | Maaş, ek gelir vb. | Bakiyene eklenir |

Harcama ve vazgeçme kayıtları **Keyfi** (istek) ya da **Zorunlu** (ihtiyaç) olarak işaretlenir. Uygulama keyfi isteklerin ne kadarına direnebildiğini buradan hesaplar.

### Ekranlar

**Özet.** Bugüne kadar vazgeçilen toplam tutar; bu ayın harcama, gelir ve net durumu; ana bakiye (gelirler − harcamalar) ve yatırım hesabının değeri. Vazgeçtim / Harcama / Gelir düğmeleri kayıt ekranını açar. Aylık bütçe belirlendiyse harcanan tutar ve "günde yaklaşık ₺X harcayabilirsin" önerisi; vazgeçme serisi (art arda kaç gün bir şeyden vazgeçildiği) ve son işlemler.

**Kayıt ekranı.** Tutar (binlikler kendiliğinden ayrılır), tür, Keyfi/Zorunlu, kategori, isteğe bağlı açıklama ve not. Tarih varsayılan olarak bugündür, oklarla geri alınabilir.

**Yatırım.**
1. **Para yatır:** Ana bakiyeden sanal yatırım hesabına aktarılır; bakiyede olmayan para aktarılamaz.
2. **Hisse al:** Borsa İstanbul hissesi kodla ya da adla bulunur. Tutar yazılırsa lot sayısı kendiliğinden hesaplanır (1 lot = 1 pay). Fiyat güncel piyasa fiyatıdır, değiştirilemez.
3. **Takip:** Her hisse için ortalama maliyet, güncel değer, kâr/zarar ve getiri yüzdesi; portföyün bugünkü, 1/3/6 aylık ve 1 yıllık değişimi; hisse detayında fiyat grafiği.
4. **Sat / Para çek:** Eldeki lottan fazlası satılamaz, yatırım hesabındaki nakitten fazlası çekilemez.

**Gerçek para hareketi ya da gerçek alım satım yoktur;** bu bölüm yalnızca takip içindir.

**Analiz.** Seçilen haftanın, ayın ya da yılın harcama ve vazgeçme grafikleri; kategori dağılımı, keyfi–zorunlu oranı, en çok harcananlar ve en çok vazgeçilenler, önceki döneme göre karşılaştırma.

**İşlemler.** Tüm kayıtlar gün gün; Günlük / Haftalık / Aylık görünüm, arama, tür ve kategori filtresi. Listede son 1 ay görünür; daha eskiler silinmez, yalnız listeden kalkar. Bir kayda dokunarak düzeltilir.

**Ayarlar.** Tema (açık / koyu / sistem), aylık bütçe, web'de kişisel link yönetimi, tüm verileri silme.

Mobil uygulamada sekmeler arasında kaydırarak geçilir.

### Düzeltme ve silme

- Listelerde kayıtlar uzun basmayla silinmez; yanlışlıkla kayıp olmaz.
- Gelir ve harcama kayıtları düzenleme ekranından düzeltilir; gerekirse oradan açık bir onayla kalıcı olarak silinebilir.
- Yatırım kayıtları silinemez, yalnız düzeltilebilir; düzeltme sonraki işlemlerle çelişiyorsa kabul edilmez.

### Arka planda

- **Verilerin yeri:**
  - **Android uygulaması:** Yalnız telefonda; hesap gerekmez.
  - **Web, ana adres:** Yalnız o tarayıcı sekmesinde; sekme kapanınca silinir.
  - **Web, kişisel link:** Sunucuda saklanır, her cihazdan aynı link aynı verileri açar. Link bir şifre gibidir; bilen herkes erişebilir.
- **Hisse fiyatları:** Yahoo Finance'ten alınır; erişilemezse TradingView (fiyat) ve İş Yatırım (geçmiş) kullanılır. Veriler ~15 dk gecikmelidir. İnternet bağlantısı fiyatlar ve web'deki kişisel link için kullanılır.
- **Hesap yöntemi:** Kâr/zarar, aracı kurumların kullandığı ağırlıklı ortalama maliyet yöntemiyle hesaplanır. "Bugün" değeri bugün alınan lotları alış fiyatına, bugün satılanları satış fiyatına göre ölçer.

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
