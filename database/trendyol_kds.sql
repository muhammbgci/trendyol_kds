-- =====================================================================
-- Trendyol Türkiye Pazarı İçin Veri Odaklı E-Ticaret Karar Destek Sistemi
-- Veritabanı: trendyol_kds   (MySQL 8.0.16+ / MariaDB 10.5+)
-- Bu dosya database/seed/olustur.js tarafından üretilmiştir (npm run sql).
--
-- Kaynaklar: ETBİS (Ticaret Bakanlığı), BKM, TÜİK, Trendyol raporları (bkz. kaynaklar tablosu)
-- veri_turu: 'resmi'  = kaynakta doğrudan yayımlanan değer
--            'tahmin' = resmi verilerden şeffaf kurallarla türetilmiş değer
--
-- TASARIM KURALLARI
--   * Tablo adları çoğul, kolonlar snake_case; birincil anahtar "id" ya da doğal anahtar (plaka, yil, kod)
--   * Yabancı anahtar kolonu "<tablo_tekil>_id" / "<tablo_tekil>_kodu"; kısıt adları:
--     pk_ (birincil), fk_ (yabancı), uq_ (tekil), ix_ (indeks), ck_ (CHECK), trg_ (tetikleyici)
--   * Türetilebilen değerler (hacim, kişi başı harcama, paylar, oranlar) tabloda tutulmaz, görünümlerde hesaplanır
--   * Çoka-çok ilişkiler ara tablolarla kurulur (rol_yetkileri, kategori_sezon, il_teslimat_noktalari, ...)
--
-- TABLOLAR (32)
--   A. Kullanıcı ve yetki : roller, yetkiler, rol_yetkileri*, yoneticiler, giris_kayitlari
--   B. Referans           : aylar, bolgeler, iller, karar_sorulari, kaynaklar, veri_setleri,
--                           veri_seti_kaynaklari*, karar_sorusu_veri_setleri*
--   C. Pazar ve talep     : yillik_eticaret, aylik_talep_endeksi, odeme_yontemleri, odeme_yontemi_paylari*,
--                           kampanya_turleri, kampanya_donemleri
--   D. İl göstergeleri    : il_eticaret, il_lojistik, teslimat_nokta_turleri, il_teslimat_noktalari*, il_satici_uretim
--   E. Kategori           : kategoriler, kategori_sezon*, bolge_kategori_tercihleri*
--   F. Senaryo (6/12 ay)  : piyasa_senaryolari, senaryo_parametreleri, model_varsayimlari, senaryolar,
--                           senaryo_parametre_degerleri*
--   (* = ara / bağlantı tablosu)
--
-- GÖRÜNÜMLER (15)
--   v_il_ozet, v_bolge_ozet, v_sehir_grubu_ozet          (S1 pazar)
--   v_aylik_talep, v_odeme_yontemleri, v_kampanya_takvimi (S2 kampanya ve ödeme)
--   v_lojistik_il                                          (S3 lojistik)
--   v_satici_uretim                                        (S4 satıcı)
--   v_kategori_matris, v_kategori_sezon                    (S5 kategori)
--   v_senaryolar, v_senaryo_parametre_degerleri            (kayıtlı senaryolar)
--   v_yoneticiler, v_veri_kaynak_haritasi, v_veri_turu_ozet (yönetim ve veri şeffaflığı)
--
-- TETİKLEYİCİLER (2): senaryo parametre değerinin aralığını ve soruyla uyumunu denetler
-- =====================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;
CREATE DATABASE IF NOT EXISTS trendyol_kds CHARACTER SET utf8mb4 COLLATE utf8mb4_turkish_ci;
USE trendyol_kds;

-- Önceki sürümlerden kalan nesneleri de temizler
DROP VIEW IF EXISTS v_il_ozet, v_bolge_ozet, v_sehir_grubu_ozet, v_aylik_talep, v_odeme_yontemleri, v_kampanya_takvimi,
  v_lojistik_il, v_satici_uretim, v_kategori_matris, v_kategori_sezon, v_senaryolar, v_senaryo_parametre_degerleri,
  v_yoneticiler, v_veri_kaynak_haritasi, v_veri_turu_ozet;
DROP TABLE IF EXISTS
  senaryo_parametre_degerleri, senaryolar, model_varsayimlari, senaryo_parametreleri, piyasa_senaryolari,
  bolge_kategori_tercihleri, kategori_sezon, kategoriler,
  il_satici_uretim, il_teslimat_noktalari, teslimat_nokta_turleri, il_lojistik, il_eticaret,
  kampanya_donemleri, kampanya_turleri, odeme_yontemi_paylari, odeme_yontemleri, aylik_talep_endeksi, yillik_eticaret,
  karar_sorusu_veri_setleri, veri_seti_kaynaklari, veri_setleri, kaynaklar, karar_sorulari, iller, bolgeler, aylar,
  giris_kayitlari, yoneticiler, rol_yetkileri, yetkiler, roller,
  -- eski sürüm tabloları
  karar_kayitlari, butce_senaryolari, kategori_aylik_talep, aylik_odeme_endeksi, kart_turleri, genel_gostergeler,
  il_gostergeler, il_eticaret_eski;
SET FOREIGN_KEY_CHECKS = 1;

-- =====================================================================
-- A. KULLANICI VE YETKİ
-- =====================================================================

CREATE TABLE roller (
  id   TINYINT UNSIGNED NOT NULL,
  kod  VARCHAR(20) NOT NULL,
  ad   VARCHAR(40) NOT NULL,
  CONSTRAINT pk_roller PRIMARY KEY (id),
  CONSTRAINT uq_roller_kod UNIQUE (kod)
) ENGINE=InnoDB COMMENT='Kullanıcı rolleri';

CREATE TABLE yetkiler (
  id   SMALLINT UNSIGNED NOT NULL,
  kod  VARCHAR(40) NOT NULL,
  ad   VARCHAR(100) NOT NULL,
  CONSTRAINT pk_yetkiler PRIMARY KEY (id),
  CONSTRAINT uq_yetkiler_kod UNIQUE (kod)
) ENGINE=InnoDB COMMENT='Uygulama içi yetkiler';

-- Ara tablo: roller <-> yetkiler (çoka-çok)
CREATE TABLE rol_yetkileri (
  rol_id    TINYINT UNSIGNED NOT NULL,
  yetki_id  SMALLINT UNSIGNED NOT NULL,
  CONSTRAINT pk_rol_yetkileri PRIMARY KEY (rol_id, yetki_id),
  CONSTRAINT fk_rol_yetkileri_rol   FOREIGN KEY (rol_id)   REFERENCES roller (id)   ON DELETE CASCADE,
  CONSTRAINT fk_rol_yetkileri_yetki FOREIGN KEY (yetki_id) REFERENCES yetkiler (id) ON DELETE CASCADE,
  INDEX ix_rol_yetkileri_yetki (yetki_id)
) ENGINE=InnoDB COMMENT='Hangi rolün hangi yetkiye sahip olduğu';

-- Şifreler bcrypt ile saklanır.  admin / Trendyol2026!     analist / Analist2026!
CREATE TABLE yoneticiler (
  id                INT UNSIGNED NOT NULL AUTO_INCREMENT,
  kullanici_adi     VARCHAR(50)  NOT NULL,
  ad_soyad          VARCHAR(100) NOT NULL,
  sifre_hash        CHAR(60)     NOT NULL COMMENT 'bcrypt',
  rol_id            TINYINT UNSIGNED NOT NULL,
  aktif             TINYINT(1)   NOT NULL DEFAULT 1,
  olusturma_tarihi  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  guncelleme_tarihi TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT pk_yoneticiler PRIMARY KEY (id),
  CONSTRAINT uq_yoneticiler_kullanici_adi UNIQUE (kullanici_adi),
  CONSTRAINT fk_yoneticiler_rol FOREIGN KEY (rol_id) REFERENCES roller (id),
  CONSTRAINT ck_yoneticiler_aktif CHECK (aktif IN (0, 1))
) ENGINE=InnoDB COMMENT='Panele giriş yapabilen yöneticiler';

CREATE TABLE giris_kayitlari (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  yonetici_id   INT UNSIGNED NULL COMMENT 'Bilinmeyen kullanıcı adıyla denemede NULL',
  kullanici_adi VARCHAR(50) NOT NULL,
  basarili      TINYINT(1)  NOT NULL,
  ip_adresi     VARCHAR(45) NULL,
  tarih         DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_giris_kayitlari PRIMARY KEY (id),
  CONSTRAINT fk_giris_kayitlari_yonetici FOREIGN KEY (yonetici_id) REFERENCES yoneticiler (id) ON DELETE SET NULL,
  INDEX ix_giris_kayitlari_yonetici_tarih (yonetici_id, tarih),
  INDEX ix_giris_kayitlari_tarih (tarih)
) ENGINE=InnoDB COMMENT='Başarılı ve başarısız giriş denemeleri (denetim izi)';

-- =====================================================================
-- B. REFERANS TABLOLARI
-- =====================================================================

CREATE TABLE aylar (
  no      TINYINT UNSIGNED NOT NULL,
  ad      VARCHAR(10) NOT NULL,
  kisa_ad CHAR(3)     NOT NULL,
  ceyrek  TINYINT UNSIGNED NOT NULL,
  CONSTRAINT pk_aylar PRIMARY KEY (no),
  CONSTRAINT uq_aylar_ad UNIQUE (ad),
  CONSTRAINT ck_aylar_no CHECK (no BETWEEN 1 AND 12),
  CONSTRAINT ck_aylar_ceyrek CHECK (ceyrek BETWEEN 1 AND 4)
) ENGINE=InnoDB COMMENT='Ay adları (aylık tabloların ortak referansı)';

CREATE TABLE bolgeler (
  id  TINYINT UNSIGNED NOT NULL,
  ad  VARCHAR(40) NOT NULL,
  CONSTRAINT pk_bolgeler PRIMARY KEY (id),
  CONSTRAINT uq_bolgeler_ad UNIQUE (ad)
) ENGINE=InnoDB COMMENT='7 coğrafi bölge';

CREATE TABLE iller (
  plaka      TINYINT UNSIGNED NOT NULL,
  ad         VARCHAR(40) NOT NULL,
  bolge_id   TINYINT UNSIGNED NOT NULL,
  nufus      INT UNSIGNED NOT NULL,
  nufus_yili SMALLINT UNSIGNED NOT NULL DEFAULT 2023 COMMENT 'TÜİK ADNKS',
  buyuksehir TINYINT(1) NOT NULL DEFAULT 0 COMMENT '1 = İstanbul, Ankara, İzmir',
  enlem      DECIMAL(8,5) NOT NULL,
  boylam     DECIMAL(8,5) NOT NULL,
  CONSTRAINT pk_iller PRIMARY KEY (plaka),
  CONSTRAINT uq_iller_ad UNIQUE (ad),
  CONSTRAINT fk_iller_bolge FOREIGN KEY (bolge_id) REFERENCES bolgeler (id),
  CONSTRAINT ck_iller_plaka CHECK (plaka BETWEEN 1 AND 81),
  CONSTRAINT ck_iller_buyuksehir CHECK (buyuksehir IN (0, 1)),
  INDEX ix_iller_bolge (bolge_id)
) ENGINE=InnoDB COMMENT='81 il';

CREATE TABLE karar_sorulari (
  kod         VARCHAR(5)  NOT NULL,
  sira        TINYINT UNSIGNED NOT NULL,
  baslik      VARCHAR(60) NOT NULL,
  soru_metni  VARCHAR(400) NOT NULL,
  sayfa       VARCHAR(20) NULL COMMENT 'Paneldeki ekran',
  CONSTRAINT pk_karar_sorulari PRIMARY KEY (kod),
  CONSTRAINT uq_karar_sorulari_sira UNIQUE (sira)
) ENGINE=InnoDB COMMENT='KDS karar soruları (S1-S5) ve ortak varsayımlar (ORTAK)';

CREATE TABLE kaynaklar (
  id        SMALLINT UNSIGNED NOT NULL,
  kod       VARCHAR(40)  NOT NULL,
  ad        VARCHAR(255) NOT NULL,
  url       VARCHAR(500) NOT NULL,
  kullanim  VARCHAR(255) NULL,
  CONSTRAINT pk_kaynaklar PRIMARY KEY (id),
  CONSTRAINT uq_kaynaklar_kod UNIQUE (kod)
) ENGINE=InnoDB COMMENT='Veri kaynakları';

CREATE TABLE veri_setleri (
  id        SMALLINT UNSIGNED NOT NULL,
  kod       VARCHAR(30)  NOT NULL,
  ad        VARCHAR(80)  NOT NULL,
  tablo_adi VARCHAR(64)  NOT NULL,
  aciklama  VARCHAR(255) NULL,
  CONSTRAINT pk_veri_setleri PRIMARY KEY (id),
  CONSTRAINT uq_veri_setleri_kod UNIQUE (kod)
) ENGINE=InnoDB COMMENT='Veri sözlüğü: veritabanındaki veri setleri';

