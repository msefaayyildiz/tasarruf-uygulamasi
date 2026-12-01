# Ubuntu sunucuya kurulum — site.com/tasarruf

Bu rehber uygulamayı, sunucuda **zaten çalışan bir sitenin** altında `/tasarruf` alt yolunda yayınlar.
Mevcut siteye ve HTTPS sertifikasına dokunulmaz; nginx'e yalnız birkaç `location` bloğu eklenir.

Sonuç:

- `https://site.com/tasarruf/` → geçici oturum (veriler yalnız o sekmede; sekme kapanınca silinir)
- `https://site.com/tasarruf/s/<kod>` → kişisel link (veriler sunucuda, `/var/lib/tasarruf` altında)

Mimari: mevcut **nginx** (HTTPS) → `/tasarruf/` istekleri → **Node.js sunucusu** (`server/server.mjs`, yalnız `127.0.0.1:3070`) → statik site (`dist/`) + API.
Ek npm paketi ya da veritabanı yok: her kişisel link `/var/lib/tasarruf/sessions/<kod>.json` dosyasıdır.

> Alt yol `app.json` → `expo.experiments.baseUrl` (`/tasarruf`) ve servisteki `BASE_PATH` ile belirlenir; ikisi aynı olmalı.
> Başka bir yol istersen ikisini birlikte değiştirip yeniden derle. `public/index.html` ve `public/manifest.json` içindeki `/tasarruf` adreslerini de güncellemen gerekir.

## 0. Ön kontrol

```bash
node -v                         # v20 veya üstü olmalı (yoksa 1. adım)
sudo ss -ltnp | grep ':3070'    # boş olmalı: 3070 portu başka bir uygulamada kullanılmıyor
```

3070 doluysa `deploy/tasarruf.service` ve `deploy/nginx-tasarruf.conf` içindeki `3070`'i boş bir portla değiştir.

## 1. Node.js (yoksa)

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs git
```

## 2. Uygulama kullanıcısı ve klasörler

```bash
sudo useradd --system --home /opt/tasarruf --shell /usr/sbin/nologin tasarruf
sudo mkdir -p /var/lib/tasarruf
sudo chown tasarruf:tasarruf /var/lib/tasarruf
sudo chmod 700 /var/lib/tasarruf
```

## 3. Kodu al ve web sürümünü derle

```bash
sudo git clone https://github.com/msefaayyildiz/tasarruf-uygulamasi.git /opt/tasarruf
cd /opt/tasarruf
sudo npm ci
sudo npx expo export --platform web      # dist/ — tüm adresler /tasarruf/ ile başlar
```

## 4. Servis (systemd)

```bash
sudo cp /opt/tasarruf/deploy/tasarruf.service /etc/systemd/system/tasarruf.service
sudo systemctl daemon-reload
sudo systemctl enable --now tasarruf
sudo systemctl status tasarruf                      # "active (running)"
curl http://127.0.0.1:3070/tasarruf/api/health      # {"ok":true}
```

## 5. nginx: mevcut siteye ekle

```bash
sudo cp /opt/tasarruf/deploy/nginx-tasarruf.conf /etc/nginx/snippets/tasarruf.conf
```

Mevcut sitenin ayar dosyasını aç (genelde `/etc/nginx/sites-available/site.com` ya da `default`).
**HTTPS** bloğunun (`listen 443 ssl` olan `server { ... }`) içine, diğer `location` satırlarının yanına şunu ekle:

```nginx
    include snippets/tasarruf.conf;
```

Sonra:

```bash
sudo nginx -t && sudo systemctl reload nginx
curl -I https://site.com/tasarruf/          # HTTP/2 200
```

Notlar:
- Parçadaki `location ^~ /tasarruf/` kuralları, mevcut sitedeki `.js`/`.png` gibi genel kurallardan önce gelir; uygulamanın dosyaları mevcut siteye gitmez.
- Mevcut sitede `server` seviyesinde `add_header Content-Security-Policy ...` varsa, uygulamanın kendi güvenlik başlıklarıyla birlikte ikisi de uygulanır ve sayfa açılmayabilir. Böyle bir durumda o başlığı mevcut sitenin `location /` bloğuna taşı.

## Güncelleme

```bash
cd /opt/tasarruf
sudo git pull
sudo npm ci
sudo npx expo export --platform web
sudo systemctl restart tasarruf
```

Kişisel link verileri `/var/lib/tasarruf` altında olduğu için güncellemeden etkilenmez.

## Yedekleme

```bash
sudo tar czf tasarruf-yedek-$(date +%F).tar.gz -C /var/lib tasarruf
```

Düzenli yedek için `cron` ile günlük çalıştırabilirsin.

## Kayıtlar ve sorun giderme

```bash
journalctl -u tasarruf -f          # sunucu kayıtları (link kodları maskelenir: "qNd0…")
sudo tail -f /var/log/nginx/error.log
```

- **Sayfa beyaz kalıyor:** Tarayıcı konsolunda 404 alan dosya varsa nginx parçası eklenmemiş ya da HTTPS değil HTTP bloğuna eklenmiş olabilir. `curl -I https://site.com/tasarruf/_expo/` 404'ü uygulamadan gelmeli, mevcut siteden değil.
- **`https://site.com/tasarruf` açılmıyor ama `/tasarruf/` açılıyor:** parçadaki `location = /tasarruf` satırı eklenmemiş.
- **Hisse fiyatları gelmiyor:** sunucunun dış internete erişebildiğini kontrol et: `curl -I https://query1.finance.yahoo.com`.
- **"Kişisel link oluşturulamadı":** `/var/lib/tasarruf` klasörünün sahibi `tasarruf` kullanıcısı olmalı.
- **"Çok fazla link oluşturuldu":** aynı IP'den saatte en fazla 30 link oluşturulabilir.

## Ortam değişkenleri (`deploy/tasarruf.service`)

| Değişken | Değer | Açıklama |
|---|---|---|
| `PORT` | 3070 | Node sunucusunun portu (yalnız yerelden) |
| `HOST` | 127.0.0.1 | Dışarıya açılmaz; nginx önünde çalışır |
| `BASE_PATH` | /tasarruf | Alt yol (app.json → experiments.baseUrl ile aynı) |
| `DIST_DIR` | /opt/tasarruf/dist | Derlenmiş web dosyaları |
| `DATA_DIR` | /var/lib/tasarruf | Kişisel link verileri |
| `TRUST_PROXY` | 1 | İstemci IP'si nginx'in `X-Forwarded-For` başlığından okunur |
