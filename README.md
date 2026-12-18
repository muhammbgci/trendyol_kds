# Trendyol Türkiye Pazarı İçin Veri Odaklı E-Ticaret Karar Destek Sistemi (KDS)

**Proje sahibi:** Trendyol · Pazarlama · Pazarlama Direktörlüğü
**Teknolojiler:** HTML/CSS/JavaScript (frontend) · Node.js + Express (backend) · **MySQL 8** (veritabanı) · Chart.js

Trendyol'un Türkiye pazarındaki pazarlama, kampanya ve kategori kararlarını destekleyen, yönetici girişli web tabanlı bir karar destek sistemidir. ETBİS, BKM ve TÜİK verileri; Türkiye haritası, dönemsel talep grafikleri, kategori matrisi ve her ekranın altındaki **karar barı** (kaydırıcılarla 6 ay / 12 ay tahmini) ile 6-12 ay vadeli kararlara destek olur.

![Genel Bakış](docs/ekran-goruntuleri/genel-bakis.jpg)

## Tasarım ilkesi: veri sunar, kararı yönetici verir

Panel, proje formundaki **5 karar sorusuna** göre kurulmuştur. Sistem öneri üretmez veya karar planlamaz; her soru için gereken verileri sade bir düzende sunar, yorum ve karar yöneticiye bırakılır. Her ekran aynı sırayla okunur:

1. **Karar sorusu**
2. **3 gösterge** (KPI)
3. **Harita veya karşılaştırma grafikleri**
4. **Kısa veri tablosu** (ilk 10 il / kategori)
5. **Karar barı:** kaydırıcılarla 6 ay / 12 ay tahmini (aşağıda)

**Genel Bakış** ekranı her soru için öne çıkan verileri tek sayfada toplar.

| # | Karar sorusu | Ekran | Sunulan veriler |
|---|---|---|---|
| S1 | Reklam bütçesi büyükşehirler (İstanbul, Ankara, İzmir) ile Anadolu illeri arasında hangi oranda dağıtılmalı? | **Reklam Bütçesi** | Büyükşehir / diğer 78 il satış payı, nüfus payı, büyüme, kişi başı harcama; büyüme / kişi başı harcama / satış payı haritası; bölgelere göre satış ve nüfus payı; en hızlı büyüyen 10 il |
| S2 | Efsane Kasım, Ramazan ve sezon geçişlerinde kampanya takvimi ve ödeme seçenekleri nasıl olmalı? | **Kampanya & Ödeme** | Aylık e-ticaret talep katsayısı, ödeme yöntemleri payları, önümüzdeki 12 ayın özel dönemleri (o ayın talebi, sezonu güçlü kategori) |
| S3 | Teslim süresi uzun bölgeler hangileri? Express ve Gel-Al nerede yaygınlaşmalı? | **Lojistik & Gel-Al** | Teslim süresi / kargo maliyeti / Gel-Al yoğunluğu haritası, bölgelere göre teslim süresi, teslimatı en uzun 10 il |
| S4 | Üretimi güçlü ama satıcısı az iller hangileri? Komisyon indirimi nerede uygulanmalı? | **Satıcı & Komisyon** | Üretim (ihracat) payı ile satıcı payının karşılaştırması, satıcıların bölgesel dağılımı |
| S5 | Talebi ve kârlılığı yüksek kategoriler hangileri? Hangi stoğa ağırlık verilmeli? | **Kategori & Stok** | Büyüme × net katkı matrisi, önümüzdeki 6 ayda sezon etkisi, kategori verileri |

Haritada bir ile tıklandığında o ilin verileri Türkiye ortalamasıyla birlikte gösterilir.

## Karar barı ve senaryolar: 6 ay / 12 ay tahmini

Ekranların %80'i yukarıdaki veri, harita ve grafiklerdir. Her karar ekranının (S1-S5) en altında ayrı bir **karar barı** bölümü vardır: yönetici 2-3 kaydırıcıyı oynatır, o soruya ait **3 karar metriğinin 6 ay (Haziran 2027) ve 12 ay (Aralık 2027) sonundaki tahmini** anında değişir. Yanındaki çubuk grafik varsayılan değerlerle seçilen değerleri karşılaştırır.

