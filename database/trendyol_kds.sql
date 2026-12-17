-- =====================================================================
-- Trendyol Türkiye Pazarı İçin Veri Odaklı E-Ticaret Karar Destek Sistemi
-- Veritabanı: trendyol_kds   (MySQL 8.0+ / MariaDB 10.5+)
-- Bu dosya database/seed/olustur.js tarafından üretilmiştir (npm run sql).
--
-- Kaynaklar: ETBİS (Ticaret Bakanlığı), BKM, TÜİK, Trendyol raporları (bkz. kaynaklar tablosu)
-- veri_turu: 'resmi'  = kaynakta doğrudan yayımlanan değer
--            'tahmin' = resmi verilerden şeffaf kurallarla türetilmiş değer
--
-- Tablolar (15)                         Görünümler (4)
--   yoneticiler     : giriş               v_il_ozet       : il + bölge + göstergeler
--   bolgeler, iller : coğrafya            v_bolge_ozet    : 7 bölgenin özeti
--   il_gostergeler  : il bazında veri     v_kategori_matris: kategori net katkısı
--   yillik_eticaret, aylik_talep_endeksi, v_senaryolar    : kayıtlı senaryolar + kaydeden
--   odeme_yontemleri, kampanya_donemleri, kategoriler, kategori_sezon, kaynaklar
--   Karar barı ve senaryolar (6 / 12 ay tahmini): piyasa_senaryolari,
--                                senaryo_parametreleri, model_varsayimlari, senaryolar
-- =====================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;
CREATE DATABASE IF NOT EXISTS trendyol_kds CHARACTER SET utf8mb4 COLLATE utf8mb4_turkish_ci;
USE trendyol_kds;

-- Önceki sürümlerden kalan nesneleri de temizler
DROP VIEW IF EXISTS v_il_ozet, v_bolge_ozet, v_kategori_matris, v_senaryolar;
DROP TABLE IF EXISTS senaryolar, senaryo_parametreleri, model_varsayimlari, piyasa_senaryolari, karar_kayitlari, butce_senaryolari, kategori_sezon, kategori_aylik_talep, kategoriler,
  kampanya_donemleri, aylik_talep_endeksi, aylik_odeme_endeksi, kart_turleri, odeme_yontemleri,
  genel_gostergeler, yillik_eticaret, il_gostergeler, il_lojistik, il_satici_uretim, il_eticaret,
  iller, bolgeler, yoneticiler, kaynaklar;
SET FOREIGN_KEY_CHECKS = 1;

-- 1) Yöneticiler (giriş). Şifreler bcrypt ile saklanır.
--    admin / Trendyol2026!     analist / Analist2026!
CREATE TABLE yoneticiler (
  id INT AUTO_INCREMENT PRIMARY KEY,
  kullanici_adi VARCHAR(50) NOT NULL UNIQUE,
  ad_soyad VARCHAR(100) NOT NULL,
  sifre_hash VARCHAR(100) NOT NULL,
  rol ENUM('direktor','analist') NOT NULL DEFAULT 'analist',
  son_giris DATETIME NULL,
  olusturma_tarihi TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 2) Coğrafi bölgeler ve bölgede en çok satan ürün (Trendyol 2025 ilk yarı)
CREATE TABLE bolgeler (
  id TINYINT PRIMARY KEY,
  ad VARCHAR(40) NOT NULL UNIQUE,
  favori_urun VARCHAR(60) NULL,
  favori_kategori VARCHAR(60) NULL
) ENGINE=InnoDB;

-- 3) İller (TÜİK ADNKS 2023 nüfusu)
CREATE TABLE iller (
  plaka TINYINT PRIMARY KEY,
  ad VARCHAR(40) NOT NULL UNIQUE,
  bolge_id TINYINT NOT NULL,
  nufus INT NOT NULL,
  buyuksehir TINYINT(1) NOT NULL DEFAULT 0 COMMENT '1 = İstanbul, Ankara, İzmir',
  FOREIGN KEY (bolge_id) REFERENCES bolgeler(id)
) ENGINE=InnoDB;

-- 4) İl bazında karar göstergeleri (2025): talep, lojistik, satıcı ve üretim
CREATE TABLE il_gostergeler (
  plaka TINYINT PRIMARY KEY,
  yil SMALLINT NOT NULL DEFAULT 2025,
  pazar_payi DECIMAL(7,3) NOT NULL COMMENT 'E-ticaret (alıcı) hacmindeki pay %',
  hacim_milyar_tl DECIMAL(10,2) NOT NULL,
  kisi_basi_tl INT NOT NULL,
  buyume_orani DECIMAL(5,1) NOT NULL COMMENT 'Yıllık büyüme %',
  ort_teslim_saat DECIMAL(5,1) NOT NULL,
  kargo_maliyet_endeksi DECIMAL(6,1) NOT NULL COMMENT 'İstanbul = 100',
  gelal_nokta INT NOT NULL,
  akilli_dolap INT NOT NULL,
  satici_sayisi INT NOT NULL,
  ihracat_milyon_usd DECIMAL(10,1) NOT NULL COMMENT 'Ekim 2025 aylık ihracat (üretim gücü)',
  veri_turu ENUM('resmi','tahmin') NOT NULL COMMENT 'pazar_payi için; diğer il kırılımları tahmindir',
  FOREIGN KEY (plaka) REFERENCES iller(plaka)
) ENGINE=InnoDB;

-- 5) Türkiye geneli yıllık e-ticaret hacmi (ETBİS)
CREATE TABLE yillik_eticaret (
  yil SMALLINT PRIMARY KEY,
  hacim_milyar_tl DECIMAL(10,1) NOT NULL,
  buyume_orani DECIMAL(5,1) NULL
) ENGINE=InnoDB;

-- 6) Aylık talep: BKM kartlı ödeme endeksi + e-ticaretin genel ticaretteki aylık payı (ETBİS 2025)
CREATE TABLE aylik_talep_endeksi (
  yil SMALLINT NOT NULL,
  ay TINYINT NOT NULL,
  bkm_reel_endeks DECIMAL(8,1) NULL COMMENT 'BKM Kartmetre kartlı ödeme endeksi, reel (enflasyondan arındırılmış)',
  eticaret_payi DECIMAL(5,1) NULL COMMENT 'E-ticaretin genel ticaretteki payı %',
  PRIMARY KEY (yil, ay)
) ENGINE=InnoDB;

-- 7) Ödeme yöntemlerinin e-ticaret hacmindeki payı (ETBİS 2025)
CREATE TABLE odeme_yontemleri (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ad VARCHAR(60) NOT NULL,
  pay DECIMAL(5,1) NOT NULL
) ENGINE=InnoDB;

-- 8) Kampanya ve özel dönemler
CREATE TABLE kampanya_donemleri (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ad VARCHAR(80) NOT NULL,
  tur ENUM('kampanya','bayram','ozel_gun','sezon') NOT NULL,
  baslangic DATE NOT NULL,
  bitis DATE NOT NULL,
  aciklama VARCHAR(255) NULL
) ENGINE=InnoDB;

