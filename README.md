# Trendyol Türkiye Pazarı İçin Veri Odaklı E-Ticaret Karar Destek Sistemi (KDS)

**Proje sahibi:** Trendyol · Pazarlama · Pazarlama Direktörlüğü
**Teknolojiler:** HTML/CSS/JavaScript (frontend) · Node.js + Express (backend) · **MySQL 8** (veritabanı) · Chart.js

Trendyol'un Türkiye pazarındaki pazarlama, kampanya ve kategori kararlarını destekleyen, yönetici girişli web tabanlı bir karar destek sistemidir. ETBİS, BKM ve TÜİK verileri; Türkiye haritası, dönemsel talep grafikleri ve kategori önceliklendirme matrisi ile 6-12 ay vadeli kararlara dönüştürülür.

![Genel Bakış](docs/ekran-goruntuleri/genel-bakis.jpg)

## Tasarım ilkesi: bir soru, bir karar

Panel, proje formundaki **5 karar sorusuna** göre kurulmuştur. Her soru kendi ekranındadır ve her ekran aynı sırayla okunur:

1. **Soru** ve sistemin verdiği **karar önerisi** (tek cümle)
2. **3 gösterge** (KPI)
3. **2 grafik** (harita veya karşılaştırma)
4. **Kısa karar tablosu** (ilk 10 il / kategori)

**Genel Bakış** ekranı 5 sorunun cevabını tek sayfada toplar. Her ekrandaki **Kararı kaydet** düğmesi öneriyi veritabanına (`karar_kayitlari`) yazar; kaydedilen kararlar Genel Bakış'ta listelenir.

| # | Karar sorusu | Ekran | Karar önerisi nasıl çıkıyor? |
|---|---|---|---|
| S1 | Reklam bütçesi büyükşehirler (İstanbul, Ankara, İzmir) ile Anadolu illeri arasında hangi oranda dağıtılmalı? | **Reklam Bütçesi** | Toplam bütçe ve "büyüme odaklılık" kaydırıcısı → büyükşehir / Anadolu oranı, il bazında Artır-Koru-Azalt haritası |
| S2 | Efsane Kasım, Ramazan ve sezon geçişlerinde kampanya takvimi ve ödeme seçenekleri nasıl olmalı? | **Kampanya & Ödeme** | Aylık talep katsayısı, ödeme yöntemleri, 12 aylık takvim (hazırlık tarihi, öne çıkan kategori, ödeme önerisi) |
| S3 | Teslim süresi uzun bölgeler hangileri? Express ve Gel-Al nerede yaygınlaşmalı? | **Lojistik & Gel-Al** | Teslim süresi haritası, bölge karşılaştırması, öncelikli 10 il ve önerilen yeni Gel-Al noktası |
| S4 | Üretimi güçlü ama satıcısı az iller hangileri? Komisyon indirimi nerede uygulanmalı? | **Satıcı & Komisyon** | Üretim (ihracat) payı ÷ satıcı payı → 1-3 puan komisyon indirimi |
| S5 | Talebi ve kârlılığı yüksek kategoriler hangileri? Hangi stoğa ağırlık verilmeli? | **Kategori & Stok** | Büyüme × net katkı matrisi ve önümüzdeki 6 ayın stok önerisi |

Haritada bir ile tıklandığında o ilin kısa karar kartı (bütçe, lojistik, satıcı kararı ve bölgenin favori ürünü) açılır.

## Kurulum

### Gereksinimler
- Node.js 18 veya üzeri
- **MySQL 8.0 veya üzeri** (MySQL Server, MySQL Workbench, XAMPP / WAMP içindeki MySQL de olur). MySQL 8.0.46 üzerinde test edildi; MariaDB 10.5+ ile de çalışır.

### 1) Veritabanını oluşturun
`database/trendyol_kds.sql` dosyası veritabanını, tabloları, görünümleri (view) ve tüm verileri oluşturur.

Komut satırından:
```bash
mysql -u root -p < database/trendyol_kds.sql
```
veya **MySQL Workbench → File → Run SQL Script** ya da **phpMyAdmin → İçe Aktar** menüsünden `trendyol_kds.sql` dosyasını seçin.

Uygulama için ayrı bir MySQL kullanıcısı açmak isterseniz:
```sql
CREATE USER 'kds'@'localhost' IDENTIFIED BY 'guclu-bir-sifre';
GRANT ALL PRIVILEGES ON trendyol_kds.* TO 'kds'@'localhost';
```

### 2) Ortam ayarları
```bash
cp .env.example .env
```
`.env` dosyasında MySQL kullanıcı adı ve şifrenizi düzenleyin (`DB_USER`, `DB_PASSWORD`). `SESSION_SECRET` değerini uzun, rastgele bir metinle değiştirin.