| Ekran | Kaydırıcılar | 6 ay / 12 ay karar metrikleri |
|---|---|---|
| S1 Reklam Bütçesi | Aylık bütçe, bütçenin Anadolu'ya ayrılan payı | Reklam kaynaklı ek satış, reklam getirisi (ROAS), ek satışın Anadolu payı |
| S2 Kampanya & Ödeme | Kampanya indirimi, indirimin platform payı, BNPL ödeme payı | Kampanya + BNPL ek satışı, platformun indirim maliyeti, platforma net etki |
| S3 Lojistik & Gel-Al | Yeni Gel-Al noktası, akıllı dolap, Express ağına eklenen il | Türkiye ortalama teslim süresi, 55 saati aşan il, kurulum yatırımı |
| S4 Satıcı & Komisyon | Komisyon indirimi, teşvik süresi, hedef il eşiği | Teşvikle gelen satıcı, ek satış, net komisyon etkisi |
| S5 Kategori & Stok | Kategori, büyüme sapması, iade değişimi | Kategori satış hacmi, platforma net katkı, pazar payı değişimi |

- **Senaryo olarak kaydet:** Karar barındaki ayar adıyla kaydedilir (`senaryolar` tablosu).
- **Senaryo Karşılaştırma ekranı:** Kayıtlı senaryoların 6 ay ve 12 ay sonuçları çubuk grafikte ve tabloda yan yana gösterilir; seçilen senaryonun 12 aylık seyri ay ay çubuk grafikte (varsayılan değerlerle birlikte) izlenir; "Ekranda aç" ile senaryo ilgili karar barına yüklenir. Senaryoyu kaydeden kişi veya direktör silebilir.
- **Varsayımlar:** Tahminler Baz piyasa senaryosuyla hesaplanır: reel büyüme %10, enflasyon %24,1 (TCMB Piyasa Katılımcıları Anketi, Aralık 2026, 12 ay sonrası TÜFE beklentisi). Kötümser / İyimser senaryolar ve tüm model sabitleri (ROAS, esneklik, kurulum maliyetleri vb.) `piyasa_senaryolari` ve `model_varsayimlari` tablolarındadır; tümü tahmindir.
- **Kararı yönetici verir:** Karar barı bir seçeneği önermez ve "en iyi" değeri işaretlemez.

## Kurulum

### Gereksinimler
- Node.js 18 veya üzeri
- **MySQL 8.0 veya üzeri** (MySQL Server, MySQL Workbench, XAMPP / WAMP içindeki MySQL de olur). MySQL 8.0.16 veya üzeri gerekir (CHECK kısıtları); MySQL 8.0.46 üzerinde test edildi. MariaDB 10.5+ ile de çalışır.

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

## Hesaplanan göstergeler

Panel ham verinin yanında yalnızca aşağıdaki açık formüllerle türetilen göstergeleri kullanır:

- **Nüfus payı – satış payı (S1):** Nüfus payı satış payından büyükse ilde henüz kullanılmayan talep vardır. **Ek hacim** = bugünkü hacim × yıllık büyüme.
- **Aylık talep katsayısı (S2):** BKM reel kartlı ödeme endeksinin aylık seyri × e-ticaretin o aydaki ticaret payı / yıllık ortalama (1,00 = ortalama ay).
- **Gel-Al yoğunluğu (S3):** 100 bin kişiye düşen Gel-Al noktası. **Kargo maliyeti endeksi:** İstanbul = 100.
- **Üretim / satıcı oranı (S4):** üretim (ihracat) payı ÷ satıcı payı. 1'den büyükse il, üretimine göre platformda az temsil ediliyor.
- **Net katkı (S5):** komisyon × (1 − iade oranı). **Sezon etkisi:** önümüzdeki 6 ayın sezon katsayıları ve büyümeyle hesaplanan talep payının bugünkü paya göre değişimi.

## Veritabanı (`database/trendyol_kds.sql`)

