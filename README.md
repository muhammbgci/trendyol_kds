# Trendyol Türkiye Pazarı İçin Veri Odaklı E-Ticaret Karar Destek Sistemi (KDS)

**Proje sahibi:** Trendyol · Pazarlama · Pazarlama Direktörlüğü
**Teknolojiler:** HTML/CSS/JavaScript (frontend) · Node.js + Express (backend) · **MySQL 8** (veritabanı, `mysql2` sürücüsü) · Chart.js

Trendyol'un Türkiye pazarındaki pazarlama, kampanya ve kategori yönetimi kararlarını desteklemek için geliştirilmiş, yönetici girişli web tabanlı bir karar destek sistemidir. ETBİS, BKM ve TÜİK verileri; interaktif Türkiye haritası, dönemsel talep grafikleri ve kategori önceliklendirme matrisi üzerinden 6-12 ay vadeli yönetim kararlarına dönüştürülür.

![Karar Merkezi](docs/ekran-goruntuleri/karar-merkezi.jpg)

## Nasıl çalışır: tek seçim, tüm kararlar

Panelin merkezinde **etkileşimli Türkiye haritası** vardır. Haritada bir ile, üstteki bölge çiplerine, tablodaki bir satıra veya grafikteki bir noktaya tıkladığınızda **tüm ekranlar o seçime göre yeniden hesaplanır**: göstergeler, karar önerileri, grafikler, tablolar ve simülatörler. Seçim, sekmeler arasında geçerken korunur ve adres çubuğuna yazılır (ör. `/#lojistik?plaka=65`), böylece bir karar ekranı bağlantı olarak paylaşılabilir.

- **Türkiye → Bölge → İl** şeklinde inilir; üstteki iz (breadcrumb) ile geri çıkılır. Seçili ile tekrar tıklamak bölgeye döner.
- Seçim dışındaki iller haritada soluk gösterilir; grafiklerde seçili il büyük ve çerçeveli noktayla vurgulanır.
- "Karar raporu yazdır" düğmesi açık ekranı yazdırılabilir rapor olarak verir.

### Karar Merkezi
Seçilen il, bölge veya Türkiye için tek ekranda:
- **Pazar segmenti** (büyüklük × büyüme, medyan eşikleri): *Yıldız* (agresif büyüme), *Kale* (payı koru, verimlilik), *Yükselen* (erken giriş), *Niş* (düşük maliyetli büyüme). Her segmentin taktik listesi vardır.
- **6 gösterge** ve Türkiye ortalamasına göre fark (▲/▼).
- **Önceliklendirilmiş karar önerileri** (Yüksek / Orta / Düşük): reklam bütçesi, Gel-Al noktası sayısı, komisyon indirimi, bir sonraki kampanya ve hazırlık tarihi, bölgenin en çok satan ürünü, segment stratejisi. Her öneri ölçülebilir bir **hedef** içerir (ör. "Teslim süresini 58,3 → 51,3 saate indir").
- **12 aylık talep projeksiyonu** (kampanya ayları vurgulu), **Türkiye ile kıyas endeksi** (100 = TR) ve tıklanabilir **il karar tablosu**.

![İl seçili Karar Merkezi](docs/ekran-goruntuleri/karar-merkezi-il.jpg)

## Cevap aranan karar soruları

| # | Soru | Ekran |
|---|------|-------|
| S1 | Pazarlama ve reklam bütçesi büyükşehirler (İstanbul, Ankara, İzmir) ile yükselişteki Anadolu illeri arasında hangi oranlarda dağıtılmalı? | **Reklam Bütçesi simülatörü**: ağırlık ve ROAS kaydırıcıları, seçime göre bütçe özeti, "hacme orantılı" dağılımla fark, tahmini ciro, senaryo kaydet / uygula |
| S2 | Efsane Kasım, Ramazan ve sezon geçişlerinde kampanya takvimi ve ödeme seçenekleri (taksit, alışveriş kredisi, dijital cüzdan) nasıl düzenlenmeli? | **Kampanya & Ödeme**: seçilen il/bölgenin talep projeksiyonu, mevsimsellik, 12 aylık kampanya planı (hazırlık tarihi, öne çıkacak kategoriler, bölgesel favori ürün, ödeme seçenekleri) |
| S3 | Teslimat süresinin uzadığı ve kargo maliyetinin arttığı bölgeler hangileri? Trendyol Express ve Gel-Al hangi illerde yaygınlaştırılmalı? | **Lojistik & Gel-Al**: teslim süresi / kargo maliyeti / Gel-Al yoğunluğu haritası, öncelik skoru, **Gel-Al yatırım simülatörü** (yeni nokta sayısı → il bazında dağılım ve teslim süresi etkisi) |
| S4 | Üretim potansiyeli yüksek olmasına rağmen satıcı sayısı düşük kalan iller hangileri? Hangi bölgelerde komisyon indirimi uygulanmalı? | **Satıcı & Komisyon**: ihracat payı - satıcı payı karşılaştırması, puan bazında komisyon indirimi önerisi |
| S5 | Talebi ve kârlılığı en yüksek kategoriler hangileri? Hangi ürün gruplarının stoğuna ağırlık verilmeli? | **Kategori & Stok**: ağırlığı değiştirilebilen öncelik matrisi, planlama dönemi seçimli sezon ısı haritası, stok artır / azalt kararı, seçili bölgenin favori kategorisi |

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