> MySQL 8'in varsayılan `caching_sha2_password` doğrulaması yerel (localhost) bağlantıda otomatik desteklenir. Uzak bir MySQL sunucusuna SSL olmadan bağlanıyorsanız `.env` içinde `DB_ALLOW_PUBLIC_KEY_RETRIEVAL=true` yapın.

### 3) Bağımlılıkları kurup çalıştırın
```bash
npm install
npm start
```
Tarayıcıda **http://localhost:3000** adresini açın.

### Demo hesapları
| Kullanıcı adı | Şifre | Rol |
|---|---|---|
| `admin` | `Trendyol2026!` | Pazarlama Direktörü |
| `analist` | `Analist2026!` | Pazarlama Analisti |

Şifreler veritabanında bcrypt ile saklanır. Canlı ortamda bu şifreleri değiştirin.

## Karar modelleri

- **S1 Bütçe:** `Bütçe payı = (1 − α) × satış payı + α/2 × büyüme katkısı payı + α/2 × nüfus payı`. α = büyüme odaklılık (varsayılan %50). Büyüme katkısı = hacim × büyüme oranı. Bütçe payı satış payının ≥ 1,15 katıysa **Artır**, ≤ 0,90 katıysa **Azalt**.
- **S2 Kampanya:** Aylık talep katsayısı = BKM reel kartlı ödeme endeksinin aylık seyri × e-ticaretin o aydaki ticaret payı / yıllık ortalama (1,00 = ortalama ay). Hazırlık, dönem başlangıcından 45 gün önce başlar. Ödeme önerisi dönem türüne göre veritabanında tutulur.
- **S3 Lojistik:** Öncelik skoru = 0,4 × teslim süresi + 0,3 × Gel-Al eksikliği + 0,3 × büyüme (0-1 normalize, ×100). Ek nokta = Türkiye ortalama Gel-Al yoğunluğuna (100 bin kişiye ~11,7) ulaşmak için gereken nokta, yılda en fazla mevcut ağın %50'si.
- **S4 Satıcı:** Açık = üretim (ihracat) payı ÷ satıcı payı. Skor = 0,5 açık + 0,3 üretim + 0,2 büyüme → skor ≥ 0,70: 3 puan, ≥ 0,55: 2 puan, ≥ 0,40: 1 puan indirim. Büyükşehirler kapsam dışı.
- **S5 Kategori:** Net katkı = komisyon × (1 − iade oranı). Öncelik skoru = 0,35 hacim + 0,35 büyüme + 0,30 net katkı. Matris eşikleri medyandır. Stok: önümüzdeki 6 ayın sezon katsayıları ve büyümeyle hesaplanan talep payı bugünkü paya göre %3'ten fazla artıyorsa **Artır**, azalıyorsa **Azalt**.

## Veritabanı (`database/trendyol_kds.sql`)

11 tablo ve 3 görünüm (view):

| Tablo / görünüm | İçerik |
|---|---|
| `yoneticiler` | Giriş yapabilen yöneticiler (bcrypt şifre) |
| `bolgeler`, `iller` | 7 bölge (bölgede en çok satan ürünle), 81 il, TÜİK nüfusu |
| `il_gostergeler` | İl bazında pazar payı, hacim, büyüme, teslim süresi, kargo maliyeti, Gel-Al, satıcı sayısı, ihracat |
| `yillik_eticaret` | 2019-2025 e-ticaret hacmi ve büyüme |
| `aylik_talep_endeksi` | BKM aylık reel kartlı ödeme endeksi, e-ticaretin aylık ticaret payı |
| `odeme_yontemleri` | Ödeme yöntemlerinin payı |
| `kampanya_donemleri` | Efsane Kasım, Ramazan, bayramlar, sezon geçişleri ve ödeme önerisi |
| `kategoriler`, `kategori_sezon` | Kategori hacmi, iade, komisyon, büyüme; aylık sezon katsayıları |
| `karar_kayitlari` | Yöneticinin kaydettiği kararlar |
| `kaynaklar` | Veri kaynakları |
| `v_il_ozet`, `v_bolge_ozet`, `v_kategori_matris` | İl özeti, bölge özeti, kategori net katkısı |

`il_gostergeler` ve `kategoriler` tablolarındaki **`veri_turu`** kolonu değerin kaynakta doğrudan yayımlanıp (`resmi`) yayımlanmadığını (`tahmin`) gösterir.

## API uçları
Tümü oturum gerektirir.

