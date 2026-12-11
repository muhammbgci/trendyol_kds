const express = require('express');
const db = require('../db');
const kds = require('../services/kds');

const router = express.Router();
const sar = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const sayi = (v, varsayilan, min, max) => {
  const n = Number(v);
  return v !== undefined && v !== '' && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : varsayilan;
};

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
      db.query("SELECT ad, tur, DATE_FORMAT(baslangic, '%Y-%m-%d') AS baslangic, DATE_FORMAT(bitis, '%Y-%m-%d') AS bitis, odeme_onerisi FROM kampanya_donemleri ORDER BY baslangic"),
      db.query('SELECT yil, ay, bkm_reel_endeks, eticaret_payi FROM aylik_talep_endeksi ORDER BY yil, ay'),
      db.query('SELECT ad, pay FROM odeme_yontemleri ORDER BY pay DESC'),
    ]),
  ]);
  return kds.kampanyaPlani(kampanyalar, sezon, endeks, odeme);
}
async function kategori() {
  const { kategoriler, sezon } = await kategoriVerisi();
  const gelecekAy = ((new Date().getMonth() + 1) % 12) + 1;
  return kds.kategoriMatrisi(kategoriler, sezon, gelecekAy, 6);
}

router.get('/ben', (req, res) => res.json(req.session.yonetici));

// Genel bakış: temel göstergeler + 5 sorunun kısa cevabı
router.get('/ozet', sar(async (req, res) => {
  const [il, [yillik], [bolgeler], kp, kt] = await Promise.all([
    iller(),
    db.query('SELECT * FROM yillik_eticaret ORDER BY yil'),
    db.query('SELECT * FROM v_bolge_ozet ORDER BY hacim_milyar_tl DESC'),
    kampanya(), kategori(),
  ]);
  const son = yillik[yillik.length - 1];
  const butce = kds.butceDagitimi(il);
  const loj = kds.lojistikOnceligi(il);
  const sat = kds.saticiTesvik(il);
  res.json({
    kpi: {
      hacim_milyar_tl: son.hacim_milyar_tl, buyume_orani: son.buyume_orani, yil: son.yil,
      ort_teslim_saat: kds.TR_TESLIM,
      satici_sayisi: sat.ozet.toplam_satici,
      gelal_nokta: il.reduce((a, i) => a + i.gelal_nokta, 0),
    },
    yillik, bolgeler,
    cevaplar: [
      { soru: 'S1', sayfa: 'butce', baslik: 'Reklam bütçesi', cevap: butce.karar },
      { soru: 'S2', sayfa: 'kampanya', baslik: 'Kampanya & ödeme', cevap: kp.karar },
      { soru: 'S3', sayfa: 'lojistik', baslik: 'Lojistik & Gel-Al', cevap: loj.karar },
      { soru: 'S4', sayfa: 'satici', baslik: 'Satıcı & komisyon', cevap: sat.karar },
      { soru: 'S5', sayfa: 'kategori', baslik: 'Kategori & stok', cevap: kt.karar },
    ],
  });
}));

// S1: ?toplam=500&odak=50
router.get('/butce', sar(async (req, res) => {
  res.json(kds.butceDagitimi(await iller(), sayi(req.query.toplam, 500, 1, 100000), sayi(req.query.odak, 50, 0, 100)));
}));
router.get('/kampanya', sar(async (req, res) => res.json(await kampanya())));
router.get('/lojistik', sar(async (req, res) => res.json(kds.lojistikOnceligi(await iller()))));
router.get('/satici', sar(async (req, res) => res.json(kds.saticiTesvik(await iller()))));
router.get('/kategori', sar(async (req, res) => res.json(await kategori())));

// Haritada tıklanan il için kısa karar kartı
router.get('/il/:plaka', sar(async (req, res) => {
  const plaka = Number(req.params.plaka);
  const il = await iller();
  const satir = il.find((i) => i.plaka === plaka);
  if (!satir) return res.status(404).json({ hata: 'İl bulunamadı.' });
  const b = kds.butceDagitimi(il, sayi(req.query.toplam, 500, 1, 100000), sayi(req.query.odak, 50, 0, 100)).iller.find((x) => x.plaka === plaka);
  const l = kds.lojistikOnceligi(il).iller.find((x) => x.plaka === plaka);
  const s = kds.saticiTesvik(il).iller.find((x) => x.plaka === plaka) || null;
  res.json({ il: satir, butce: b, lojistik: l, satici: s });
}));

// Kaydedilen kararlar (veritabanına yazma)
router.get('/kararlar', sar(async (req, res) => {
  const [rows] = await db.query(
    `SELECT k.id, k.soru, k.baslik, k.detay, k.parametreler, k.olusturma_tarihi, y.ad_soyad
       FROM karar_kayitlari k JOIN yoneticiler y ON y.id = k.yonetici_id
      ORDER BY k.olusturma_tarihi DESC, k.id DESC LIMIT 20`);
  res.json(rows.map((r) => ({ ...r, parametreler: typeof r.parametreler === 'string' ? JSON.parse(r.parametreler) : r.parametreler })));
}));
router.post('/kararlar', sar(async (req, res) => {
  const { soru, baslik, detay, parametreler } = req.body || {};
  if (!['S1', 'S2', 'S3', 'S4', 'S5'].includes(soru) || !baslik) return res.status(400).json({ hata: 'Soru ve başlık zorunludur.' });
  const [r] = await db.query('INSERT INTO karar_kayitlari (yonetici_id, soru, baslik, detay, parametreler) VALUES (?, ?, ?, ?, ?)',
    [req.session.yonetici.id, soru, String(baslik).slice(0, 150), detay ? String(detay).slice(0, 500) : null, JSON.stringify(parametreler || {})]);
  res.status(201).json({ id: r.insertId });
}));
router.delete('/kararlar/:id', sar(async (req, res) => {
  await db.query('DELETE FROM karar_kayitlari WHERE id = ?', [Number(req.params.id)]);
  res.json({ basarili: true });
}));

router.get('/kaynaklar', sar(async (req, res) => res.json((await db.query('SELECT ad, url, kullanim FROM kaynaklar ORDER BY id'))[0])));

module.exports = router;
