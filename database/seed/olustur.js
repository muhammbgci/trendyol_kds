/**
 * trendyol_kds.sql dosyasını üretir.
 *   node database/seed/olustur.js
 *
 * Resmi veriler kaynak_veriler.js dosyasındadır. Resmi verinin il bazında yayımlanmadığı
 * alanlar (ör. ilk 9 il dışındaki illerin e-ticaret payı) aşağıdaki şeffaf kurallarla
 * tahmin edilir ve veritabanında `veri_turu = 'tahmin'` olarak işaretlenir.
 */
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const K = require('./kaynak_veriler');
const S = require('./senaryo_tanimlari');

const TOPLAM_HACIM_2025 = 4567; // milyar TL (ETBİS 2025)
const TRENDYOL_SATICI = 250000; // Trendyol Sosyoekonomik Etki Raporu 2025

// ---- Yardımcılar -------------------------------------------------------
const q = (v) => {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'number') return Number.isFinite(v) ? String(+v.toFixed(4)) : 'NULL';
  if (typeof v === 'boolean') return v ? '1' : '0';
  return "'" + String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
};
const insert = (tablo, kolonlar, satirlar) =>
  `INSERT INTO \`${tablo}\` (${kolonlar.map((k) => '`' + k + '`').join(', ')}) VALUES\n` +
  satirlar.map((s) => '  (' + s.map(q).join(', ') + ')').join(',\n') + ';\n';
// Deterministik sözde rastgele (aynı plaka -> aynı sapma)
const sapma = (n, genlik) => (((Math.sin(n * 12.9898) * 43758.5453) % 1 + 1) % 1 - 0.5) * 2 * genlik;
const haversine = ([a1, b1], [a2, b2]) => {
  const r = Math.PI / 180, R = 6371;
  const d = Math.sin(((a2 - a1) * r) / 2) ** 2 + Math.cos(a1 * r) * Math.cos(a2 * r) * Math.sin(((b2 - b1) * r) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(d));
};
// Toplamı korunarak tam sayıya yuvarlama (en büyük kalan yöntemi)
const tamSayiDagit = (degerler, toplam) => {
  const s = degerler.reduce((a, b) => a + b, 0);
  const ham = degerler.map((d) => (d / s) * toplam);
  const taban = ham.map(Math.floor);
  let kalan = toplam - taban.reduce((a, b) => a + b, 0);
  ham.map((h, i) => [h - Math.floor(h), i]).sort((a, b) => b[0] - a[0]).slice(0, kalan).forEach(([, i]) => taban[i]++);
  return taban;
};

const BOLGELER = ['Marmara', 'Ege', 'İç Anadolu', 'Akdeniz', 'Karadeniz', 'Doğu Anadolu', 'Güneydoğu Anadolu'];
// Bölgesel dijital yaygınlık katsayıları (TAHMİN - TÜİK hanehalkı BT kullanım sıralamasıyla uyumlu)
const ALICI_KATSAYI = { 'Marmara': 1.15, 'Ege': 1.1, 'İç Anadolu': 1.0, 'Akdeniz': 0.95, 'Karadeniz': 0.9, 'Doğu Anadolu': 0.6, 'Güneydoğu Anadolu': 0.65 };
const SATICI_KATSAYI = { 'Marmara': 1.6, 'Ege': 1.2, 'İç Anadolu': 1.0, 'Akdeniz': 0.8, 'Karadeniz': 0.6, 'Doğu Anadolu': 0.35, 'Güneydoğu Anadolu': 0.7 };
const IHRACAT_KATSAYI = { 'Marmara': 1.3, 'Ege': 1.2, 'İç Anadolu': 0.9, 'Akdeniz': 0.9, 'Karadeniz': 0.8, 'Doğu Anadolu': 0.3, 'Güneydoğu Anadolu': 0.8 };
const BUYUME_BONUS = { 'Marmara': -2, 'Ege': 0, 'İç Anadolu': 2, 'Akdeniz': 1, 'Karadeniz': 2, 'Doğu Anadolu': 4, 'Güneydoğu Anadolu': 5 };