| Yöntem | Uç | Açıklama |
|---|---|---|
| POST | `/auth/giris`, `/auth/cikis` | Giriş / çıkış |
| GET | `/api/ozet` | Genel göstergeler ve 5 sorunun cevabı |
| GET | `/api/butce?toplam=500&odak=50` | S1 bütçe dağılımı |
| GET | `/api/kampanya` | S2 talep katsayıları, ödeme, takvim |
| GET | `/api/lojistik` | S3 lojistik önceliği |
| GET | `/api/satici` | S4 komisyon indirimi önerileri |
| GET | `/api/kategori` | S5 kategori matrisi ve stok önerisi |
| GET | `/api/il/:plaka` | Haritada seçilen il için karar kartı |
| GET / POST / DELETE | `/api/kararlar[/:id]` | Kaydedilen kararlar |
| GET | `/api/kaynaklar` | Veri kaynakları |

## Proje yapısı
```
trendyol_kds/
├── server.js                  # Express sunucusu, oturum
├── src/
│   ├── db.js                  # MySQL bağlantı havuzu
│   ├── middleware/auth.js     # Giriş kontrolü
│   ├── routes/auth.js         # Giriş / çıkış
│   ├── routes/api.js          # Dashboard API uçları
│   └── services/kds.js        # 5 karar modeli (S1-S5)
├── public/
│   ├── login.html, index.html
│   ├── css/style.css
│   ├── js/app.js              # Ekranlar ve grafikler
│   ├── js/harita.js           # SVG Türkiye haritası
│   └── data/turkiye-iller.geojson
└── database/
    ├── trendyol_kds.sql       # Şema + veriler (içe aktarılacak dosya)
    └── seed/                  # SQL dosyasını üreten betik (npm run sql)
```

## Veri kaynakları

Veriler internetteki açık kaynaklardan derlenmiştir (erişim: Aralık 2026). Panelde kaynaklar sol menüdeki **Veri kaynakları** bağlantısından açılır.

