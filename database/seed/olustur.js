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
-- Veritabanı: trendyol_kds  (MySQL 8.0+; MariaDB 10.5+ ile de uyumlu)
-- Bu dosya database/seed/olustur.js tarafından üretilmiştir.
-- Kaynaklar: ETBİS (Ticaret Bakanlığı), BKM, TÜİK, Trendyol raporları (bkz. kaynaklar tablosu)
-- veri_turu: 'resmi'  = kaynakta doğrudan yayımlanan değer
--            'tahmin' = resmi verilerden şeffaf kurallarla türetilmiş değer
-- =====================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;
CREATE DATABASE IF NOT EXISTS trendyol_kds CHARACTER SET utf8mb4 COLLATE utf8mb4_turkish_ci;
USE trendyol_kds;

DROP VIEW IF EXISTS v_il_ozet;
DROP VIEW IF EXISTS v_bolge_ozet;
DROP TABLE IF EXISTS butce_senaryolari, kategori_aylik_talep, kategoriler, kampanya_donemleri,
  aylik_odeme_endeksi, kart_turleri, odeme_yontemleri, genel_gostergeler, yillik_eticaret,
  il_lojistik, il_satici_uretim, il_eticaret, iller, bolgeler, yoneticiler, kaynaklar;
SET FOREIGN_KEY_CHECKS = 1;