-- 9) Kategoriler: hacim, iade, komisyon, büyüme
CREATE TABLE kategoriler (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ad VARCHAR(60) NOT NULL UNIQUE,
  hacim_milyar_tl DECIMAL(10,2) NOT NULL,
  iade_orani DECIMAL(5,1) NOT NULL,
  komisyon_orani DECIMAL(5,1) NOT NULL COMMENT 'tahmin',
  buyume_orani DECIMAL(5,1) NOT NULL COMMENT 'tahmin',
  veri_turu ENUM('resmi','tahmin') NOT NULL COMMENT 'hacim için'
) ENGINE=InnoDB;

-- 10) Kategori sezon katsayıları (1,00 = yıllık ortalama)
CREATE TABLE kategori_sezon (
  kategori_id INT NOT NULL,
  ay TINYINT NOT NULL,
  katsayi DECIMAL(4,2) NOT NULL,
  PRIMARY KEY (kategori_id, ay),
  FOREIGN KEY (kategori_id) REFERENCES kategoriler(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 11) Veri kaynakları
CREATE TABLE kaynaklar (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ad VARCHAR(255) NOT NULL,
  url VARCHAR(500) NOT NULL,
  kullanim VARCHAR(255)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- KARAR BARI VE SENARYOLAR (6 ay / 12 ay tahmini)
-- Sistem seçenek önermez: yönetici kaydırıcıları oynatır, 6 ve 12 ay sonundaki
-- tahmin hesaplanır (src/services/senaryo.js), kararı yönetici verir.
-- ---------------------------------------------------------------------

-- 12) Piyasa senaryoları: Kötümser / Baz / İyimser
CREATE TABLE piyasa_senaryolari (
  kod VARCHAR(12) PRIMARY KEY,
  ad VARCHAR(30) NOT NULL,
  sira TINYINT NOT NULL,
  reel_buyume DECIMAL(5,1) NOT NULL COMMENT 'E-ticaretin reel yıllık büyümesi %',
  talep_carpani DECIMAL(4,2) NOT NULL COMMENT 'Reklam / kampanyaya tepki (1 = normal)',
  lojistik_iyilesme DECIMAL(4,1) NOT NULL COMMENT 'Teslim süresinin yıllık kısalması %',
  satici_buyume DECIMAL(4,1) NOT NULL COMMENT 'Yıllık yeni satıcı katılımı %',
  satici_esneklik DECIMAL(4,2) NOT NULL COMMENT 'Komisyon teşvikine tepki (1 = varsayım)',
  aciklama VARCHAR(255) NOT NULL
) ENGINE=InnoDB;

-- 13) Ekranlardaki senaryo kaydırıcılarının tanımı
CREATE TABLE senaryo_parametreleri (
  id INT AUTO_INCREMENT PRIMARY KEY,
  soru ENUM('ORTAK','S1','S2','S3','S4','S5') NOT NULL,
  anahtar VARCHAR(40) NOT NULL,
  ad VARCHAR(80) NOT NULL,
  birim VARCHAR(12) NOT NULL,
  tip ENUM('aralik','kategori') NOT NULL DEFAULT 'aralik',
  min_deger DECIMAL(10,2) NOT NULL,
  max_deger DECIMAL(10,2) NOT NULL,
  adim DECIMAL(10,2) NOT NULL,
  varsayilan DECIMAL(10,2) NOT NULL,
  aciklama VARCHAR(255) NULL,
  UNIQUE KEY (soru, anahtar)
) ENGINE=InnoDB;

-- 14) Model sabitleri (tümü tahmin; değiştirilebilir, panel bu tablodan okur)
CREATE TABLE model_varsayimlari (
  soru ENUM('ORTAK','S1','S2','S3','S4','S5') NOT NULL,
  anahtar VARCHAR(40) NOT NULL,
  deger DECIMAL(10,2) NOT NULL,
  birim VARCHAR(12) NOT NULL,
  aciklama VARCHAR(255) NOT NULL,
  PRIMARY KEY (soru, anahtar)
) ENGINE=InnoDB;

