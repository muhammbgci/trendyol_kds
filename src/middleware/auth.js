// Oturum açmamış kullanıcıyı API'de 401 ile, sayfalarda giriş ekranına yönlendirerek durdurur.
function girisGerekli(req, res, next) {
  if (req.session && req.session.yonetici) return next();
  if (req.originalUrl.startsWith('/api/')) return res.status(401).json({ hata: 'Oturum açmanız gerekiyor.' });
  return res.redirect('/giris');
}

module.exports = { girisGerekli };