## Proje yapısı
```
trendyol_kds/
├── server.js                  # Express sunucusu, oturum yönetimi
├── src/
│   ├── db.js                  # MySQL bağlantı havuzu (mysql2)
│   ├── middleware/auth.js     # Giriş kontrolü
│   ├── routes/auth.js         # /auth/giris, /auth/cikis
│   ├── routes/api.js          # Dashboard API uçları
│   └── services/kds.js        # Karar algoritmaları (segment, karar paketi, bütçe, kampanya, lojistik, Gel-Al, satıcı, kategori)
├── public/
│   ├── login.html             # Yönetici giriş ekranı
│   ├── index.html             # Dashboard
│   ├── css/style.css
│   ├── js/app.js              # Seçim durumu, grafikler, simülatörler
│   ├── js/harita.js           # Bağımlılıksız SVG Türkiye haritası
│   └── data/turkiye-iller.geojson
├── database/
│   ├── trendyol_kds.sql       # Şema + veriler (içe aktarılacak dosya)
│   └── seed/
│       ├── kaynak_veriler.js  # Ham veriler ve kaynakları
│       └── olustur.js         # SQL dosyasını yeniden üreten betik (npm run sql)
└── docs/ekran-goruntuleri/
```

## Veritabanı

| Tablo / görünüm | İçerik |
|---|---|
| `yoneticiler` | Giriş yapabilen yöneticiler (bcrypt şifre) |
| `bolgeler`, `iller` | 7 coğrafi bölge (bölgenin en çok satan ürünü ve kategorisiyle), 81 il, TÜİK ADNKS 2023 nüfusu, koordinatlar |
| `il_eticaret` | İl bazında 2025 e-ticaret payı, hacmi, kişi başı harcama, büyüme, penetrasyon |
| `il_satici_uretim` | Satıcı payı ve sayısı, ihracat (üretim potansiyeli göstergesi) |
| `il_lojistik` | Teslim süresi, kargo maliyet endeksi, Gel-Al noktası, akıllı dolap |
| `yillik_eticaret` | 2019-2025 e-ticaret hacmi ve resmi büyüme oranları |
| `genel_gostergeler` | ETBİS, BKM ve Trendyol özet göstergeleri |
| `odeme_yontemleri`, `kart_turleri` | Ödeme yöntemi payları, kart türüne göre ödemeler |
| `aylik_odeme_endeksi` | BKM aylık kartlı ödeme endeksi, e-ticaretin aylık ticaret payı |
| `kampanya_donemleri` | Efsane Kasım, Ramazan, bayramlar, sezon geçişleri |
| `kategoriler`, `kategori_aylik_talep` | Kategori hacmi, iade, komisyon, büyüme ve aylık sezon katsayıları |
| `butce_senaryolari` | Yöneticilerin kaydettiği bütçe senaryoları |
| `kaynaklar` | Veri kaynakları ve bağlantıları |
| `v_il_ozet`, `v_bolge_ozet` | İl ve bölge özet görünümleri |

Her veri tablosunda **`veri_turu`** kolonu bulunur: `resmi` değer kaynakta doğrudan yayımlanmıştır, `tahmin` değer resmi verilerden aşağıdaki kurallarla türetilmiştir.

## Veri kaynakları

Veriler internetteki açık kaynaklardan derlenmiştir (erişim: Aralık 2026). Panelde ayrı bir veri sekmesi yoktur; kaynaklar Karar Merkezi'nin altındaki **"Kaynaklar ve yöntem"** bağlantısından açılır.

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
- **Kategori komisyon ve büyüme oranları, sezon katsayıları:** Kamuya açık resmi veri olmadığından tahmindir; arayüzde "t" / "tahmin" rozetiyle gösterilir.
- **Reklam bütçesi:** Trendyol'un gerçek bütçesi kamuya açık değildir; 500 milyon ₺ varsayılan bir senaryo değeridir.

Ham verileri değiştirip SQL dosyasını yeniden üretmek için: `npm run sql`

## Karar modelleri