-- Ara tablo: veri_setleri <-> kaynaklar (çoka-çok)
CREATE TABLE veri_seti_kaynaklari (
  veri_seti_id SMALLINT UNSIGNED NOT NULL,
  kaynak_id    SMALLINT UNSIGNED NOT NULL,
  CONSTRAINT pk_veri_seti_kaynaklari PRIMARY KEY (veri_seti_id, kaynak_id),
  CONSTRAINT fk_veri_seti_kaynaklari_set    FOREIGN KEY (veri_seti_id) REFERENCES veri_setleri (id) ON DELETE CASCADE,
  CONSTRAINT fk_veri_seti_kaynaklari_kaynak FOREIGN KEY (kaynak_id)    REFERENCES kaynaklar (id)    ON DELETE CASCADE,
  INDEX ix_veri_seti_kaynaklari_kaynak (kaynak_id)
) ENGINE=InnoDB COMMENT='Hangi veri seti hangi kaynaktan beslenir';

-- Ara tablo: karar_sorulari <-> veri_setleri (çoka-çok)
CREATE TABLE karar_sorusu_veri_setleri (
  soru_kodu    VARCHAR(5) NOT NULL,
  veri_seti_id SMALLINT UNSIGNED NOT NULL,
  CONSTRAINT pk_karar_sorusu_veri_setleri PRIMARY KEY (soru_kodu, veri_seti_id),
  CONSTRAINT fk_ksvs_soru      FOREIGN KEY (soru_kodu)    REFERENCES karar_sorulari (kod) ON DELETE CASCADE,
  CONSTRAINT fk_ksvs_veri_seti FOREIGN KEY (veri_seti_id) REFERENCES veri_setleri (id)    ON DELETE CASCADE,
  INDEX ix_ksvs_veri_seti (veri_seti_id)
) ENGINE=InnoDB COMMENT='Hangi karar sorusu hangi veri setiyle desteklenir';

-- =====================================================================
-- C. PAZAR VE TALEP
-- =====================================================================

CREATE TABLE yillik_eticaret (
  yil             SMALLINT UNSIGNED NOT NULL,
  hacim_milyar_tl DECIMAL(10,1) NOT NULL,
  buyume_orani    DECIMAL(5,1)  NULL COMMENT 'Resmi yıllık büyüme %',
  CONSTRAINT pk_yillik_eticaret PRIMARY KEY (yil),
  CONSTRAINT ck_yillik_eticaret_hacim CHECK (hacim_milyar_tl > 0)
) ENGINE=InnoDB COMMENT='Türkiye geneli yıllık e-ticaret hacmi (ETBİS)';

CREATE TABLE aylik_talep_endeksi (
  yil             SMALLINT UNSIGNED NOT NULL,
  ay              TINYINT UNSIGNED  NOT NULL,
  bkm_reel_endeks DECIMAL(8,1) NULL COMMENT 'BKM Kartmetre kartlı ödeme endeksi, reel',
  eticaret_payi   DECIMAL(5,1) NULL COMMENT 'E-ticaretin genel ticaretteki payı %',
  CONSTRAINT pk_aylik_talep_endeksi PRIMARY KEY (yil, ay),
  CONSTRAINT fk_aylik_talep_endeksi_ay FOREIGN KEY (ay) REFERENCES aylar (no),
  CONSTRAINT ck_aylik_talep_endeksi_pay CHECK (eticaret_payi IS NULL OR eticaret_payi BETWEEN 0 AND 100),
  INDEX ix_aylik_talep_endeksi_ay (ay)
) ENGINE=InnoDB COMMENT='Aylık talep göstergeleri (BKM, ETBİS)';

CREATE TABLE odeme_yontemleri (
  id   TINYINT UNSIGNED NOT NULL,
  kod  VARCHAR(20) NOT NULL,
  ad   VARCHAR(60) NOT NULL,
  CONSTRAINT pk_odeme_yontemleri PRIMARY KEY (id),
  CONSTRAINT uq_odeme_yontemleri_kod UNIQUE (kod),
  CONSTRAINT uq_odeme_yontemleri_ad UNIQUE (ad)
) ENGINE=InnoDB COMMENT='Ödeme yöntemleri';

-- Ara tablo: odeme_yontemleri x yıl
CREATE TABLE odeme_yontemi_paylari (
  odeme_yontemi_id TINYINT UNSIGNED NOT NULL,
  yil              SMALLINT UNSIGNED NOT NULL,
  pay              DECIMAL(5,1) NOT NULL COMMENT 'E-ticaret hacmindeki pay %',
  CONSTRAINT pk_odeme_yontemi_paylari PRIMARY KEY (odeme_yontemi_id, yil),
  CONSTRAINT fk_odeme_yontemi_paylari_yontem FOREIGN KEY (odeme_yontemi_id) REFERENCES odeme_yontemleri (id) ON DELETE CASCADE,
  CONSTRAINT fk_odeme_yontemi_paylari_yil    FOREIGN KEY (yil) REFERENCES yillik_eticaret (yil),
  CONSTRAINT ck_odeme_yontemi_paylari_pay CHECK (pay BETWEEN 0 AND 100),
  INDEX ix_odeme_yontemi_paylari_yil (yil)
) ENGINE=InnoDB COMMENT='Ödeme yöntemlerinin yıllara göre payı';

CREATE TABLE kampanya_turleri (
  kod VARCHAR(12) NOT NULL,
  ad  VARCHAR(30) NOT NULL,
  CONSTRAINT pk_kampanya_turleri PRIMARY KEY (kod)
) ENGINE=InnoDB COMMENT='Kampanya, bayram, özel gün, sezon';

CREATE TABLE kampanya_donemleri (
  id         SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  ad         VARCHAR(80)  NOT NULL,
  tur_kodu   VARCHAR(12)  NOT NULL,
  baslangic  DATE NOT NULL,
  bitis      DATE NOT NULL,
  aciklama   VARCHAR(255) NULL,
  CONSTRAINT pk_kampanya_donemleri PRIMARY KEY (id),
  CONSTRAINT uq_kampanya_donemleri_ad UNIQUE (ad),
  CONSTRAINT fk_kampanya_donemleri_tur FOREIGN KEY (tur_kodu) REFERENCES kampanya_turleri (kod),
  CONSTRAINT ck_kampanya_donemleri_tarih CHECK (bitis >= baslangic),
  INDEX ix_kampanya_donemleri_tarih (baslangic, bitis),
  INDEX ix_kampanya_donemleri_tur (tur_kodu)
) ENGINE=InnoDB COMMENT='Kampanya ve özel dönemler';

-- =====================================================================
-- D. İL GÖSTERGELERİ (2025)
-- =====================================================================

CREATE TABLE il_eticaret (
  plaka        TINYINT UNSIGNED  NOT NULL,
  yil          SMALLINT UNSIGNED NOT NULL,
  pazar_payi   DECIMAL(9,6) NOT NULL COMMENT 'E-ticaret (alıcı) hacmindeki pay %',
  buyume_orani DECIMAL(5,1) NOT NULL COMMENT 'Yıllık büyüme % (tahmin)',
  veri_turu    ENUM('resmi','tahmin') NOT NULL COMMENT 'pazar_payi için',
  CONSTRAINT pk_il_eticaret PRIMARY KEY (plaka, yil),
  CONSTRAINT fk_il_eticaret_il  FOREIGN KEY (plaka) REFERENCES iller (plaka),
  CONSTRAINT fk_il_eticaret_yil FOREIGN KEY (yil)   REFERENCES yillik_eticaret (yil),
  CONSTRAINT ck_il_eticaret_pay CHECK (pazar_payi BETWEEN 0 AND 100),
  INDEX ix_il_eticaret_yil (yil)
) ENGINE=InnoDB COMMENT='İl bazında talep: hacim = pazar_payi x yillik_eticaret.hacim (görünümde hesaplanır)';

CREATE TABLE il_lojistik (
  plaka                 TINYINT UNSIGNED  NOT NULL,
  yil                   SMALLINT UNSIGNED NOT NULL,
  ort_teslim_saat       DECIMAL(5,1) NOT NULL,
  kargo_maliyet_endeksi DECIMAL(6,1) NOT NULL COMMENT 'İstanbul = 100',
  istanbul_mesafe_km    SMALLINT UNSIGNED NOT NULL COMMENT 'Yaklaşık karayolu mesafesi',
  veri_turu             ENUM('resmi','tahmin') NOT NULL DEFAULT 'tahmin',
  CONSTRAINT pk_il_lojistik PRIMARY KEY (plaka, yil),
  CONSTRAINT fk_il_lojistik_il FOREIGN KEY (plaka) REFERENCES iller (plaka),
  CONSTRAINT ck_il_lojistik_teslim CHECK (ort_teslim_saat > 0),
  INDEX ix_il_lojistik_yil (yil)
) ENGINE=InnoDB COMMENT='İl bazında teslim süresi ve kargo maliyeti';

CREATE TABLE teslimat_nokta_turleri (
  id       TINYINT UNSIGNED NOT NULL,
  kod      VARCHAR(20)  NOT NULL,
  ad       VARCHAR(40)  NOT NULL,
  aciklama VARCHAR(255) NULL,
  CONSTRAINT pk_teslimat_nokta_turleri PRIMARY KEY (id),
  CONSTRAINT uq_teslimat_nokta_turleri_kod UNIQUE (kod)
) ENGINE=InnoDB COMMENT='Gel-Al noktası, akıllı dolap';

-- Ara tablo: iller <-> teslimat_nokta_turleri (çoka-çok, adet ile)
CREATE TABLE il_teslimat_noktalari (
  plaka         TINYINT UNSIGNED NOT NULL,
  nokta_turu_id TINYINT UNSIGNED NOT NULL,
  adet          SMALLINT UNSIGNED NOT NULL,
  veri_turu     ENUM('resmi','tahmin') NOT NULL DEFAULT 'tahmin',
  CONSTRAINT pk_il_teslimat_noktalari PRIMARY KEY (plaka, nokta_turu_id),
  CONSTRAINT fk_il_teslimat_noktalari_il  FOREIGN KEY (plaka)         REFERENCES iller (plaka),
  CONSTRAINT fk_il_teslimat_noktalari_tur FOREIGN KEY (nokta_turu_id) REFERENCES teslimat_nokta_turleri (id),
  INDEX ix_il_teslimat_noktalari_tur (nokta_turu_id)
) ENGINE=InnoDB COMMENT='İllerdeki teslimat noktası sayıları (Nisan 2026)';

CREATE TABLE il_satici_uretim (
  plaka              TINYINT UNSIGNED  NOT NULL,
  yil                SMALLINT UNSIGNED NOT NULL,
  satici_sayisi      INT UNSIGNED  NOT NULL COMMENT 'Trendyol satıcı sayısı (tahmin, bölge payları resmi)',
  ihracat_milyon_usd DECIMAL(10,1) NOT NULL COMMENT 'Ekim 2025 aylık ihracat (üretim gücü göstergesi)',
  ihracat_veri_turu  ENUM('resmi','tahmin') NOT NULL,
  CONSTRAINT pk_il_satici_uretim PRIMARY KEY (plaka, yil),
  CONSTRAINT fk_il_satici_uretim_il FOREIGN KEY (plaka) REFERENCES iller (plaka),
  INDEX ix_il_satici_uretim_yil (yil)
) ENGINE=InnoDB COMMENT='İl bazında satıcı sayısı ve üretim (ihracat)';

-- =====================================================================
-- E. KATEGORİ
-- =====================================================================

CREATE TABLE kategoriler (
  id              TINYINT UNSIGNED NOT NULL,
  ad              VARCHAR(60)  NOT NULL,
  hacim_milyar_tl DECIMAL(10,2) NOT NULL,
  hacim_veri_turu ENUM('resmi','tahmin') NOT NULL,
  iade_orani      DECIMAL(5,1) NOT NULL COMMENT 'İptal / iade oranı %',
  iade_veri_turu  ENUM('resmi','tahmin') NOT NULL,
  komisyon_orani  DECIMAL(5,1) NOT NULL COMMENT 'Ortalama komisyon % (tahmin)',
  buyume_orani    DECIMAL(5,1) NOT NULL COMMENT 'Yıllık büyüme % (tahmin)',
  eticaret_payi   DECIMAL(5,1) NULL COMMENT 'Kategoride e-ticaretin genel ticaretteki payı % (ETBİS 2025)',
  CONSTRAINT pk_kategoriler PRIMARY KEY (id),
  CONSTRAINT uq_kategoriler_ad UNIQUE (ad),
  CONSTRAINT ck_kategoriler_oranlar CHECK (iade_orani BETWEEN 0 AND 100 AND komisyon_orani BETWEEN 0 AND 100)
) ENGINE=InnoDB COMMENT='Ürün kategorileri';