Normalize edilmiş (3NF) MySQL 8 şeması: **32 tablo** (9'u ara / bağlantı tablosu), **15 görünüm (view)**, **2 tetikleyici**, adlandırılmış birincil/yabancı anahtar, tekil, indeks ve CHECK kısıtları. Ayrıntılı veri sözlüğü ve ER diyagramı: **[docs/veritabani.md](docs/veritabani.md)**.

| Grup | Tablolar (* = ara tablo) |
|---|---|
| A. Kullanıcı ve yetki | `roller`, `yetkiler`, `rol_yetkileri`*, `yoneticiler`, `giris_kayitlari` |
| B. Referans | `aylar`, `bolgeler`, `iller`, `karar_sorulari`, `kaynaklar`, `veri_setleri`, `veri_seti_kaynaklari`*, `karar_sorusu_veri_setleri`* |
| C. Pazar ve talep | `yillik_eticaret`, `aylik_talep_endeksi`, `odeme_yontemleri`, `odeme_yontemi_paylari`*, `kampanya_turleri`, `kampanya_donemleri` |
| D. İl göstergeleri | `il_eticaret`, `il_lojistik`, `teslimat_nokta_turleri`, `il_teslimat_noktalari`*, `il_satici_uretim` |
| E. Kategori | `kategoriler`, `kategori_sezon`*, `bolge_kategori_tercihleri`* |
| F. Senaryo (6 / 12 ay) | `piyasa_senaryolari`, `senaryo_parametreleri`, `model_varsayimlari`, `senaryolar`, `senaryo_parametre_degerleri`* |

| Görünüm | Ne gösterir |
|---|---|
| `v_il_ozet` | İl karnesi: talep, hacim, kişi başı harcama, lojistik, Gel-Al, satıcı, ihracat (panelin ana kaynağı) |
| `v_bolge_ozet`, `v_sehir_grubu_ozet` | 7 bölgenin ve büyükşehir / Anadolu gruplarının özeti (S1) |
| `v_aylik_talep`, `v_odeme_yontemleri`, `v_kampanya_takvimi` | Aylık talep, ödeme payları, kampanya takvimi ve o ay sezonu güçlü kategori (S2) |
| `v_lojistik_il` | Teslim süresi, Türkiye ortalamasından fark, Gel-Al yoğunluğu (S3) |
| `v_satici_uretim` | Üretim payı / satıcı payı oranı (S4) |
| `v_kategori_matris`, `v_kategori_sezon` | Kategori net katkısı ve aylık sezon katsayıları (S5) |
| `v_senaryolar`, `v_senaryo_parametre_degerleri` | Kayıtlı senaryolar (parametreler JSON olarak) ve varsayılandan sapmaları |
| `v_yoneticiler` | Rol, yetkiler, son giriş, hatalı deneme, senaryo sayısı |
| `v_veri_kaynak_haritasi`, `v_veri_turu_ozet` | Karar sorusu → tablo → kaynak eşlemesi; resmi / tahmin kayıt sayıları |

Hacim, kişi başı harcama, paylar ve oranlar gibi **türetilebilen değerler tabloda tutulmaz**, görünümlerde hesaplanır. **`veri_turu`** kolonları değerin kaynakta doğrudan yayımlanıp (`resmi`) yayımlanmadığını (`tahmin`) gösterir.

## API uçları
Tümü oturum gerektirir.

| Yöntem | Uç | Açıklama |
|---|---|---|
| POST | `/auth/giris`, `/auth/cikis` | Giriş / çıkış |
| GET | `/api/ozet` | Genel göstergeler ve her soru için öne çıkan veriler |
| GET | `/api/pazar` | S1 büyükşehir / Anadolu karşılaştırması |
| GET | `/api/kampanya` | S2 talep katsayıları, ödeme yöntemleri, özel dönemler |
| GET | `/api/lojistik` | S3 teslim süresi, kargo maliyeti, Gel-Al yoğunluğu |
| GET | `/api/satici` | S4 üretim ve satıcı payları |
| GET | `/api/kategori` | S5 kategori verileri ve sezon etkisi |
| GET | `/api/il/:plaka` | Haritada seçilen ilin verileri |
| GET | `/api/kaynaklar` | Veri kaynakları |
| GET | `/api/senaryo/tanim` | Karar barı kaydırıcıları, piyasa senaryoları, model varsayımları |
| POST | `/api/senaryo/hesapla` | `{ soru, parametreler }` için 6 / 12 ay tahmini (Kötümser / Baz / İyimser) |
| GET / POST | `/api/senaryolar` | Kayıtlı senaryoları listeler (`?soru=S1`) / yeni senaryo kaydeder |
| DELETE | `/api/senaryolar/:id` | Senaryoyu siler (yetki: kaydeden kişi veya `senaryo_sil_tumu` yetkili direktör) |

## Proje yapısı
```
trendyol_kds/
├── server.js                  # Express sunucusu, oturum
├── src/
│   ├── db.js                  # MySQL bağlantı havuzu
│   ├── middleware/auth.js     # Giriş kontrolü
│   ├── routes/auth.js         # Giriş / çıkış
│   ├── routes/api.js          # Dashboard API uçları
│   ├── services/kds.js        # S1-S5 göstergelerinin hesaplanması
│   └── services/senaryo.js    # Karar barı: 6 / 12 ay tahmin modeli
├── public/
│   ├── login.html, index.html
│   ├── css/style.css
│   ├── js/app.js              # Ekranlar ve grafikler
│   ├── js/senaryo.js          # Karar barı ve senaryo karşılaştırma ekranı
│   ├── js/harita.js           # SVG Türkiye haritası
│   └── data/turkiye-iller.geojson
├── docs/veritabani.md         # Veri sözlüğü, ER diyagramı, örnek sorgular
└── database/
    ├── trendyol_kds.sql       # Şema + veriler (içe aktarılacak dosya)
    └── seed/                  # SQL dosyasını üreten betik (npm run sql); senaryo_tanimlari.js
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
- **TCMB Piyasa Katılımcıları Anketi, Aralık 2026**: 2026 sonu TÜFE beklentisi %29,93, 12 ay sonrası %24,11 (karar barının enflasyon varsayımı). [Borsagündem](https://www.borsagundem.com.tr/tcmb-anketinde-yil-sonu-enflasyon-beklentisi-geriledi-2027-faiz-ve-dolar-tahmini-yukseldi)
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

Ham verileri değiştirip SQL dosyasını yeniden üretmek için: `npm run sql`

## Bilgisayarınızdaki kopyayı güncelleme (WampServer)

Proje örneğin `C:\projects\trendyol_kds` klasöründe WampServer MySQL ile çalışıyorsa:

1. Çalışan sunucuyu durdurun (komut penceresinde `Ctrl + C`).
2. Kodu güncelleyin:
   - Git ile: `git pull` (dal: `claude/project-thread-7eo86k` veya birleştirildiyse `main`).
   - Zip ile: yeni zip'i açıp içindeki dosyaları klasörün üzerine kopyalayın. **`.env` dosyanızı silmeyin**; zip'te `.env` yoktur.
3. Veritabanını yenileyin: phpMyAdmin (`http://localhost/phpmyadmin`) → **İçe Aktar** → `database/trendyol_kds.sql`. Dosya veritabanını sıfırdan kurar; eski tablolar kendiliğinden temizlenir.
   Komut satırıyla: `C:\wamp64\bin\mysql\mysql8.x.x\bin\mysql.exe -u root -p < database\trendyol_kds.sql`
4. `npm install` ve ardından `npm start`. Tarayıcıda `Ctrl + F5` ile sayfayı önbelleksiz yenileyin.

## Ekran görüntüleri
![Giriş](docs/ekran-goruntuleri/giris.jpg)
![S1 Reklam Bütçesi](docs/ekran-goruntuleri/butce.jpg)
![S2 Kampanya & Ödeme](docs/ekran-goruntuleri/kampanya.jpg)
![S3 Lojistik & Gel-Al](docs/ekran-goruntuleri/lojistik.jpg)
![S4 Satıcı & Komisyon](docs/ekran-goruntuleri/satici.jpg)
![S5 Kategori & Stok](docs/ekran-goruntuleri/kategori.jpg)
![Senaryo Karşılaştırma](docs/ekran-goruntuleri/senaryolar.jpg)
