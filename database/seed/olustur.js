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
  if (typeof v === 'number') return Number.isFinite(v) ? String(+v.toFixed(6)) : 'NULL';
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
// Sabit kodlar: kayıtlar arası bağlar (yabancı anahtarlar) bu kodlar üzerinden kurulur.
const KAYNAK_KODLARI = ['etbis_2025', 'ticaret_haber_2025', 'bkm_faaliyet_2025', 'bkm_kartmetre', 'bkm_aralik_2025',
  'tuik_adnks_2023', 'ihracat_ekim_2025', 'trendyol_etki_2025', 'trendyol_gelal_2026', 'karar_il_satis_2025',
  'dunya_eticaret_haritasi', 'tr_geojson', 'tcmb_anket_2026'];
const kaynakListesi = [...K.kaynaklar, ...S.ekKaynaklar];
if (kaynakListesi.length !== KAYNAK_KODLARI.length) throw new Error('Kaynak kodu sayısı kaynak listesiyle eşleşmiyor.');
const kaynakId = (kod) => { const n = KAYNAK_KODLARI.indexOf(kod); if (n < 0) throw new Error('Bilinmeyen kaynak: ' + kod); return n + 1; };

const ROLLER = [[1, 'direktor', 'Direktör'], [2, 'analist', 'Analist']];
const YETKILER = [
  [1, 'panel_goruntule', 'Karar destek panelini görüntüleme'],
  [2, 'senaryo_kaydet', 'Karar barından senaryo kaydetme'],
  [3, 'senaryo_sil_kendi', 'Kendi kaydettiği senaryoyu silme'],
  [4, 'senaryo_sil_tumu', 'Tüm kullanıcıların senaryolarını silme'],
];
const ROL_YETKILERI = [[1, 1], [1, 2], [1, 3], [1, 4], [2, 1], [2, 2], [2, 3]];

const yoneticiler = [
  ['admin', 'Pazarlama Direktörü', bcrypt.hashSync('Trendyol2026!', 10), 1],
  ['analist', 'Pazarlama Analisti', bcrypt.hashSync('Analist2026!', 10), 2],
];

const AYLAR = [['Ocak', 'Oca'], ['Şubat', 'Şub'], ['Mart', 'Mar'], ['Nisan', 'Nis'], ['Mayıs', 'May'], ['Haziran', 'Haz'],
  ['Temmuz', 'Tem'], ['Ağustos', 'Ağu'], ['Eylül', 'Eyl'], ['Ekim', 'Eki'], ['Kasım', 'Kas'], ['Aralık', 'Ara']];

const KARAR_SORULARI = [
  ['ORTAK', 0, 'Ortak varsayımlar', 'Tüm karar sorularında kullanılan genel piyasa ve model varsayımları.', null],
  ['S1', 1, 'Reklam Bütçesi', 'İstanbul, Ankara ve İzmir gibi büyükşehirler ile yükselişteki Anadolu illerine reklam bütçesi hangi oranlarda dağıtılmalı?', 'butce'],
  ['S2', 2, 'Kampanya & Ödeme', 'Efsane Kasım, Ramazan ve sezon geçişlerindeki alışveriş sıklığına göre kampanya takvimi ve ödeme seçenekleri (taksit, alışveriş kredisi, dijital cüzdan) nasıl düzenlenmeli?', 'kampanya'],
  ['S3', 3, 'Lojistik & Gel-Al', 'Teslimat sürelerinin uzadığı ve kargo maliyetlerinin arttığı bölgeler hangileri? Trendyol Express ve Gel-Al noktaları hangi illerde yaygınlaştırılmalı?', 'lojistik'],
  ['S4', 4, 'Satıcı & Komisyon', 'Üretim potansiyeli yüksek olmasına rağmen platformdaki satıcı sayısı düşük kalan Anadolu illeri hangileri? Hangi bölgelerde komisyon indirimi ve teşvik uygulanmalı?', 'satici'],
  ['S5', 5, 'Kategori & Stok', 'Türkiye pazarında talebi ve kârlılığı en yüksek kategoriler hangileri? Önümüzdeki dönemde hangi ürün gruplarının stoğuna ağırlık verilmeli?', 'kategori'],
];