- **ETBİS / T.C. Ticaret Bakanlığı – Türkiye'de E-Ticaretin Görünümü Raporu 2025** (Mayıs 2026): 2025 e-ticaret hacmi 4,567 trilyon TL (+%52,2), 5,94 milyar işlem, 634.611 işletme, ödeme yöntemleri (kart %62,5, havale/EFT %29,2, kapıda ödeme %3,5, diğer %4,8), sektör hacimleri (giyim 428,7, elektronik 304,3 milyar TL), iade oranları, aylık ticaret payı, Kasım 2025 alıcı/satıcı il payları, ortalama teslim süresi 42,2 saat. [Duyuru](https://ticaret.gov.tr/duyurular/turkiyede-e-ticaretin-gorunumu-raporu-yayinlandi-12-05-2026) · [Haber](https://ticaret.gov.tr/haberler/turkiyede-e-ticaret-hacmi-2025te-4-6-trilyon-liraya-ulasti)
- **BKM 2025 Faaliyet Raporu**: kartlı ödemeler 24,1 trilyon TL, internetten kartlı ödeme 7,3 trilyon TL (+%57), kart türleri. [PDF](https://bkm.com.tr/wp-content/uploads/2026/03/BKM-2025-Faaliyet-Raporu-1.pdf)
- **BKM Kartmetre endeksleri**: 2024-2025 aylık kartlı ödeme endeksi. [PDF](https://bkm.com.tr/wp-content/uploads/2025/11/Kartmetre-verileri-indir-Eylul.pdf)
- **BKM Aralık 2025 bülteni**: internetten kartlı ödeme 760,4 milyar TL. [Dünya](https://www.dunya.com/ekonomi/bkm-acikladi-aralikta-kartli-odemeler-25-trilyon-lirayi-asti-haberi-812030)
- **TÜİK ADNKS 2023** il nüfusları (toplam 85.372.377). [Tablo](https://en.wikipedia.org/wiki/Provinces_of_Turkey_by_population)
- **Ticaret Bakanlığı – Faaliyet illerine göre ihracat, Ekim 2025**: ilk 15 il. [PDF](https://ticaret.gov.tr/data/6925557a13b878379085cadf/FAALİYET%20İLLERİNE%20GÖRE%20İHRACAT-%20EKİM%202025%20(1).pdf)
- **Trendyol 2025 Sosyoekonomik Etki Raporu**: 250 bin+ iş ortağı, satıcıların %50'si Marmara, %15'i İç Anadolu, %13'ü Ege; 40 milyon+ müşteri. [DHA](https://www.dha.com.tr/ekonomi/trendyol-2025-sosyoekonomik-etki-raporu-yayimlandi-2906547)
- **Trendyol Gel-Al**: 81 ilde 10.000 nokta, 26 ilde 1.800 akıllı dolap (500'ü Trendyol Express), 7.300 esnaf noktası (Nisan 2026). [DHA](https://www.dha.com.tr/kurumsal/trendyol-gel-al-noktalarini-81-ilde-10-bin-noktaya-ulastirdigini-duyurdu-2863350)
- **Trendyol 2025 ilk yarı il bazlı satış dağılımı** (bölgelerin en çok satan ürünleri: Marmara ve Ege'de elbise, İç ve Doğu Anadolu'da telefon kılıfı, Karadeniz'de çorap, Akdeniz ve Güneydoğu'da parfüm). [Karar](https://www.karar.com/ekonomi-haberleri/e-ticaret-patlamasi-hangi-sehirde-en-cok-hangi-urunler-satildi-1978204)
- **Türkiye il sınırları GeoJSON**: [cihadturhan/tr-geojson](https://github.com/cihadturhan/tr-geojson) (sadeleştirilerek kullanıldı)

### Tahmin edilen değerler (şeffaf kurallar)
Resmi kaynaklar her il için ayrı değer yayımlamadığı alanlarda aşağıdaki kurallar uygulanmıştır (`database/seed/olustur.js`):

- **İl e-ticaret payı:** ETBİS'in yayımladığı ilk 9 il (İstanbul %31, Ankara %10, İzmir %7, Bursa %4, Antalya %4, Kocaeli %3, Adana, Konya, Mersin %2) aynen alınır. Kalan %35, diğer 72 ile *nüfus × bölgesel dijital yaygınlık katsayısı* oranında dağıtılır.
- **İl büyüme oranı:** Penetrasyonu düşük (nüfusuna göre az alışveriş yapan) illere daha yüksek büyüme atanır; hacim ağırlıklı ortalama resmi %52,2'ye eşitlenir.
- **Satıcı sayısı:** 250.000 iş ortağı, Trendyol'un açıkladığı bölge paylarıyla dağıtılır; bölge içinde nüfus ve üretim merkezlerine göre.
- **İhracat:** İlk 15 il resmi; "diğer" toplamı (4.572 milyon $) kalan illere nüfus × bölge katsayısıyla dağıtılır.
- **Teslim süresi ve kargo maliyeti:** Satıcıların %67'si İstanbul'da olduğundan İstanbul'a karayolu mesafesiyle modellenir; hacim ağırlıklı ortalama resmi 42,2 saate eşitlenir.
- **Gel-Al ve akıllı dolap dağılımı:** Toplamlar resmi (10.000 / 1.800), il dağılımı talebe göre tahmin.
- **Kategori komisyon ve büyüme oranları, sezon katsayıları:** Kamuya açık resmi veri olmadığından tahmindir; tabloda "t" rozetiyle gösterilir.
- **Reklam bütçesi:** Trendyol'un gerçek bütçesi kamuya açık değildir; 500 milyon ₺ ekranda değiştirilebilen bir senaryo değeridir.

Ham verileri değiştirip SQL dosyasını yeniden üretmek için: `npm run sql`

## Bilgisayarınızdaki kopyayı güncelleme (WampServer)

Proje örneğin `C:\projects\trendyol_kds` klasöründe WampServer MySQL ile çalışıyorsa:

1. Çalışan sunucuyu durdurun (komut penceresinde `Ctrl + C`).
2. Kodu güncelleyin:
   - Git ile: `git pull` (dal: `claude/project-thread-eoz9x1` veya birleştirildiyse `main`).
   - Zip ile: yeni zip'i açıp içindeki dosyaları klasörün üzerine kopyalayın. **`.env` dosyanızı silmeyin**; zip'te `.env` yoktur.
3. Veritabanını yenileyin: phpMyAdmin (`http://localhost/phpmyadmin`) → **İçe Aktar** → `database/trendyol_kds.sql`. Dosya veritabanını sıfırdan kurar; **kaydedilen kararlar silinir**.
   Komut satırıyla: `C:\wamp64\bin\mysql\mysql8.x.x\bin\mysql.exe -u root -p < database\trendyol_kds.sql`
4. `npm install` ve ardından `npm start`. Tarayıcıda `Ctrl + F5` ile sayfayı önbelleksiz yenileyin.

## Ekran görüntüleri
![Giriş](docs/ekran-goruntuleri/giris.jpg)
![S1 Reklam Bütçesi](docs/ekran-goruntuleri/butce.jpg)
![S2 Kampanya & Ödeme](docs/ekran-goruntuleri/kampanya.jpg)
![S3 Lojistik & Gel-Al](docs/ekran-goruntuleri/lojistik.jpg)
![S4 Satıcı & Komisyon](docs/ekran-goruntuleri/satici.jpg)
![S5 Kategori & Stok](docs/ekran-goruntuleri/kategori.jpg)