-- Ara tablo: kategoriler <-> aylar (çoka-çok, katsayı ile)
CREATE TABLE kategori_sezon (
  kategori_id TINYINT UNSIGNED NOT NULL,
  ay          TINYINT UNSIGNED NOT NULL,
  katsayi     DECIMAL(4,2) NOT NULL COMMENT '1,00 = yıllık ortalama',
  CONSTRAINT pk_kategori_sezon PRIMARY KEY (kategori_id, ay),
  CONSTRAINT fk_kategori_sezon_kategori FOREIGN KEY (kategori_id) REFERENCES kategoriler (id) ON DELETE CASCADE,
  CONSTRAINT fk_kategori_sezon_ay       FOREIGN KEY (ay) REFERENCES aylar (no),
  CONSTRAINT ck_kategori_sezon_katsayi CHECK (katsayi > 0),
  INDEX ix_kategori_sezon_ay (ay)
) ENGINE=InnoDB COMMENT='Kategori sezon katsayıları (tahmin)';

-- Ara tablo: bolgeler <-> kategoriler (çoka-çok)
CREATE TABLE bolge_kategori_tercihleri (
  bolge_id          TINYINT UNSIGNED NOT NULL,
  kategori_id       TINYINT UNSIGNED NOT NULL,
  sira              TINYINT UNSIGNED NOT NULL DEFAULT 1,
  en_cok_satan_urun VARCHAR(60) NOT NULL,
  donem             VARCHAR(20) NOT NULL,
  CONSTRAINT pk_bolge_kategori_tercihleri PRIMARY KEY (bolge_id, kategori_id),
  CONSTRAINT uq_bolge_kategori_tercihleri_sira UNIQUE (bolge_id, sira),
  CONSTRAINT fk_bkt_bolge    FOREIGN KEY (bolge_id)    REFERENCES bolgeler (id)    ON DELETE CASCADE,
  CONSTRAINT fk_bkt_kategori FOREIGN KEY (kategori_id) REFERENCES kategoriler (id) ON DELETE CASCADE,
  INDEX ix_bkt_kategori (kategori_id)
) ENGINE=InnoDB COMMENT='Bölgede en çok satan ürün ve kategorisi (Trendyol 2025 ilk yarı)';

-- =====================================================================
-- F. KARAR BARI VE SENARYOLAR (6 ay / 12 ay tahmini)
-- Sistem seçenek önermez: yönetici kaydırıcıları oynatır, 6 ve 12 ay sonundaki
-- tahmin hesaplanır (src/services/senaryo.js), kararı yönetici verir.
-- =====================================================================

CREATE TABLE piyasa_senaryolari (
  kod               VARCHAR(12) NOT NULL,
  ad                VARCHAR(30) NOT NULL,
  sira              TINYINT UNSIGNED NOT NULL,
  reel_buyume       DECIMAL(5,1) NOT NULL COMMENT 'E-ticaretin reel yıllık büyümesi %',
  talep_carpani     DECIMAL(4,2) NOT NULL COMMENT 'Reklam / kampanyaya tepki (1 = normal)',
  lojistik_iyilesme DECIMAL(4,1) NOT NULL COMMENT 'Teslim süresinin yıllık kısalması %',
  satici_buyume     DECIMAL(4,1) NOT NULL COMMENT 'Yıllık yeni satıcı katılımı %',
  satici_esneklik   DECIMAL(4,2) NOT NULL COMMENT 'Komisyon teşvikine tepki (1 = varsayım)',
  aciklama          VARCHAR(255) NOT NULL,
  CONSTRAINT pk_piyasa_senaryolari PRIMARY KEY (kod),
  CONSTRAINT uq_piyasa_senaryolari_ad UNIQUE (ad),
  CONSTRAINT uq_piyasa_senaryolari_sira UNIQUE (sira)
) ENGINE=InnoDB COMMENT='Kötümser / Baz / İyimser piyasa varsayımları';

CREATE TABLE senaryo_parametreleri (
  id         SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  soru_kodu  VARCHAR(5)  NOT NULL,
  anahtar    VARCHAR(40) NOT NULL,
  ad         VARCHAR(80) NOT NULL,
  birim      VARCHAR(12) NOT NULL,
  tip        ENUM('aralik','kategori') NOT NULL DEFAULT 'aralik',
  min_deger  DECIMAL(10,2) NOT NULL,
  max_deger  DECIMAL(10,2) NOT NULL,
  adim       DECIMAL(10,2) NOT NULL,
  varsayilan DECIMAL(10,2) NOT NULL,
  aciklama   VARCHAR(255) NULL,
  CONSTRAINT pk_senaryo_parametreleri PRIMARY KEY (id),
  CONSTRAINT uq_senaryo_parametreleri_soru_anahtar UNIQUE (soru_kodu, anahtar),
  CONSTRAINT fk_senaryo_parametreleri_soru FOREIGN KEY (soru_kodu) REFERENCES karar_sorulari (kod),
  CONSTRAINT ck_senaryo_parametreleri_aralik CHECK (min_deger <= varsayilan AND varsayilan <= max_deger AND adim > 0)
) ENGINE=InnoDB COMMENT='Karar barı kaydırıcılarının tanımı';

CREATE TABLE model_varsayimlari (
  id        SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  soru_kodu VARCHAR(5)  NOT NULL,
  anahtar   VARCHAR(40) NOT NULL,
  deger     DECIMAL(10,2) NOT NULL,
  birim     VARCHAR(12) NOT NULL,
  aciklama  VARCHAR(255) NOT NULL,
  CONSTRAINT pk_model_varsayimlari PRIMARY KEY (id),
  CONSTRAINT uq_model_varsayimlari_soru_anahtar UNIQUE (soru_kodu, anahtar),
  CONSTRAINT fk_model_varsayimlari_soru FOREIGN KEY (soru_kodu) REFERENCES karar_sorulari (kod)
) ENGINE=InnoDB COMMENT='Tahmin modelindeki sabitler (tümü tahmin; panel bu tablodan okur)';

CREATE TABLE senaryolar (
  id                INT UNSIGNED NOT NULL AUTO_INCREMENT,
  soru_kodu         VARCHAR(5)  NOT NULL,
  ad                VARCHAR(80) NOT NULL,
  piyasa_kodu       VARCHAR(12) NOT NULL DEFAULT 'baz',
  aciklama          VARCHAR(255) NULL,
  olusturan_id      INT UNSIGNED NOT NULL,
  olusturma_tarihi  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  guncelleme_tarihi TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT pk_senaryolar PRIMARY KEY (id),
  CONSTRAINT fk_senaryolar_soru      FOREIGN KEY (soru_kodu)    REFERENCES karar_sorulari (kod),
  CONSTRAINT fk_senaryolar_piyasa    FOREIGN KEY (piyasa_kodu)  REFERENCES piyasa_senaryolari (kod),
  CONSTRAINT fk_senaryolar_olusturan FOREIGN KEY (olusturan_id) REFERENCES yoneticiler (id),
  CONSTRAINT ck_senaryolar_soru CHECK (soru_kodu <> 'ORTAK'),
  INDEX ix_senaryolar_soru_tarih (soru_kodu, olusturma_tarihi),
  INDEX ix_senaryolar_olusturan (olusturan_id),
  INDEX ix_senaryolar_piyasa (piyasa_kodu)
) ENGINE=InnoDB COMMENT='Yöneticilerin kaydettiği senaryolar (sonuçlar her açılışta güncel modelle hesaplanır)';

-- Ara tablo: senaryolar <-> senaryo_parametreleri (çoka-çok, değer ile)
CREATE TABLE senaryo_parametre_degerleri (
  senaryo_id   INT UNSIGNED NOT NULL,
  parametre_id SMALLINT UNSIGNED NOT NULL,
  deger        DECIMAL(10,2) NOT NULL,
  CONSTRAINT pk_senaryo_parametre_degerleri PRIMARY KEY (senaryo_id, parametre_id),
  CONSTRAINT fk_spd_senaryo   FOREIGN KEY (senaryo_id)   REFERENCES senaryolar (id) ON DELETE CASCADE,
  CONSTRAINT fk_spd_parametre FOREIGN KEY (parametre_id) REFERENCES senaryo_parametreleri (id),
  INDEX ix_spd_parametre (parametre_id)
) ENGINE=InnoDB COMMENT='Kayıtlı senaryonun her kaydırıcıdaki değeri';

-- ---------------------------------------------------------------------
-- TETİKLEYİCİLER: parametre değeri tanımlı aralıkta ve senaryonun sorusuna ait olmalı
-- ---------------------------------------------------------------------
DELIMITER $$
CREATE TRIGGER trg_spd_denetle_ekle BEFORE INSERT ON senaryo_parametre_degerleri
FOR EACH ROW
BEGIN
  DECLARE v_min DECIMAL(10,2); DECLARE v_max DECIMAL(10,2); DECLARE v_psoru VARCHAR(5); DECLARE v_ssoru VARCHAR(5);
  SELECT min_deger, max_deger, soru_kodu INTO v_min, v_max, v_psoru FROM senaryo_parametreleri WHERE id = NEW.parametre_id;
  SELECT soru_kodu INTO v_ssoru FROM senaryolar WHERE id = NEW.senaryo_id;
  IF NEW.deger < v_min OR NEW.deger > v_max THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Parametre değeri tanımlı aralığın dışında.';
  END IF;
  IF v_psoru <> 'ORTAK' AND v_psoru <> v_ssoru THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Parametre bu senaryonun karar sorusuna ait değil.';
  END IF;
END$$

CREATE TRIGGER trg_spd_denetle_guncelle BEFORE UPDATE ON senaryo_parametre_degerleri
FOR EACH ROW
BEGIN
  DECLARE v_min DECIMAL(10,2); DECLARE v_max DECIMAL(10,2); DECLARE v_psoru VARCHAR(5); DECLARE v_ssoru VARCHAR(5);
  SELECT min_deger, max_deger, soru_kodu INTO v_min, v_max, v_psoru FROM senaryo_parametreleri WHERE id = NEW.parametre_id;
  SELECT soru_kodu INTO v_ssoru FROM senaryolar WHERE id = NEW.senaryo_id;
  IF NEW.deger < v_min OR NEW.deger > v_max THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Parametre değeri tanımlı aralığın dışında.';
  END IF;
  IF v_psoru <> 'ORTAK' AND v_psoru <> v_ssoru THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Parametre bu senaryonun karar sorusuna ait değil.';
  END IF;
END$$
DELIMITER ;

-- =====================================================================
-- VERİLER
-- =====================================================================

-- A. Kullanıcı ve yetki
INSERT INTO `roller` (`id`, `kod`, `ad`) VALUES
  (1, 'direktor', 'Direktör'),
  (2, 'analist', 'Analist');
INSERT INTO `yetkiler` (`id`, `kod`, `ad`) VALUES
  (1, 'panel_goruntule', 'Karar destek panelini görüntüleme'),
  (2, 'senaryo_kaydet', 'Karar barından senaryo kaydetme'),
  (3, 'senaryo_sil_kendi', 'Kendi kaydettiği senaryoyu silme'),
  (4, 'senaryo_sil_tumu', 'Tüm kullanıcıların senaryolarını silme');
INSERT INTO `rol_yetkileri` (`rol_id`, `yetki_id`) VALUES
  (1, 1),
  (1, 2),
  (1, 3),
  (1, 4),
  (2, 1),
  (2, 2),
  (2, 3);
INSERT INTO `yoneticiler` (`kullanici_adi`, `ad_soyad`, `sifre_hash`, `rol_id`) VALUES
  ('admin', 'Pazarlama Direktörü', '$2b$10$GcIsqVZpQozPyqvdjMJqiuMdTo3WbrHHzcwSyxutil3/yB3w3t3TC', 1),
  ('analist', 'Pazarlama Analisti', '$2b$10$VrkFV8Dt09Olh9q09qVN2eqzcLbT9XkmA.z2wjOtzyWbzWKxSfN02', 2);

-- B. Referans
INSERT INTO `aylar` (`no`, `ad`, `kisa_ad`, `ceyrek`) VALUES
  (1, 'Ocak', 'Oca', 1),
  (2, 'Şubat', 'Şub', 1),
  (3, 'Mart', 'Mar', 1),
  (4, 'Nisan', 'Nis', 2),
  (5, 'Mayıs', 'May', 2),
  (6, 'Haziran', 'Haz', 2),
  (7, 'Temmuz', 'Tem', 3),
  (8, 'Ağustos', 'Ağu', 3),
  (9, 'Eylül', 'Eyl', 3),
  (10, 'Ekim', 'Eki', 4),
  (11, 'Kasım', 'Kas', 4),
  (12, 'Aralık', 'Ara', 4);
INSERT INTO `bolgeler` (`id`, `ad`) VALUES
  (1, 'Marmara'),
  (2, 'Ege'),
  (3, 'İç Anadolu'),
  (4, 'Akdeniz'),
  (5, 'Karadeniz'),
  (6, 'Doğu Anadolu'),
  (7, 'Güneydoğu Anadolu');