-- ---------------------------------------------------------------------
-- Yöneticiler (giriş). Şifreler bcrypt ile saklanır.
--   admin   / Trendyol2026!
--   analist / Analist2026!
-- ---------------------------------------------------------------------
CREATE TABLE yoneticiler (
  id INT AUTO_INCREMENT PRIMARY KEY,
  kullanici_adi VARCHAR(50) NOT NULL UNIQUE,
  ad_soyad VARCHAR(100) NOT NULL,
  sifre_hash VARCHAR(100) NOT NULL,
  rol ENUM('direktor','analist') NOT NULL DEFAULT 'analist',
  son_giris DATETIME NULL,
  olusturma_tarihi TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE kaynaklar (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ad VARCHAR(255) NOT NULL,
  url VARCHAR(500) NOT NULL,
  kullanim VARCHAR(255)
) ENGINE=InnoDB;

CREATE TABLE bolgeler (
  id TINYINT PRIMARY KEY,
  ad VARCHAR(40) NOT NULL UNIQUE,
  favori_urun VARCHAR(60) NULL COMMENT 'Trendyol 2025 ilk yarı bölgede en çok satan ürün',
  favori_kategori VARCHAR(60) NULL
) ENGINE=InnoDB;

CREATE TABLE iller (
  plaka TINYINT PRIMARY KEY,
  ad VARCHAR(40) NOT NULL UNIQUE,
  bolge_id TINYINT NOT NULL,
  nufus INT NOT NULL COMMENT 'TÜİK ADNKS 2023',
  enlem DECIMAL(8,4),
  boylam DECIMAL(8,4),
  buyuksehir TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'İstanbul, Ankara, İzmir',
  FOREIGN KEY (bolge_id) REFERENCES bolgeler(id)
) ENGINE=InnoDB;

-- İl bazında e-ticaret talebi (alıcı tarafı), 2025
CREATE TABLE il_eticaret (
  plaka TINYINT PRIMARY KEY,
  yil SMALLINT NOT NULL DEFAULT 2025,
  alici_payi DECIMAL(7,3) NOT NULL COMMENT 'Pazar yeri hacmindeki pay %',
  hacim_milyar_tl DECIMAL(10,2) NOT NULL,
  kisi_basi_tl DECIMAL(10,0) NOT NULL,
  buyume_orani DECIMAL(5,1) NOT NULL COMMENT 'Yıllık büyüme % (tahmin)',
  penetrasyon_endeksi DECIMAL(5,2) NOT NULL COMMENT 'alıcı payı / nüfus payı',
  veri_turu ENUM('resmi','tahmin') NOT NULL,
  FOREIGN KEY (plaka) REFERENCES iller(plaka)
) ENGINE=InnoDB;

-- Satıcı yoğunluğu ve üretim potansiyeli
CREATE TABLE il_satici_uretim (
  plaka TINYINT PRIMARY KEY,
  satici_payi DECIMAL(7,3) NOT NULL COMMENT 'Pazar yeri satıcı hacim payı %',
  satici_veri_turu ENUM('resmi','tahmin') NOT NULL,
  tahmini_satici_sayisi INT NOT NULL COMMENT '250.000 iş ortağının il dağılımı (bölge payları resmi, il dağılımı tahmin)',
  ihracat_milyon_usd DECIMAL(10,1) NOT NULL COMMENT 'Ekim 2025 aylık ihracat',
  ihracat_payi DECIMAL(7,3) NOT NULL,
  ihracat_veri_turu ENUM('resmi','tahmin') NOT NULL,
  FOREIGN KEY (plaka) REFERENCES iller(plaka)
) ENGINE=InnoDB;

-- Lojistik göstergeleri
CREATE TABLE il_lojistik (
  plaka TINYINT PRIMARY KEY,
  istanbul_mesafe_km INT NOT NULL,
  ort_teslim_saat DECIMAL(5,1) NOT NULL,
  zamaninda_teslim_orani DECIMAL(5,1) NOT NULL,
  kargo_maliyet_endeksi DECIMAL(6,1) NOT NULL COMMENT 'İstanbul = 100',
  gelal_nokta INT NOT NULL,
  akilli_dolap INT NOT NULL,
  veri_turu ENUM('resmi','tahmin') NOT NULL DEFAULT 'tahmin',
  FOREIGN KEY (plaka) REFERENCES iller(plaka)
) ENGINE=InnoDB;

CREATE TABLE yillik_eticaret (
  yil SMALLINT PRIMARY KEY,
  hacim_milyar_tl DECIMAL(10,1) NOT NULL,
  islem_milyon INT NULL,
  resmi_buyume DECIMAL(5,1) NULL,
  kaynak VARCHAR(120)
) ENGINE=InnoDB;

CREATE TABLE genel_gostergeler (
  kod VARCHAR(40) PRIMARY KEY,
  ad VARCHAR(120) NOT NULL,
  deger DECIMAL(14,2) NOT NULL,
  birim VARCHAR(30),
  kaynak VARCHAR(120)
) ENGINE=InnoDB;

CREATE TABLE odeme_yontemleri (
  id INT AUTO_INCREMENT PRIMARY KEY,
  yil SMALLINT NOT NULL,
  ad VARCHAR(60) NOT NULL,
  pay DECIMAL(5,1) NOT NULL,
  kaynak VARCHAR(120)
) ENGINE=InnoDB;

CREATE TABLE kart_turleri (
  id INT AUTO_INCREMENT PRIMARY KEY,
  yil SMALLINT NOT NULL,
  ad VARCHAR(60) NOT NULL,
  tutar_milyar_tl DECIMAL(10,1) NOT NULL,
  buyume DECIMAL(5,1),
  kaynak VARCHAR(120)
) ENGINE=InnoDB;

CREATE TABLE aylik_odeme_endeksi (
  yil SMALLINT NOT NULL,
  ay TINYINT NOT NULL,
  bkm_nominal_endeks DECIMAL(8,1) NULL,
  bkm_reel_endeks DECIMAL(8,1) NULL,
  eticaret_ticaret_payi DECIMAL(5,1) NULL COMMENT 'E-ticaretin genel ticaretteki payı % (ETBİS)',
  PRIMARY KEY (yil, ay)
) ENGINE=InnoDB;

CREATE TABLE kampanya_donemleri (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ad VARCHAR(80) NOT NULL,
  tur ENUM('kampanya','bayram','ozel_gun','sezon') NOT NULL,
  baslangic DATE NOT NULL,
  bitis DATE NOT NULL,
  aciklama VARCHAR(255)
) ENGINE=InnoDB;

CREATE TABLE kategoriler (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ad VARCHAR(60) NOT NULL UNIQUE,
  hacim_milyar_tl DECIMAL(10,2) NOT NULL COMMENT '2025 e-ticaret hacmi',
  hacim_veri_turu ENUM('resmi','tahmin') NOT NULL,
  eticaret_ticaret_payi DECIMAL(5,1) NULL COMMENT 'Kategorinin genel ticaretteki e-ticaret payı % (ETBİS)',
  iade_orani DECIMAL(5,1) NOT NULL,
  iade_veri_turu ENUM('resmi','tahmin') NOT NULL,
  ort_komisyon_orani DECIMAL(5,1) NOT NULL COMMENT 'tahmin',
  buyume_tahmini DECIMAL(5,1) NOT NULL COMMENT 'tahmin'
) ENGINE=InnoDB;

CREATE TABLE kategori_aylik_talep (
  kategori_id INT NOT NULL,
  ay TINYINT NOT NULL,
  sezon_katsayisi DECIMAL(4,2) NOT NULL,
  PRIMARY KEY (kategori_id, ay),
  FOREIGN KEY (kategori_id) REFERENCES kategoriler(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Yöneticinin kaydettiği bütçe senaryoları (KDS çıktıları)
CREATE TABLE butce_senaryolari (
  id INT AUTO_INCREMENT PRIMARY KEY,
  yonetici_id INT NOT NULL,
  ad VARCHAR(100) NOT NULL,
  toplam_butce_milyon_tl DECIMAL(12,1) NOT NULL,
  agirliklar JSON NOT NULL,
  sonuc JSON NOT NULL,
  olusturma_tarihi TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (yonetici_id) REFERENCES yoneticiler(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- VERİLER
-- ---------------------------------------------------------------------
`;

sql += insert('yoneticiler', ['kullanici_adi', 'ad_soyad', 'sifre_hash', 'rol'], yoneticiler);
sql += insert('kaynaklar', ['ad', 'url', 'kullanim'], K.kaynaklar);
sql += insert('bolgeler', ['id', 'ad', 'favori_urun', 'favori_kategori'], BOLGELER.map((b, k) => [k + 1, b, ...K.bolgeFavori[b]]));
sql += insert('iller', ['plaka', 'ad', 'bolge_id', 'nufus', 'enlem', 'boylam', 'buyuksehir'],
  il.map((i) => [i.plaka, i.ad, BOLGELER.indexOf(i.bolge) + 1, i.nufus, i.koord[0], i.koord[1], [34, 6, 35].includes(i.plaka)]));
sql += insert('il_eticaret', ['plaka', 'yil', 'alici_payi', 'hacim_milyar_tl', 'kisi_basi_tl', 'buyume_orani', 'penetrasyon_endeksi', 'veri_turu'],
  il.map((i) => [i.plaka, 2025, +i.aliciPayi.toFixed(3), +i.hacim.toFixed(2), Math.round(i.kisiBasi), +i.buyume.toFixed(1), +i.penetrasyon.toFixed(2), i.aliciResmi ? 'resmi' : 'tahmin']));
sql += insert('il_satici_uretim', ['plaka', 'satici_payi', 'satici_veri_turu', 'tahmini_satici_sayisi', 'ihracat_milyon_usd', 'ihracat_payi', 'ihracat_veri_turu'],
  il.map((i) => [i.plaka, +i.saticiPayi.toFixed(3), i.saticiResmi ? 'resmi' : 'tahmin', i.saticiSayisi, +i.ihracat.toFixed(1), +i.ihracatPayi.toFixed(3), i.ihracatResmi ? 'resmi' : 'tahmin']));
sql += insert('il_lojistik', ['plaka', 'istanbul_mesafe_km', 'ort_teslim_saat', 'zamaninda_teslim_orani', 'kargo_maliyet_endeksi', 'gelal_nokta', 'akilli_dolap', 'veri_turu'],
  il.map((i) => [i.plaka, Math.round(i.mesafe), +i.teslim.toFixed(1), +i.zamanindaTeslim.toFixed(1), +i.kargoEndeks.toFixed(1), i.gelal, i.dolap, 'tahmin']));
sql += insert('yillik_eticaret', ['yil', 'hacim_milyar_tl', 'islem_milyon', 'resmi_buyume', 'kaynak'], K.yillikHacim);
sql += insert('genel_gostergeler', ['kod', 'ad', 'deger', 'birim', 'kaynak'], K.genelGostergeler);
sql += insert('odeme_yontemleri', ['yil', 'ad', 'pay', 'kaynak'], K.odemeYontemleri.map(([a, p]) => [2025, a, p, 'ETBİS - E-Ticaretin Görünümü 2025']));
sql += insert('kart_turleri', ['yil', 'ad', 'tutar_milyar_tl', 'buyume', 'kaynak'], K.kartTurleri.map(([a, t, b]) => [2025, a, t, b, 'BKM 2025 Faaliyet Raporu']));
const aylik = [];
[2024, 2025].forEach((y) => { for (let m = 0; m < 12; m++) aylik.push([y, m + 1, K.bkmEndeks[y][m], K.bkmReelEndeks[y][m], y === 2025 ? K.aylikEticaretPayi2025[m] : null]); });
sql += insert('aylik_odeme_endeksi', ['yil', 'ay', 'bkm_nominal_endeks', 'bkm_reel_endeks', 'eticaret_ticaret_payi'], aylik);
sql += insert('kampanya_donemleri', ['ad', 'tur', 'baslangic', 'bitis', 'aciklama'], K.kampanyalar);
sql += insert('kategoriler', ['ad', 'hacim_milyar_tl', 'hacim_veri_turu', 'eticaret_ticaret_payi', 'iade_orani', 'iade_veri_turu', 'ort_komisyon_orani', 'buyume_tahmini'],
  K.kategoriler.map(([ad, h, hr, tp, iade, ir, kom, buy]) => [ad, h, hr ? 'resmi' : 'tahmin', tp, iade, ir ? 'resmi' : 'tahmin', kom, buy]));
const katTalep = [];
K.kategoriler.forEach(([ad], k) => K.kategoriSezon[ad].forEach((c, m) => katTalep.push([k + 1, m + 1, c])));
sql += insert('kategori_aylik_talep', ['kategori_id', 'ay', 'sezon_katsayisi'], katTalep);

sql += `
-- ---------------------------------------------------------------------
-- GÖRÜNÜMLER (VIEW)
-- ---------------------------------------------------------------------
CREATE VIEW v_il_ozet AS
SELECT i.plaka, i.ad, b.ad AS bolge, b.favori_urun, b.favori_kategori, i.nufus, i.enlem, i.boylam, i.buyuksehir,
       e.alici_payi, e.hacim_milyar_tl, e.kisi_basi_tl, e.buyume_orani, e.penetrasyon_endeksi, e.veri_turu AS eticaret_veri_turu,
       s.satici_payi, s.tahmini_satici_sayisi, s.ihracat_milyon_usd, s.ihracat_payi, s.satici_veri_turu, s.ihracat_veri_turu,
       l.istanbul_mesafe_km, l.ort_teslim_saat, l.zamaninda_teslim_orani, l.kargo_maliyet_endeksi, l.gelal_nokta, l.akilli_dolap
FROM iller i
JOIN bolgeler b ON b.id = i.bolge_id
JOIN il_eticaret e ON e.plaka = i.plaka
JOIN il_satici_uretim s ON s.plaka = i.plaka
JOIN il_lojistik l ON l.plaka = i.plaka;

CREATE VIEW v_bolge_ozet AS
SELECT b.id, b.ad AS bolge, SUM(i.nufus) AS nufus, ROUND(SUM(e.alici_payi), 2) AS alici_payi,
       ROUND(SUM(e.hacim_milyar_tl), 1) AS hacim_milyar_tl,
       ROUND(SUM(e.hacim_milyar_tl * e.buyume_orani) / SUM(e.hacim_milyar_tl), 1) AS buyume_orani,
       ROUND(SUM(s.satici_payi), 2) AS satici_payi, SUM(s.tahmini_satici_sayisi) AS satici_sayisi,
       ROUND(SUM(l.ort_teslim_saat * e.alici_payi) / SUM(e.alici_payi), 1) AS ort_teslim_saat,
       SUM(l.gelal_nokta) AS gelal_nokta
FROM bolgeler b
JOIN iller i ON i.bolge_id = b.id
JOIN il_eticaret e ON e.plaka = i.plaka
JOIN il_satici_uretim s ON s.plaka = i.plaka
JOIN il_lojistik l ON l.plaka = i.plaka
GROUP BY b.id, b.ad;
`;

const hedef = path.join(__dirname, '..', 'trendyol_kds.sql');
fs.writeFileSync(hedef, sql, 'utf8');
console.log('Yazıldı:', hedef, (sql.length / 1024).toFixed(1) + ' KB');
// Kontrol çıktısı
const kontrol = (ad, f) => console.log(ad.padEnd(22), f().toFixed(2));
kontrol('alıcı payı toplamı', () => il.reduce((a, i) => a + i.aliciPayi, 0));
kontrol('satıcı payı toplamı', () => il.reduce((a, i) => a + i.saticiPayi, 0));
kontrol('ağırlıklı teslim (saat)', () => il.reduce((a, i) => a + i.teslim * i.aliciPayi, 0) / 100);
kontrol('ağırlıklı büyüme', () => il.reduce((a, i) => a + i.buyume * i.aliciPayi, 0) / 100);
console.log('teslim min/max', Math.min(...il.map((i) => i.teslim)).toFixed(1), Math.max(...il.map((i) => i.teslim)).toFixed(1));
console.log('büyüme min/max', Math.min(...il.map((i) => i.buyume)).toFixed(1), Math.max(...il.map((i) => i.buyume)).toFixed(1));
