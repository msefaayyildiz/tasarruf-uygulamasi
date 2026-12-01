# Ubuntu sunucuya kurulum

Bu rehber web sitesini kendi Ubuntu sunucunda yayınlar. Sonuçta:

- `https://alan-adin.com` → geçici oturum (veriler yalnız o sekmede; sekme kapanınca silinir)
- `https://alan-adin.com/s/<kod>` → kişisel link (veriler sunucuda, `/var/lib/tasarruf` altında)

Mimari: **nginx** (HTTPS) → **Node.js sunucusu** (`server/server.mjs`, port 3000, yalnız yerelden erişilir) → statik site (`dist/`) + API.
Sunucu ek npm paketi kullanmaz; yalnız Node.js gerekir. Veritabanı yok: her kişisel link `/var/lib/tasarruf/sessions/<kod>.json` dosyasıdır.

> Komutlardaki `alan-adin.com` yerine kendi alan adını yaz. Alan adının DNS `A` kaydı sunucunun IP'sini göstermeli.

## 1. Gerekli paketler

```bash
sudo apt update
sudo apt install -y nginx git curl
# Node.js 22 LTS (NodeSource)
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
node -v   # v22 veya üstü olmalı
```

## 2. Uygulama kullanıcısı ve klasörler

```bash
sudo useradd --system --home /opt/tasarruf --shell /usr/sbin/nologin tasarruf
sudo mkdir -p /opt/tasarruf /var/lib/tasarruf
sudo chown tasarruf:tasarruf /var/lib/tasarruf
sudo chmod 700 /var/lib/tasarruf
```

## 3. Kodu al ve web sürümünü derle

```bash
sudo git clone https://github.com/msefaayyildiz/tasarruf-uygulamasi.git /opt/tasarruf
cd /opt/tasarruf
sudo npm ci
sudo npx expo export --platform web      # dist/ klasörünü üretir
sudo chown -R root:root /opt/tasarruf     # kod salt okunur; uygulama yalnız /var/lib/tasarruf'a yazar
```

## 4. Servis (systemd)

```bash
sudo cp /opt/tasarruf/deploy/tasarruf.service /etc/systemd/system/tasarruf.service
sudo systemctl daemon-reload
sudo systemctl enable --now tasarruf
sudo systemctl status tasarruf           # "active (running)" görmelisin
curl http://127.0.0.1:3000/api/health    # {"ok":true}
```

## 5. nginx ve HTTPS

```bash
sudo cp /opt/tasarruf/deploy/nginx.conf /etc/nginx/sites-available/tasarruf
sudo sed -i 's/ornek.com/alan-adin.com/' /etc/nginx/sites-available/tasarruf
sudo ln -s /etc/nginx/sites-available/tasarruf /etc/nginx/sites-enabled/tasarruf
sudo nginx -t && sudo systemctl reload nginx

# Ücretsiz HTTPS sertifikası (Let's Encrypt)
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d alan-adin.com
```

Güvenlik duvarı (ufw) açıksa: `sudo ufw allow 'Nginx Full'`. Port 3000'i **dışarı açma**; sunucu yalnız `127.0.0.1`'i dinler.

HTTPS önemli: kişisel linkler birer şifre gibidir ve şifresiz bağlantıda ağdaki biri tarafından görülebilir.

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

Tüm kişisel link verileri tek klasörde:

```bash
sudo tar czf tasarruf-yedek-$(date +%F).tar.gz -C /var/lib tasarruf
```

Düzenli yedek için bu komutu `cron` ile günlük çalıştırabilirsin. Geri yüklemek için arşivi aynı yere açıp servisi yeniden başlat.

## Kayıtlar ve sorun giderme

```bash
journalctl -u tasarruf -f          # sunucu kayıtları (link kodları maskelenir: "IqQo…")
sudo tail -f /var/log/nginx/error.log
```

- **Site açılıyor ama hisse fiyatları gelmiyor:** sunucunun dış internete (Yahoo, İş Yatırım) erişebildiğini kontrol et: `curl -I https://query1.finance.yahoo.com`.
- **"Kişisel link oluşturulamadı":** `/var/lib/tasarruf` klasörünün sahibi `tasarruf` kullanıcısı olmalı.
- **Çok fazla link oluşturuldu uyarısı:** aynı IP'den saatte en fazla 30 link oluşturulabilir (kötüye kullanıma karşı).

## Ortam değişkenleri

`deploy/tasarruf.service` içinde ayarlanır:

| Değişken | Varsayılan | Açıklama |
|---|---|---|
| `PORT` | 3000 | Node sunucusunun portu |
| `HOST` | 127.0.0.1 | Yalnız yerelden dinler (nginx önünde) |
| `DIST_DIR` | `/opt/tasarruf/dist` | Derlenmiş web dosyaları |
| `DATA_DIR` | `/var/lib/tasarruf` | Kişisel link verileri |
| `TRUST_PROXY` | 1 | İstemci IP'si nginx'in `X-Forwarded-For` başlığından okunur |