INSERT INTO `iller` (`plaka`, `ad`, `bolge_id`, `nufus`, `nufus_yili`, `buyuksehir`, `enlem`, `boylam`) VALUES
  (1, 'Adana', 4, 2270298, 2023, 0, 37.4614, 35.5948),
  (2, 'Adıyaman', 7, 604978, 2023, 0, 37.8046, 38.3357),
  (3, 'Afyonkarahisar', 2, 751344, 2023, 0, 38.6225, 30.6557),
  (4, 'Ağrı', 6, 511238, 2023, 0, 39.5746, 43.2687),
  (5, 'Amasya', 5, 339529, 2023, 0, 40.6914, 35.7213),
  (6, 'Ankara', 3, 5803482, 2023, 1, 39.7952, 32.6175),
  (7, 'Antalya', 4, 2696249, 2023, 0, 36.7986, 30.9211),
  (8, 'Artvin', 5, 172356, 2023, 0, 41.1096, 41.8167),
  (9, 'Aydın', 2, 1161702, 2023, 0, 37.7528, 28.0176),
  (10, 'Balıkesir', 1, 1273519, 2023, 0, 39.6751, 27.866),
  (11, 'Bilecik', 1, 228058, 2023, 0, 40.116, 30.12),
  (12, 'Bingöl', 6, 285655, 2023, 0, 39.0457, 40.7217),
  (13, 'Bitlis', 6, 359747, 2023, 0, 38.5506, 42.4025),
  (14, 'Bolu', 5, 324789, 2023, 0, 40.601, 31.6672),
  (15, 'Burdur', 4, 277452, 2023, 0, 37.4229, 30.0907),
  (16, 'Bursa', 1, 3214571, 2023, 0, 40.1149, 29.0267),
  (17, 'Çanakkale', 1, 570499, 2023, 0, 40.0562, 26.7518),
  (18, 'Çankırı', 3, 205501, 2023, 0, 40.6897, 33.4271),
  (19, 'Çorum', 5, 528351, 2023, 0, 40.5664, 34.6622),
  (20, 'Denizli', 2, 1059082, 2023, 0, 37.734, 29.2628),
  (21, 'Diyarbakır', 7, 1818133, 2023, 0, 38.136, 40.3466),
  (22, 'Edirne', 1, 419913, 2023, 0, 41.2455, 26.6033),
  (23, 'Elazığ', 6, 604411, 2023, 0, 38.6763, 39.4273),
  (24, 'Erzincan', 6, 243399, 2023, 0, 39.6658, 39.3162),
  (25, 'Erzurum', 6, 749993, 2023, 0, 40.055, 41.5626),
  (26, 'Eskişehir', 3, 915418, 2023, 0, 39.5987, 31.0787),
  (27, 'Gaziantep', 7, 2164134, 2023, 0, 37.0918, 37.3439),
  (28, 'Giresun', 5, 461712, 2023, 0, 40.5757, 38.5912),
  (29, 'Gümüşhane', 5, 148539, 2023, 0, 40.332, 39.4132),
  (30, 'Hakkari', 6, 287625, 2023, 0, 37.4354, 44.109),
  (31, 'Hatay', 4, 1544640, 2023, 0, 36.4417, 36.2563),
  (32, 'Isparta', 4, 449777, 2023, 0, 37.9227, 30.9528),
  (33, 'Mersin', 4, 1938389, 2023, 0, 36.6914, 33.8276),
  (34, 'İstanbul', 1, 15655924, 2023, 1, 41.1488, 28.8471),
  (35, 'İzmir', 2, 4479525, 2023, 1, 38.4837, 27.3122),
  (36, 'Kars', 6, 278335, 2023, 0, 40.4739, 43.066),
  (37, 'Kastamonu', 5, 388990, 2023, 0, 41.4908, 33.6694),
  (38, 'Kayseri', 3, 1445683, 2023, 0, 38.6789, 35.8565),
  (39, 'Kırklareli', 1, 377156, 2023, 0, 41.6817, 27.4443),
  (40, 'Kırşehir', 3, 247179, 2023, 0, 39.3156, 34.1685),
  (41, 'Kocaeli', 1, 2102907, 2023, 0, 40.8586, 29.8952),
  (42, 'Konya', 3, 2320241, 2023, 0, 38.0382, 32.6399),
  (43, 'Kütahya', 2, 575674, 2023, 0, 39.2726, 29.5879),
  (44, 'Malatya', 6, 742725, 2023, 0, 38.5124, 38.1164),
  (45, 'Manisa', 2, 1475716, 2023, 0, 38.7651, 28.1478),
  (46, 'Kahramanmaraş', 4, 1116618, 2023, 0, 37.9208, 36.9857),
  (47, 'Mardin', 7, 888874, 2023, 0, 37.3662, 40.8988),
  (48, 'Muğla', 2, 1066736, 2023, 0, 37.027, 28.4685),
  (49, 'Muş', 6, 399879, 2023, 0, 39.0138, 41.8823),
  (50, 'Nevşehir', 3, 315994, 2023, 0, 38.8116, 34.6911),
  (51, 'Niğde', 3, 377080, 2023, 0, 37.9538, 34.7369),
  (52, 'Ordu', 5, 775800, 2023, 0, 40.7875, 37.5366),
  (53, 'Rize', 5, 350506, 2023, 0, 40.9323, 40.8696),
  (54, 'Sakarya', 1, 1098115, 2023, 0, 40.7414, 30.5404),
  (55, 'Samsun', 5, 1377546, 2023, 0, 41.2128, 36.0177),
  (56, 'Siirt', 7, 347412, 2023, 0, 37.9481, 42.1852),
  (57, 'Sinop', 5, 229716, 2023, 0, 41.6233, 34.8835),
  (58, 'Sivas', 3, 650401, 2023, 0, 39.5679, 37.3162),
  (59, 'Tekirdağ', 1, 1167059, 2023, 0, 41.1119, 27.4454),
  (60, 'Tokat', 5, 606934, 2023, 0, 40.3656, 36.6068),
  (61, 'Trabzon', 5, 824352, 2023, 0, 40.7973, 39.8185),
  (62, 'Tunceli', 6, 89317, 2023, 0, 39.1886, 39.5117),
  (63, 'Şanlıurfa', 7, 2213964, 2023, 0, 37.2504, 39.1035),
  (64, 'Uşak', 2, 377001, 2023, 0, 38.5347, 29.3603),
  (65, 'Van', 6, 1127612, 2023, 0, 38.4758, 43.6379),
  (66, 'Yozgat', 3, 420699, 2023, 0, 39.6628, 35.2507),
  (67, 'Zonguldak', 5, 591492, 2023, 0, 41.2521, 31.8412),
  (68, 'Aksaray', 3, 438504, 2023, 0, 38.3711, 33.8416),
  (69, 'Bayburt', 5, 86047, 2023, 0, 40.2369, 40.2315),
  (70, 'Karaman', 3, 263960, 2023, 0, 37.043, 33.1932),
  (71, 'Kırıkkale', 3, 285744, 2023, 0, 39.7794, 33.6983),
  (72, 'Batman', 7, 647205, 2023, 0, 38.001, 41.4081),
  (73, 'Şırnak', 7, 570745, 2023, 0, 37.5069, 42.6157),
  (74, 'Bartın', 5, 207238, 2023, 0, 41.5487, 32.4691),
  (75, 'Ardahan', 6, 92819, 2023, 0, 41.1162, 42.7621),
  (76, 'Iğdır', 6, 209738, 2023, 0, 39.9038, 43.9642),
  (77, 'Yalova', 1, 304780, 2023, 0, 40.5868, 29.1236),
  (78, 'Karabük', 5, 255242, 2023, 0, 41.1661, 32.6327),
  (79, 'Kilis', 7, 155179, 2023, 0, 36.8071, 37.1447),
  (80, 'Osmaniye', 4, 557666, 2023, 0, 37.2653, 36.2452),
  (81, 'Düzce', 5, 409865, 2023, 0, 40.8943, 31.2679);
INSERT INTO `karar_sorulari` (`kod`, `sira`, `baslik`, `soru_metni`, `sayfa`) VALUES
  ('ORTAK', 0, 'Ortak varsayımlar', 'Tüm karar sorularında kullanılan genel piyasa ve model varsayımları.', NULL),
  ('S1', 1, 'Reklam Bütçesi', 'İstanbul, Ankara ve İzmir gibi büyükşehirler ile yükselişteki Anadolu illerine reklam bütçesi hangi oranlarda dağıtılmalı?', 'butce'),
  ('S2', 2, 'Kampanya & Ödeme', 'Efsane Kasım, Ramazan ve sezon geçişlerindeki alışveriş sıklığına göre kampanya takvimi ve ödeme seçenekleri (taksit, alışveriş kredisi, dijital cüzdan) nasıl düzenlenmeli?', 'kampanya'),
  ('S3', 3, 'Lojistik & Gel-Al', 'Teslimat sürelerinin uzadığı ve kargo maliyetlerinin arttığı bölgeler hangileri? Trendyol Express ve Gel-Al noktaları hangi illerde yaygınlaştırılmalı?', 'lojistik'),
  ('S4', 4, 'Satıcı & Komisyon', 'Üretim potansiyeli yüksek olmasına rağmen platformdaki satıcı sayısı düşük kalan Anadolu illeri hangileri? Hangi bölgelerde komisyon indirimi ve teşvik uygulanmalı?', 'satici'),
  ('S5', 5, 'Kategori & Stok', 'Türkiye pazarında talebi ve kârlılığı en yüksek kategoriler hangileri? Önümüzdeki dönemde hangi ürün gruplarının stoğuna ağırlık verilmeli?', 'kategori');
INSERT INTO `kaynaklar` (`id`, `kod`, `ad`, `url`, `kullanim`) VALUES
  (1, 'etbis_2025', 'T.C. Ticaret Bakanlığı - Türkiye\'de E-Ticaretin Görünümü Raporu 2025 (ETBİS)', 'https://ticaret.gov.tr/duyurular/turkiyede-e-ticaretin-gorunumu-raporu-yayinlandi-12-05-2026', 'Hacim, işlem, il payları, sektörler, ödeme yöntemleri, kargo'),
  (2, 'ticaret_haber_2025', 'T.C. Ticaret Bakanlığı - Türkiye\'de e-ticaret hacmi 2025\'te 4,6 trilyon liraya ulaştı', 'https://ticaret.gov.tr/haberler/turkiyede-e-ticaret-hacmi-2025te-4-6-trilyon-liraya-ulasti', 'Genel göstergeler'),
  (3, 'bkm_faaliyet_2025', 'BKM 2025 Faaliyet Raporu', 'https://bkm.com.tr/wp-content/uploads/2026/03/BKM-2025-Faaliyet-Raporu-1.pdf', 'Kartlı ödeme, internet ödemeleri, kart türleri'),
  (4, 'bkm_kartmetre', 'BKM Kartmetre Endeksleri', 'https://bkm.com.tr/wp-content/uploads/2025/11/Kartmetre-verileri-indir-Eylul.pdf', 'Aylık kartlı ödeme endeksi'),
  (5, 'bkm_aralik_2025', 'BKM Aralık 2025 Bülteni (Dünya Gazetesi)', 'https://www.dunya.com/ekonomi/bkm-acikladi-aralikta-kartli-odemeler-25-trilyon-lirayi-asti-haberi-812030', 'Aralık 2025 internet ödemeleri'),
  (6, 'tuik_adnks_2023', 'TÜİK ADNKS 2023 il nüfusları', 'https://en.wikipedia.org/wiki/Provinces_of_Turkey_by_population', 'İl nüfusları'),
  (7, 'ihracat_ekim_2025', 'T.C. Ticaret Bakanlığı - Faaliyet İllerine Göre İhracat (Ekim 2025)', 'https://ticaret.gov.tr/data/6925557a13b878379085cadf/FAALİYET%20İLLERİNE%20GÖRE%20İHRACAT-%20EKİM%202025%20(1).pdf', 'Üretim potansiyeli göstergesi'),
  (8, 'trendyol_etki_2025', 'Trendyol 2025 Sosyoekonomik Etki Raporu (DHA)', 'https://www.dha.com.tr/ekonomi/trendyol-2025-sosyoekonomik-etki-raporu-yayimlandi-2906547', 'Satıcı sayısı, bölgesel satıcı dağılımı'),
  (9, 'trendyol_gelal_2026', 'Trendyol Gel-Al 81 ilde 10 bin nokta (DHA, Nisan 2026)', 'https://www.dha.com.tr/kurumsal/trendyol-gel-al-noktalarini-81-ilde-10-bin-noktaya-ulastirdigini-duyurdu-2863350', 'Gel-Al ve akıllı dolap sayıları'),
  (10, 'karar_il_satis_2025', 'Trendyol 2025 ilk yarı il bazlı satış dağılımı (Karar)', 'https://www.karar.com/ekonomi-haberleri/e-ticaret-patlamasi-hangi-sehirde-en-cok-hangi-urunler-satildi-1978204', 'Bölgesel ürün tercihleri'),
  (11, 'dunya_eticaret_haritasi', 'Dünya Gazetesi - Türkiye\'nin e-ticaret haritası', 'https://www.dunya.com/ekonomi/turkiyenin-e-ticaret-haritasi-aciklandi-kadin-ve-erkek-tercihleri-bambaska-haberi-824986', 'Cinsiyet ve kategori tercihleri'),
  (12, 'tr_geojson', 'Türkiye il sınırları GeoJSON (cihadturhan/tr-geojson)', 'https://github.com/cihadturhan/tr-geojson', 'Harita'),
  (13, 'tcmb_anket_2026', 'TCMB Piyasa Katılımcıları Anketi, Aralık 2026 (Borsagündem)', 'https://www.borsagundem.com.tr/tcmb-anketinde-yil-sonu-enflasyon-beklentisi-geriledi-2027-faiz-ve-dolar-tahmini-yukseldi', 'Senaryo analizi: 2026 sonu TÜFE %29,93, 12 ay sonrası TÜFE %24,11 beklentisi');
