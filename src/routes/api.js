const express = require('express');
const db = require('../db');
const kds = require('../services/kds');
const senaryo = require('../services/senaryo');

const router = express.Router();
const sar = (fn) => (req, res, next) => fn(req, res, next).catch(next);

// ---- Veritabanı okuma yardımcıları ----
const iller = async () => (await db.query('SELECT * FROM v_il_ozet ORDER BY plaka'))[0];
async function kategoriVerisi() {
  const [[kategoriler], [sezonSatir]] = await Promise.all([
    db.query('SELECT * FROM v_kategori_matris ORDER BY id'),
    db.query('SELECT kategori_id, ay, katsayi FROM kategori_sezon ORDER BY kategori_id, ay'),
  ]);
  const sezon = kategoriler.map((k) => ({ id: k.id, ad: k.ad, aylar: sezonSatir.filter((s) => s.kategori_id === k.id).map((s) => s.katsayi) }));
  return { kategoriler, sezon };
}
async function kampanya() {
  const [{ sezon }, [[kampanyalar], [endeks], [odeme]]] = await Promise.all([
    kategoriVerisi(),
    Promise.all([
      db.query("SELECT ad, tur_kodu AS tur, DATE_FORMAT(baslangic, '%Y-%m-%d') AS baslangic, DATE_FORMAT(bitis, '%Y-%m-%d') AS bitis, aciklama FROM kampanya_donemleri ORDER BY baslangic"),
      db.query('SELECT yil, ay, bkm_reel_endeks, eticaret_payi FROM aylik_talep_endeksi ORDER BY yil, ay'),
      db.query('SELECT ad, pay FROM v_odeme_yontemleri ORDER BY pay DESC'),
    ]),
  ]);
  return kds.kampanyaTakvimi(kampanyalar, sezon, endeks, odeme);
}
async function kategori() {
  const { kategoriler, sezon } = await kategoriVerisi();
  const gelecekAy = ((new Date().getMonth() + 1) % 12) + 1;
  return { ...kds.kategoriGorunumu(kategoriler, sezon, gelecekAy, 6), sezon };
}
const fmt = (v, b = 1) => Number(v).toLocaleString('tr-TR', { minimumFractionDigits: b, maximumFractionDigits: b });
const kisa = (ad) => ad.split(/[,/]/)[0].trim();

router.get('/ben', (req, res) => res.json(req.session.yonetici));

