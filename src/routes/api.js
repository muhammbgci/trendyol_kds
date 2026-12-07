const express = require('express');
const db = require('../db');
const kds = require('../services/kds');

const router = express.Router();
const sar = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const sayi = (v, varsayilan, min, max) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : varsayilan;
};
const illeriGetir = async () => (await db.query('SELECT * FROM v_il_ozet ORDER BY plaka'))[0];

router.get('/ben', (req, res) => res.json(req.session.yonetici));

// Genel bakış
router.get('/ozet', sar(async (req, res) => {
  const [[gostergeler], [yillik], [odeme], [kart], [bolgeler], [aylik]] = await Promise.all([
    db.query('SELECT * FROM genel_gostergeler'),
    db.query('SELECT * FROM yillik_eticaret ORDER BY yil'),
    db.query('SELECT ad, pay FROM odeme_yontemleri WHERE yil = 2025 ORDER BY pay DESC'),
    db.query('SELECT ad, tutar_milyar_tl, buyume FROM kart_turleri WHERE yil = 2025 ORDER BY tutar_milyar_tl DESC'),
    db.query('SELECT * FROM v_bolge_ozet ORDER BY hacim_milyar_tl DESC'),
    db.query('SELECT ay, eticaret_ticaret_payi FROM aylik_odeme_endeksi WHERE yil = 2025 ORDER BY ay'),
  ]);
  const g = Object.fromEntries(gostergeler.map((x) => [x.kod, x]));
  res.json({ gostergeler: g, yillik, odeme, kart, bolgeler, aylikPay: aylik });
}));

router.get('/iller', sar(async (req, res) => res.json(await illeriGetir())));

// Soru 1: Reklam bütçesi dağılımı
router.post('/butce/hesapla', sar(async (req, res) => {
  const b = req.body || {};
  const toplamButce = sayi(b.toplamButce, 500, 1, 1e6);
  const a = b.agirliklar || {};
  const agirliklar = {
    hacim: sayi(a.hacim, 50, 0, 100), buyume: sayi(a.buyume, 20, 0, 100),
    potansiyel: sayi(a.potansiyel, 20, 0, 100), lojistik: sayi(a.lojistik, 10, 0, 100),
  };
  res.json(kds.butceDagitimi(await illeriGetir(), toplamButce, agirliklar));
}));

// Bütçe senaryoları (kaydet / listele / sil)
router.get('/senaryolar', sar(async (req, res) => {
  const [rows] = await db.query(
    `SELECT s.id, s.ad, s.toplam_butce_milyon_tl, s.agirliklar, s.sonuc, s.olusturma_tarihi, y.ad_soyad
     FROM butce_senaryolari s JOIN yoneticiler y ON y.id = s.yonetici_id ORDER BY s.olusturma_tarihi DESC`);
  const coz = (v) => (typeof v === 'string' ? JSON.parse(v) : v);
  res.json(rows.map((r) => ({ ...r, agirliklar: coz(r.agirliklar), sonuc: coz(r.sonuc) })));
}));

router.post('/senaryolar', sar(async (req, res) => {
  const { ad, toplamButce, agirliklar } = req.body || {};
  const temizAd = String(ad || '').trim().slice(0, 100);
  if (!temizAd) return res.status(400).json({ hata: 'Senaryo adı zorunludur.' });
  const tb = sayi(toplamButce, 500, 1, 1e6);
  const w = {
    hacim: sayi(agirliklar?.hacim, 50, 0, 100), buyume: sayi(agirliklar?.buyume, 20, 0, 100),
    potansiyel: sayi(agirliklar?.potansiyel, 20, 0, 100), lojistik: sayi(agirliklar?.lojistik, 10, 0, 100),
  };
  const sonuc = kds.butceDagitimi(await illeriGetir(), tb, w);
  const ozet = { bolgeler: sonuc.bolgeler, ilk10: sonuc.iller.slice(0, 10).map(({ ad, butce_milyon_tl }) => ({ ad, butce_milyon_tl })), ...sonuc.ozet };
  delete ozet.yukselen_anadolu;
  const [r] = await db.query(
    'INSERT INTO butce_senaryolari (yonetici_id, ad, toplam_butce_milyon_tl, agirliklar, sonuc) VALUES (?, ?, ?, ?, ?)',
    [req.session.yonetici.id, temizAd, tb, JSON.stringify(w), JSON.stringify(ozet)]);
  res.status(201).json({ id: r.insertId });
}));

router.delete('/senaryolar/:id', sar(async (req, res) => {
  const [r] = await db.query('DELETE FROM butce_senaryolari WHERE id = ?', [Number(req.params.id)]);
  if (!r.affectedRows) return res.status(404).json({ hata: 'Senaryo bulunamadı.' });
  res.json({ basarili: true });
}));

// Soru 2: Kampanya takvimi ve ödeme seçenekleri
router.get('/kampanya', sar(async (req, res) => {
  const [[endeks], [kampanyalar], [odeme], [kart]] = await Promise.all([
    db.query('SELECT * FROM aylik_odeme_endeksi ORDER BY yil, ay'),
    db.query("SELECT id, ad, tur, DATE_FORMAT(baslangic, '%Y-%m-%d') AS baslangic, DATE_FORMAT(bitis, '%Y-%m-%d') AS bitis, aciklama FROM kampanya_donemleri ORDER BY baslangic"),
    db.query('SELECT ad, pay FROM odeme_yontemleri WHERE yil = 2025 ORDER BY pay DESC'),
    db.query('SELECT ad, tutar_milyar_tl, buyume FROM kart_turleri WHERE yil = 2025 ORDER BY tutar_milyar_tl DESC'),
  ]);
  res.json({
    endeks, gecmis: kampanyalar, odeme, kart,
    mevsimsellik: kds.mevsimsellik(endeks),
    plan: kds.kampanyaTakvimi(kampanyalar),
  });
}));

// Soru 3: Lojistik
router.get('/lojistik', sar(async (req, res) => res.json(kds.lojistikOnceligi(await illeriGetir()))));

// Soru 4: Satıcı teşvik / komisyon indirimi
router.get('/satici', sar(async (req, res) => res.json(kds.saticiTesvik(await illeriGetir()))));

// Soru 5: Kategori önceliklendirme
router.get('/kategori', sar(async (req, res) => {
  const [[kategoriler], [talepler]] = await Promise.all([
    db.query('SELECT * FROM kategoriler ORDER BY id'),
    db.query('SELECT * FROM kategori_aylik_talep'),
  ]);
  const secenek = {
    baslangicAy: sayi(req.query.baslangicAy, new Date().getMonth() + 2 > 12 ? 1 : new Date().getMonth() + 2, 1, 12),
    ufuk: sayi(req.query.ufuk, 6, 1, 12),
  };
  res.json({
    ...secenek,
    kategoriler: kds.kategoriMatrisi(kategoriler, talepler, secenek),
    sezon: kategoriler.map((k) => ({ id: k.id, ad: k.ad, aylar: talepler.filter((t) => t.kategori_id === k.id).sort((a, b) => a.ay - b.ay).map((t) => t.sezon_katsayisi) })),
  });
}));

router.get('/kaynaklar', sar(async (req, res) => res.json((await db.query('SELECT * FROM kaynaklar ORDER BY id'))[0])));

module.exports = router;