INSERT INTO `veri_setleri` (`id`, `kod`, `ad`, `tablo_adi`, `aciklama`) VALUES
  (1, 'il_cografya', 'İller, bölgeler ve nüfus', 'iller', '81 il, 7 coğrafi bölge, TÜİK ADNKS 2023 nüfusu, il merkez koordinatları'),
  (2, 'yillik_hacim', 'Yıllık e-ticaret hacmi', 'yillik_eticaret', '2019-2025 genel e-ticaret hacmi ve resmi büyüme oranları'),
  (3, 'il_talep', 'İl bazında e-ticaret talebi', 'il_eticaret', 'Alıcı illere göre hacim payı (9 il resmi, diğerleri tahmin) ve büyüme tahmini'),
  (4, 'bolge_tercih', 'Bölgelerin kategori tercihleri', 'bolge_kategori_tercihleri', 'Bölgede en çok satan ürün ve ilişkili kategori'),
  (5, 'aylik_talep', 'Aylık talep endeksi', 'aylik_talep_endeksi', 'BKM reel kartlı ödeme endeksi ve e-ticaretin aylık ticaret payı'),
  (6, 'odeme', 'Ödeme yöntemi payları', 'odeme_yontemi_paylari', 'Ödeme yöntemlerinin e-ticaret hacmindeki payı'),
  (7, 'kampanya', 'Kampanya ve özel dönemler', 'kampanya_donemleri', 'Efsane Kasım, Ramazan, bayramlar ve sezon geçişleri'),
  (8, 'il_lojistik', 'İl bazında lojistik', 'il_lojistik', 'Teslim süresi ve kargo maliyet endeksi (Türkiye ortalaması 42,2 saat resmi; il kırılımı tahmin)'),
  (9, 'teslimat_noktasi', 'Teslimat noktaları', 'il_teslimat_noktalari', 'Gel-Al noktası ve akıllı dolapların il dağılımı (toplamlar resmi, il kırılımı tahmin)'),
  (10, 'il_satici', 'Satıcı ve üretim', 'il_satici_uretim', 'Satıcı sayısı (bölge payları resmi) ve faaliyet illerine göre ihracat'),
  (11, 'kategori', 'Kategoriler', 'kategoriler', 'Kategori hacmi, iade, komisyon ve büyüme'),
  (12, 'kategori_sezon', 'Kategori sezon katsayıları', 'kategori_sezon', 'Her kategorinin aylık talep katsayısı (1,00 = yıllık ortalama)'),
  (13, 'senaryo_modeli', 'Senaryo modeli', 'model_varsayimlari', 'Karar barı kaydırıcıları, piyasa senaryoları ve model sabitleri');
INSERT INTO `veri_seti_kaynaklari` (`veri_seti_id`, `kaynak_id`) VALUES
  (1, 6),
  (1, 12),
  (2, 1),
  (2, 2),
  (3, 1),
  (3, 6),
  (4, 10),
  (5, 4),
  (5, 1),
  (6, 1),
  (6, 3),
  (7, 1),
  (7, 4),
  (7, 5),
  (8, 1),
  (9, 9),
  (10, 8),
  (10, 7),
  (10, 1),
  (11, 1),
  (11, 11),
  (12, 4),
  (13, 13),
  (13, 1);
INSERT INTO `karar_sorusu_veri_setleri` (`soru_kodu`, `veri_seti_id`) VALUES
  ('ORTAK', 1),
  ('ORTAK', 2),
  ('S1', 2),
  ('S1', 3),
  ('S1', 4),
  ('S5', 4),
  ('S2', 5),
  ('S2', 6),
  ('S2', 7),
  ('S3', 8),
  ('S3', 9),
  ('S4', 10),
  ('S5', 11),
  ('S2', 12),
  ('S5', 12),
  ('ORTAK', 13),
  ('S1', 13),
  ('S2', 13),
  ('S3', 13),
  ('S4', 13),
  ('S5', 13);

-- C. Pazar ve talep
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
INSERT INTO `odeme_yontemleri` (`id`, `kod`, `ad`) VALUES
  (1, 'kart', 'Kredi / banka kartı'),
  (2, 'havale_eft', 'Havale / EFT'),
  (3, 'kapida', 'Kapıda ödeme'),
  (4, 'diger', 'Diğer (cüzdan, BNPL vb.)');
INSERT INTO `odeme_yontemi_paylari` (`odeme_yontemi_id`, `yil`, `pay`) VALUES
  (1, 2025, 62.5),
  (2, 2025, 29.2),
  (3, 2025, 3.5),
  (4, 2025, 4.8);
INSERT INTO `kampanya_turleri` (`kod`, `ad`) VALUES
  ('kampanya', 'Kampanya'),
  ('bayram', 'Bayram'),
  ('ozel_gun', 'Özel gün'),
  ('sezon', 'Sezon');
INSERT INTO `kampanya_donemleri` (`ad`, `tur_kodu`, `baslangic`, `bitis`, `aciklama`) VALUES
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

-- D. İl göstergeleri
INSERT INTO `il_eticaret` (`plaka`, `yil`, `pazar_payi`, `buyume_orani`, `veri_turu`) VALUES
  (1, 2025, 2, 62.6, 'resmi'),
  (2, 2025, 0.347018, 65.4, 'tahmin'),
  (3, 2025, 0.729341, 58.3, 'tahmin'),
  (4, 2025, 0.270691, 66.9, 'tahmin'),
  (5, 2025, 0.269661, 61.9, 'tahmin'),
  (6, 2025, 10, 51, 'resmi'),
  (7, 2025, 4, 50.3, 'resmi'),
  (8, 2025, 0.136889, 61.2, 'tahmin'),
  (9, 2025, 1.127682, 58.2, 'tahmin'),
  (10, 2025, 1.292417, 58.2, 'tahmin'),
  (11, 2025, 0.231442, 57.3, 'tahmin'),
  (12, 2025, 0.151249, 65.7, 'tahmin'),
  (13, 2025, 0.190479, 70.6, 'tahmin'),
  (14, 2025, 0.257955, 64.1, 'tahmin'),
  (15, 2025, 0.232601, 60.3, 'tahmin'),
  (16, 2025, 4, 55, 'resmi'),
  (17, 2025, 0.578965, 54.9, 'tahmin'),
  (18, 2025, 0.181348, 61.9, 'tahmin'),
  (19, 2025, 0.419628, 61.1, 'tahmin'),
  (20, 2025, 1.028068, 59.5, 'tahmin'),
  (21, 2025, 1.04289, 68.4, 'tahmin'),
  (22, 2025, 0.426144, 56.3, 'tahmin'),
  (23, 2025, 0.320024, 67.1, 'tahmin'),
  (24, 2025, 0.128875, 65.4, 'tahmin'),
  (25, 2025, 0.397107, 66.6, 'tahmin'),
  (26, 2025, 0.807828, 61, 'tahmin'),
  (27, 2025, 1.241358, 65, 'tahmin'),
  (28, 2025, 0.366702, 60.2, 'tahmin'),
  (29, 2025, 0.117973, 61.7, 'tahmin'),
  (30, 2025, 0.152292, 70.6, 'tahmin'),
  (31, 2025, 1.294942, 62, 'tahmin'),
  (32, 2025, 0.377068, 59.3, 'tahmin'),
  (33, 2025, 2, 57.6, 'resmi'),
  (34, 2025, 31, 41.1, 'resmi'),
  (35, 2025, 7, 50.7, 'resmi'),
  (36, 2025, 0.147373, 70.5, 'tahmin'),
  (37, 2025, 0.308944, 64.7, 'tahmin'),
  (38, 2025, 1.27577, 60.9, 'tahmin'),
  (39, 2025, 0.382753, 57, 'tahmin'),
  (40, 2025, 0.218128, 61.6, 'tahmin'),
  (41, 2025, 3, 52.7, 'resmi'),
  (42, 2025, 2, 61, 'resmi'),
  (43, 2025, 0.558816, 56.2, 'tahmin'),
  (44, 2025, 0.393259, 68.8, 'tahmin'),
  (45, 2025, 1.432501, 59.7, 'tahmin'),
  (46, 2025, 0.936112, 59.3, 'tahmin'),
  (47, 2025, 0.509862, 68.1, 'tahmin'),
  (48, 2025, 1.035497, 55.8, 'tahmin'),
  (49, 2025, 0.211728, 65.3, 'tahmin'),
  (50, 2025, 0.278855, 59.9, 'tahmin'),
  (51, 2025, 0.332761, 58.7, 'tahmin'),
  (52, 2025, 0.616157, 64.1, 'tahmin'),
  (53, 2025, 0.27838, 62.5, 'tahmin'),
  (54, 2025, 1.11441, 54.8, 'tahmin'),
  (55, 2025, 1.094077, 64.5, 'tahmin'),
  (56, 2025, 0.199277, 67.9, 'tahmin'),
  (57, 2025, 0.182445, 60.5, 'tahmin'),
  (58, 2025, 0.573959, 59.9, 'tahmin'),
  (59, 2025, 1.184377, 53.4, 'tahmin'),
  (60, 2025, 0.48204, 60.2, 'tahmin'),
  (61, 2025, 0.654718, 59.7, 'tahmin'),
  (62, 2025, 0.047292, 69.5, 'tahmin'),
  (63, 2025, 1.26994, 65.1, 'tahmin'),
  (64, 2025, 0.365961, 55.4, 'tahmin'),
  (65, 2025, 0.597049, 65.1, 'tahmin'),
  (66, 2025, 0.371254, 61.7, 'tahmin'),
  (67, 2025, 0.469776, 60.6, 'tahmin'),
  (68, 2025, 0.386966, 60.4, 'tahmin'),
  (69, 2025, 0.06834, 61.2, 'tahmin'),
  (70, 2025, 0.232936, 60.3, 'tahmin'),
  (71, 2025, 0.25216, 61.1, 'tahmin'),
  (72, 2025, 0.37124, 66.1, 'tahmin'),
  (73, 2025, 0.327382, 65.2, 'tahmin'),
  (74, 2025, 0.164593, 60.3, 'tahmin'),
  (75, 2025, 0.049146, 68.2, 'tahmin'),
  (76, 2025, 0.111052, 65.5, 'tahmin'),
  (77, 2025, 0.309303, 56.5, 'tahmin'),
  (78, 2025, 0.202719, 60.3, 'tahmin'),
  (79, 2025, 0.089011, 65.3, 'tahmin'),
  (80, 2025, 0.467517, 62, 'tahmin'),
  (81, 2025, 0.325524, 61.8, 'tahmin');