// Genel bakış: temel göstergeler + her soru için öne çıkan veriler (yorum ve karar yöneticiye aittir)
router.get('/ozet', sar(async (req, res) => {
  const [il, [yillik], [bolgeler], kp, kt] = await Promise.all([
    iller(),
    db.query('SELECT yil, hacim_milyar_tl, buyume_orani FROM yillik_eticaret ORDER BY yil'),
    db.query('SELECT * FROM v_bolge_ozet ORDER BY hacim_milyar_tl DESC'),
    kampanya(), kategori(),
  ]);
  const son = yillik[yillik.length - 1];
  const p = kds.bolgeselPazar(il), l = kds.lojistikGorunumu(il), s = kds.saticiUretim(il);
  res.json({
    kpi: {
      hacim_milyar_tl: son.hacim_milyar_tl, buyume_orani: son.buyume_orani, yil: son.yil,
      ort_teslim_saat: kds.TR_TESLIM, satici_sayisi: s.ozet.toplam_satici,
      gelal_nokta: il.reduce((a, i) => a + i.gelal_nokta, 0),
    },
    yillik, bolgeler,
    sorular: [
      { soru: 'S1', sayfa: 'butce', baslik: 'Reklam bütçesi', veriler: [
        ['Büyükşehirlerin satış payı', `%${fmt(p.buyuksehir.pazar_payi)}`], ['Büyükşehirlerin nüfus payı', `%${fmt(p.buyuksehir.nufus_payi)}`],
        ['Büyükşehirlerde büyüme', `%${fmt(p.buyuksehir.buyume_orani)}`], ['Diğer 78 ilde büyüme', `%${fmt(p.anadolu.buyume_orani)}`]] },
      { soru: 'S2', sayfa: 'kampanya', baslik: 'Kampanya & ödeme', veriler: [
        ['En yoğun ay', `${kp.ozet.zirve.ay} (×${fmt(kp.ozet.zirve.katsayi, 2)})`], ['En sakin ay', `${kp.ozet.dip.ay} (×${fmt(kp.ozet.dip.katsayi, 2)})`],
        ['Sıradaki dönem', kp.ozet.sonraki.ad], ['Kartla ödeme payı', `%${fmt(kp.ozet.kart_payi)}`]] },
      { soru: 'S3', sayfa: 'lojistik', baslik: 'Lojistik & Gel-Al', veriler: [
        ['Türkiye ort. teslim', `${fmt(l.ozet.tr_teslim)} sa`], ['En yavaş bölge', `${l.bolgeler[0].bolge} · ${fmt(l.bolgeler[0].ort_teslim_saat)} sa`],
        ['55 saati aşan il', `${l.ozet.uzun_teslim_il}`], ['Akıllı dolabı olmayan il', `${l.ozet.dolapsiz_il}`]] },
      { soru: 'S4', sayfa: 'satici', baslik: 'Satıcı & komisyon', veriler: [
        ['Marmara satıcı payı', `%${fmt(s.ozet.marmara_payi)}`], ['Üretimi satıcısının 1,5 katından büyük il', `${s.ozet.acik_il}`],
        ['En büyük fark', `${s.ozet.en_yuksek.ad} (${fmt(s.ozet.en_yuksek.oran)}×)`]] },
      { soru: 'S5', sayfa: 'kategori', baslik: 'Kategori & stok', veriler: [
        ['En büyük kategori', kisa(kt.ozet.buyuk.ad)], ['En hızlı büyüyen', `${kisa(kt.ozet.hizli.ad)} · %${fmt(kt.ozet.hizli.buyume_orani)}`],
        ['En yüksek net katkı', `${kisa(kt.ozet.karli.ad)} · %${fmt(kt.ozet.karli.net_katki)}`]] },
    ],
  });
}));

router.get('/pazar', sar(async (req, res) => res.json(kds.bolgeselPazar(await iller()))));       // S1
router.get('/kampanya', sar(async (req, res) => res.json(await kampanya())));                       // S2
router.get('/lojistik', sar(async (req, res) => res.json(kds.lojistikGorunumu(await iller()))));   // S3
router.get('/satici', sar(async (req, res) => res.json(kds.saticiUretim(await iller()))));         // S4
router.get('/kategori', sar(async (req, res) => res.json(await kategori())));                       // S5

// Haritada tıklanan ilin verileri ve Türkiye geneliyle kıyası
router.get('/il/:plaka', sar(async (req, res) => {
  const plaka = Number(req.params.plaka);
  const il = await iller();
  const satir = il.find((i) => i.plaka === plaka);
  if (!satir) return res.status(404).json({ hata: 'İl bulunamadı.' });
  const t = (f) => il.reduce((a, i) => a + f(i), 0);
  const tNufus = t((i) => i.nufus);
  res.json({
    il: satir,
    nufus_payi: +((satir.nufus / tNufus) * 100).toFixed(2),
    satici_payi: +((satir.satici_sayisi / t((i) => i.satici_sayisi)) * 100).toFixed(2),
    uretim_payi: +((satir.ihracat_milyon_usd / t((i) => i.ihracat_milyon_usd)) * 100).toFixed(2),
    tr: {
      kisi_basi_tl: Math.round((t((i) => i.hacim_milyar_tl) * 1e9) / tNufus), buyume_orani: kds.TR_BUYUME, ort_teslim_saat: kds.TR_TESLIM,
      gelal_100bin: +((t((i) => i.gelal_nokta) / tNufus) * 1e5).toFixed(1),
    },
  });
}));

