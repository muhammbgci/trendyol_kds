require('dotenv').config();
const path = require('path');
const express = require('express');
const session = require('express-session');
const { girisGerekli } = require('./src/middleware/auth');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const PUBLIC = path.join(__dirname, 'public');

app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));
app.use(session({
  name: 'kds.sid',
  secret: process.env.SESSION_SECRET || 'gelistirme-icin-gizli-anahtar',
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', maxAge: 8 * 60 * 60 * 1000 },
}));

// Herkese açık dosyalar (giriş ekranı ve onun kullandığı statik dosyalar)
app.use('/css', express.static(path.join(PUBLIC, 'css')));
app.use('/img', express.static(path.join(PUBLIC, 'img')));
app.use('/data', express.static(path.join(PUBLIC, 'data')));
app.use('/js', express.static(path.join(PUBLIC, 'js')));
app.use('/vendor/chart.js', express.static(path.join(__dirname, 'node_modules', 'chart.js', 'dist')));

app.get('/giris', (req, res) => {
  if (req.session.yonetici) return res.redirect('/');
  res.sendFile(path.join(PUBLIC, 'login.html'));
});

app.use('/auth', require('./src/routes/auth'));
app.use('/api', girisGerekli, require('./src/routes/api'));

// Korunan dashboard
app.get(['/', '/index.html'], girisGerekli, (req, res) => res.sendFile(path.join(PUBLIC, 'index.html')));

// Hata yakalayıcı
app.use((err, req, res, next) => {
  console.error(err);
  const dbHatasi = ['ECONNREFUSED', 'ER_BAD_DB_ERROR', 'ER_NO_SUCH_TABLE'].includes(err.code) || String(err.code || '').startsWith('ER_ACCESS_DENIED');
  const mesaj = dbHatasi
    ? 'Veritabanına bağlanılamadı. .env ayarlarını ve trendyol_kds.sql dosyasının içe aktarıldığını kontrol edin.'
    : 'Sunucu hatası oluştu.';
  res.status(500).json({ hata: mesaj });
});

app.listen(PORT, () => console.log(`Trendyol KDS çalışıyor: http://localhost:${PORT}`));