INSERT INTO `il_lojistik` (`plaka`, `yil`, `ort_teslim_saat`, `kargo_maliyet_endeksi`, `istanbul_mesafe_km`, `veri_turu`) VALUES
  (1, 2025, 52.5, 157.6, 888, 'tahmin'),
  (2, 2025, 58.7, 176.5, 1118, 'tahmin'),
  (3, 2025, 40.2, 126.9, 401, 'tahmin'),
  (4, 2025, 68.5, 209.2, 1541, 'tahmin'),
  (5, 2025, 49.1, 151, 725, 'tahmin'),
  (6, 2025, 41.6, 128.8, 441, 'tahmin'),
  (7, 2025, 46.4, 147.7, 645, 'tahmin'),
  (8, 2025, 61.1, 197.7, 1357, 'tahmin'),
  (9, 2025, 44.4, 132.7, 480, 'tahmin'),
  (10, 2025, 36.9, 114.8, 230, 'tahmin'),
  (11, 2025, 37.7, 112.2, 197, 'tahmin'),
  (12, 2025, 62.1, 191.7, 1295, 'tahmin'),
  (13, 2025, 65.9, 204.8, 1489, 'tahmin'),
  (14, 2025, 39.4, 122.2, 306, 'tahmin'),
  (15, 2025, 43.8, 134.7, 535, 'tahmin'),
  (16, 2025, 36.1, 114, 145, 'tahmin'),
  (17, 2025, 40, 116.3, 268, 'tahmin'),
  (18, 2025, 42.7, 136.5, 485, 'tahmin'),
  (19, 2025, 47.3, 141.3, 617, 'tahmin'),
  (20, 2025, 42.1, 134, 477, 'tahmin'),
  (21, 2025, 64.6, 188.2, 1299, 'tahmin'),
  (22, 2025, 39.6, 115.3, 235, 'tahmin'),
  (23, 2025, 60, 182.8, 1178, 'tahmin'),
  (24, 2025, 58.6, 176.5, 1126, 'tahmin'),
  (25, 2025, 65.5, 191.7, 1349, 'tahmin'),
  (26, 2025, 39, 119.3, 320, 'tahmin'),
  (27, 2025, 58.3, 173.3, 1075, 'tahmin'),
  (28, 2025, 55.3, 173.5, 1027, 'tahmin'),
  (29, 2025, 54.9, 175.1, 1118, 'tahmin'),
  (30, 2025, 71.9, 221.1, 1718, 'tahmin'),
  (31, 2025, 55, 171.2, 1035, 'tahmin'),
  (32, 2025, 44.2, 136.6, 502, 'tahmin'),
  (33, 2025, 48.1, 155.2, 821, 'tahmin'),
  (34, 2025, 33.5, 100, 0, 'tahmin'),
  (35, 2025, 42.4, 129, 405, 'tahmin'),
  (36, 2025, 66.5, 198.5, 1497, 'tahmin'),
  (37, 2025, 44.4, 134.2, 506, 'tahmin'),
  (38, 2025, 50.8, 157.5, 822, 'tahmin'),
  (39, 2025, 35.6, 111.3, 164, 'tahmin'),
  (40, 2025, 45.5, 144.1, 619, 'tahmin'),
  (41, 2025, 36.6, 110.2, 117, 'tahmin'),
  (42, 2025, 46.1, 140.8, 593, 'tahmin'),
  (43, 2025, 40, 116.5, 272, 'tahmin'),
  (44, 2025, 57.4, 170.4, 1054, 'tahmin'),
  (45, 2025, 40.8, 122.7, 340, 'tahmin'),
  (46, 2025, 54, 169.4, 980, 'tahmin'),
  (47, 2025, 67.1, 200.2, 1398, 'tahmin'),
  (48, 2025, 45.1, 140, 574, 'tahmin'),
  (49, 2025, 66, 197.3, 1416, 'tahmin'),
  (50, 2025, 48.7, 150.5, 702, 'tahmin'),
  (51, 2025, 47.1, 151.2, 771, 'tahmin'),
  (52, 2025, 50.2, 163.9, 913, 'tahmin'),
  (53, 2025, 59.2, 180.6, 1260, 'tahmin'),
  (54, 2025, 37.1, 116.8, 187, 'tahmin'),
  (55, 2025, 49.6, 155.6, 750, 'tahmin'),
  (56, 2025, 69.1, 206, 1495, 'tahmin'),
  (57, 2025, 46, 142.3, 633, 'tahmin'),
  (58, 2025, 50.9, 160, 923, 'tahmin'),
  (59, 2025, 35.7, 109.7, 147, 'tahmin'),
  (60, 2025, 51.1, 157.5, 824, 'tahmin'),
  (61, 2025, 56.5, 173.4, 1152, 'tahmin'),
  (62, 2025, 59.6, 180.4, 1164, 'tahmin'),
  (63, 2025, 62.4, 188.9, 1229, 'tahmin'),
  (64, 2025, 39.6, 128.9, 367, 'tahmin'),
  (65, 2025, 70, 209.8, 1620, 'tahmin'),
  (66, 2025, 48.2, 144.3, 708, 'tahmin'),
  (67, 2025, 40.4, 120.2, 313, 'tahmin'),
  (68, 2025, 46.5, 146.3, 658, 'tahmin'),
  (69, 2025, 58, 183.5, 1206, 'tahmin'),
  (70, 2025, 46.5, 149.8, 738, 'tahmin'),
  (71, 2025, 45, 135.7, 547, 'tahmin'),
  (72, 2025, 67.2, 196.5, 1414, 'tahmin'),
  (73, 2025, 70, 203.4, 1562, 'tahmin'),
  (74, 2025, 40.9, 126.8, 382, 'tahmin'),
  (75, 2025, 67.3, 198.8, 1455, 'tahmin'),
  (76, 2025, 68.7, 208.2, 1604, 'tahmin'),
  (77, 2025, 34.6, 108.6, 83, 'tahmin'),
  (78, 2025, 42.8, 127.1, 396, 'tahmin'),
  (79, 2025, 58.8, 171.1, 1080, 'tahmin'),
  (80, 2025, 54.1, 164.5, 962, 'tahmin'),
  (81, 2025, 38.3, 115.5, 256, 'tahmin');
INSERT INTO `teslimat_nokta_turleri` (`id`, `kod`, `ad`, `aciklama`) VALUES
  (1, 'gelal', 'Gel-Al noktası', 'Siparişin anlaşmalı işletmeden teslim alındığı nokta (81 il, 10.000 nokta)'),
  (2, 'akilli_dolap', 'Akıllı teslimat dolabı', 'Şifreyle açılan teslimat dolabı (26 il, 1.800 dolap)');
INSERT INTO `il_teslimat_noktalari` (`plaka`, `nokta_turu_id`, `adet`, `veri_turu`) VALUES
  (1, 1, 202, 'tahmin'),
  (2, 1, 61, 'tahmin'),
  (3, 1, 97, 'tahmin'),
  (4, 1, 53, 'tahmin'),
  (5, 1, 53, 'tahmin'),
  (6, 1, 734, 'tahmin'),
  (7, 1, 348, 'tahmin'),
  (8, 1, 39, 'tahmin'),
  (9, 1, 132, 'tahmin'),
  (10, 1, 146, 'tahmin'),
  (11, 1, 49, 'tahmin'),
  (12, 1, 40, 'tahmin'),
  (13, 1, 45, 'tahmin'),
  (14, 1, 52, 'tahmin'),
  (15, 1, 49, 'tahmin'),
  (16, 1, 348, 'tahmin'),
  (17, 1, 84, 'tahmin'),
  (18, 1, 44, 'tahmin'),
  (19, 1, 68, 'tahmin'),
  (20, 1, 123, 'tahmin'),
  (21, 1, 125, 'tahmin'),
  (22, 1, 69, 'tahmin'),
  (23, 1, 59, 'tahmin'),
  (24, 1, 38, 'tahmin'),
  (25, 1, 66, 'tahmin'),
  (26, 1, 104, 'tahmin'),
  (27, 1, 141, 'tahmin'),
  (28, 1, 63, 'tahmin'),
  (29, 1, 37, 'tahmin'),
  (30, 1, 41, 'tahmin'),
  (31, 1, 146, 'tahmin'),
  (32, 1, 64, 'tahmin'),
  (33, 1, 202, 'tahmin'),
  (34, 1, 1888, 'tahmin'),
  (35, 1, 548, 'tahmin'),
  (36, 1, 40, 'tahmin'),
  (37, 1, 57, 'tahmin'),
  (38, 1, 144, 'tahmin'),
  (39, 1, 65, 'tahmin'),
  (40, 1, 48, 'tahmin'),
  (41, 1, 277, 'tahmin'),
  (42, 1, 202, 'tahmin'),
  (43, 1, 82, 'tahmin'),
  (44, 1, 66, 'tahmin'),
  (45, 1, 157, 'tahmin'),
  (46, 1, 116, 'tahmin'),
  (47, 1, 77, 'tahmin'),
  (48, 1, 124, 'tahmin'),
  (49, 1, 47, 'tahmin'),
  (50, 1, 54, 'tahmin'),
  (51, 1, 60, 'tahmin'),
  (52, 1, 87, 'tahmin'),
  (53, 1, 54, 'tahmin'),
  (54, 1, 131, 'tahmin'),
  (55, 1, 129, 'tahmin'),
  (56, 1, 46, 'tahmin'),
  (57, 1, 44, 'tahmin'),
  (58, 1, 83, 'tahmin'),
  (59, 1, 137, 'tahmin'),
  (60, 1, 74, 'tahmin'),
  (61, 1, 91, 'tahmin'),
  (62, 1, 28, 'tahmin'),
  (63, 1, 144, 'tahmin'),
  (64, 1, 63, 'tahmin'),
  (65, 1, 85, 'tahmin'),
  (66, 1, 64, 'tahmin'),
  (67, 1, 73, 'tahmin'),
  (68, 1, 65, 'tahmin'),
  (69, 1, 31, 'tahmin'),
  (70, 1, 49, 'tahmin'),
  (71, 1, 51, 'tahmin'),
  (72, 1, 64, 'tahmin'),
  (73, 1, 59, 'tahmin'),
  (74, 1, 42, 'tahmin'),
  (75, 1, 28, 'tahmin'),
  (76, 1, 36, 'tahmin'),
  (77, 1, 57, 'tahmin'),
  (78, 1, 46, 'tahmin'),
  (79, 1, 33, 'tahmin'),
  (80, 1, 73, 'tahmin'),
  (81, 1, 59, 'tahmin'),
  (1, 2, 48, 'tahmin'),
  (3, 2, 20, 'tahmin'),
  (6, 2, 206, 'tahmin'),
  (7, 2, 90, 'tahmin'),
  (9, 2, 29, 'tahmin'),
  (10, 2, 33, 'tahmin'),
  (16, 2, 90, 'tahmin'),
  (20, 2, 27, 'tahmin'),
  (21, 2, 27, 'tahmin'),
  (26, 2, 21, 'tahmin'),
  (27, 2, 32, 'tahmin'),
  (31, 2, 33, 'tahmin'),
  (33, 2, 48, 'tahmin'),
  (34, 2, 571, 'tahmin'),
  (35, 2, 150, 'tahmin'),
  (38, 2, 32, 'tahmin'),
  (41, 2, 70, 'tahmin'),
  (42, 2, 48, 'tahmin'),
  (45, 2, 36, 'tahmin'),
  (46, 2, 25, 'tahmin'),
  (48, 2, 27, 'tahmin'),
  (54, 2, 29, 'tahmin'),
  (55, 2, 28, 'tahmin'),
  (59, 2, 30, 'tahmin'),
  (61, 2, 18, 'tahmin'),
  (63, 2, 32, 'tahmin');
INSERT INTO `il_satici_uretim` (`plaka`, `yil`, `satici_sayisi`, `ihracat_milyon_usd`, `ihracat_veri_turu`) VALUES
  (1, 2025, 5172, 402, 'resmi'),
  (2, 2025, 1005, 66.4, 'tahmin'),
  (3, 2025, 1852, 123.6, 'tahmin'),
  (4, 2025, 425, 21, 'tahmin'),
  (5, 2025, 483, 37.2, 'tahmin'),
  (6, 2025, 19617, 1107, 'resmi'),
  (7, 2025, 5118, 332.8, 'tahmin'),
  (8, 2025, 245, 18.9, 'tahmin'),
  (9, 2025, 2863, 191.2, 'tahmin'),
  (10, 2025, 3417, 227, 'tahmin'),
  (11, 2025, 612, 40.7, 'tahmin'),
  (12, 2025, 237, 11.8, 'tahmin'),
  (13, 2025, 299, 14.8, 'tahmin'),
  (14, 2025, 462, 35.6, 'tahmin'),
  (15, 2025, 527, 34.2, 'tahmin'),
  (16, 2025, 11213, 1821, 'resmi'),
  (17, 2025, 1531, 101.7, 'tahmin'),
  (18, 2025, 434, 25.4, 'tahmin'),
  (19, 2025, 752, 484, 'resmi'),
  (20, 2025, 2610, 412, 'resmi'),
  (21, 2025, 3020, 199.5, 'tahmin'),
  (22, 2025, 1127, 74.9, 'tahmin'),
  (23, 2025, 502, 24.9, 'tahmin'),
  (24, 2025, 202, 10, 'tahmin'),
  (25, 2025, 623, 30.9, 'tahmin'),
  (26, 2025, 1934, 444, 'resmi'),
  (27, 2025, 5032, 892, 'resmi'),
  (28, 2025, 657, 50.7, 'tahmin'),
  (29, 2025, 211, 16.3, 'tahmin'),
  (30, 2025, 239, 11.8, 'tahmin'),
  (31, 2025, 2932, 438, 'resmi'),
  (32, 2025, 854, 55.5, 'tahmin'),
  (33, 2025, 3680, 819, 'resmi'),
  (34, 2025, 92421, 4859, 'resmi'),
  (35, 2025, 16561, 1929, 'resmi'),
  (36, 2025, 231, 11.5, 'tahmin'),
  (37, 2025, 554, 42.7, 'tahmin'),
  (38, 2025, 4276, 178.4, 'tahmin'),
  (39, 2025, 1012, 67.2, 'tahmin'),
  (40, 2025, 522, 30.5, 'tahmin'),
  (41, 2025, 6771, 3019, 'resmi'),
  (42, 2025, 4902, 286.4, 'tahmin'),
  (43, 2025, 1419, 94.7, 'tahmin'),
  (44, 2025, 617, 30.6, 'tahmin'),
  (45, 2025, 3637, 688, 'resmi'),
  (46, 2025, 2120, 137.8, 'tahmin'),
  (47, 2025, 1476, 97.5, 'tahmin'),
  (48, 2025, 2629, 175.5, 'tahmin'),
  (49, 2025, 332, 16.5, 'tahmin'),
  (50, 2025, 668, 39, 'tahmin'),
  (51, 2025, 797, 46.5, 'tahmin'),
  (52, 2025, 1105, 85.1, 'tahmin'),
  (53, 2025, 499, 38.5, 'tahmin'),
  (54, 2025, 2947, 1013, 'resmi'),
  (55, 2025, 1961, 151.1, 'tahmin'),
  (56, 2025, 577, 38.1, 'tahmin'),
  (57, 2025, 327, 25.2, 'tahmin'),
  (58, 2025, 1374, 80.3, 'tahmin'),
  (59, 2025, 3132, 1101, 'resmi'),
  (60, 2025, 864, 66.6, 'tahmin'),
  (61, 2025, 1174, 90.4, 'tahmin'),
  (62, 2025, 74, 3.7, 'tahmin'),
  (63, 2025, 3677, 242.9, 'tahmin'),
  (64, 2025, 929, 62, 'tahmin'),
  (65, 2025, 936, 46.4, 'tahmin'),
  (66, 2025, 889, 51.9, 'tahmin'),
  (67, 2025, 842, 64.9, 'tahmin'),
  (68, 2025, 926, 54.1, 'tahmin'),
  (69, 2025, 122, 9.4, 'tahmin'),
  (70, 2025, 558, 32.6, 'tahmin'),
  (71, 2025, 604, 35.3, 'tahmin'),
  (72, 2025, 1075, 71, 'tahmin'),
  (73, 2025, 948, 62.6, 'tahmin'),
  (74, 2025, 295, 22.7, 'tahmin'),
  (75, 2025, 77, 3.8, 'tahmin'),
  (76, 2025, 174, 8.6, 'tahmin'),
  (77, 2025, 818, 54.3, 'tahmin'),
  (78, 2025, 363, 28, 'tahmin'),
  (79, 2025, 258, 17, 'tahmin'),
  (80, 2025, 1059, 68.8, 'tahmin'),
  (81, 2025, 584, 45, 'tahmin');