// =====================================================================
// SENARYO ANALİZİ (6 ay / 12 ay)
// =====================================================================
// Model girdileri sık değişmez; kaydırıcı sürüklenirken veritabanını yormamak için 60 sn önbellek
let senaryoOnbellek = null;
async function senaryoVerisi() {
  if (senaryoOnbellek && Date.now() - senaryoOnbellek.zaman < 60000) return senaryoOnbellek.veri;
  const [il, { kategoriler, sezon }, kp, [[yillik], [piyasalar], [tanimlar], [varsayimlar], [kampanyalar]]] = await Promise.all([
    iller(), kategoriVerisi(), kampanya(),
    Promise.all([
      db.query('SELECT yil, hacim_milyar_tl FROM yillik_eticaret ORDER BY yil'),
      db.query('SELECT * FROM piyasa_senaryolari ORDER BY sira'),
      db.query(`SELECT id, soru_kodu AS soru, anahtar, ad, birim, tip, min_deger, max_deger, adim, varsayilan, aciklama
                FROM senaryo_parametreleri ORDER BY id`),
      db.query('SELECT soru_kodu AS soru, anahtar, deger, birim, aciklama FROM model_varsayimlari ORDER BY soru_kodu, anahtar'),
      db.query("SELECT ad, tur_kodu AS tur, DATE_FORMAT(baslangic, '%Y-%m-%d') AS baslangic, DATE_FORMAT(bitis, '%Y-%m-%d') AS bitis FROM kampanya_donemleri"),
    ]),
  ]);
  const veri = { iller: il, kategoriler, sezon, mevsim: kp.mevsim, kampanyalar, yillik, piyasalar, tanimlar, varsayimlar };
  senaryoOnbellek = { zaman: Date.now(), veri };
  return veri;
}
const SORULAR = ['S1', 'S2', 'S3', 'S4', 'S5'];
// Silme yetkisi rol_yetkileri tablosundan gelir (girişte oturuma yazılır)
const yetkili = (ben, kod) => (ben.yetkiler || []).includes(kod);
const silebilir = (ben, s) => yetkili(ben, 'senaryo_sil_tumu') || (s.olusturan_id === ben.id && yetkili(ben, 'senaryo_sil_kendi'));
const jsonOku = (x) => (typeof x === 'string' ? JSON.parse(x) : x || {}); // MariaDB JSON'u metin döndürür

// Ekranların kaydırıcı tanımları, piyasa senaryoları ve model varsayımları
router.get('/senaryo/tanim', sar(async (req, res) => {
  const v = await senaryoVerisi();
  res.json({
    piyasalar: v.piyasalar, parametreler: v.tanimlar, varsayimlar: v.varsayimlar, metrikler: senaryo.METRIKLER,
    kategoriler: v.kategoriler.map((k) => ({ id: k.id, ad: k.ad })),
  });
}));

// Kaydırıcı değerleriyle 6 / 12 aylık tahmini hesaplar (üç piyasa senaryosunda)
router.post('/senaryo/hesapla', sar(async (req, res) => {
  const { soru, parametreler } = req.body || {};
  if (!SORULAR.includes(soru)) return res.status(400).json({ hata: 'Geçersiz soru.' });
  res.json(senaryo.hesapla(soru, parametreler || {}, await senaryoVerisi()));
}));

// Duyarlılık: bir kaydırıcının tüm aralığında 6 / 12 ay sonuçları (diğer kaydırıcılar sabit)
router.post('/senaryo/duyarlilik', sar(async (req, res) => {
  const { soru, parametreler, anahtar, piyasa } = req.body || {};
  if (!SORULAR.includes(soru)) return res.status(400).json({ hata: 'Geçersiz soru.' });
  try { res.json(senaryo.duyarlilik(soru, parametreler || {}, anahtar, await senaryoVerisi(), piyasa)); }
  catch (e) { if (e.durum) return res.status(e.durum).json({ hata: e.message }); throw e; }
}));

// Genel e-ticaret hacminin 12 aylık tahmini (Kötümser / Baz / İyimser)
router.get('/senaryo/pazar', sar(async (req, res) => res.json(senaryo.pazarTahmini(await senaryoVerisi()))));