- **İl segmentasyonu:** e-ticaret hacmi ve büyüme oranı 81 ilin medyanına göre ikiye ayrılır → Yıldız (büyük + hızlı), Kale (büyük + yavaş), Yükselen (küçük + hızlı), Niş (küçük + yavaş). Teslim süresi 55 saati aşan iller "lojistik darboğaz" olarak işaretlenir.
- **Karar paketi (Karar Merkezi):** seçilen kapsam için bütçe, lojistik, satıcı, kampanya ve kategori modellerinin çıktıları birleştirilir; her aksiyonun önceliği modeldeki eşiklere göre atanır (ör. yatırım çarpanı ≥ 1,5 → Yüksek; lojistik skoru ≥ 60 → Yüksek; kampanyaya ≤ 60 gün → Yüksek).
- **Bütçe dağılımı (S1):** Her kriter (hacim, büyüme × ölçek, nüfus-hacim açığı, lojistik uygunluk) kendi içinde paya çevrilir; ağırlık, bütçenin o kritere göre dağıtılan oranıdır. *Yatırım çarpanı* = bütçe payı / hacim payı.
- **Mevsimsellik (S2):** BKM aylık endeksinden doğrusal trend çıkarılır; aylık katsayı = gerçekleşen / trend. Kampanya planı, hazırlığı 45 gün önceden başlatır ve dönem türüne göre ödeme seçeneği önerir.
- **Lojistik önceliği (S3):** 0,35 × teslim süresi + 0,25 × Gel-Al yoğunluk açığı (100 bin kişiye düşen nokta, ters) + 0,2 × büyüme + 0,2 × hacim (log), min-max normalize. Ek nokta ihtiyacı = Türkiye ortalama yoğunluğuna ulaşmak için gereken nokta, yıllık en fazla mevcut ağın %50'si.
- **Gel-Al simülatörü (S3):** Yeni noktalar açgözlü (greedy) yöntemle tek tek dağıtılır; her adımda (skor)² × (kalan ihtiyaç oranı) en yüksek ile bir nokta verilir (azalan getiri). Teslim süresi etkisi, Gel-Al teslimatının ev adresine göre ~%12 hızlı olduğu varsayımıyla hesaplanır.
- **Satıcı teşviki (S4):** Açık oranı = ihracat payı / satıcı payı. Skor = 0,5 × açık + 0,3 × üretim + 0,2 × büyüme; skora göre 1-3 puan komisyon indirimi.
- **Kategori matrisi (S5):** Net katkı = komisyon × (1 − iade oranı). Skor = 0,35 hacim + 0,35 büyüme + 0,30 marj; stok ağırlığı, seçilen dönemdeki sezon katsayıları ve büyümeyle projekte edilen talep payıdır.

## API uçları
Tümü oturum gerektirir.

| Yöntem | Uç | Açıklama |
|---|---|---|
| POST | `/auth/giris` | `{ kullaniciAdi, sifre }` |
| POST | `/auth/cikis` | Oturumu kapatır |
| GET | `/api/ozet` | Genel göstergeler, yıllık hacim, ödeme, bölge özeti |
| GET | `/api/iller` | 81 il özet verisi, segmentler ve medyan eşikleri |
| GET | `/api/karar?plaka=35` · `?bolge=Ege` · (boş = Türkiye) | Karar paketi: göstergeler, TR kıyası, 12 aylık projeksiyon, öncelikli aksiyonlar, il sıralaması |
| POST | `/api/butce/hesapla` | `{ toplamButce, agirliklar: { hacim, buyume, potansiyel, lojistik } }` |
| GET / POST / DELETE | `/api/senaryolar[/:id]` | Bütçe senaryoları |
| GET | `/api/kampanya` | Endeks, mevsimsellik, kampanya planı |
| GET | `/api/lojistik?yeniNokta=500` | Lojistik öncelik listesi ve Gel-Al dağıtım simülasyonu |
| GET | `/api/satici` | Komisyon indirimi önerileri |
| GET | `/api/kategori?baslangicAy=1&ufuk=6&wHacim=35&wBuyume=35&wMarj=30` | Kategori matrisi ve stok önerisi |
| GET | `/api/kaynaklar` | Veri kaynakları |

## Bilgisayarınızdaki kopyayı güncelleme (WampServer)

Proje örneğin `C:\projects\trendyol_kds` klasöründe WampServer MySQL ile çalışıyorsa:

1. Çalışan sunucuyu durdurun (komut penceresinde `Ctrl + C`).
2. Kodu güncelleyin:
   - Git ile: `git pull` (dal: `claude/project-thread-sfqasz` veya birleştirildiyse `main`).
   - Zip ile: yeni zip'i açıp içindeki dosyaları klasörün üzerine kopyalayın. **`.env` dosyanızı silmeyin**; zip'te `.env` yoktur.
3. Veritabanını yenileyin: phpMyAdmin (`http://localhost/phpmyadmin`) → **İçe Aktar** → `database/trendyol_kds.sql`. Dosya veritabanını sıfırdan kurar; **kayıtlı bütçe senaryoları silinir**.
   Komut satırıyla: `C:\wamp64\bin\mysql\mysql8.x.x\bin\mysql.exe -u root -p < database\trendyol_kds.sql`
4. `npm install` ve ardından `npm start`. Tarayıcıda `Ctrl + F5` ile sayfayı önbelleksiz yenileyin.

## Ekran görüntüleri
![Giriş ekranı](docs/ekran-goruntuleri/giris.jpg)
![Bütçe](docs/ekran-goruntuleri/butce.jpg)
![Kampanya](docs/ekran-goruntuleri/kampanya.jpg)
![Lojistik](docs/ekran-goruntuleri/lojistik.jpg)
![Satıcı](docs/ekran-goruntuleri/satici.jpg)
![Kategori](docs/ekran-goruntuleri/kategori.jpg)