const toplamNufus = K.iller.reduce((a, i) => a + i[3], 0);
const il = K.iller.map(([plaka, ad, bolge, nufus]) => ({ plaka, ad, bolge, nufus, koord: K.koordinat[plaka] }));

// ---- 1) Alıcı payı / hacim ---------------------------------------------
const resmiAliciToplam = Object.values(K.aliciIlPayi).reduce((a, b) => a + b, 0);
const kalanAlici = il.filter((i) => !(i.plaka in K.aliciIlPayi));
const kalanAliciAgirlik = kalanAlici.reduce((a, i) => a + i.nufus * ALICI_KATSAYI[i.bolge], 0);
il.forEach((i) => {
  if (i.plaka in K.aliciIlPayi) { i.aliciPayi = K.aliciIlPayi[i.plaka]; i.aliciResmi = true; }
  else { i.aliciPayi = ((100 - resmiAliciToplam) * i.nufus * ALICI_KATSAYI[i.bolge]) / kalanAliciAgirlik; i.aliciResmi = false; }
  i.hacim = (i.aliciPayi / 100) * TOPLAM_HACIM_2025; // milyar TL
  i.kisiBasi = (i.hacim * 1e9) / i.nufus; // TL
  i.nufusPayi = (i.nufus / toplamNufus) * 100;
  i.penetrasyon = i.aliciPayi / i.nufusPayi; // 1 = nüfus payı kadar
});

// ---- 2) Büyüme (TAHMİN): düşük penetrasyonlu Anadolu illeri daha hızlı büyür ----
il.forEach((i) => { i.buyumeHam = 40 + 30 * (1 - Math.min(i.penetrasyon, 2) / 2) + BUYUME_BONUS[i.bolge] + sapma(i.plaka, 3); });
const agirlikliBuyume = il.reduce((a, i) => a + i.buyumeHam * i.aliciPayi, 0) / 100;
il.forEach((i) => { i.buyume = (i.buyumeHam * 52.2) / agirlikliBuyume; });

// ---- 3) Satıcı payı -----------------------------------------------------
const resmiSaticiToplam = Object.values(K.saticiIlPayi).reduce((a, b) => a + b, 0);
const kalanSatici = il.filter((i) => !(i.plaka in K.saticiIlPayi));
const kalanSaticiAgirlik = kalanSatici.reduce((a, i) => a + i.nufus * SATICI_KATSAYI[i.bolge], 0);
il.forEach((i) => {
  if (i.plaka in K.saticiIlPayi) { i.saticiPayi = K.saticiIlPayi[i.plaka]; i.saticiResmi = true; }
  else { i.saticiPayi = ((100 - resmiSaticiToplam) * i.nufus * SATICI_KATSAYI[i.bolge]) / kalanSaticiAgirlik; i.saticiResmi = false; }
});
// Satıcı SAYISI: Trendyol'un açıkladığı bölge dağılımı (Marmara %50, İç Anadolu %15, Ege %13) kullanılır;
// kalan %22 diğer bölgelere, bölge içinde ise nüfus x satıcı katsayısı (büyük üretim merkezlerine ek ağırlık) ile dağıtılır.
const ilSaticiAgirlik = (i) => i.nufus * SATICI_KATSAYI[i.bolge] * ({ 34: 2.2, 6: 1.6, 35: 1.5, 16: 1.3, 38: 1.4, 27: 1.4, 41: 1.2, 1: 1.2 }[i.plaka] || 1);
const digerBolgeler = BOLGELER.filter((b) => !(b in K.trendyolSaticiBolge));
const digerAgirlik = il.filter((i) => digerBolgeler.includes(i.bolge)).reduce((a, i) => a + ilSaticiAgirlik(i), 0);
const bolgeSaticiPay = {};
BOLGELER.forEach((b) => {
  bolgeSaticiPay[b] = b in K.trendyolSaticiBolge ? K.trendyolSaticiBolge[b]
    : (100 - 78) * il.filter((i) => i.bolge === b).reduce((a, i) => a + ilSaticiAgirlik(i), 0) / digerAgirlik;
});
const ilSaticiPay = il.map((i) => {
  const bolgeToplam = il.filter((x) => x.bolge === i.bolge).reduce((a, x) => a + ilSaticiAgirlik(x), 0);
  return (bolgeSaticiPay[i.bolge] * ilSaticiAgirlik(i)) / bolgeToplam;
});
const saticiSayilari = tamSayiDagit(ilSaticiPay, TRENDYOL_SATICI);
il.forEach((i, k) => { i.saticiSayisi = saticiSayilari[k]; });