-- E. Kategori
INSERT INTO `kategoriler` (`id`, `ad`, `hacim_milyar_tl`, `hacim_veri_turu`, `iade_orani`, `iade_veri_turu`, `komisyon_orani`, `buyume_orani`, `eticaret_payi`) VALUES
  (1, 'Giyim, Ayakkabı & Aksesuar', 428.7, 'resmi', 21.6, 'resmi', 21, 46, 25.4),
  (2, 'Elektronik', 304.34, 'resmi', 12, 'resmi', 8, 44, 38.6),
  (3, 'Kozmetik & Kişisel Bakım', 118, 'tahmin', 6.5, 'tahmin', 16.5, 63, NULL),
  (4, 'Ev & Yaşam / Mobilya', 176, 'tahmin', 9, 'tahmin', 17, 57, NULL),
  (5, 'Beyaz Eşya', 142, 'tahmin', 7.2, 'resmi', 9.5, 41, 35.3),
  (6, 'Spor & Outdoor', 68, 'tahmin', 11.4, 'resmi', 18, 55, 35.7),
  (7, 'Süpermarket & Gıda', 210, 'tahmin', 3, 'tahmin', 9, 56, 5),
  (8, 'Anne & Bebek', 46, 'tahmin', 8, 'tahmin', 15, 50, NULL);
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
INSERT INTO `bolge_kategori_tercihleri` (`bolge_id`, `kategori_id`, `sira`, `en_cok_satan_urun`, `donem`) VALUES
  (1, 1, 1, 'Elbise', '2025 ilk yarı'),
  (2, 1, 1, 'Elbise', '2025 ilk yarı'),
  (3, 2, 1, 'Telefon kılıfı', '2025 ilk yarı'),
  (4, 3, 1, 'Parfüm', '2025 ilk yarı'),
  (5, 1, 1, 'Çorap', '2025 ilk yarı'),
  (6, 2, 1, 'Telefon kılıfı', '2025 ilk yarı'),
  (7, 3, 1, 'Parfüm', '2025 ilk yarı');

-- F. Senaryo
INSERT INTO `piyasa_senaryolari` (`kod`, `ad`, `sira`, `reel_buyume`, `talep_carpani`, `lojistik_iyilesme`, `satici_buyume`, `satici_esneklik`, `aciklama`) VALUES
  ('kotumser', 'Kötümser', 1, 4, 0.85, 1, 8, 0.7, 'Talep yavaşlar: reel büyüme %4, tüketici kampanyalara ve reklama daha az tepki verir, lojistik iyileşme durur.'),
  ('baz', 'Baz', 2, 10, 1, 4.2, 15, 1, 'Son yılların eğilimi sürer: reel büyüme %10, teslim süresi yılda %4,2 kısalır (ETBİS 2023-2025 eğilimi).'),
  ('iyimser', 'İyimser', 3, 16, 1.15, 6, 22, 1.3, '2025 temposu korunur: reel büyüme %16 (2025 gerçekleşmesi), talep ve satıcı katılımı güçlü.');
INSERT INTO `senaryo_parametreleri` (`id`, `soru_kodu`, `anahtar`, `ad`, `birim`, `tip`, `min_deger`, `max_deger`, `adim`, `varsayilan`, `aciklama`) VALUES
  (1, 'ORTAK', 'enflasyon', 'Yıllık enflasyon (TÜFE) varsayımı', '%', 'aralik', 10, 45, 0.5, 24.1, 'TCMB Piyasa Katılımcıları Anketi Aralık 2026: 12 ay sonrası TÜFE beklentisi %24,11. Nominal büyüme = (1 + enflasyon) × (1 + reel büyüme) − 1.'),
  (2, 'S1', 'aylik_butce', 'Aylık reklam bütçesi', 'mn ₺', 'aralik', 100, 3000, 50, 800, 'Dijital reklam bütçesinin aylık toplamı.'),
  (3, 'S1', 'anadolu_payi', 'Bütçenin Anadolu\'ya (78 il) ayrılan payı', '%', 'aralik', 0, 100, 5, 40, 'Kalanı İstanbul, Ankara ve İzmir için kullanılır.'),
  (4, 'S2', 'indirim_orani', 'Kampanya dönemi ortalama indirim', '%', 'aralik', 0, 40, 1, 15, 'Efsane Kasım, Ramazan, bayram ve özel günlerde kampanyalı ürünlerdeki ortalama indirim.'),
  (5, 'S2', 'platform_katkisi', 'İndirimin platformca karşılanan kısmı', '%', 'aralik', 0, 100, 5, 30, 'Kalan kısmı satıcı karşılar.'),
  (6, 'S2', 'bnpl_payi', 'Alışveriş kredisi / BNPL ödeme payı', '%', 'aralik', 2, 20, 0.5, 4.8, 'Bugün \'Diğer (cüzdan, BNPL vb.)\' payı %4,8 (ETBİS 2025).'),
  (7, 'S3', 'yeni_gelal', 'Yeni Gel-Al noktası', 'adet', 'aralik', 0, 6000, 250, 1500, 'Bugün 10.000 nokta. Noktalar 12 ayda eşit hızla açılır; nüfusu ve teslim süresi yüksek illere daha çok nokta düşer.'),
  (8, 'S3', 'yeni_dolap', 'Yeni akıllı teslimat dolabı', 'adet', 'aralik', 0, 1500, 50, 300, 'Bugün 26 ilde 1.800 dolap. Bir dolap 2 Gel-Al noktası kapasitesinde sayılır.'),
  (9, 'S3', 'express_il', 'Trendyol Express ağına eklenen il', 'il', 'aralik', 0, 30, 1, 5, 'Teslim süresi en uzun illerden başlayarak ağa eklenen il sayısı.'),
  (10, 'S4', 'komisyon_indirimi', 'Hedef illerde komisyon indirimi', 'puan', 'aralik', 0, 10, 0.5, 3, 'Teşvik süresince hedef illerdeki tüm satıcılara uygulanır.'),
  (11, 'S4', 'tesvik_suresi', 'Teşvik süresi', 'ay', 'aralik', 3, 12, 1, 6, 'İndirimin uygulandığı ay sayısı.'),
  (12, 'S4', 'oran_esigi', 'Hedef il eşiği (üretim payı / satıcı payı)', '×', 'aralik', 1, 3, 0.1, 1.5, 'Bu oranın üzerindeki iller hedef kabul edilir (üretim payı %0,5 ve üzeri).'),
  (13, 'S5', 'kategori_id', 'İncelenen kategori', '', 'kategori', 1, 8, 1, 3, 'Aşağıdaki iki varsayım yalnızca bu kategoriye uygulanır.'),
  (14, 'S5', 'buyume_sapmasi', 'Kategori büyümesinde sapma', 'puan', 'aralik', -20, 20, 1, 0, 'Kategorinin beklenen yıllık büyümesine eklenen / çıkarılan puan.'),
  (15, 'S5', 'iade_degisimi', 'İade oranında değişim', 'puan', 'aralik', -5, 5, 0.5, 0, 'Örneğin beden rehberi veya ürün videosu ile iadenin azalması.');
INSERT INTO `model_varsayimlari` (`soru_kodu`, `anahtar`, `deger`, `birim`, `aciklama`) VALUES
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
INSERT INTO `senaryolar` (`id`, `soru_kodu`, `ad`, `piyasa_kodu`, `aciklama`, `olusturan_id`) VALUES
  (1, 'S1', 'Bütçenin %60\'ı Anadolu\'ya', 'baz', 'Aylık 800 mn ₺', 1),
  (2, 'S1', 'Bütçenin %25\'i Anadolu\'ya', 'baz', 'Aylık 800 mn ₺', 1),
  (3, 'S2', 'Derin indirim, platform katkısı yüksek', 'baz', NULL, 1),
  (4, 'S2', 'Hafif indirim + BNPL yaygınlaşır', 'baz', NULL, 1),
  (5, 'S3', '3.000 Gel-Al noktası', 'baz', NULL, 1),
  (6, 'S3', '1.000 nokta + 600 dolap + 10 Express ili', 'baz', NULL, 1),
  (7, 'S4', '3 puan indirim, 6 ay', 'baz', NULL, 1),
  (8, 'S4', '5 puan indirim, 12 ay', 'baz', NULL, 1),
  (9, 'S5', 'Kozmetik büyümesi +10 puan', 'baz', NULL, 1),
  (10, 'S5', 'Giyimde iade 4 puan azalır', 'baz', NULL, 1);
INSERT INTO `senaryo_parametre_degerleri` (`senaryo_id`, `parametre_id`, `deger`) VALUES
  (1, 1, 24.1),
  (1, 2, 800),
  (1, 3, 60),
  (2, 1, 24.1),
  (2, 2, 800),
  (2, 3, 25),
  (3, 1, 24.1),
  (3, 4, 25),
  (3, 5, 50),
  (3, 6, 4.8),
  (4, 1, 24.1),
  (4, 4, 10),
  (4, 5, 20),
  (4, 6, 9),
  (5, 1, 24.1),
  (5, 7, 3000),
  (5, 8, 0),
  (5, 9, 0),
  (6, 1, 24.1),
  (6, 7, 1000),
  (6, 8, 600),
  (6, 9, 10),
  (7, 1, 24.1),
  (7, 10, 3),
  (7, 11, 6),
  (7, 12, 1.5),
  (8, 1, 24.1),
  (8, 10, 5),
  (8, 11, 12),
  (8, 12, 1.5),
  (9, 1, 24.1),
  (9, 13, 3),
  (9, 14, 10),
  (9, 15, 0),
  (10, 1, 24.1),
  (10, 13, 1),
  (10, 14, 0),
  (10, 15, -4);

-- =====================================================================
-- GÖRÜNÜMLER (VIEW)
-- =====================================================================

-- İl karnesi: coğrafya + talep + lojistik + teslimat noktaları + satıcı/üretim (en güncel yıl)
CREATE VIEW v_il_ozet AS
SELECT i.plaka, i.ad, b.ad AS bolge, i.nufus, i.buyuksehir,
       bkt.en_cok_satan_urun AS favori_urun, k.ad AS favori_kategori,
       e.pazar_payi,
       ROUND(e.pazar_payi / 100 * y.hacim_milyar_tl, 2) AS hacim_milyar_tl,
       ROUND(e.pazar_payi / 100 * y.hacim_milyar_tl * 1e9 / i.nufus, 0) AS kisi_basi_tl,
       e.buyume_orani, l.ort_teslim_saat, l.kargo_maliyet_endeksi,
       COALESCE(tg.adet, 0) AS gelal_nokta, COALESCE(td.adet, 0) AS akilli_dolap,
       ROUND(COALESCE(tg.adet, 0) / i.nufus * 100000, 1) AS gelal_100bin,
       s.satici_sayisi, s.ihracat_milyon_usd, e.veri_turu, e.yil
