# Trendyol Türkiye Pazarı İçin Veri Odaklı E-Ticaret Karar Destek Sistemi (KDS)

**Proje sahibi:** Trendyol · Pazarlama · Pazarlama Direktörlüğü
**Teknolojiler:** HTML/CSS/JavaScript (frontend) · Node.js + Express (backend) · **MySQL 8** (veritabanı) · Chart.js

Trendyol'un Türkiye pazarındaki pazarlama, kampanya, lojistik ve satıcı kararlarını destekleyen, yönetici girişli web tabanlı bir karar destek sistemidir. Her karar ekranında önce **bilgi sistemi** (ETBİS, BKM, TÜİK verileriyle bugünkü durum: harita, grafik, tablo), ardından **karar destek · what-if** bölümü yer alır (yönetici varsayımları değiştirir, model önümüzdeki 12 ayı hesaplar, 6. ve 12. ay sonuçlarını gösterir).

![Genel Bakış](docs/ekran-goruntuleri/genel-bakis.jpg)

## Tasarım ilkesi: veri ve senaryo sunar, kararı yönetici verir

Panel, proje formundaki **karar sorularına** göre kurulmuştur (S1-S4). Sistem öneri üretmez, "en iyi" seçeneği işaretlemez ve karar planlamaz; verileri ve "ne olur?" sonuçlarını yan yana sunar, yorum ve karar yöneticiye bırakılır. Her karar ekranı aynı sırayla okunur:

**1 · Bilgi Sistemi (bugün durum ne?)**
1. Karar sorusu
2. **3 gösterge** (KPI)
3. **Harita** (tıklanabilir, ölçüsü değiştirilebilir) ve **karşılaştırma grafikleri**
4. **Veri tablosu** ve ek grafikler (dağılım, halka vb.)