// ---- 4) İhracat (üretim potansiyeli göstergesi) -------------------------
const kalanIhr = il.filter((i) => !(i.plaka in K.ihracatEkim2025));
const kalanIhrAgirlik = kalanIhr.reduce((a, i) => a + i.nufus * IHRACAT_KATSAYI[i.bolge], 0);
il.forEach((i) => {
  if (i.plaka in K.ihracatEkim2025) { i.ihracat = K.ihracatEkim2025[i.plaka]; i.ihracatResmi = true; }
  else { i.ihracat = (K.ihracatEkim2025Diger * i.nufus * IHRACAT_KATSAYI[i.bolge]) / kalanIhrAgirlik; i.ihracatResmi = false; }
  i.ihracatPayi = (i.ihracat / K.ihracatEkim2025Toplam) * 100;
});

// ---- 5) Lojistik (TAHMİN): satıcıların %67'si İstanbul'da -> mesafe İstanbul'dan ----
const IST = K.koordinat[34];
il.forEach((i) => {
  i.mesafe = haversine(IST, i.koord) * 1.25; // kuş uçuşu -> yaklaşık karayolu
  const dogu = ['Doğu Anadolu', 'Güneydoğu Anadolu'].includes(i.bolge) ? 4 : 0;
  i.teslimHam = 30 + 0.018 * i.mesafe + dogu + sapma(i.plaka + 100, 1.5);
});
const agirlikliTeslim = il.reduce((a, i) => a + i.teslimHam * i.aliciPayi, 0) / 100;
il.forEach((i) => {
  i.teslim = (i.teslimHam * 42.2) / agirlikliTeslim; // hacim ağırlıklı ortalama = 42.2 saat (ETBİS 2025)
  i.kargoEndeks = 100 * (1 + i.mesafe / 1500) * (1 + sapma(i.plaka + 200, 0.03));
  i.zamanindaTeslim = Math.max(55, Math.min(97, 99 - (i.teslim - 30) * 0.9));
});
const minKargo = il.find((i) => i.plaka === 34).kargoEndeks;
il.forEach((i) => { i.kargoEndeks = (i.kargoEndeks / minKargo) * 100; });

// Gel-Al noktaları (10.000, 81 il) ve akıllı dolaplar (1.800, 26 il) - il dağılımı TAHMİN
const gelal = tamSayiDagit(il.map((i) => 12 + Math.pow(i.aliciPayi, 0.85) * 60), 10000);
il.forEach((i, k) => { i.gelal = gelal[k]; });
const dolapIlleri = [...il].sort((a, b) => b.hacim - a.hacim).slice(0, 26);
const dolap = tamSayiDagit(dolapIlleri.map((i) => Math.pow(i.aliciPayi, 0.9)), 1800);
il.forEach((i) => { i.dolap = 0; });
dolapIlleri.forEach((i, k) => { i.dolap = dolap[k]; });

// ---- SQL ----------------------------------------------------------------
const yoneticiler = [
  ['admin', 'Pazarlama Direktörü', bcrypt.hashSync('Trendyol2026!', 10), 'direktor'],
  ['analist', 'Pazarlama Analisti', bcrypt.hashSync('Analist2026!', 10), 'analist'],
];

let sql = `-- =====================================================================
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
`;

sql += insert('yoneticiler', ['kullanici_adi', 'ad_soyad', 'sifre_hash', 'rol'], yoneticiler);
sql += insert('bolgeler', ['id', 'ad', 'favori_urun', 'favori_kategori'], BOLGELER.map((b, k) => [k + 1, b, ...K.bolgeFavori[b]]));
sql += insert('iller', ['plaka', 'ad', 'bolge_id', 'nufus', 'buyuksehir'],
  il.map((i) => [i.plaka, i.ad, BOLGELER.indexOf(i.bolge) + 1, i.nufus, [34, 6, 35].includes(i.plaka)]));
