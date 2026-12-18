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

    const [rows] = await db.query(
      `SELECT y.id, y.kullanici_adi, y.ad_soyad, y.sifre_hash, r.kod AS rol,
              (SELECT GROUP_CONCAT(t.kod) FROM rol_yetkileri ry JOIN yetkiler t ON t.id = ry.yetki_id WHERE ry.rol_id = y.rol_id) AS yetkiler
       FROM yoneticiler y JOIN roller r ON r.id = y.rol_id
       WHERE y.kullanici_adi = ? AND y.aktif = 1`, [kullaniciAdi]);
    const yonetici = rows[0];
    const basarili = !!yonetici && (await bcrypt.compare(sifre, yonetici.sifre_hash));
    // Denetim izi: her deneme giris_kayitlari tablosuna yazılır
    await db.query('INSERT INTO giris_kayitlari (yonetici_id, kullanici_adi, basarili, ip_adresi) VALUES (?, ?, ?, ?)',
      [yonetici ? yonetici.id : null, String(kullaniciAdi).slice(0, 50), basarili, String(req.ip || '').slice(0, 45) || null]);
    if (!basarili) {
      hataliDeneme(req.ip);
      return res.status(401).json({ hata: 'Kullanıcı adı veya şifre hatalı.' });
    }
    denemeler.delete(req.ip);
    req.session.regenerate((err) => {
      if (err) return next(err);
      req.session.yonetici = { id: yonetici.id, kullaniciAdi: yonetici.kullanici_adi, adSoyad: yonetici.ad_soyad, rol: yonetici.rol,
        yetkiler: (yonetici.yetkiler || '').split(',').filter(Boolean) };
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
