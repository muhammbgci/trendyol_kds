const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');

const router = express.Router();

// Basit kaba kuvvet koruması: IP başına 15 dakikada en fazla 10 hatalı deneme
const denemeler = new Map();
const PENCERE = 15 * 60 * 1000;
function engelliMi(ip) {
  const k = denemeler.get(ip);
  if (!k) return false;
  if (Date.now() - k.ilk > PENCERE) { denemeler.delete(ip); return false; }
  return k.sayi >= 10;
}
function hataliDeneme(ip) {
  const k = denemeler.get(ip);
  if (!k || Date.now() - k.ilk > PENCERE) denemeler.set(ip, { sayi: 1, ilk: Date.now() });
  else k.sayi++;
}

router.post('/giris', async (req, res, next) => {
  try {
    const { kullaniciAdi, sifre } = req.body || {};
    if (!kullaniciAdi || !sifre) return res.status(400).json({ hata: 'Kullanıcı adı ve şifre zorunludur.' });
    if (engelliMi(req.ip)) return res.status(429).json({ hata: 'Çok fazla hatalı deneme. 15 dakika sonra tekrar deneyin.' });

    const [rows] = await db.query('SELECT id, kullanici_adi, ad_soyad, sifre_hash, rol FROM yoneticiler WHERE kullanici_adi = ?', [kullaniciAdi]);
    const yonetici = rows[0];
    if (!yonetici || !(await bcrypt.compare(sifre, yonetici.sifre_hash))) {
      hataliDeneme(req.ip);
      return res.status(401).json({ hata: 'Kullanıcı adı veya şifre hatalı.' });
    }
    denemeler.delete(req.ip);
    await db.query('UPDATE yoneticiler SET son_giris = NOW() WHERE id = ?', [yonetici.id]);
    req.session.regenerate((err) => {
      if (err) return next(err);
      req.session.yonetici = { id: yonetici.id, kullaniciAdi: yonetici.kullanici_adi, adSoyad: yonetici.ad_soyad, rol: yonetici.rol };
      res.json({ basarili: true, yonetici: req.session.yonetici });
    });
  } catch (e) { next(e); }
});

router.post('/cikis', (req, res) => {
  req.session.destroy(() => {
    res.clearCookie('kds.sid');
    res.json({ basarili: true });
  });
});

module.exports = router;