// Veri setleri: hangi tablo hangi kaynaktan beslenir, hangi karar sorusunu destekler
//   [kod, ad, tablo, açıklama, [kaynak kodları], [soru kodları]]
const VERI_SETLERI = [
  ['il_cografya', 'İller, bölgeler ve nüfus', 'iller', '81 il, 7 coğrafi bölge, TÜİK ADNKS 2023 nüfusu, il merkez koordinatları', ['tuik_adnks_2023', 'tr_geojson'], ['ORTAK']],
  ['yillik_hacim', 'Yıllık e-ticaret hacmi', 'yillik_eticaret', '2019-2025 genel e-ticaret hacmi ve resmi büyüme oranları', ['etbis_2025', 'ticaret_haber_2025'], ['ORTAK', 'S1']],
  ['il_talep', 'İl bazında e-ticaret talebi', 'il_eticaret', 'Alıcı illere göre hacim payı (9 il resmi, diğerleri tahmin) ve büyüme tahmini', ['etbis_2025', 'tuik_adnks_2023'], ['S1']],
  ['bolge_tercih', 'Bölgelerin kategori tercihleri', 'bolge_kategori_tercihleri', 'Bölgede en çok satan ürün ve ilişkili kategori', ['karar_il_satis_2025'], ['S1', 'S5']],
  ['aylik_talep', 'Aylık talep endeksi', 'aylik_talep_endeksi', 'BKM reel kartlı ödeme endeksi ve e-ticaretin aylık ticaret payı', ['bkm_kartmetre', 'etbis_2025'], ['S2']],
  ['odeme', 'Ödeme yöntemi payları', 'odeme_yontemi_paylari', 'Ödeme yöntemlerinin e-ticaret hacmindeki payı', ['etbis_2025', 'bkm_faaliyet_2025'], ['S2']],
  ['kampanya', 'Kampanya ve özel dönemler', 'kampanya_donemleri', 'Efsane Kasım, Ramazan, bayramlar ve sezon geçişleri', ['etbis_2025', 'bkm_kartmetre', 'bkm_aralik_2025'], ['S2']],
  ['il_lojistik', 'İl bazında lojistik', 'il_lojistik', 'Teslim süresi ve kargo maliyet endeksi (Türkiye ortalaması 42,2 saat resmi; il kırılımı tahmin)', ['etbis_2025'], ['S3']],
  ['teslimat_noktasi', 'Teslimat noktaları', 'il_teslimat_noktalari', 'Gel-Al noktası ve akıllı dolapların il dağılımı (toplamlar resmi, il kırılımı tahmin)', ['trendyol_gelal_2026'], ['S3']],
  ['il_satici', 'Satıcı ve üretim', 'il_satici_uretim', 'Satıcı sayısı (bölge payları resmi) ve faaliyet illerine göre ihracat', ['trendyol_etki_2025', 'ihracat_ekim_2025', 'etbis_2025'], ['S4']],
  ['kategori', 'Kategoriler', 'kategoriler', 'Kategori hacmi, iade, komisyon ve büyüme', ['etbis_2025', 'dunya_eticaret_haritasi'], ['S5']],
  ['kategori_sezon', 'Kategori sezon katsayıları', 'kategori_sezon', 'Her kategorinin aylık talep katsayısı (1,00 = yıllık ortalama)', ['bkm_kartmetre'], ['S2', 'S5']],
  ['senaryo_modeli', 'Senaryo modeli', 'model_varsayimlari', 'Karar barı kaydırıcıları, piyasa senaryoları ve model sabitleri', ['tcmb_anket_2026', 'etbis_2025'], ['ORTAK', 'S1', 'S2', 'S3', 'S4', 'S5']],
];

const KAMPANYA_TURLERI = [['kampanya', 'Kampanya'], ['bayram', 'Bayram'], ['ozel_gun', 'Özel gün'], ['sezon', 'Sezon']];
const ODEME_KODLARI = ['kart', 'havale_eft', 'kapida', 'diger'];
const NOKTA_TURLERI = [
  [1, 'gelal', 'Gel-Al noktası', 'Siparişin anlaşmalı işletmeden teslim alındığı nokta (81 il, 10.000 nokta)'],
  [2, 'akilli_dolap', 'Akıllı teslimat dolabı', 'Şifreyle açılan teslimat dolabı (26 il, 1.800 dolap)'],
];
const kategoriNo = (ad) => { const n = K.kategoriler.findIndex(([a]) => a === ad); if (n < 0) throw new Error('Bilinmeyen kategori: ' + ad); return n + 1; };

let sql = `-- =====================================================================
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
`;

