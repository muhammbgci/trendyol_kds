/**
 * Trendyol KDS - Karar modelleri
 * ------------------------------------------------------------------
 * Her fonksiyon bir karar sorusunu (S1-S5) cevaplar. Modeller bilerek
 * basit tutulmuştur: her öneri, ekranda görülen göstergelerden ve
 * açıkça yazılmış ağırlıklardan türetilir.
 */

const toplam = (dizi, f = (x) => x) => dizi.reduce((a, x) => a + f(x), 0);
const yuvarla = (v, b = 1) => Math.round(v * 10 ** b) / 10 ** b;
const normalize = (dizi, f) => {
  const d = dizi.map(f);
  const mn = Math.min(...d), mx = Math.max(...d);
  return (x) => (mx === mn ? 0.5 : (f(x) - mn) / (mx - mn));
};
const medyan = (d) => { const s = [...d].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const TR_BUYUME = 52.2;   // ETBİS 2025
const TR_TESLIM = 42.2;   // ETBİS 2025, saat

/* ================================================================== *
 * S1 - Reklam bütçesi: büyükşehirler mi, yükselen Anadolu illeri mi?
 *   Bütçe payı = (1 − α) × pazar payı
 *              + α/2  × büyüme katkısı payı   (hacim × büyüme oranı)
 *              + α/2  × nüfus payı            (henüz kullanılmayan potansiyel)
 *   α = "büyüme odaklılık" (0 = bütçe yalnızca bugünkü satışlara göre,
 *        1 = bütçe yalnızca büyüme ve potansiyele göre dağıtılır)
 * ================================================================== */
function butceDagitimi(iller, toplamButce = 500, buyumeOdak = 50) {
  const a = Math.min(100, Math.max(0, buyumeOdak)) / 100;
  const tPazar = toplam(iller, (i) => i.pazar_payi);
  const tKatki = toplam(iller, (i) => i.hacim_milyar_tl * i.buyume_orani);
  const tNufus = toplam(iller, (i) => i.nufus);

  const liste = iller.map((i) => {
    const pazarPay = i.pazar_payi / tPazar;
    const pay = (1 - a) * pazarPay + (a / 2) * ((i.hacim_milyar_tl * i.buyume_orani) / tKatki) + (a / 2) * (i.nufus / tNufus);
    const carpan = pay / pazarPay; // >1: ile satış payından fazla bütçe
    return {
      plaka: i.plaka, ad: i.ad, bolge: i.bolge, buyuksehir: !!i.buyuksehir,
      pazar_payi: yuvarla(pazarPay * 100, 2), buyume_orani: i.buyume_orani,
      butce_payi: yuvarla(pay * 100, 2), butce_milyon_tl: yuvarla(pay * toplamButce, 2),
      fark_milyon_tl: yuvarla((pay - pazarPay) * toplamButce, 2),
      carpan: yuvarla(carpan, 2),
      karar: carpan >= 1.15 ? 'Artır' : carpan <= 0.9 ? 'Azalt' : 'Koru',
    };
  }).sort((x, y) => y.butce_milyon_tl - x.butce_milyon_tl);

  const bs = liste.filter((i) => i.buyuksehir);
  const bsPay = toplam(bs, (i) => i.butce_payi);
  const bsPazar = toplam(bs, (i) => i.pazar_payi);
  const artir = [...liste].filter((i) => i.karar === 'Artır').sort((x, y) => y.fark_milyon_tl - x.fark_milyon_tl);

  const bolgeler = {};
  liste.forEach((i) => {
    const b = (bolgeler[i.bolge] ||= { bolge: i.bolge, butce_milyon_tl: 0, pazar_payi: 0, butce_payi: 0 });
    b.butce_milyon_tl += i.butce_milyon_tl; b.pazar_payi += i.pazar_payi; b.butce_payi += i.butce_payi;
  });

  return {
    parametre: { toplamButce, buyumeOdak: a * 100 },
    ozet: {
      buyuksehir_payi: yuvarla(bsPay, 1), anadolu_payi: yuvarla(100 - bsPay, 1),
      buyuksehir_pazar_payi: yuvarla(bsPazar, 1),
      buyuksehir_milyon_tl: yuvarla((bsPay / 100) * toplamButce, 1),
      anadolu_milyon_tl: yuvarla(((100 - bsPay) / 100) * toplamButce, 1),
      artir_il_sayisi: artir.length,
      one_cikan: artir.slice(0, 5).map((i) => i.ad),
    },
    karar: `Reklam bütçesi büyükşehirlere (İstanbul, Ankara, İzmir) %${fmt(bsPay)}, diğer 78 ile %${fmt(100 - bsPay)} oranında dağıtılmalı. `
      + `Bütçesi en çok artırılacak iller: ${artir.slice(0, 3).map((i) => i.ad).join(', ')}.`,
    bolgeler: Object.values(bolgeler).map((b) => ({ ...b, butce_milyon_tl: yuvarla(b.butce_milyon_tl, 1), pazar_payi: yuvarla(b.pazar_payi, 1), butce_payi: yuvarla(b.butce_payi, 1) }))
      .sort((x, y) => y.butce_milyon_tl - x.butce_milyon_tl),
    iller: liste,
  };
}

/* ================================================================== *
 * S2 - Kampanya takvimi ve ödeme seçenekleri
 *   Aylık e-ticaret talep katsayısı (1,00 = ortalama ay):
 *     kartlı harcamanın aylık seyri (BKM reel endeks / yıl ortalaması, tam yıl verisi)
 *     × e-ticaretin o aydaki ticaret payı / yıllık ortalama pay (ETBİS 2025)
 * ================================================================== */
function mevsimsellik(endeks) {
  const tamYillar = [...new Set(endeks.map((r) => r.yil))]
    .filter((y) => endeks.filter((r) => r.yil === y && r.bkm_reel_endeks != null).length === 12);
  const harcama = Array.from({ length: 12 }, (_, k) => toplam(tamYillar, (y) => {
    const s = endeks.filter((r) => r.yil === y);
    return s.find((r) => r.ay === k + 1).bkm_reel_endeks / (toplam(s, (r) => r.bkm_reel_endeks) / 12);
  }) / (tamYillar.length || 1));
  const pay = Array.from({ length: 12 }, (_, k) => endeks.find((r) => r.ay === k + 1 && r.eticaret_payi != null)?.eticaret_payi ?? null);
  const varPay = pay.filter((p) => p != null), ortPay = toplam(varPay) / (varPay.length || 1);
  const ham = harcama.map((h, k) => (tamYillar.length ? h : 1) * (pay[k] != null ? pay[k] / ortPay : 1));
  const ort = toplam(ham) / 12;
  return ham.map((h, k) => ({ ay: AYLAR[k], katsayi: yuvarla(h / ort, 3) }));
}

function kampanyaPlani(kampanyalar, sezon, endeks, odeme, bugun = new Date()) {
  const gun = 86400000;
  const tekrarlar = (ad) => !/ramazan|kurban|siber/i.test(ad); // dini bayramlar her yıl kayar
  const plan = [];
  kampanyalar.forEach((k) => {
    const bas = new Date(k.baslangic), bit = new Date(k.bitis);
    if (tekrarlar(k.ad)) while (bit < bugun) { bas.setFullYear(bas.getFullYear() + 1); bit.setFullYear(bit.getFullYear() + 1); }
    if (bit < bugun) return;
    const kalan = Math.round((bas - bugun) / gun);
    if (kalan > 365) return;
    const ay = bas.getMonth();
    const kategori = sezon.map((s) => ({ ad: s.ad, k: s.aylar[ay] })).sort((x, y) => y.k - x.k)[0];
    plan.push({
      ad: k.ad.replace(/\s\d{4}$/, '') + ' ' + bas.getFullYear() + (k.ad.startsWith('Yılbaşı') ? '/' + (bas.getFullYear() + 1) : ''),
      tur: k.tur, baslangic: iso(bas), bitis: iso(bit), kalan_gun: Math.max(0, kalan),
      hazirlik: iso(new Date(bas - 45 * gun)), odeme_onerisi: k.odeme_onerisi, kategori: kategori.ad,
    });
  });
  plan.sort((x, y) => x.baslangic.localeCompare(y.baslangic));

  const mevsim = mevsimsellik(endeks);
  const zirve = [...mevsim].sort((x, y) => y.katsayi - x.katsayi)[0];
  const sonraki = plan.find((p) => p.kalan_gun >= 14 && p.tur !== 'sezon') || plan[0];
  const kart = odeme.find((o) => /kart/i.test(o.ad));
  return {
    mevsim, plan, odeme,
    ozet: { sonraki, zirve, kart_payi: kart ? kart.pay : null },
    karar: `Sıradaki kritik dönem ${sonraki.ad} (${tarihTR(sonraki.baslangic)}); hazırlık ${tarihTR(sonraki.hazirlik)} tarihinde başlamalı. `
      + `Yılın zirvesi ${zirve.ay}: kampanyalarda kredi kartına taksit, sezon geçişlerinde alışveriş kredisi öne çıkarılmalı.`,
  };
}

/* ================================================================== *
 * S3 - Lojistik: Trendyol Express ve Gel-Al nereye?
 *   Öncelik skoru = 0,4 × teslim süresi + 0,3 × Gel-Al açığı + 0,3 × büyüme
 *   (her biri 0-1 arasına normalize). Ek nokta = Türkiye ortalama
 *   yoğunluğuna ulaşmak için gereken nokta (yıllık en fazla ağın %50'si).
 * ================================================================== */
function lojistikOnceligi(iller) {
  const trYogunluk = (toplam(iller, (i) => i.gelal_nokta) / toplam(iller, (i) => i.nufus)) * 1e5;
  const nTeslim = normalize(iller, (i) => i.ort_teslim_saat);
  const nAcik = normalize(iller, (i) => -i.gelal_100bin);
  const nBuyume = normalize(iller, (i) => i.buyume_orani);
  const liste = iller.map((i) => {
    const skor = 0.4 * nTeslim(i) + 0.3 * nAcik(i) + 0.3 * nBuyume(i);
    const ihtiyac = Math.min(Math.max(0, Math.ceil((trYogunluk * i.nufus) / 1e5) - i.gelal_nokta), Math.ceil(i.gelal_nokta * 0.5));
    return {
      plaka: i.plaka, ad: i.ad, bolge: i.bolge, ort_teslim_saat: i.ort_teslim_saat, kargo_maliyet_endeksi: i.kargo_maliyet_endeksi,
      gelal_nokta: i.gelal_nokta, gelal_100bin: i.gelal_100bin, akilli_dolap: i.akilli_dolap, buyume_orani: i.buyume_orani,
      skor: yuvarla(skor * 100, 0), ek_nokta: ihtiyac,
      oneri: skor >= 0.6 ? 'Gel-Al + Express öncelikli' : skor >= 0.45 ? 'Gel-Al noktası ekle' : 'Mevcut ağı koru',
    };
  }).sort((x, y) => y.skor - x.skor);
  const oncelikli = liste.filter((l) => l.skor >= 60);
  const ilk10 = liste.slice(0, 10);
  const bolge = {};
  iller.forEach((i) => {
    const b = (bolge[i.bolge] ||= { bolge: i.bolge, hacim: 0, teslimX: 0, gelal_nokta: 0, ek_nokta: 0 });
    b.hacim += i.hacim_milyar_tl; b.teslimX += i.ort_teslim_saat * i.hacim_milyar_tl; b.gelal_nokta += i.gelal_nokta;
    b.ek_nokta += liste.find((l) => l.plaka === i.plaka).ek_nokta;
  });
  return {
    ozet: {
      tr_teslim: TR_TESLIM, tr_yogunluk: yuvarla(trYogunluk, 1),
      darbogaz_il: iller.filter((i) => i.ort_teslim_saat > 55).length,
      oncelikli_il: oncelikli.length, ek_nokta_ilk10: toplam(ilk10, (l) => l.ek_nokta),
    },
    karar: `Express ve Gel-Al yatırımına önce ${liste.slice(0, 3).map((l) => l.ad).join(', ')} illerinden başlayın. `
      + `İlk 10 ilde toplam ${fmt(toplam(ilk10, (l) => l.ek_nokta), 0)} yeni Gel-Al noktası, teslim süresini Türkiye ortalamasına (${fmt(TR_TESLIM)} sa) yaklaştırır.`,
    bolgeler: Object.values(bolge).map((b) => ({ bolge: b.bolge, ort_teslim_saat: yuvarla(b.teslimX / b.hacim, 1), gelal_nokta: b.gelal_nokta, ek_nokta: b.ek_nokta }))
      .sort((x, y) => y.ort_teslim_saat - x.ort_teslim_saat),
    iller: liste,
  };
}

/* ================================================================== *
 * S4 - Satıcı çekme: üretimi güçlü, satıcısı az iller
 *   Açık oranı = ihracat payı / satıcı payı  (>1: üretimine göre az satıcı)
 *   Skor = 0,5 × açık + 0,3 × üretim + 0,2 × büyüme  → 1-3 puan indirim
 *   (Büyükşehirler satıcı merkezi olduğu için kapsam dışıdır.)
 * ================================================================== */
function saticiTesvik(iller) {
  const tIhr = toplam(iller, (i) => i.ihracat_milyon_usd), tSat = toplam(iller, (i) => i.satici_sayisi);
  const veri = iller.map((i) => {
    const uretim = (i.ihracat_milyon_usd / tIhr) * 100, satici = (i.satici_sayisi / tSat) * 100;
    return { ...i, uretim_payi: uretim, satici_payi: satici, acik: uretim / satici };
  });
  const aday = veri.filter((i) => !i.buyuksehir);
  const nAcik = normalize(aday, (i) => Math.log(i.acik));
  const nUretim = normalize(aday, (i) => Math.log(i.uretim_payi));
  const nBuyume = normalize(aday, (i) => i.buyume_orani);
  const liste = aday.map((i) => {
    const skor = 0.5 * nAcik(i) + 0.3 * nUretim(i) + 0.2 * nBuyume(i);
    const puan = i.acik <= 1 ? 0 : skor >= 0.7 ? 3 : skor >= 0.55 ? 2 : skor >= 0.4 ? 1 : 0;
    return {
      plaka: i.plaka, ad: i.ad, bolge: i.bolge, satici_sayisi: i.satici_sayisi, ihracat_milyon_usd: i.ihracat_milyon_usd,
      uretim_payi: yuvarla(i.uretim_payi, 2), satici_payi: yuvarla(i.satici_payi, 2), acik: yuvarla(i.acik, 2),
      skor: yuvarla(skor * 100, 0), indirim_puan: puan,
      paket: puan === 3 ? 'Komisyon −3 puan + ücretsiz kargo entegrasyonu + KOBİ eğitimi'
        : puan === 2 ? 'Komisyon −2 puan + Express kargo desteği' : puan === 1 ? 'Komisyon −1 puan (yeni satıcı)' : '—',
    };
  }).sort((x, y) => y.skor - x.skor);
  const tesvik = liste.filter((l) => l.indirim_puan > 0);
  const bolge = {};
  iller.forEach((i) => { bolge[i.bolge] = (bolge[i.bolge] || 0) + i.satici_sayisi; });
  return {
    ozet: { toplam_satici: tSat, tesvik_il: tesvik.length, uc_puan: tesvik.filter((t) => t.indirim_puan === 3).length, ilk: tesvik[0] },
    karar: `Komisyon indirimi ${tesvik.length} ilde uygulanmalı. En güçlü adaylar ${tesvik.slice(0, 3).map((t) => `${t.ad} (−${t.indirim_puan} puan)`).join(', ')}: `
      + `üretim güçlerine göre platformda çok az satıcıları var.`,
    bolgeler: Object.entries(bolge).map(([ad, s]) => ({ bolge: ad, satici_sayisi: s, pay: yuvarla((s / tSat) * 100, 1) })).sort((x, y) => y.satici_sayisi - x.satici_sayisi),
    iller: liste,
  };
}

/* ================================================================== *
 * S5 - Kategori önceliği ve stok
 *   Matris: büyüme (x) × net katkı (y), eşik = medyan
 *   Öncelik skoru = 0,35 hacim + 0,35 büyüme + 0,30 net katkı
 *   Stok önerisi: önümüzdeki 6 ayın sezon katsayıları ve büyümeyle
 *   projekte edilen talep payı, bugünkü paya göre ±%3'ten fazla değişirse.
 * ================================================================== */
function kategoriMatrisi(kategoriler, sezon, baslangicAy, ufuk = 6) {
  const nH = normalize(kategoriler, (k) => Math.log(k.hacim_milyar_tl));
  const nB = normalize(kategoriler, (k) => k.buyume_orani);
  const nM = normalize(kategoriler, (k) => k.net_katki);
  const mB = medyan(kategoriler.map((k) => k.buyume_orani)), mM = medyan(kategoriler.map((k) => k.net_katki));
  const tHacim = toplam(kategoriler, (k) => k.hacim_milyar_tl);
  const aylar = Array.from({ length: ufuk }, (_, t) => (baslangicAy - 1 + t) % 12);
  const proj = kategoriler.map((k) => {
    const s = sezon.find((x) => x.id === k.id)?.aylar || [];
    return toplam(aylar.map((ay, t) => (k.hacim_milyar_tl / 12) * (s[ay] ?? 1) * (1 + k.buyume_orani / 100) ** ((t + 1) / 12)));
  });
  const tProj = toplam(proj);
  const liste = kategoriler.map((k, idx) => {
    const hB = k.buyume_orani >= mB, hM = k.net_katki >= mM;
    const mevcut = (k.hacim_milyar_tl / tHacim) * 100, gelecek = (proj[idx] / tProj) * 100;
    const degisim = (gelecek / mevcut - 1) * 100;
    return {
      id: k.id, ad: k.ad, hacim_milyar_tl: k.hacim_milyar_tl, buyume_orani: k.buyume_orani, net_katki: k.net_katki,
      iade_orani: k.iade_orani, komisyon_orani: k.komisyon_orani, veri_turu: k.veri_turu,
      ceyrek: hB && hM ? 'Yıldız' : hB ? 'Büyüyen' : hM ? 'Nakit' : 'İzle',
      skor: yuvarla((0.35 * nH(k) + 0.35 * nB(k) + 0.3 * nM(k)) * 100, 0),
      stok_degisim: yuvarla(degisim, 1),
      stok: degisim > 3 ? 'Artır' : degisim < -3 ? 'Azalt' : 'Koru',
    };
  }).sort((x, y) => y.skor - x.skor);
  const artir = liste.filter((k) => k.stok === 'Artır');
  return {
    esik: { buyume: mB, net_katki: mM },
    donem: `${AYLAR[aylar[0]]} – ${AYLAR[aylar[aylar.length - 1]]}`,
    ozet: {
      birinci: liste[0],
      hizli: [...liste].sort((x, y) => y.buyume_orani - x.buyume_orani)[0],
      karli: [...liste].sort((x, y) => y.net_katki - x.net_katki)[0],
    },
    karar: `Öncelikli kategoriler ${liste.slice(0, 2).map((k) => kisaAd(k.ad)).join(' ve ')}. `
      + (artir.length ? `Önümüzdeki 6 ayda stoğu artırılacaklar: ${artir.map((k) => kisaAd(k.ad)).join(', ')}.` : 'Önümüzdeki 6 ayda stok dağılımı korunabilir.'),
    kategoriler: liste,
  };
}

// ---- yardımcılar ----
function kisaAd(ad) { return ad.split(/[,/]/)[0].trim(); }
function fmt(v, b = 1) { return Number(v).toLocaleString('tr-TR', { minimumFractionDigits: b, maximumFractionDigits: b }); }
function iso(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function tarihTR(s) { return new Date(s).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }); }

module.exports = { butceDagitimi, kampanyaPlani, lojistikOnceligi, saticiTesvik, kategoriMatrisi, TR_BUYUME, TR_TESLIM };