FROM iller i
JOIN bolgeler b             ON b.id = i.bolge_id
JOIN il_eticaret e          ON e.plaka = i.plaka AND e.yil = (SELECT MAX(yil) FROM il_eticaret)
JOIN yillik_eticaret y      ON y.yil = e.yil
JOIN il_lojistik l          ON l.plaka = i.plaka AND l.yil = e.yil
JOIN il_satici_uretim s     ON s.plaka = i.plaka AND s.yil = e.yil
LEFT JOIN bolge_kategori_tercihleri bkt ON bkt.bolge_id = b.id AND bkt.sira = 1
LEFT JOIN kategoriler k     ON k.id = bkt.kategori_id
LEFT JOIN il_teslimat_noktalari tg ON tg.plaka = i.plaka AND tg.nokta_turu_id = 1
LEFT JOIN il_teslimat_noktalari td ON td.plaka = i.plaka AND td.nokta_turu_id = 2;

-- 7 bölgenin özeti (hacim ağırlıklı ortalamalar)
CREATE VIEW v_bolge_ozet AS
SELECT v.bolge, COUNT(*) AS il_sayisi, SUM(v.nufus) AS nufus,
       ROUND(SUM(v.nufus) / (SELECT SUM(nufus) FROM iller) * 100, 1) AS nufus_payi,
       ROUND(SUM(v.pazar_payi), 1) AS pazar_payi,
       ROUND(SUM(v.hacim_milyar_tl), 1) AS hacim_milyar_tl,
       ROUND(SUM(v.hacim_milyar_tl * v.buyume_orani) / SUM(v.hacim_milyar_tl), 1) AS buyume_orani,
       ROUND(SUM(v.ort_teslim_saat * v.hacim_milyar_tl) / SUM(v.hacim_milyar_tl), 1) AS ort_teslim_saat,
       SUM(v.satici_sayisi) AS satici_sayisi, SUM(v.gelal_nokta) AS gelal_nokta, SUM(v.akilli_dolap) AS akilli_dolap
FROM v_il_ozet v
GROUP BY v.bolge;

-- S1: Büyükşehirler (İstanbul, Ankara, İzmir) ve diğer 78 il
CREATE VIEW v_sehir_grubu_ozet AS
SELECT CASE WHEN v.buyuksehir = 1 THEN 'Büyükşehir (3 il)' ELSE 'Anadolu (78 il)' END AS grup,
       COUNT(*) AS il_sayisi,
       ROUND(SUM(v.pazar_payi), 1) AS pazar_payi,
       ROUND(SUM(v.nufus) / (SELECT SUM(nufus) FROM iller) * 100, 1) AS nufus_payi,
       ROUND(SUM(v.hacim_milyar_tl), 1) AS hacim_milyar_tl,
       ROUND(SUM(v.hacim_milyar_tl * v.buyume_orani) / SUM(v.hacim_milyar_tl), 1) AS buyume_orani,
       ROUND(SUM(v.hacim_milyar_tl) * 1e9 / SUM(v.nufus), 0) AS kisi_basi_tl,
       ROUND(SUM(v.ort_teslim_saat * v.hacim_milyar_tl) / SUM(v.hacim_milyar_tl), 1) AS ort_teslim_saat
FROM v_il_ozet v
GROUP BY CASE WHEN v.buyuksehir = 1 THEN 'Büyükşehir (3 il)' ELSE 'Anadolu (78 il)' END;

-- S2: Aylık talep; endeksin yıl ortalamasına oranı (yalnızca tam yıllar için)
CREATE VIEW v_aylik_talep AS
SELECT t.yil, t.ay, a.ad AS ay_adi, t.bkm_reel_endeks, t.eticaret_payi,
       ROUND(t.bkm_reel_endeks / AVG(t.bkm_reel_endeks) OVER (PARTITION BY t.yil), 3) AS endeks_yil_orani
FROM aylik_talep_endeksi t
JOIN aylar a ON a.no = t.ay;

-- S2: Ödeme yöntemlerinin en güncel yıldaki payı
CREATE VIEW v_odeme_yontemleri AS
SELECT o.id, o.kod, o.ad, p.yil, p.pay
FROM odeme_yontemleri o
JOIN odeme_yontemi_paylari p ON p.odeme_yontemi_id = o.id
WHERE p.yil = (SELECT MAX(yil) FROM odeme_yontemi_paylari);

-- S2: Kampanya takvimi; başladığı ayda sezonu en güçlü kategori
CREATE VIEW v_kampanya_takvimi AS
SELECT d.id, d.ad, d.tur_kodu, kt.ad AS tur, d.baslangic, d.bitis,
       DATEDIFF(d.bitis, d.baslangic) + 1 AS sure_gun,
       MONTH(d.baslangic) AS ay, a.ad AS ay_adi,
       ks.kategori AS sezonu_guclu_kategori, ks.katsayi AS kategori_katsayi, d.aciklama
FROM kampanya_donemleri d
JOIN kampanya_turleri kt ON kt.kod = d.tur_kodu
JOIN aylar a ON a.no = MONTH(d.baslangic)
LEFT JOIN (
  SELECT s.ay, k.ad AS kategori, s.katsayi,
         ROW_NUMBER() OVER (PARTITION BY s.ay ORDER BY s.katsayi DESC, k.id) AS sira
  FROM kategori_sezon s JOIN kategoriler k ON k.id = s.kategori_id
) ks ON ks.ay = MONTH(d.baslangic) AND ks.sira = 1;

-- S3: Lojistik görünümü; Türkiye hacim ağırlıklı ortalamasına göre teslim farkı
CREATE VIEW v_lojistik_il AS
SELECT v.plaka, v.ad, v.bolge, v.ort_teslim_saat,
       ROUND(v.ort_teslim_saat - SUM(v.ort_teslim_saat * v.hacim_milyar_tl) OVER () / SUM(v.hacim_milyar_tl) OVER (), 1) AS teslim_farki,
       v.kargo_maliyet_endeksi, l.istanbul_mesafe_km, v.gelal_nokta, v.gelal_100bin, v.akilli_dolap, v.buyume_orani
FROM v_il_ozet v
JOIN il_lojistik l ON l.plaka = v.plaka AND l.yil = v.yil;

-- S4: Üretim (ihracat) payı / satıcı payı. Oran > 1: il üretimine göre platformda az temsil ediliyor
CREATE VIEW v_satici_uretim AS
SELECT x.plaka, x.ad, x.bolge, x.buyuksehir, x.satici_sayisi, x.ihracat_milyon_usd, x.buyume_orani,
       ROUND(x.uretim_payi, 2) AS uretim_payi, ROUND(x.satici_payi, 2) AS satici_payi,
       ROUND(x.uretim_payi / x.satici_payi, 2) AS oran
FROM (
  SELECT v.plaka, v.ad, v.bolge, v.buyuksehir, v.satici_sayisi, v.ihracat_milyon_usd, v.buyume_orani,
         v.ihracat_milyon_usd / SUM(v.ihracat_milyon_usd) OVER () * 100 AS uretim_payi,
         v.satici_sayisi / SUM(v.satici_sayisi) OVER () * 100 AS satici_payi
  FROM v_il_ozet v
) x;

-- S5: Net katkı = komisyon x (1 - iade oranı): satılan 100 TL'den platforma kalan pay
CREATE VIEW v_kategori_matris AS
SELECT k.id, k.ad, k.hacim_milyar_tl, k.buyume_orani, k.komisyon_orani, k.iade_orani,
       k.hacim_veri_turu AS veri_turu, k.iade_veri_turu, k.eticaret_payi,
       ROUND(k.hacim_milyar_tl / SUM(k.hacim_milyar_tl) OVER () * 100, 1) AS hacim_payi,
       ROUND(k.komisyon_orani * (1 - k.iade_orani / 100), 2) AS net_katki
FROM kategoriler k;

-- S5: Kategori x ay sezon tablosu (ay adlarıyla)
CREATE VIEW v_kategori_sezon AS
SELECT s.kategori_id, k.ad AS kategori, s.ay, a.ad AS ay_adi, a.ceyrek, s.katsayi
FROM kategori_sezon s
JOIN kategoriler k ON k.id = s.kategori_id
JOIN aylar a ON a.no = s.ay;

-- Kayıtlı senaryolar; parametreler ara tablodan JSON nesnesi olarak birleştirilir
CREATE VIEW v_senaryolar AS
SELECT s.id, s.soru_kodu AS soru, ks.baslik AS soru_basligi, s.ad, s.piyasa_kodu, p.ad AS piyasa_adi,
       COALESCE((SELECT JSON_OBJECTAGG(sp.anahtar, d.deger)
                 FROM senaryo_parametre_degerleri d
                 JOIN senaryo_parametreleri sp ON sp.id = d.parametre_id
                 WHERE d.senaryo_id = s.id), JSON_OBJECT()) AS parametreler,
       s.aciklama, s.olusturan_id, y.ad_soyad AS olusturan, s.olusturma_tarihi
FROM senaryolar s
JOIN karar_sorulari ks     ON ks.kod = s.soru_kodu
JOIN piyasa_senaryolari p  ON p.kod = s.piyasa_kodu
JOIN yoneticiler y         ON y.id = s.olusturan_id;

-- Kayıtlı senaryoların kaydırıcı değerleri (uzun biçim): varsayılandan sapma
CREATE VIEW v_senaryo_parametre_degerleri AS
SELECT s.id AS senaryo_id, s.ad AS senaryo, s.soru_kodu AS soru, sp.anahtar, sp.ad AS parametre, sp.birim,
       d.deger, sp.varsayilan, ROUND(d.deger - sp.varsayilan, 2) AS varsayilandan_fark
FROM senaryo_parametre_degerleri d
JOIN senaryolar s ON s.id = d.senaryo_id
JOIN senaryo_parametreleri sp ON sp.id = d.parametre_id;

-- Yönetici listesi: rol, yetkiler, son başarılı giriş, son 30 günde hatalı deneme, kayıtlı senaryo
CREATE VIEW v_yoneticiler AS
SELECT y.id, y.kullanici_adi, y.ad_soyad, r.kod AS rol, r.ad AS rol_adi, y.aktif,
       (SELECT GROUP_CONCAT(t.kod ORDER BY t.id SEPARATOR ',')
        FROM rol_yetkileri ry JOIN yetkiler t ON t.id = ry.yetki_id WHERE ry.rol_id = y.rol_id) AS yetkiler,
       (SELECT MAX(g.tarih) FROM giris_kayitlari g WHERE g.yonetici_id = y.id AND g.basarili = 1) AS son_giris,
       (SELECT COUNT(*) FROM giris_kayitlari g WHERE g.yonetici_id = y.id AND g.basarili = 0
          AND g.tarih >= NOW() - INTERVAL 30 DAY) AS hatali_deneme_30_gun,
       (SELECT COUNT(*) FROM senaryolar s WHERE s.olusturan_id = y.id) AS senaryo_sayisi
FROM yoneticiler y
JOIN roller r ON r.id = y.rol_id;

-- Veri izlenebilirliği: karar sorusu -> veri seti (tablo) -> kaynak
CREATE VIEW v_veri_kaynak_haritasi AS
SELECT ks.kod AS soru, ks.baslik AS soru_basligi, vs.kod AS veri_seti, vs.ad AS veri_seti_adi, vs.tablo_adi,
       k.kod AS kaynak_kodu, k.ad AS kaynak, k.url
FROM karar_sorulari ks
JOIN karar_sorusu_veri_setleri ksv ON ksv.soru_kodu = ks.kod
JOIN veri_setleri vs               ON vs.id = ksv.veri_seti_id
JOIN veri_seti_kaynaklari vsk      ON vsk.veri_seti_id = vs.id
JOIN kaynaklar k                   ON k.id = vsk.kaynak_id;

-- Veri şeffaflığı: göstergelerde resmi ve tahmini kayıt sayısı
CREATE VIEW v_veri_turu_ozet AS
SELECT 'İl pazar payı' AS gosterge, 'il_eticaret' AS tablo,
       SUM(veri_turu = 'resmi') AS resmi, SUM(veri_turu = 'tahmin') AS tahmin, COUNT(*) AS toplam FROM il_eticaret
UNION ALL
SELECT 'İl ihracatı', 'il_satici_uretim', SUM(ihracat_veri_turu = 'resmi'), SUM(ihracat_veri_turu = 'tahmin'), COUNT(*) FROM il_satici_uretim
UNION ALL
SELECT 'İl teslim süresi', 'il_lojistik', SUM(veri_turu = 'resmi'), SUM(veri_turu = 'tahmin'), COUNT(*) FROM il_lojistik
UNION ALL
SELECT 'İl teslimat noktası', 'il_teslimat_noktalari', SUM(veri_turu = 'resmi'), SUM(veri_turu = 'tahmin'), COUNT(*) FROM il_teslimat_noktalari
UNION ALL
SELECT 'Kategori hacmi', 'kategoriler', SUM(hacim_veri_turu = 'resmi'), SUM(hacim_veri_turu = 'tahmin'), COUNT(*) FROM kategoriler
UNION ALL
SELECT 'Kategori iade oranı', 'kategoriler', SUM(iade_veri_turu = 'resmi'), SUM(iade_veri_turu = 'tahmin'), COUNT(*) FROM kategoriler;