const blok = (baslik) => `\n-- ${baslik}\n`;
sql += blok('A. Kullanıcı ve yetki');
sql += insert('roller', ['id', 'kod', 'ad'], ROLLER);
sql += insert('yetkiler', ['id', 'kod', 'ad'], YETKILER);
sql += insert('rol_yetkileri', ['rol_id', 'yetki_id'], ROL_YETKILERI);
sql += insert('yoneticiler', ['kullanici_adi', 'ad_soyad', 'sifre_hash', 'rol_id'], yoneticiler);

sql += blok('B. Referans');
sql += insert('aylar', ['no', 'ad', 'kisa_ad', 'ceyrek'], AYLAR.map(([ad, kisa], k) => [k + 1, ad, kisa, Math.floor(k / 3) + 1]));
sql += insert('bolgeler', ['id', 'ad'], BOLGELER.map((b, k) => [k + 1, b]));
sql += insert('iller', ['plaka', 'ad', 'bolge_id', 'nufus', 'nufus_yili', 'buyuksehir', 'enlem', 'boylam'],
  il.map((i) => [i.plaka, i.ad, BOLGELER.indexOf(i.bolge) + 1, i.nufus, 2023, [34, 6, 35].includes(i.plaka), i.koord[0], i.koord[1]]));
sql += insert('karar_sorulari', ['kod', 'sira', 'baslik', 'soru_metni', 'sayfa'], KARAR_SORULARI);
sql += insert('kaynaklar', ['id', 'kod', 'ad', 'url', 'kullanim'], kaynakListesi.map(([ad, url, kul], k) => [k + 1, KAYNAK_KODLARI[k], ad, url, kul]));
sql += insert('veri_setleri', ['id', 'kod', 'ad', 'tablo_adi', 'aciklama'], VERI_SETLERI.map(([kod, ad, tablo, ac], k) => [k + 1, kod, ad, tablo, ac]));
sql += insert('veri_seti_kaynaklari', ['veri_seti_id', 'kaynak_id'], VERI_SETLERI.flatMap(([, , , , ky], k) => ky.map((x) => [k + 1, kaynakId(x)])));
sql += insert('karar_sorusu_veri_setleri', ['soru_kodu', 'veri_seti_id'], VERI_SETLERI.flatMap(([, , , , , sr], k) => sr.map((x) => [x, k + 1])));

sql += blok('C. Pazar ve talep');
sql += insert('yillik_eticaret', ['yil', 'hacim_milyar_tl', 'buyume_orani'], K.yillikHacim.map(([y, h, , b]) => [y, h, b]));
const aylik = [];
[2024, 2025].forEach((y) => K.bkmReelEndeks[y].forEach((v, m) => aylik.push([y, m + 1, v, y === 2025 ? K.aylikEticaretPayi2025[m] : null])));
sql += insert('aylik_talep_endeksi', ['yil', 'ay', 'bkm_reel_endeks', 'eticaret_payi'], aylik);
sql += insert('odeme_yontemleri', ['id', 'kod', 'ad'], K.odemeYontemleri.map(([ad], k) => [k + 1, ODEME_KODLARI[k], ad]));
sql += insert('odeme_yontemi_paylari', ['odeme_yontemi_id', 'yil', 'pay'], K.odemeYontemleri.map(([, pay], k) => [k + 1, 2025, pay]));
sql += insert('kampanya_turleri', ['kod', 'ad'], KAMPANYA_TURLERI);
sql += insert('kampanya_donemleri', ['ad', 'tur_kodu', 'baslangic', 'bitis', 'aciklama'],
  K.kampanyalar.map(([ad, tur, b, s, ac]) => [ad, tur, b, s, ac || null]));

sql += blok('D. İl göstergeleri');
sql += insert('il_eticaret', ['plaka', 'yil', 'pazar_payi', 'buyume_orani', 'veri_turu'],
  il.map((i) => [i.plaka, 2025, +i.aliciPayi.toFixed(6), +i.buyume.toFixed(1), i.aliciResmi ? 'resmi' : 'tahmin']));
sql += insert('il_lojistik', ['plaka', 'yil', 'ort_teslim_saat', 'kargo_maliyet_endeksi', 'istanbul_mesafe_km', 'veri_turu'],
  il.map((i) => [i.plaka, 2025, +i.teslim.toFixed(1), +i.kargoEndeks.toFixed(1), Math.round(i.mesafe), 'tahmin']));