**2 · Karar Destek · What-if (şunu değiştirirsek ne olur?)**
1. **Varsayımları değiştirin:** (S3 ve S4'te önce planın uygulanacağı bölge ya da il) 2-3 kaydırıcı, piyasa durumu (Kötümser / Baz / İyimser), hızlı denemeler (örnek değerler)
2. **3 sonuç kartı:** 6 ay ve 12 ay değeri, varsayılana göre fark, piyasa aralığı
3. **"Ne değişti?"** özeti: bir kaydırıcı değiştiğinde görünür
4. **Grafikler:** 12 aylık seyir (çizgi; S4'te ay ay toplam, varsayılan ve seçim yan yana, çubuk), piyasa iyi ya da kötü giderse (çubuk), ekrana özel ayrıntı · S3 ve S4'te ayrıca **bölge grafikleri** (aşağıda)
5. **Modelin varsayımları** tablosu (şeffaflık)

| # | Karar sorusu | Bilgi Sistemi grafikleri | What-if kaydırıcıları | What-if sonuçları (6 / 12 ay) |
|---|---|---|---|---|
| S1 | Reklam bütçesi büyükşehirler ile Anadolu arasında hangi oranda dağıtılmalı? | Büyüme / kişi başı harcama / satış payı haritası, bölgelere göre satış ve nüfus payı, bölgelere göre kişi başı harcama ve büyüme, satış-nüfus payı halkası, en hızlı büyüyen 10 il | Aylık bütçe, Anadolu payı | Reklam kaynaklı ek satış, reklam getirisi (ROAS), ek satışın Anadolu payı · ayrıntı: aylık ek satışın büyükşehir / Anadolu dağılımı |
| S2 | Efsane Kasım, Ramazan ve sezon geçişlerinde kampanya ve ödeme seçenekleri nasıl olmalı? | Aylık talep katsayısı, ödeme yöntemleri, e-ticaretin aylık ticaret payı (çizgi), özel dönemlerin ay talebi, 12 aylık özel dönem takvimi | İndirim oranı, platform katkısı, BNPL payı | Ek satış, indirim maliyeti, net etki · ayrıntı: ay ay ek satış / maliyet / net etki |
| S3 | Teslim süresi uzun bölgeler hangileri? Express ve Gel-Al nerede yaygınlaşmalı? | Teslim / kargo / Gel-Al haritası, bölgelere göre teslim süresi, bölgelere göre Gel-Al yoğunluğu, akıllı dolabı olan iller (bölge bölge), teslimatı en uzun 10 il | **Bölge / il**, yeni Gel-Al noktası, akıllı dolap, Express ili | Teslim süresi, 55 saati aşan il (ilde: Gel-Al yoğunluğu), kurulum yatırımı · ayrıntı: bugün / 6 ay / 12 ay teslim süresi |
| S4 | Üretimi güçlü ama satıcısı az iller hangileri? Komisyon indirimi nerede uygulanmalı? | İllerin ve bölgelerin üretim / satıcı payı, üretimine göre eksik satıcı (il ve bölge), il tablosu | **Bölge / il**, komisyon indirimi, teşvik süresi, hedef il eşiği | Yeni satıcı, ek satış, net komisyon etkisi · ayrıntı: ay ay birikimli net etki |

### Bölge bazlı planlama (S3 ve S4)

Lojistik ve satıcı kararları Türkiye geneli, 7 bölgeden biri ya da tek bir il için kurulur; hesap il il yapılır, bölge sonucu illerinin toplamıdır. Reklam (S1) ve kampanya (S2) senaryoları Türkiye geneli içindir.

- **Kaydırıcılar bölgeye göre ölçeklenir:** adetlerin (Gel-Al, dolap, Express ili) aralığı ve varsayılanı bölgenin büyüklüğünden gelir; oranlar (indirim, süre) her yerde aynıdır. Satıcı planında bölge seçilince indirim bölgenin tüm illerine uygulanır (eşik 0 = tüm iller); eşik yükseltilirse yalnızca üretimi satıcısından büyük iller kalır.
- **Satıcı açığı olmayan yerler:** üretim payı satıcı payını aşmayan illerde teşvik, doğal satıcı kazanımını hızlandırır (`dogal_artis`, tahmin).
- **Plan ve genel büyüme:** Türkiye geneli büyümesi, seçilen bölgenin büyümesi ve plan aynı grafikte. S4'te planla gelen ek satış büyümeye eklenir. S3'te planla teslim süresindeki değişim (%) gösterilir; model lojistik yatırımına satış etkisi yüklemez.
- **12 ayda büyüme:** bölgeler (ilde: bölgenin illeri) ve Türkiye geneli çizgisi. Çubuğa tıklayınca o bölge seçilir.
- **Planın dağılımı** ve **aynı plan diğer bölgelerde uygulansaydı** karşılaştırması. Sıralama e-ticaret payına göredir; panel bir bölgeyi önermez.

**Genel Bakış** ekranı: Türkiye pazarının bugünkü göstergeleri ve 4 sorunun öne çıkan verileri; altında 3 piyasa durumuna göre 12 aylık e-ticaret hacmi tahmini ve her sorunun what-if başlangıç değerleri.

**Senaryo Karşılaştırma** ekranı: What-if bölümlerinden kaydedilen senaryolar 6 ay ve 12 ay sonuçlarıyla yan yana (çubuk), bölge süzgeci (S3, S4), seçili senaryonun 12 aylık seyri (ay ay çubuk), **belirsizlik grafiği** (her senaryonun Kötümser – İyimser aralığı) ve tablo. "Ekranda aç" senaryoyu ilgili what-if bölümüne yükler; senaryoyu kaydeden kişi veya direktör silebilir.

**Varsayımlar:** Baz piyasa: reel büyüme %10, enflasyon %24,1 (TCMB Piyasa Katılımcıları Anketi, Aralık 2026). Kötümser / İyimser piyasa ve tüm model sabitleri (ROAS, esneklik, kurulum maliyetleri vb.) `piyasa_senaryolari` ve `model_varsayimlari` tablolarındadır ve her what-if bölümünün altındaki "Modelin varsayımları" tablosunda görünür; tümü tahmindir.

## Sunumda anlatım rehberi

Sunumda her ekranı aynı üç cümleyle anlatabilirsiniz:

1. **"Önce bugünkü duruma bakıyoruz."** Üstteki 3 göstergeyi okuyun, sonra haritada bir ile tıklayın.
2. **"Şimdi 'ya şunu yaparsak?' sorusunu soruyoruz."** *Varsayımları değiştirin* bölümü. S3 ve S4'te önce bir bölge seçin. Bir hızlı denemeye tıklayın (ör. S1'de "Anadolu payı %60"), "Ne değişti?" kutusunu okuyun, sonra piyasa durumunu Kötümser yapıp sonucun nasıl değiştiğini gösterin.
3. **"Kararı sistem değil yönetici verir."** Senaryoyu kaydedin ve Senaryo Karşılaştırma ekranında diğer alternatiflerle yan yana gösterin.

| Ekran | Önerilen hızlı deneme | Söylenebilecek cümle |
|---|---|---|
| S1 Reklam Bütçesi | Anadolu payı %60 | "Bütçenin daha büyük kısmı Anadolu'ya gittiğinde 12 aylık ek satış ve reklam getirisi bu şekilde değişiyor." |
| S2 Kampanya & Ödeme | Derin indirim %30, ardından "Platform yarısını üstlenir" | "%15 indirimde platformun net etkisi artıda. İndirim %30'a çıkınca ek satış artıyor ama net etki sıfıra iniyor; platform indirimin yarısını üstlenirse net etki eksiye dönüyor." |
| S3 Lojistik & Gel-Al | Doğu Anadolu · 14 ilin tümü Express'e | "Plan yalnızca Doğu Anadolu'da uygulanırsa teslim süresi ve 55 saati aşan il sayısı böyle değişiyor; karşılığında yatırım bu kadar." |
| S4 Satıcı & Komisyon | Karadeniz · 5 puan · 3 ay · eşik 1,0 (yalnız satıcı açığı olan iller) | "Kısa süreli komisyon indirimi yeni satıcı getiriyor; birikimli net etki 7. ayda artıya geçiyor. Aynı indirim 12 ay ve bölgenin tüm illerine uygulanırsa maliyetini karşılamıyor." |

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
| `admin` | `12345` | Pazarlama Direktörü |
| `analist` | `12345` | Pazarlama Analisti |

Şifreler veritabanında bcrypt ile saklanır. Canlı ortamda bu şifreleri değiştirin.

## Hesaplanan göstergeler

Panel ham verinin yanında yalnızca aşağıdaki açık formüllerle türetilen göstergeleri kullanır:

- **Nüfus payı – satış payı (S1):** Nüfus payı satış payından büyükse ilde henüz kullanılmayan talep vardır. **Ek hacim** = bugünkü hacim × yıllık büyüme.
- **Aylık talep katsayısı (S2):** BKM reel kartlı ödeme endeksinin aylık seyri × e-ticaretin o aydaki ticaret payı / yıllık ortalama (1,00 = ortalama ay).
- **Gel-Al yoğunluğu (S3):** 100 bin kişiye düşen Gel-Al noktası. **Kargo maliyeti endeksi:** İstanbul = 100.
- **Üretim / satıcı oranı (S4):** üretim (ihracat) payı ÷ satıcı payı. 1'den büyükse il, üretimine göre platformda az temsil ediliyor. **Eksik satıcı** = üretim payına denk satıcı sayısı − bugünkü satıcı sayısı.

## Veritabanı (`database/trendyol_kds.sql`)

Normalize edilmiş (3NF) MySQL 8 şeması: **30 tablo** (6'sı ara / bağlantı tablosu), **13 görünüm (view)**, **2 tetikleyici**, adlandırılmış birincil/yabancı anahtar, tekil, indeks ve CHECK kısıtları. Ayrıntılı veri sözlüğü ve ER diyagramı: **[docs/veritabani.md](docs/veritabani.md)**.

| Grup | Tablolar (* = ara tablo) |
|---|---|
| A. Kullanıcı ve yetki | `roller`, `yetkiler`, `rol_yetkileri`*, `yoneticiler`, `giris_kayitlari` |
| B. Referans | `aylar`, `bolgeler`, `iller`, `karar_sorulari`, `kaynaklar`, `veri_setleri`, `veri_seti_kaynaklari`*, `karar_sorusu_veri_setleri`* |
| C. Pazar ve talep | `yillik_eticaret`, `aylik_talep_endeksi`, `odeme_yontemleri`, `odeme_yontemi_paylari`*, `kampanya_turleri`, `kampanya_donemleri` |
| D. İl göstergeleri | `il_eticaret`, `il_lojistik`, `teslimat_nokta_turleri`, `il_teslimat_noktalari`*, `il_satici_uretim`, `bolge_urun_tercihleri` |
| E. Senaryo (6 / 12 ay) | `piyasa_senaryolari`, `senaryo_parametreleri`, `model_varsayimlari`, `senaryolar`, `senaryo_parametre_degerleri`* |

| Görünüm | Ne gösterir |
|---|---|
| `v_il_ozet` | İl karnesi: talep, hacim, kişi başı harcama, lojistik, Gel-Al, satıcı, ihracat (panelin ana kaynağı) |
| `v_bolge_ozet`, `v_sehir_grubu_ozet` | 7 bölgenin ve büyükşehir / Anadolu gruplarının özeti (S1) |
| `v_aylik_talep`, `v_odeme_yontemleri`, `v_kampanya_takvimi` | Aylık talep, ödeme payları, kampanya takvimi (S2) |
| `v_lojistik_il` | Teslim süresi, Türkiye ortalamasından fark, Gel-Al yoğunluğu (S3) |
| `v_satici_uretim` | Üretim payı / satıcı payı oranı (S4) |
| `v_senaryolar`, `v_senaryo_parametre_degerleri` | Kayıtlı senaryolar (kapsam: Türkiye / bölge / il, parametreler JSON olarak) ve varsayılandan sapmaları |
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
| GET | `/api/il/:plaka` | Haritada seçilen ilin verileri |
| GET | `/api/kaynaklar` | Veri kaynakları |
| GET | `/api/senaryo/tanim` | What-if kaydırıcıları, piyasa senaryoları, model varsayımları, bölgeler ve iller |
| POST | `/api/senaryo/hesapla` | `{ soru, parametreler, kapsam }` için 6 / 12 ay tahmini (Kötümser / Baz / İyimser), aylık seyir ve ayrıntılar. `kapsam`: `TR`, `B<bolge_id>` ya da `I<plaka>` (bölge ve il yalnızca S3, S4) |
| GET | `/api/senaryo/pazar` | Genel e-ticaret hacminin 12 aylık tahmini (3 piyasa durumu) |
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
│   ├── services/kds.js        # S1-S4 göstergelerinin hesaplanması
│   └── services/senaryo.js    # What-if: 6 / 12 ay tahmin modeli, pazar tahmini
├── public/
│   ├── login.html, index.html
│   ├── css/style.css
│   ├── js/app.js              # Ekranlar: bilgi sistemi bölümü (harita, grafikler, tablolar)
│   ├── js/senaryo.js          # What-if bölümü ve Senaryo Karşılaştırma ekranı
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
- **TCMB Piyasa Katılımcıları Anketi, Aralık 2026**: 2026 sonu TÜFE beklentisi %29,93, 12 ay sonrası %24,11 (what-if enflasyon varsayımı). [Borsagündem](https://www.borsagundem.com.tr/tcmb-anketinde-yil-sonu-enflasyon-beklentisi-geriledi-2027-faiz-ve-dolar-tahmini-yukseldi)
- **Türkiye il sınırları GeoJSON**: [cihadturhan/tr-geojson](https://github.com/cihadturhan/tr-geojson) (sadeleştirilerek kullanıldı)

### Tahmin edilen değerler (şeffaf kurallar)
Resmi kaynaklar her il için ayrı değer yayımlamadığı alanlarda aşağıdaki kurallar uygulanmıştır (`database/seed/olustur.js`):

- **İl e-ticaret payı:** ETBİS'in yayımladığı ilk 9 il (İstanbul %31, Ankara %10, İzmir %7, Bursa %4, Antalya %4, Kocaeli %3, Adana, Konya, Mersin %2) aynen alınır. Kalan %35, diğer 72 ile *nüfus × bölgesel dijital yaygınlık katsayısı* oranında dağıtılır.
- **İl büyüme oranı:** Penetrasyonu düşük (nüfusuna göre az alışveriş yapan) illere daha yüksek büyüme atanır; hacim ağırlıklı ortalama resmi %52,2'ye eşitlenir.
- **Satıcı sayısı:** 250.000 iş ortağı, Trendyol'un açıkladığı bölge paylarıyla dağıtılır; bölge içinde nüfus ve üretim merkezlerine göre.
- **İhracat:** İlk 15 il resmi; "diğer" toplamı (4.572 milyon $) kalan illere *nüfus × bölge katsayısı × il ihracat profili* ile dağıtılır. İl profili: bilinen ihracat merkezleri (ör. Kayseri, Konya, Kahramanmaraş, Düzce, Bolu sanayi; Giresun, Trabzon fındık; Rize çay; Mardin, Şırnak, Kilis sınır ticareti) bölge ortalamasından yüksek, sanayisi zayıf iller düşük ağırlık alır (`database/seed/olustur.js`, `IHRACAT_IL_KATSAYI`). Böylece aynı bölgedeki illerin üretim / satıcı oranı birbirinden ayrışır.
- **Çorum:** Ekim 2025 ihracatı (484 mn $, 11. sıra) resmidir. Çorum 2025'te ihracatını 1,9 milyar $ artırarak en çok artış yapan 3. il olmuştur (Ticaret Bakanlığı, Ocak-Aralık 2025); Aralık 2025'te de 937 mn $ ile 9. sıradadır. Bu yüzden S4'te en yüksek oran Çorum'dadır.
- **Teslim süresi ve kargo maliyeti:** Satıcıların %67'si İstanbul'da olduğundan İstanbul'a karayolu mesafesiyle modellenir; hacim ağırlıklı ortalama resmi 42,2 saate eşitlenir.
- **Gel-Al ve akıllı dolap dağılımı:** Toplamlar resmi (10.000 / 1.800), il dağılımı talebe göre tahmin.
- **Net komisyon (S2):** Ek satıştan platforma kalan ortalama komisyon (iadeler düşüldükten sonra) %12,42 kabul edilir; `model_varsayimlari` tablosundadır.
- **Platform katkısı (S2):** Pazaryeri kampanyalarında indirimin büyük kısmını satıcı karşılar; what-if varsayılanında indirimin %10'u platformca karşılanır (kaydırıcıyla %0-100 arası değiştirilebilir).
- **Express etkisi (S3):** Express ağına eklenen ilde teslim süresi %25 kısalır (aktarma merkezi atlanır); varsayılan planda teslimatı en uzun 10 il Express ağına eklenir.

Ham verileri değiştirip SQL dosyasını yeniden üretmek için: `npm run sql`

## Bilgisayarınızdaki kopyayı güncelleme (WampServer)

Proje örneğin `C:\projects\trendyol_kds` klasöründe WampServer MySQL ile çalışıyorsa:

1. Çalışan sunucuyu durdurun (komut penceresinde `Ctrl + C`).
2. Kodu güncelleyin:
   - Git ile: `git pull` (dal: `claude/project-thread-46bhir` veya birleştirildiyse `main`).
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
![Senaryo Karşılaştırma](docs/ekran-goruntuleri/senaryolar.jpg)
