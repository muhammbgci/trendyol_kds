const express = require('express');
const db = require('../db');
const kds = require('../services/kds');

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
      db.query("SELECT ad, tur, DATE_FORMAT(baslangic, '%Y-%m-%d') AS baslangic, DATE_FORMAT(bitis, '%Y-%m-%d') AS bitis, aciklama FROM kampanya_donemleri ORDER BY baslangic"),
      db.query('SELECT yil, ay, bkm_reel_endeks, eticaret_payi FROM aylik_talep_endeksi ORDER BY yil, ay'),
      db.query('SELECT ad, pay FROM odeme_yontemleri ORDER BY pay DESC'),
    ]),
  ]);
  return kds.kampanyaTakvimi(kampanyalar, sezon, endeks, odeme);
}
async function kategori() {
  const { kategoriler, sezon } = await kategoriVerisi();
  const gelecekAy = ((new Date().getMonth() + 1) % 12) + 1;
  return kds.kategoriGorunumu(kategoriler, sezon, gelecekAy, 6);
}
const fmt = (v, b = 1) => Number(v).toLocaleString('tr-TR', { minimumFractionDigits: b, maximumFractionDigits: b });
const kisa = (ad) => ad.split(/[,/]/)[0].trim();

router.get('/ben', (req, res) => res.json(req.session.yonetici));

// Genel bakış: temel göstergeler + her soru için öne çıkan veriler (yorum ve karar yöneticiye aittir)
router.get('/ozet', sar(async (req, res) => {
  const [il, [yillik], [bolgeler], kp, kt] = await Promise.all([
    iller(),
    db.query('SELECT * FROM yillik_eticaret ORDER BY yil'),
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

router.get('/kaynaklar', sar(async (req, res) => res.json((await db.query('SELECT ad, url, kullanim FROM kaynaklar ORDER BY id'))[0])));

module.exports = router;