sql += insert('teslimat_nokta_turleri', ['id', 'kod', 'ad', 'aciklama'], NOKTA_TURLERI);
sql += insert('il_teslimat_noktalari', ['plaka', 'nokta_turu_id', 'adet', 'veri_turu'], [
  ...il.map((i) => [i.plaka, 1, i.gelal, 'tahmin']),
  ...il.filter((i) => i.dolap > 0).map((i) => [i.plaka, 2, i.dolap, 'tahmin']),
]);
sql += insert('il_satici_uretim', ['plaka', 'yil', 'satici_sayisi', 'ihracat_milyon_usd', 'ihracat_veri_turu'],
  il.map((i) => [i.plaka, 2025, i.saticiSayisi, +i.ihracat.toFixed(1), i.ihracatResmi ? 'resmi' : 'tahmin']));

sql += blok('E. Kategori');
sql += insert('kategoriler', ['id', 'ad', 'hacim_milyar_tl', 'hacim_veri_turu', 'iade_orani', 'iade_veri_turu', 'komisyon_orani', 'buyume_orani', 'eticaret_payi'],
  K.kategoriler.map(([ad, h, hr, tp, iade, ir, kom, buy], k) => [k + 1, ad, h, hr ? 'resmi' : 'tahmin', iade, ir ? 'resmi' : 'tahmin', kom, buy, tp]));
const sezon = [];
K.kategoriler.forEach(([ad], k) => K.kategoriSezon[ad].forEach((c, m) => sezon.push([k + 1, m + 1, c])));
sql += insert('kategori_sezon', ['kategori_id', 'ay', 'katsayi'], sezon);
sql += insert('bolge_kategori_tercihleri', ['bolge_id', 'kategori_id', 'sira', 'en_cok_satan_urun', 'donem'],
  BOLGELER.map((b, k) => [k + 1, kategoriNo(K.bolgeFavori[b][1]), 1, K.bolgeFavori[b][0], '2025 ilk yarı']));

sql += blok('F. Senaryo');
sql += insert('piyasa_senaryolari', ['kod', 'ad', 'sira', 'reel_buyume', 'talep_carpani', 'lojistik_iyilesme', 'satici_buyume', 'satici_esneklik', 'aciklama'], S.piyasaSenaryolari);
sql += insert('senaryo_parametreleri', ['id', 'soru_kodu', 'anahtar', 'ad', 'birim', 'tip', 'min_deger', 'max_deger', 'adim', 'varsayilan', 'aciklama'],
  S.parametreler.map((p, k) => [k + 1, ...p]));
sql += insert('model_varsayimlari', ['soru_kodu', 'anahtar', 'deger', 'birim', 'aciklama'], S.modelVarsayimlari);
sql += insert('senaryolar', ['id', 'soru_kodu', 'ad', 'piyasa_kodu', 'aciklama', 'olusturan_id'],
  S.ornekSenaryolar.map(([soru, ad, pk, , ac], k) => [k + 1, soru, ad, pk, ac || null, 1]));
// Örnek senaryoların parametre değerleri: verilmeyen kaydırıcılar (ör. ortak enflasyon) varsayılan değeri alır
const spd = [];
S.ornekSenaryolar.forEach(([soru, , , deger], k) => {
  S.parametreler.forEach(([psoru, anahtar, , , , , , , vars], pi) => {
    if (psoru === soru || psoru === 'ORTAK') spd.push([k + 1, pi + 1, anahtar in deger ? deger[anahtar] : vars]);
  });
});
sql += insert('senaryo_parametre_degerleri', ['senaryo_id', 'parametre_id', 'deger'], spd);

sql += `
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
`;

const hedef = path.join(__dirname, '..', 'trendyol_kds.sql');
fs.writeFileSync(hedef, sql, 'utf8');
console.log('Yazıldı:', hedef, (sql.length / 1024).toFixed(1) + ' KB');
const kontrol = (ad, f) => console.log(ad.padEnd(24), f().toFixed(2));
kontrol('pazar payı toplamı', () => il.reduce((a, i) => a + i.aliciPayi, 0));
kontrol('ağırlıklı teslim (saat)', () => il.reduce((a, i) => a + i.teslim * i.aliciPayi, 0) / 100);
kontrol('ağırlıklı büyüme', () => il.reduce((a, i) => a + i.buyume * i.aliciPayi, 0) / 100);