sql += insert('il_gostergeler', ['plaka', 'yil', 'pazar_payi', 'hacim_milyar_tl', 'kisi_basi_tl', 'buyume_orani', 'ort_teslim_saat',
  'kargo_maliyet_endeksi', 'gelal_nokta', 'akilli_dolap', 'satici_sayisi', 'ihracat_milyon_usd', 'veri_turu'],
  il.map((i) => [i.plaka, 2025, +i.aliciPayi.toFixed(3), +i.hacim.toFixed(2), Math.round(i.kisiBasi), +i.buyume.toFixed(1), +i.teslim.toFixed(1),
    +i.kargoEndeks.toFixed(1), i.gelal, i.dolap, i.saticiSayisi, +i.ihracat.toFixed(1), i.aliciResmi ? 'resmi' : 'tahmin']));
sql += insert('yillik_eticaret', ['yil', 'hacim_milyar_tl', 'buyume_orani'], K.yillikHacim.map(([y, h, , b]) => [y, h, b]));
const aylik = [];
[2024, 2025].forEach((y) => K.bkmReelEndeks[y].forEach((v, m) => aylik.push([y, m + 1, v, y === 2025 ? K.aylikEticaretPayi2025[m] : null])));
sql += insert('aylik_talep_endeksi', ['yil', 'ay', 'bkm_reel_endeks', 'eticaret_payi'], aylik);
sql += insert('odeme_yontemleri', ['ad', 'pay'], K.odemeYontemleri);
sql += insert('kampanya_donemleri', ['ad', 'tur', 'baslangic', 'bitis', 'aciklama'],
  K.kampanyalar.map(([ad, tur, b, s, ac]) => [ad, tur, b, s, ac || null]));
sql += insert('kategoriler', ['ad', 'hacim_milyar_tl', 'iade_orani', 'komisyon_orani', 'buyume_orani', 'veri_turu'],
  K.kategoriler.map(([ad, h, hr, , iade, , kom, buy]) => [ad, h, iade, kom, buy, hr ? 'resmi' : 'tahmin']));
const sezon = [];
K.kategoriler.forEach(([ad], k) => K.kategoriSezon[ad].forEach((c, m) => sezon.push([k + 1, m + 1, c])));
sql += insert('kategori_sezon', ['kategori_id', 'ay', 'katsayi'], sezon);
sql += insert('kaynaklar', ['ad', 'url', 'kullanim'], [...K.kaynaklar, ...S.ekKaynaklar]);
sql += insert('piyasa_senaryolari', ['kod', 'ad', 'sira', 'reel_buyume', 'talep_carpani', 'lojistik_iyilesme', 'satici_buyume', 'satici_esneklik', 'aciklama'], S.piyasaSenaryolari);
sql += insert('senaryo_parametreleri', ['soru', 'anahtar', 'ad', 'birim', 'tip', 'min_deger', 'max_deger', 'adim', 'varsayilan', 'aciklama'], S.parametreler);
sql += insert('model_varsayimlari', ['soru', 'anahtar', 'deger', 'birim', 'aciklama'], S.modelVarsayimlari);
sql += insert('senaryolar', ['soru', 'ad', 'piyasa_kodu', 'parametreler', 'aciklama', 'olusturan_id'],
  S.ornekSenaryolar.map(([soru, ad, pk, p, ac]) => [soru, ad, pk, JSON.stringify(p), ac || null, 1]));

sql += `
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
`;

const hedef = path.join(__dirname, '..', 'trendyol_kds.sql');
fs.writeFileSync(hedef, sql, 'utf8');
console.log('Yazıldı:', hedef, (sql.length / 1024).toFixed(1) + ' KB');
const kontrol = (ad, f) => console.log(ad.padEnd(24), f().toFixed(2));
kontrol('pazar payı toplamı', () => il.reduce((a, i) => a + i.aliciPayi, 0));
kontrol('ağırlıklı teslim (saat)', () => il.reduce((a, i) => a + i.teslim * i.aliciPayi, 0) / 100);
kontrol('ağırlıklı büyüme', () => il.reduce((a, i) => a + i.buyume * i.aliciPayi, 0) / 100);