// Kayıtlı senaryolar: sonuçlar her istekte güncel modelle yeniden hesaplanır
router.get('/senaryolar', sar(async (req, res) => {
  const soru = req.query.soru;
  if (soru && !SORULAR.includes(soru)) return res.status(400).json({ hata: 'Geçersiz soru.' });
  const [satirlar] = await db.query(
    `SELECT id, soru, ad, piyasa_kodu, piyasa_adi, parametreler, aciklama, olusturan_id, olusturan,
            DATE_FORMAT(olusturma_tarihi, '%Y-%m-%d %H:%i') AS tarih
     FROM v_senaryolar ${soru ? 'WHERE soru = ?' : ''} ORDER BY soru, id`, soru ? [soru] : []);
  const v = await senaryoVerisi();
  const ben = req.session.yonetici;
  res.json(satirlar.map((s) => {
    const h = senaryo.hesapla(s.soru, jsonOku(s.parametreler), v);
    // 12 aylık seyir: senaryonun ve varsayılan değerlerin (S5'te aynı kategorinin) ay ay değerleri
    const vs = senaryo.hesapla(s.soru, h.parametreler.kategori_id ? { kategori_id: h.parametreler.kategori_id } : {}, v);
    return { ...s, parametreler: h.parametreler, metrikler: h.metrikler,
      sonuc: h.sonuclar[s.piyasa_kodu]?.metrikler, aralik: { kotumser: h.sonuclar.kotumser?.metrikler, iyimser: h.sonuclar.iyimser?.metrikler },
      aylar: h.donem.aylar, seyir: h.sonuclar[s.piyasa_kodu]?.seyir, varsayilan_seyir: vs.sonuclar[s.piyasa_kodu]?.seyir,
      silinebilir: silebilir(ben, s) };
  }));
}));

router.post('/senaryolar', sar(async (req, res) => {
  const { soru, ad, piyasa_kodu: pk = 'baz', parametreler, aciklama } = req.body || {};
  if (!yetkili(req.session.yonetici, 'senaryo_kaydet')) return res.status(403).json({ hata: 'Senaryo kaydetme yetkiniz yok.' });
  if (!SORULAR.includes(soru)) return res.status(400).json({ hata: 'Geçersiz soru.' });
  const temizAd = String(ad || '').trim().slice(0, 80);
  if (!temizAd) return res.status(400).json({ hata: 'Senaryoya bir ad verin.' });
  const v = await senaryoVerisi();
  if (!v.piyasalar.some((x) => x.kod === pk)) return res.status(400).json({ hata: 'Geçersiz piyasa senaryosu.' });
  const p = senaryo.parametreleriHazirla(soru, parametreler || {}, v.tanimlar);
  // Senaryo başlığı ve kaydırıcı değerleri (ara tablo) tek işlemde yazılır
  const baglanti = await db.getConnection();
  try {
    await baglanti.beginTransaction();
    const [r] = await baglanti.query('INSERT INTO senaryolar (soru_kodu, ad, piyasa_kodu, aciklama, olusturan_id) VALUES (?, ?, ?, ?, ?)',
      [soru, temizAd, pk, String(aciklama || '').trim().slice(0, 255) || null, req.session.yonetici.id]);
    const degerler = v.tanimlar.filter((d) => d.anahtar in p && (d.soru === soru || d.soru === 'ORTAK')).map((d) => [r.insertId, d.id, p[d.anahtar]]);
    if (degerler.length) await baglanti.query('INSERT INTO senaryo_parametre_degerleri (senaryo_id, parametre_id, deger) VALUES ?', [degerler]);
    await baglanti.commit();
    res.status(201).json({ id: r.insertId });
  } catch (e) {
    await baglanti.rollback();
    throw e;
  } finally {
    baglanti.release();
  }
}));

router.delete('/senaryolar/:id', sar(async (req, res) => {
  const [[s]] = await db.query('SELECT id, olusturan_id FROM senaryolar WHERE id = ?', [Number(req.params.id)]);
  if (!s) return res.status(404).json({ hata: 'Senaryo bulunamadı.' });
  if (!silebilir(req.session.yonetici, s)) return res.status(403).json({ hata: 'Bu senaryoyu yalnızca kaydeden kişi veya direktör silebilir.' });
  await db.query('DELETE FROM senaryolar WHERE id = ?', [s.id]); // parametre değerleri ON DELETE CASCADE ile silinir
  res.json({ silindi: true });
}));

router.get('/kaynaklar', sar(async (req, res) => res.json((await db.query('SELECT ad, url, kullanim FROM kaynaklar ORDER BY id'))[0])));

module.exports = router;