-- 15) Yöneticilerin kaydettiği senaryolar (sonuçlar her açılışta güncel modelle hesaplanır)
CREATE TABLE senaryolar (
  id INT AUTO_INCREMENT PRIMARY KEY,
  soru ENUM('S1','S2','S3','S4','S5') NOT NULL,
  ad VARCHAR(80) NOT NULL,
  piyasa_kodu VARCHAR(12) NOT NULL DEFAULT 'baz',
  parametreler JSON NOT NULL,
  aciklama VARCHAR(255) NULL,
  olusturan_id INT NOT NULL,
  olusturma_tarihi TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX (soru),
  FOREIGN KEY (piyasa_kodu) REFERENCES piyasa_senaryolari(kod),
  FOREIGN KEY (olusturan_id) REFERENCES yoneticiler(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- VERİLER
-- ---------------------------------------------------------------------
INSERT INTO `yoneticiler` (`kullanici_adi`, `ad_soyad`, `sifre_hash`, `rol`) VALUES
  ('admin', 'Pazarlama Direktörü', '$2b$10$/fCBtnMu/Nhp66iV8TkNcOGRnKnHovN8Mf5hI6k7FfhBcO3I7nVAS', 'direktor'),
  ('analist', 'Pazarlama Analisti', '$2b$10$sPKhae8TZlhc27xGbYf.beaEg8RwBf/59/nGpOhS7ZZnCdbL3GXWi', 'analist');
INSERT INTO `bolgeler` (`id`, `ad`, `favori_urun`, `favori_kategori`) VALUES
  (1, 'Marmara', 'Elbise', 'Giyim, Ayakkabı & Aksesuar'),
  (2, 'Ege', 'Elbise', 'Giyim, Ayakkabı & Aksesuar'),
  (3, 'İç Anadolu', 'Telefon kılıfı', 'Elektronik'),
  (4, 'Akdeniz', 'Parfüm', 'Kozmetik & Kişisel Bakım'),
  (5, 'Karadeniz', 'Çorap', 'Giyim, Ayakkabı & Aksesuar'),
  (6, 'Doğu Anadolu', 'Telefon kılıfı', 'Elektronik'),
  (7, 'Güneydoğu Anadolu', 'Parfüm', 'Kozmetik & Kişisel Bakım');
INSERT INTO `iller` (`plaka`, `ad`, `bolge_id`, `nufus`, `buyuksehir`) VALUES
  (1, 'Adana', 4, 2270298, 0),
  (2, 'Adıyaman', 7, 604978, 0),
  (3, 'Afyonkarahisar', 2, 751344, 0),
  (4, 'Ağrı', 6, 511238, 0),
  (5, 'Amasya', 5, 339529, 0),
  (6, 'Ankara', 3, 5803482, 1),
  (7, 'Antalya', 4, 2696249, 0),
  (8, 'Artvin', 5, 172356, 0),
  (9, 'Aydın', 2, 1161702, 0),
  (10, 'Balıkesir', 1, 1273519, 0),
  (11, 'Bilecik', 1, 228058, 0),
  (12, 'Bingöl', 6, 285655, 0),
  (13, 'Bitlis', 6, 359747, 0),
  (14, 'Bolu', 5, 324789, 0),
  (15, 'Burdur', 4, 277452, 0),
  (16, 'Bursa', 1, 3214571, 0),
  (17, 'Çanakkale', 1, 570499, 0),
  (18, 'Çankırı', 3, 205501, 0),
  (19, 'Çorum', 5, 528351, 0),
  (20, 'Denizli', 2, 1059082, 0),
  (21, 'Diyarbakır', 7, 1818133, 0),
  (22, 'Edirne', 1, 419913, 0),
  (23, 'Elazığ', 6, 604411, 0),
  (24, 'Erzincan', 6, 243399, 0),
  (25, 'Erzurum', 6, 749993, 0),
  (26, 'Eskişehir', 3, 915418, 0),
  (27, 'Gaziantep', 7, 2164134, 0),
  (28, 'Giresun', 5, 461712, 0),
  (29, 'Gümüşhane', 5, 148539, 0),
  (30, 'Hakkari', 6, 287625, 0),
  (31, 'Hatay', 4, 1544640, 0),
  (32, 'Isparta', 4, 449777, 0),
  (33, 'Mersin', 4, 1938389, 0),
  (34, 'İstanbul', 1, 15655924, 1),
  (35, 'İzmir', 2, 4479525, 1),
  (36, 'Kars', 6, 278335, 0),
  (37, 'Kastamonu', 5, 388990, 0),
  (38, 'Kayseri', 3, 1445683, 0),
  (39, 'Kırklareli', 1, 377156, 0),
  (40, 'Kırşehir', 3, 247179, 0),
  (41, 'Kocaeli', 1, 2102907, 0),
  (42, 'Konya', 3, 2320241, 0),
  (43, 'Kütahya', 2, 575674, 0),
  (44, 'Malatya', 6, 742725, 0),
  (45, 'Manisa', 2, 1475716, 0),
  (46, 'Kahramanmaraş', 4, 1116618, 0),
  (47, 'Mardin', 7, 888874, 0),
  (48, 'Muğla', 2, 1066736, 0),
  (49, 'Muş', 6, 399879, 0),
  (50, 'Nevşehir', 3, 315994, 0),
  (51, 'Niğde', 3, 377080, 0),
  (52, 'Ordu', 5, 775800, 0),
  (53, 'Rize', 5, 350506, 0),
  (54, 'Sakarya', 1, 1098115, 0),
  (55, 'Samsun', 5, 1377546, 0),
  (56, 'Siirt', 7, 347412, 0),
  (57, 'Sinop', 5, 229716, 0),
  (58, 'Sivas', 3, 650401, 0),
  (59, 'Tekirdağ', 1, 1167059, 0),
  (60, 'Tokat', 5, 606934, 0),
  (61, 'Trabzon', 5, 824352, 0),
  (62, 'Tunceli', 6, 89317, 0),
  (63, 'Şanlıurfa', 7, 2213964, 0),
  (64, 'Uşak', 2, 377001, 0),
  (65, 'Van', 6, 1127612, 0),
  (66, 'Yozgat', 3, 420699, 0),
  (67, 'Zonguldak', 5, 591492, 0),
  (68, 'Aksaray', 3, 438504, 0),
  (69, 'Bayburt', 5, 86047, 0),
  (70, 'Karaman', 3, 263960, 0),
  (71, 'Kırıkkale', 3, 285744, 0),
  (72, 'Batman', 7, 647205, 0),
  (73, 'Şırnak', 7, 570745, 0),
  (74, 'Bartın', 5, 207238, 0),
  (75, 'Ardahan', 6, 92819, 0),
  (76, 'Iğdır', 6, 209738, 0),
  (77, 'Yalova', 1, 304780, 0),
  (78, 'Karabük', 5, 255242, 0),
  (79, 'Kilis', 7, 155179, 0),
  (80, 'Osmaniye', 4, 557666, 0),
  (81, 'Düzce', 5, 409865, 0);
INSERT INTO `il_gostergeler` (`plaka`, `yil`, `pazar_payi`, `hacim_milyar_tl`, `kisi_basi_tl`, `buyume_orani`, `ort_teslim_saat`, `kargo_maliyet_endeksi`, `gelal_nokta`, `akilli_dolap`, `satici_sayisi`, `ihracat_milyon_usd`, `veri_turu`) VALUES
  (1, 2025, 2, 91.34, 40233, 62.6, 52.5, 157.6, 202, 48, 5172, 402, 'resmi'),
  (2, 2025, 0.347, 15.85, 26197, 65.4, 58.7, 176.5, 61, 0, 1005, 66.4, 'tahmin'),
  (3, 2025, 0.729, 33.31, 44333, 58.3, 40.2, 126.9, 97, 20, 1852, 123.6, 'tahmin'),
  (4, 2025, 0.271, 12.36, 24181, 66.9, 68.5, 209.2, 53, 0, 425, 21, 'tahmin'),
  (5, 2025, 0.27, 12.32, 36272, 61.9, 49.1, 151, 53, 0, 483, 37.2, 'tahmin'),
  (6, 2025, 10, 456.7, 78694, 51, 41.6, 128.8, 734, 206, 19617, 1107, 'resmi'),
  (7, 2025, 4, 182.68, 67753, 50.3, 46.4, 147.7, 348, 90, 5118, 332.8, 'resmi'),
  (8, 2025, 0.137, 6.25, 36272, 61.2, 61.1, 197.7, 39, 0, 245, 18.9, 'tahmin'),
  (9, 2025, 1.128, 51.5, 44333, 58.2, 44.4, 132.7, 132, 29, 2863, 191.2, 'tahmin'),
  (10, 2025, 1.292, 59.02, 46348, 58.2, 36.9, 114.8, 146, 33, 3417, 227, 'tahmin'),
  (11, 2025, 0.231, 10.57, 46348, 57.3, 37.7, 112.2, 49, 0, 612, 40.7, 'tahmin'),
  (12, 2025, 0.151, 6.91, 24181, 65.7, 62.1, 191.7, 40, 0, 237, 11.8, 'tahmin'),
  (13, 2025, 0.19, 8.7, 24181, 70.6, 65.9, 204.8, 45, 0, 299, 14.8, 'tahmin'),
  (14, 2025, 0.258, 11.78, 36272, 64.1, 39.4, 122.2, 52, 0, 462, 35.6, 'tahmin'),
  (15, 2025, 0.233, 10.62, 38287, 60.3, 43.8, 134.7, 49, 0, 527, 34.2, 'tahmin'),
  (16, 2025, 4, 182.68, 56829, 55, 36.1, 114, 348, 90, 11213, 1821, 'resmi'),
  (17, 2025, 0.579, 26.44, 46348, 54.9, 40, 116.3, 84, 0, 1531, 101.7, 'tahmin'),
  (18, 2025, 0.181, 8.28, 40302, 61.9, 42.7, 136.5, 44, 0, 434, 25.4, 'tahmin'),
  (19, 2025, 0.42, 19.16, 36272, 61.1, 47.3, 141.3, 68, 0, 752, 484, 'tahmin'),
  (20, 2025, 1.028, 46.95, 44333, 59.5, 42.1, 134, 123, 27, 2610, 412, 'tahmin'),
  (21, 2025, 1.043, 47.63, 26197, 68.4, 64.6, 188.2, 125, 27, 3020, 199.5, 'tahmin'),
  (22, 2025, 0.426, 19.46, 46348, 56.3, 39.6, 115.3, 69, 0, 1127, 74.9, 'tahmin'),
  (23, 2025, 0.32, 14.62, 24181, 67.1, 60, 182.8, 59, 0, 502, 24.9, 'tahmin'),
  (24, 2025, 0.129, 5.89, 24181, 65.4, 58.6, 176.5, 38, 0, 202, 10, 'tahmin'),
  (25, 2025, 0.397, 18.14, 24181, 66.6, 65.5, 191.7, 66, 0, 623, 30.9, 'tahmin'),
  (26, 2025, 0.808, 36.89, 40302, 61, 39, 119.3, 104, 21, 1934, 444, 'tahmin'),
  (27, 2025, 1.241, 56.69, 26197, 65, 58.3, 173.3, 141, 32, 5032, 892, 'tahmin'),
  (28, 2025, 0.367, 16.75, 36272, 60.2, 55.3, 173.5, 63, 0, 657, 50.7, 'tahmin'),
  (29, 2025, 0.118, 5.39, 36272, 61.7, 54.9, 175.1, 37, 0, 211, 16.3, 'tahmin'),
  (30, 2025, 0.152, 6.96, 24181, 70.6, 71.9, 221.1, 41, 0, 239, 11.8, 'tahmin'),
  (31, 2025, 1.295, 59.14, 38287, 62, 55, 171.2, 146, 33, 2932, 438, 'tahmin'),
  (32, 2025, 0.377, 17.22, 38287, 59.3, 44.2, 136.6, 64, 0, 854, 55.5, 'tahmin'),
  (33, 2025, 2, 91.34, 47122, 57.6, 48.1, 155.2, 202, 48, 3680, 819, 'resmi'),
  (34, 2025, 31, 1415.77, 90430, 41.1, 33.5, 100, 1888, 571, 92421, 4859, 'resmi'),
  (35, 2025, 7, 319.69, 71367, 50.7, 42.4, 129, 548, 150, 16561, 1929, 'resmi'),
  (36, 2025, 0.147, 6.73, 24181, 70.5, 66.5, 198.5, 40, 0, 231, 11.5, 'tahmin'),
  (37, 2025, 0.309, 14.11, 36272, 64.7, 44.4, 134.2, 57, 0, 554, 42.7, 'tahmin'),
  (38, 2025, 1.276, 58.26, 40302, 60.9, 50.8, 157.5, 144, 32, 4276, 178.4, 'tahmin'),
  (39, 2025, 0.383, 17.48, 46348, 57, 35.6, 111.3, 65, 0, 1012, 67.2, 'tahmin'),
  (40, 2025, 0.218, 9.96, 40302, 61.6, 45.5, 144.1, 48, 0, 522, 30.5, 'tahmin'),
  (41, 2025, 3, 137.01, 65153, 52.7, 36.6, 110.2, 277, 70, 6771, 3019, 'resmi'),
  (42, 2025, 2, 91.34, 39367, 61, 46.1, 140.8, 202, 48, 4902, 286.4, 'resmi'),
  (43, 2025, 0.559, 25.52, 44333, 56.2, 40, 116.5, 82, 0, 1419, 94.7, 'tahmin'),
  (44, 2025, 0.393, 17.96, 24181, 68.8, 57.4, 170.4, 66, 0, 617, 30.6, 'tahmin'),
  (45, 2025, 1.433, 65.42, 44333, 59.7, 40.8, 122.7, 157, 36, 3637, 688, 'tahmin'),
  (46, 2025, 0.936, 42.75, 38287, 59.3, 54, 169.4, 116, 25, 2120, 137.8, 'tahmin'),
  (47, 2025, 0.51, 23.29, 26197, 68.1, 67.1, 200.2, 77, 0, 1476, 97.5, 'tahmin'),
  (48, 2025, 1.035, 47.29, 44333, 55.8, 45.1, 140, 124, 27, 2629, 175.5, 'tahmin'),
  (49, 2025, 0.212, 9.67, 24181, 65.3, 66, 197.3, 47, 0, 332, 16.5, 'tahmin'),
  (50, 2025, 0.279, 12.74, 40302, 59.9, 48.7, 150.5, 54, 0, 668, 39, 'tahmin'),
  (51, 2025, 0.333, 15.2, 40302, 58.7, 47.1, 151.2, 60, 0, 797, 46.5, 'tahmin'),
  (52, 2025, 0.616, 28.14, 36272, 64.1, 50.2, 163.9, 87, 0, 1105, 85.1, 'tahmin'),
  (53, 2025, 0.278, 12.71, 36272, 62.5, 59.2, 180.6, 54, 0, 499, 38.5, 'tahmin'),
  (54, 2025, 1.114, 50.9, 46348, 54.8, 37.1, 116.8, 131, 29, 2947, 1013, 'tahmin'),
  (55, 2025, 1.094, 49.97, 36272, 64.5, 49.6, 155.6, 129, 28, 1961, 151.1, 'tahmin'),
  (56, 2025, 0.199, 9.1, 26197, 67.9, 69.1, 206, 46, 0, 577, 38.1, 'tahmin'),
  (57, 2025, 0.182, 8.33, 36272, 60.5, 46, 142.3, 44, 0, 327, 25.2, 'tahmin'),
  (58, 2025, 0.574, 26.21, 40302, 59.9, 50.9, 160, 83, 0, 1374, 80.3, 'tahmin'),
  (59, 2025, 1.184, 54.09, 46348, 53.4, 35.7, 109.7, 137, 30, 3132, 1101, 'tahmin'),
  (60, 2025, 0.482, 22.01, 36272, 60.2, 51.1, 157.5, 74, 0, 864, 66.6, 'tahmin'),
  (61, 2025, 0.655, 29.9, 36272, 59.7, 56.5, 173.4, 91, 18, 1174, 90.4, 'tahmin'),
  (62, 2025, 0.047, 2.16, 24181, 69.5, 59.6, 180.4, 28, 0, 74, 3.7, 'tahmin'),
  (63, 2025, 1.27, 58, 26197, 65.1, 62.4, 188.9, 144, 32, 3677, 242.9, 'tahmin'),
  (64, 2025, 0.366, 16.71, 44333, 55.4, 39.6, 128.9, 63, 0, 929, 62, 'tahmin'),
  (65, 2025, 0.597, 27.27, 24181, 65.1, 70, 209.8, 85, 0, 936, 46.4, 'tahmin'),
  (66, 2025, 0.371, 16.96, 40302, 61.7, 48.2, 144.3, 64, 0, 889, 51.9, 'tahmin'),
  (67, 2025, 0.47, 21.45, 36272, 60.6, 40.4, 120.2, 73, 0, 842, 64.9, 'tahmin'),
  (68, 2025, 0.387, 17.67, 40302, 60.4, 46.5, 146.3, 65, 0, 926, 54.1, 'tahmin'),
  (69, 2025, 0.068, 3.12, 36272, 61.2, 58, 183.5, 31, 0, 122, 9.4, 'tahmin'),
  (70, 2025, 0.233, 10.64, 40302, 60.3, 46.5, 149.8, 49, 0, 558, 32.6, 'tahmin'),
  (71, 2025, 0.252, 11.52, 40302, 61.1, 45, 135.7, 51, 0, 604, 35.3, 'tahmin'),
  (72, 2025, 0.371, 16.95, 26197, 66.1, 67.2, 196.5, 64, 0, 1075, 71, 'tahmin'),
  (73, 2025, 0.327, 14.95, 26197, 65.2, 70, 203.4, 59, 0, 948, 62.6, 'tahmin'),
  (74, 2025, 0.165, 7.52, 36272, 60.3, 40.9, 126.8, 42, 0, 295, 22.7, 'tahmin'),
  (75, 2025, 0.049, 2.24, 24181, 68.2, 67.3, 198.8, 28, 0, 77, 3.8, 'tahmin'),
  (76, 2025, 0.111, 5.07, 24181, 65.5, 68.7, 208.2, 36, 0, 174, 8.6, 'tahmin'),
  (77, 2025, 0.309, 14.13, 46348, 56.5, 34.6, 108.6, 57, 0, 818, 54.3, 'tahmin'),
  (78, 2025, 0.203, 9.26, 36272, 60.3, 42.8, 127.1, 46, 0, 363, 28, 'tahmin'),
  (79, 2025, 0.089, 4.07, 26197, 65.3, 58.8, 171.1, 33, 0, 258, 17, 'tahmin'),
  (80, 2025, 0.468, 21.35, 38287, 62, 54.1, 164.5, 73, 0, 1059, 68.8, 'tahmin'),
  (81, 2025, 0.326, 14.87, 36272, 61.8, 38.3, 115.5, 59, 0, 584, 45, 'tahmin');
INSERT INTO `yillik_eticaret` (`yil`, `hacim_milyar_tl`, `buyume_orani`) VALUES
  (2019, 136, NULL),
  (2020, 226.2, 66.3),
  (2021, 381.5, 68.7),
  (2022, 800.7, 109.9),
  (2023, 1850, 115.2),
  (2024, 3162, 61.7),
  (2025, 4567, 52.2);
INSERT INTO `aylik_talep_endeksi` (`yil`, `ay`, `bkm_reel_endeks`, `eticaret_payi`) VALUES
  (2024, 1, 300.1, NULL),
  (2024, 2, 299.5, NULL),
  (2024, 3, 338.8, NULL),
  (2024, 4, 313.5, NULL),
  (2024, 5, 342.3, NULL),
  (2024, 6, 335.3, NULL),
  (2024, 7, 364.3, NULL),
  (2024, 8, 355.3, NULL),
  (2024, 9, 352, NULL),
  (2024, 10, 351.3, NULL),
  (2024, 11, 354, NULL),
  (2024, 12, 388.5, NULL),
  (2025, 1, 349.6, 22.4),
  (2025, 2, 324, 21.4),
  (2025, 3, 364, 21.8),
  (2025, 4, 359.5, 22.4),
  (2025, 5, 397.3, 19.3),
  (2025, 6, 374.4, 17.2),
  (2025, 7, 415.3, 17.3),
  (2025, 8, 403.7, 17.9),
  (2025, 9, 398.9, 17.2),
  (2025, 10, NULL, 17.8),
  (2025, 11, NULL, 22.4),
  (2025, 12, NULL, 17.6);
INSERT INTO `odeme_yontemleri` (`ad`, `pay`) VALUES
  ('Kredi / banka kartı', 62.5),
  ('Havale / EFT', 29.2),
  ('Kapıda ödeme', 3.5),
  ('Diğer (cüzdan, BNPL vb.)', 4.8);
INSERT INTO `kampanya_donemleri` (`ad`, `tur`, `baslangic`, `bitis`, `aciklama`) VALUES
  ('Ramazan 2025', 'ozel_gun', '2025-03-01', '2025-03-29', 'BKM endeksi Mart 2025: 4146.4 (Şubat: 3602.0, +%15.1)'),
  ('Ramazan Bayramı 2025', 'bayram', '2025-03-30', '2025-04-01', NULL),
  ('Kurban Bayramı 2025', 'bayram', '2025-06-06', '2025-06-09', NULL),
  ('Yaz Sezonu / Tatil 2025', 'sezon', '2025-06-15', '2025-08-31', 'BKM endeksi Temmuz 2025: 5117.7 (yılın zirvesi, Eylül hariç)'),
  ('Okula Dönüş 2025', 'sezon', '2025-08-25', '2025-09-15', 'Okullar 8 Eylül 2025'),
  ('Sonbahar-Kış Sezon Geçişi 2025', 'sezon', '2025-09-15', '2025-10-31', NULL),
  ('Efsane Kasım 2025', 'kampanya', '2025-11-01', '2025-11-30', 'Kasım 2025 e-ticaret +%41.5; 11.11 günlük pay %0.79 (yılın zirvesi)'),
  ('Siber Pazartesi 2025', 'kampanya', '2025-12-01', '2025-12-01', 'Günlük pay %0.47'),
  ('Yılbaşı 2026', 'ozel_gun', '2025-12-15', '2025-12-31', 'Aralık 2025 internet kartlı ödeme 760.4 milyar TL'),
  ('Ramazan 2027', 'ozel_gun', '2027-02-08', '2027-03-09', 'Tarih yaklaşık (Diyanet takvimi ile teyit edin)'),
  ('Ramazan Bayramı 2027', 'bayram', '2027-03-10', '2027-03-12', 'Tarih yaklaşık'),
  ('Kurban Bayramı 2027', 'bayram', '2027-05-16', '2027-05-19', 'Tarih yaklaşık'),
  ('İlkbahar-Yaz Sezon Geçişi 2027', 'sezon', '2027-03-15', '2027-04-30', NULL);
INSERT INTO `kategoriler` (`ad`, `hacim_milyar_tl`, `iade_orani`, `komisyon_orani`, `buyume_orani`, `veri_turu`) VALUES
  ('Giyim, Ayakkabı & Aksesuar', 428.7, 21.6, 21, 46, 'resmi'),
  ('Elektronik', 304.34, 12, 8, 44, 'resmi'),
  ('Kozmetik & Kişisel Bakım', 118, 6.5, 16.5, 63, 'tahmin'),
  ('Ev & Yaşam / Mobilya', 176, 9, 17, 57, 'tahmin'),
  ('Beyaz Eşya', 142, 7.2, 9.5, 41, 'tahmin'),
  ('Spor & Outdoor', 68, 11.4, 18, 55, 'tahmin'),
  ('Süpermarket & Gıda', 210, 3, 9, 56, 'tahmin'),
  ('Anne & Bebek', 46, 8, 15, 50, 'tahmin');
INSERT INTO `kategori_sezon` (`kategori_id`, `ay`, `katsayi`) VALUES
  (1, 1, 0.82),
  (1, 2, 0.8),
  (1, 3, 1.08),
  (1, 4, 1.12),
  (1, 5, 1.05),
  (1, 6, 0.92),
  (1, 7, 0.88),
  (1, 8, 0.9),
  (1, 9, 1.1),
  (1, 10, 1.12),
  (1, 11, 1.25),
  (1, 12, 0.96),
  (2, 1, 0.86),
  (2, 2, 0.82),
  (2, 3, 0.92),
  (2, 4, 0.94),
  (2, 5, 0.96),
  (2, 6, 0.95),
  (2, 7, 0.94),
  (2, 8, 0.98),
  (2, 9, 1.02),
  (2, 10, 1),
  (2, 11, 1.45),
  (2, 12, 1.16),
  (3, 1, 0.9),
  (3, 2, 0.98),
  (3, 3, 1.12),
  (3, 4, 1.02),
  (3, 5, 1.08),
  (3, 6, 0.95),
  (3, 7, 0.92),
  (3, 8, 0.9),
  (3, 9, 0.95),
  (3, 10, 0.98),
  (3, 11, 1.18),
  (3, 12, 1.02),
  (4, 1, 0.88),
  (4, 2, 0.86),
  (4, 3, 1.06),
  (4, 4, 1.08),
  (4, 5, 1.04),
  (4, 6, 0.98),
  (4, 7, 0.94),
  (4, 8, 1.02),
  (4, 9, 1.1),
  (4, 10, 1),
  (4, 11, 1.12),
  (4, 12, 0.92),
  (5, 1, 0.84),
  (5, 2, 0.82),
  (5, 3, 0.98),
  (5, 4, 0.96),
  (5, 5, 1.04),
  (5, 6, 1.1),
  (5, 7, 1.06),
  (5, 8, 0.98),
  (5, 9, 0.94),
  (5, 10, 0.96),
  (5, 11, 1.36),
  (5, 12, 0.96),
  (6, 1, 0.86),
  (6, 2, 0.84),
  (6, 3, 0.96),
  (6, 4, 1.08),
  (6, 5, 1.18),
  (6, 6, 1.2),
  (6, 7, 1.06),
  (6, 8, 0.98),
  (6, 9, 1),
  (6, 10, 0.92),
  (6, 11, 1.04),
  (6, 12, 0.88),
  (7, 1, 0.96),
  (7, 2, 0.94),
  (7, 3, 1.14),
  (7, 4, 1.02),
  (7, 5, 0.98),
  (7, 6, 1),
  (7, 7, 0.98),
  (7, 8, 0.98),
  (7, 9, 0.98),
  (7, 10, 1),
  (7, 11, 1.04),
  (7, 12, 0.98),
  (8, 1, 0.94),
  (8, 2, 0.92),
  (8, 3, 0.98),
  (8, 4, 1),
  (8, 5, 1.02),
  (8, 6, 0.98),
  (8, 7, 0.98),
  (8, 8, 1),
  (8, 9, 1.04),
  (8, 10, 1.02),
  (8, 11, 1.16),
  (8, 12, 0.96);
INSERT INTO `kaynaklar` (`ad`, `url`, `kullanim`) VALUES
  ('T.C. Ticaret Bakanlığı - Türkiye\'de E-Ticaretin Görünümü Raporu 2025 (ETBİS)', 'https://ticaret.gov.tr/duyurular/turkiyede-e-ticaretin-gorunumu-raporu-yayinlandi-12-05-2026', 'Hacim, işlem, il payları, sektörler, ödeme yöntemleri, kargo'),
  ('T.C. Ticaret Bakanlığı - Türkiye\'de e-ticaret hacmi 2025\'te 4,6 trilyon liraya ulaştı', 'https://ticaret.gov.tr/haberler/turkiyede-e-ticaret-hacmi-2025te-4-6-trilyon-liraya-ulasti', 'Genel göstergeler'),
  ('BKM 2025 Faaliyet Raporu', 'https://bkm.com.tr/wp-content/uploads/2026/03/BKM-2025-Faaliyet-Raporu-1.pdf', 'Kartlı ödeme, internet ödemeleri, kart türleri'),
  ('BKM Kartmetre Endeksleri', 'https://bkm.com.tr/wp-content/uploads/2025/11/Kartmetre-verileri-indir-Eylul.pdf', 'Aylık kartlı ödeme endeksi'),
  ('BKM Aralık 2025 Bülteni (Dünya Gazetesi)', 'https://www.dunya.com/ekonomi/bkm-acikladi-aralikta-kartli-odemeler-25-trilyon-lirayi-asti-haberi-812030', 'Aralık 2025 internet ödemeleri'),
  ('TÜİK ADNKS 2023 il nüfusları', 'https://en.wikipedia.org/wiki/Provinces_of_Turkey_by_population', 'İl nüfusları'),
  ('T.C. Ticaret Bakanlığı - Faaliyet İllerine Göre İhracat (Ekim 2025)', 'https://ticaret.gov.tr/data/6925557a13b878379085cadf/FAALİYET%20İLLERİNE%20GÖRE%20İHRACAT-%20EKİM%202025%20(1).pdf', 'Üretim potansiyeli göstergesi'),
  ('Trendyol 2025 Sosyoekonomik Etki Raporu (DHA)', 'https://www.dha.com.tr/ekonomi/trendyol-2025-sosyoekonomik-etki-raporu-yayimlandi-2906547', 'Satıcı sayısı, bölgesel satıcı dağılımı'),
  ('Trendyol Gel-Al 81 ilde 10 bin nokta (DHA, Nisan 2026)', 'https://www.dha.com.tr/kurumsal/trendyol-gel-al-noktalarini-81-ilde-10-bin-noktaya-ulastirdigini-duyurdu-2863350', 'Gel-Al ve akıllı dolap sayıları'),
  ('Trendyol 2025 ilk yarı il bazlı satış dağılımı (Karar)', 'https://www.karar.com/ekonomi-haberleri/e-ticaret-patlamasi-hangi-sehirde-en-cok-hangi-urunler-satildi-1978204', 'Bölgesel ürün tercihleri'),
  ('Dünya Gazetesi - Türkiye\'nin e-ticaret haritası', 'https://www.dunya.com/ekonomi/turkiyenin-e-ticaret-haritasi-aciklandi-kadin-ve-erkek-tercihleri-bambaska-haberi-824986', 'Cinsiyet ve kategori tercihleri'),
  ('Türkiye il sınırları GeoJSON (cihadturhan/tr-geojson)', 'https://github.com/cihadturhan/tr-geojson', 'Harita'),
  ('TCMB Piyasa Katılımcıları Anketi, Aralık 2026 (Borsagündem)', 'https://www.borsagundem.com.tr/tcmb-anketinde-yil-sonu-enflasyon-beklentisi-geriledi-2027-faiz-ve-dolar-tahmini-yukseldi', 'Senaryo analizi: 2026 sonu TÜFE %29,93, 12 ay sonrası TÜFE %24,11 beklentisi');
INSERT INTO `piyasa_senaryolari` (`kod`, `ad`, `sira`, `reel_buyume`, `talep_carpani`, `lojistik_iyilesme`, `satici_buyume`, `satici_esneklik`, `aciklama`) VALUES
  ('kotumser', 'Kötümser', 1, 4, 0.85, 1, 8, 0.7, 'Talep yavaşlar: reel büyüme %4, tüketici kampanyalara ve reklama daha az tepki verir, lojistik iyileşme durur.'),
  ('baz', 'Baz', 2, 10, 1, 4.2, 15, 1, 'Son yılların eğilimi sürer: reel büyüme %10, teslim süresi yılda %4,2 kısalır (ETBİS 2023-2025 eğilimi).'),
  ('iyimser', 'İyimser', 3, 16, 1.15, 6, 22, 1.3, '2025 temposu korunur: reel büyüme %16 (2025 gerçekleşmesi), talep ve satıcı katılımı güçlü.');
INSERT INTO `senaryo_parametreleri` (`soru`, `anahtar`, `ad`, `birim`, `tip`, `min_deger`, `max_deger`, `adim`, `varsayilan`, `aciklama`) VALUES
  ('ORTAK', 'enflasyon', 'Yıllık enflasyon (TÜFE) varsayımı', '%', 'aralik', 10, 45, 0.5, 24.1, 'TCMB Piyasa Katılımcıları Anketi Aralık 2026: 12 ay sonrası TÜFE beklentisi %24,11. Nominal büyüme = (1 + enflasyon) × (1 + reel büyüme) − 1.'),
  ('S1', 'aylik_butce', 'Aylık reklam bütçesi', 'mn ₺', 'aralik', 100, 3000, 50, 800, 'Dijital reklam bütçesinin aylık toplamı.'),
  ('S1', 'anadolu_payi', 'Bütçenin Anadolu\'ya (78 il) ayrılan payı', '%', 'aralik', 0, 100, 5, 40, 'Kalanı İstanbul, Ankara ve İzmir için kullanılır.'),
  ('S2', 'indirim_orani', 'Kampanya dönemi ortalama indirim', '%', 'aralik', 0, 40, 1, 15, 'Efsane Kasım, Ramazan, bayram ve özel günlerde kampanyalı ürünlerdeki ortalama indirim.'),
  ('S2', 'platform_katkisi', 'İndirimin platformca karşılanan kısmı', '%', 'aralik', 0, 100, 5, 30, 'Kalan kısmı satıcı karşılar.'),
  ('S2', 'bnpl_payi', 'Alışveriş kredisi / BNPL ödeme payı', '%', 'aralik', 2, 20, 0.5, 4.8, 'Bugün \'Diğer (cüzdan, BNPL vb.)\' payı %4,8 (ETBİS 2025).'),
  ('S3', 'yeni_gelal', 'Yeni Gel-Al noktası', 'adet', 'aralik', 0, 6000, 250, 1500, 'Bugün 10.000 nokta. Noktalar 12 ayda eşit hızla açılır; nüfusu ve teslim süresi yüksek illere daha çok nokta düşer.'),
  ('S3', 'yeni_dolap', 'Yeni akıllı teslimat dolabı', 'adet', 'aralik', 0, 1500, 50, 300, 'Bugün 26 ilde 1.800 dolap. Bir dolap 2 Gel-Al noktası kapasitesinde sayılır.'),
  ('S3', 'express_il', 'Trendyol Express ağına eklenen il', 'il', 'aralik', 0, 30, 1, 5, 'Teslim süresi en uzun illerden başlayarak ağa eklenen il sayısı.'),
  ('S4', 'komisyon_indirimi', 'Hedef illerde komisyon indirimi', 'puan', 'aralik', 0, 10, 0.5, 3, 'Teşvik süresince hedef illerdeki tüm satıcılara uygulanır.'),
  ('S4', 'tesvik_suresi', 'Teşvik süresi', 'ay', 'aralik', 3, 12, 1, 6, 'İndirimin uygulandığı ay sayısı.'),
  ('S4', 'oran_esigi', 'Hedef il eşiği (üretim payı / satıcı payı)', '×', 'aralik', 1, 3, 0.1, 1.5, 'Bu oranın üzerindeki iller hedef kabul edilir (üretim payı %0,5 ve üzeri).'),
  ('S5', 'kategori_id', 'İncelenen kategori', '', 'kategori', 1, 8, 1, 3, 'Aşağıdaki iki varsayım yalnızca bu kategoriye uygulanır.'),
  ('S5', 'buyume_sapmasi', 'Kategori büyümesinde sapma', 'puan', 'aralik', -20, 20, 1, 0, 'Kategorinin beklenen yıllık büyümesine eklenen / çıkarılan puan.'),
  ('S5', 'iade_degisimi', 'İade oranında değişim', 'puan', 'aralik', -5, 5, 0.5, 0, 'Örneğin beden rehberi veya ürün videosu ile iadenin azalması.');
INSERT INTO `model_varsayimlari` (`soru`, `anahtar`, `deger`, `birim`, `aciklama`) VALUES
  ('ORTAK', 'hacim_2026_buyume', 40, '%', '2026 nominal e-ticaret büyümesi tahmini (2026 sonu TÜFE beklentisi %29,9 + reel ≈ %8). Projeksiyonun başlangıç seviyesi.'),
  ('ORTAK', 'trendyol_payi', 20, '%', 'Trendyol\'un genel e-ticaret hacmindeki payı (tahmin; genel hacim hizmet ve seyahati de kapsar).'),
  ('S1', 'roas_buyuksehir', 6, '₺/₺', 'Büyükşehirlerde ilk 1 ₺ reklamın getirdiği satış (rekabet yoğun, pazar doygun).'),
  ('S1', 'roas_anadolu', 9, '₺/₺', 'Anadolu illerinde ilk 1 ₺ reklamın getirdiği satış (penetrasyon düşük, reklam maliyeti ucuz).'),
  ('S1', 'doygunluk', 1, '%', 'Azalan getiri ölçeği: grubun aylık Trendyol satışının bu oranı kadar bütçeden sonra getiri belirgin düşer.'),
  ('S1', 'gecikme_buyuksehir', 1, 'ay', 'Reklam etkisinin tam oturma süresi (bilinirlik yüksek).'),
  ('S1', 'gecikme_anadolu', 3, 'ay', 'Reklam etkisinin tam oturma süresi (yeni müşteri kazanımı yavaş).'),
  ('S2', 'esneklik', 1.5, '×', '1 puan indirimin kampanyalı ürünlerde yarattığı talep artışı (%).'),
  ('S2', 'katilim', 35, '%', 'Kampanya günlerinde satışların kampanyalı ürünlerden gelen kısmı.'),
  ('S2', 'bnpl_etkisi', 0.4, '%', 'BNPL ödeme payındaki her 1 puan artışın toplam satışa etkisi.'),
  ('S3', 'gelal_tavan', 40, '%', 'Gel-Al ve dolapla teslim alınan siparişlerin ulaşabileceği en yüksek pay.'),
  ('S3', 'teslim_etkisi', 35, '%', 'Gel-Al\'a kayan siparişlerde teslim süresindeki kısalma.'),
  ('S3', 'maliyet_etkisi', 30, '%', 'Gel-Al\'a kayan siparişlerde kargo maliyetindeki düşüş.'),
  ('S3', 'express_etkisi', 15, '%', 'Express ağına eklenen ilde teslim süresindeki kısalma.'),
  ('S3', 'nokta_maliyeti', 40, 'bin ₺', 'Bir Gel-Al noktasının kurulum maliyeti (terminal, tabela, eğitim).'),
  ('S3', 'dolap_maliyeti', 350, 'bin ₺', 'Bir akıllı teslimat dolabının kurulum maliyeti.'),
  ('S3', 'express_maliyeti', 25, 'mn ₺', 'Bir ili Express ağına eklemenin kurulum maliyeti (aktarma noktası, araç).'),
  ('S4', 'yakalama', 0.6, '%/ay', 'Her 1 puan komisyon indiriminin, hedef ildeki açığın (üretime göre eksik satıcı) aylık kapanma hızı.'),
  ('S4', 'satici_aylik_satis', 120, 'bin ₺', 'Olgunlaşmış bir satıcının aylık satışı.'),
  ('S4', 'olgunlasma', 3, 'ay', 'Yeni satıcının satışlarının oturma süresi.'),
  ('S4', 'ort_komisyon', 15, '%', 'Ortalama komisyon oranı.'),
  ('S4', 'edinme_maliyeti', 15, 'bin ₺', 'Teşvikle gelen satıcı başına kazanım maliyeti (eğitim, hesap yöneticisi, reklam kredisi).');
INSERT INTO `senaryolar` (`soru`, `ad`, `piyasa_kodu`, `parametreler`, `aciklama`, `olusturan_id`) VALUES
  ('S1', 'Bütçenin %60\'ı Anadolu\'ya', 'baz', '{"aylik_butce":800,"anadolu_payi":60}', 'Aylık 800 mn ₺', 1),
  ('S1', 'Bütçenin %25\'i Anadolu\'ya', 'baz', '{"aylik_butce":800,"anadolu_payi":25}', 'Aylık 800 mn ₺', 1),
  ('S2', 'Derin indirim, platform katkısı yüksek', 'baz', '{"indirim_orani":25,"platform_katkisi":50,"bnpl_payi":4.8}', NULL, 1),
  ('S2', 'Hafif indirim + BNPL yaygınlaşır', 'baz', '{"indirim_orani":10,"platform_katkisi":20,"bnpl_payi":9}', NULL, 1),
  ('S3', '3.000 Gel-Al noktası', 'baz', '{"yeni_gelal":3000,"yeni_dolap":0,"express_il":0}', NULL, 1),
  ('S3', '1.000 nokta + 600 dolap + 10 Express ili', 'baz', '{"yeni_gelal":1000,"yeni_dolap":600,"express_il":10}', NULL, 1),
  ('S4', '3 puan indirim, 6 ay', 'baz', '{"komisyon_indirimi":3,"tesvik_suresi":6,"oran_esigi":1.5}', NULL, 1),
  ('S4', '5 puan indirim, 12 ay', 'baz', '{"komisyon_indirimi":5,"tesvik_suresi":12,"oran_esigi":1.5}', NULL, 1),
  ('S5', 'Kozmetik büyümesi +10 puan', 'baz', '{"kategori_id":3,"buyume_sapmasi":10,"iade_degisimi":0}', NULL, 1),
  ('S5', 'Giyimde iade 4 puan azalır', 'baz', '{"kategori_id":1,"buyume_sapmasi":0,"iade_degisimi":-4}', NULL, 1);

-- ---------------------------------------------------------------------
-- GÖRÜNÜMLER (VIEW)
-- ---------------------------------------------------------------------
CREATE VIEW v_il_ozet AS
SELECT i.plaka, i.ad, b.ad AS bolge, i.nufus, i.buyuksehir, b.favori_urun, b.favori_kategori,
       g.pazar_payi, g.hacim_milyar_tl, g.kisi_basi_tl, g.buyume_orani, g.ort_teslim_saat, g.kargo_maliyet_endeksi,
       g.gelal_nokta, g.akilli_dolap, ROUND(g.gelal_nokta / i.nufus * 100000, 1) AS gelal_100bin,
       g.satici_sayisi, g.ihracat_milyon_usd, g.veri_turu
FROM iller i
JOIN bolgeler b ON b.id = i.bolge_id
JOIN il_gostergeler g ON g.plaka = i.plaka;

CREATE VIEW v_bolge_ozet AS
SELECT b.ad AS bolge, COUNT(*) AS il_sayisi, SUM(i.nufus) AS nufus,
       ROUND(SUM(g.pazar_payi), 1) AS pazar_payi,
       ROUND(SUM(g.hacim_milyar_tl), 1) AS hacim_milyar_tl,
       ROUND(SUM(g.hacim_milyar_tl * g.buyume_orani) / SUM(g.hacim_milyar_tl), 1) AS buyume_orani,
       ROUND(SUM(g.ort_teslim_saat * g.hacim_milyar_tl) / SUM(g.hacim_milyar_tl), 1) AS ort_teslim_saat,
       SUM(g.satici_sayisi) AS satici_sayisi, SUM(g.gelal_nokta) AS gelal_nokta
FROM bolgeler b
JOIN iller i ON i.bolge_id = b.id
JOIN il_gostergeler g ON g.plaka = i.plaka
GROUP BY b.id, b.ad;

-- Net katkı = komisyon × (1 − iade oranı): satılan 100 ₺'den platforma kalan pay
CREATE VIEW v_kategori_matris AS
SELECT k.id, k.ad, k.hacim_milyar_tl, k.buyume_orani, k.komisyon_orani, k.iade_orani, k.veri_turu,
       ROUND(k.komisyon_orani * (1 - k.iade_orani / 100), 2) AS net_katki
FROM kategoriler k;

CREATE VIEW v_senaryolar AS
SELECT s.id, s.soru, s.ad, s.piyasa_kodu, p.ad AS piyasa_adi, s.parametreler, s.aciklama,
       s.olusturan_id, y.ad_soyad AS olusturan, s.olusturma_tarihi
FROM senaryolar s
JOIN piyasa_senaryolari p ON p.kod = s.piyasa_kodu
JOIN yoneticiler y ON y.id = s.olusturan_id;
